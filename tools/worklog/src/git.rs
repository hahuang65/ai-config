use crate::error::{Error, Result};
use std::{
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

pub struct Repository {
    pub common: PathBuf,
    pub name: String,
}

pub fn discover() -> Result<Option<Repository>> {
    let cwd = std::env::current_dir()?;
    if git(&cwd, &["rev-parse", "--is-inside-work-tree"])?.as_deref() != Some("true") {
        return Ok(None);
    }
    let common = git(
        &cwd,
        &["rev-parse", "--path-format=absolute", "--git-common-dir"],
    )?
    .ok_or_else(project_error)?;
    let common = PathBuf::from(common).canonicalize()?;
    let naming_path = if common.file_name().is_some_and(|name| name == ".git") {
        common.parent().ok_or_else(project_error)?
    } else {
        &common
    };
    let name = naming_path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(project_error)?;
    Ok(Some(Repository {
        name: name.to_owned(),
        common,
    }))
}

fn git(path: &Path, args: &[&str]) -> Result<Option<String>> {
    let mut child = Command::new("git")
        .arg("--no-optional-locks")
        .arg("-C")
        .arg(path)
        .args(args)
        .env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE")
        .env_remove("GIT_COMMON_DIR")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| project_error())?;
    let stdout = child.stdout.take().ok_or_else(project_error)?;
    let reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        stdout.take(8193).read_to_end(&mut bytes).map(|_| bytes)
    });
    let start = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if start.elapsed() >= Duration::from_secs(3) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(project_error());
        }
        thread::sleep(Duration::from_millis(10));
    };
    let bytes = reader.join().map_err(|_| project_error())??;
    if status.code() == Some(128) {
        return Ok(None);
    }
    if !status.success() || bytes.len() > 8192 {
        return Err(project_error());
    }
    let value = String::from_utf8(bytes).map_err(|_| project_error())?;
    Ok(Some(value.strip_suffix('\n').unwrap_or(&value).to_owned()))
}

fn project_error() -> Error {
    Error::usage("cannot identify repository; use --project NAME to add a task")
}
