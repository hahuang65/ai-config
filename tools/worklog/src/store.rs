use crate::{
    error::{Error, Result},
    model::Tasks,
};
use fs2::FileExt;
use std::{
    fs::{self, File, OpenOptions},
    io::Read,
    path::PathBuf,
    thread,
    time::{Duration, Instant},
};

const MAX_BYTES: u64 = 32 * 1024 * 1024;

pub struct Store(PathBuf);

impl Store {
    pub fn locate() -> Result<Self> {
        let root = match std::env::var_os("WL_ROOT") {
            Some(root) => PathBuf::from(root),
            None => {
                let home = std::env::var_os("HOME")
                    .map(PathBuf::from)
                    .filter(|path| path.is_absolute())
                    .ok_or_else(|| Error::usage("set HOME or WL_ROOT to an absolute directory"))?;
                home.join(".worklog")
            }
        };
        if !root.is_absolute() {
            return Err(Error::usage("WL_ROOT must be an absolute directory"));
        }
        Ok(Self(root))
    }

    pub fn read(&self) -> Result<Tasks> {
        match File::open(self.0.join("tasks.json")) {
            Ok(file) => {
                let mut bytes = Vec::new();
                file.take(MAX_BYTES + 1).read_to_end(&mut bytes)?;
                if bytes.len() as u64 > MAX_BYTES {
                    return Err(Error::corrupt());
                }
                serde_json::from_slice(&bytes).map_err(|_| Error::corrupt())
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Tasks::default()),
            Err(error) => Err(error.into()),
        }
    }

    pub fn update<T>(&self, change: impl FnOnce(&mut Tasks) -> Result<T>) -> Result<T> {
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        builder.recursive(true).create(&self.0)?;
        let lock = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.0.join("tasks.lock"))?;
        acquire(&lock)?;
        let mut tasks = self.read()?;
        let result = change(&mut tasks)?;
        let encoded = serde_json::to_vec(&tasks).map_err(|_| Error::corrupt())?;
        if encoded.len() as u64 > MAX_BYTES {
            return Err(Error::storage());
        }
        let mut pending = tempfile::NamedTempFile::new_in(&self.0)?;
        std::io::Write::write_all(&mut pending, &encoded)?;
        pending.as_file().sync_all()?;
        pending
            .persist(self.0.join("tasks.json"))
            .map_err(|error| error.error)?;
        Ok(result)
    }
}

fn acquire(lock: &File) -> Result<()> {
    let start = Instant::now();
    loop {
        match FileExt::try_lock_exclusive(lock) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                if start.elapsed() >= Duration::from_secs(3) {
                    return Err(Error::busy());
                }
                thread::sleep(Duration::from_millis(20));
            }
            Err(error) => return Err(error.into()),
        }
    }
}
