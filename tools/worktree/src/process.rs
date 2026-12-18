//! Bounded, shell-free subprocesses. Never include provider output in errors.
use crate::{Error, Result, text};
use std::io::{Read, Write};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::{
    Arc, OnceLock,
    atomic::{AtomicBool, Ordering},
};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

const OUTPUT_LIMIT: usize = 8_000_000;
const POLL_INTERVAL: Duration = Duration::from_millis(5);
static INTERRUPTED: OnceLock<Arc<AtomicBool>> = OnceLock::new();

pub fn install_interrupt_handler() -> Result<()> {
    let flag = Arc::new(AtomicBool::new(false));
    for signal in [signal_hook::consts::SIGINT, signal_hook::consts::SIGTERM] {
        signal_hook::flag::register(signal, flag.clone())?;
    }
    let _ = INTERRUPTED.set(flag);
    Ok(())
}

pub fn interrupted() -> bool {
    INTERRUPTED
        .get()
        .is_some_and(|flag| flag.load(Ordering::Relaxed))
}

#[derive(Debug)]
pub struct Output {
    pub code: i32,
    pub stdout: String,
    /// Unnormalized output for NUL-delimited filenames.
    pub raw_stdout: Vec<u8>,
}

pub fn run(cwd: &Path, arguments: &[&str], check: bool, seconds: u64) -> Result<Output> {
    run_with_timeout(cwd, arguments, check, Duration::from_secs(seconds))
}

fn run_with_timeout(
    cwd: &Path,
    arguments: &[&str],
    check: bool,
    timeout: Duration,
) -> Result<Output> {
    if interrupted() {
        return Err(Error::new("Interrupted"));
    }
    let mut child = spawn(cwd, arguments, Stdio::inherit(), Stdio::piped())?;
    let stdout = child.stdout.take().expect("piped stdout");
    let stderr = child.stderr.take().expect("piped stderr");
    let reader = thread::spawn(move || capture(stdout));
    let errors = thread::spawn(move || std::io::copy(&mut { stderr }, &mut std::io::sink()));
    let result = wait(&mut child, &reader, &errors, timeout);
    if result.is_err() {
        terminate_group(&mut child)?;
    }
    let code = result.map_err(|_| Error::new(format!(
        "Could not complete {}: command timed out or was interrupted. Check wt list before retrying.", arguments[0])))?;
    let bytes = reader
        .join()
        .map_err(|_| Error::new("Could not read command output."))??;
    let _ = errors.join();
    let stdout = text::decode(&bytes)
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    if text::character_count(&stdout) > OUTPUT_LIMIT {
        return Err(Error::new(format!(
            "{} returned too much output; no further action taken.",
            arguments[0]
        )));
    }
    if check && code != 0 {
        return Err(Error::new(format!(
            "{} {} failed (exit {code}). Check repository access and state, then retry.",
            arguments[0], arguments[1]
        )));
    }
    Ok(Output {
        code,
        stdout,
        raw_stdout: bytes,
    })
}

pub struct PreparedAction {
    pub shutdown: Result<()>,
}

// Keep stdin open after preparation. Send the optional commit only after
// the action succeeds. Closing stdin otherwise aborts the transaction.
pub fn while_prepared(
    cwd: &Path,
    arguments: &[&str],
    request: Vec<u8>,
    expected: &'static [u8],
    commit: Option<&[u8]>,
    action: impl FnOnce() -> Result<()>,
) -> Result<PreparedAction> {
    let error = || {
        Error::new("Could not lock and verify the task branch. Inspect the ref before retrying.")
    };
    if interrupted() {
        return Err(Error::new("Interrupted"));
    }
    let mut child = spawn(cwd, arguments, Stdio::piped(), Stdio::null())?;
    let mut input = child.stdin.take().expect("piped stdin");
    let mut output = child.stdout.take().expect("piped stdout");
    let handshake = thread::spawn(move || {
        input.write_all(&request)?;
        let mut response = vec![0; expected.len()];
        output.read_exact(&mut response)?;
        Ok::<_, std::io::Error>((input, output, response))
    });
    let deadline = Instant::now() + Duration::from_secs(30);
    while !handshake.is_finished() {
        if interrupted() || Instant::now() >= deadline {
            terminate_prepared(&mut child)?;
            return Err(error());
        }
        thread::sleep(POLL_INTERVAL);
    }
    match handshake.join() {
        Ok(Ok((mut input, _output, response))) if response == expected && !interrupted() => {
            let result = action().and_then(|()| {
                if let Some(commit) = commit {
                    if interrupted() {
                        return Err(Error::new("Interrupted"));
                    }
                    input.write_all(commit)?;
                }
                Ok(())
            });
            drop(input);
            let shutdown = reap_prepared(&mut child);
            result.map(|()| PreparedAction { shutdown })
        }
        _ => {
            let _ = reap_prepared(&mut child);
            Err(error())
        }
    }
}

fn wait_for_prepared_exit(child: &Child) -> Result<bool> {
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        if exited_without_reaping(child)? {
            return Ok(true);
        }
        if Instant::now() >= deadline {
            return Ok(false);
        }
        thread::sleep(POLL_INTERVAL);
    }
}

fn terminate_prepared(child: &mut Child) -> Result<()> {
    // Git may hold a ref lock while a prepared-phase hook delays the acknowledgment.
    // SIGTERM gives Git's lockfile cleanup a chance to run before any SIGKILL.
    if signal_group(child, libc::SIGTERM).is_ok() && wait_for_prepared_exit(child).unwrap_or(false)
    {
        reap_group(child)?;
        return Ok(());
    }
    terminate_group(child)
}

fn reap_prepared(child: &mut Child) -> Result<()> {
    if !wait_for_prepared_exit(child).unwrap_or(false) {
        terminate_prepared(child)?;
        return Err(Error::new(
            "Could not release the Git ref lock. Inspect wt list before retrying.",
        ));
    }
    if !reap_group(child)?.success() {
        return Err(Error::new(
            "Git did not release the ref lock normally. Inspect wt list before retrying.",
        ));
    }
    Ok(())
}

fn spawn(cwd: &Path, arguments: &[&str], stdin: Stdio, stderr: Stdio) -> Result<Child> {
    if arguments.iter().any(|argument| !text::encodable(argument)) {
        return Err(Error::new(
            "Could not encode command argument; no further action taken.",
        ));
    }
    Command::new(arguments[0])
        .args(arguments[1..].iter().map(|value| text::os(value)))
        .current_dir(cwd)
        .env_remove("GIT_DIR")
        .env_remove("GIT_COMMON_DIR")
        .env_remove("GIT_WORK_TREE")
        .env_remove("GIT_INDEX_FILE")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never")
        .stdin(stdin)
        .stdout(Stdio::piped())
        .stderr(stderr)
        .process_group(0)
        .spawn()
        .map_err(|error| {
            Error::new(format!(
                "Could not complete {}: {error}. Check wt list before retrying.",
                arguments[0]
            ))
        })
}

fn wait(
    child: &mut Child,
    reader: &JoinHandle<std::io::Result<Vec<u8>>>,
    errors: &JoinHandle<std::io::Result<u64>>,
    timeout: Duration,
) -> Result<i32> {
    let deadline = Instant::now() + timeout;
    loop {
        if interrupted() || Instant::now() >= deadline {
            return Err(Error::new("Interrupted or timed out"));
        }
        if reader.is_finished() && errors.is_finished() && exited_without_reaping(child)? {
            // Preserve the leader's PID until its entire process group is stopped.
            stop_group(child)?;
            let status = child.wait()?;
            use std::os::unix::process::ExitStatusExt;
            return Ok(status
                .code()
                .unwrap_or_else(|| -status.signal().unwrap_or(1)));
        }
        thread::sleep(POLL_INTERVAL);
    }
}

fn exited_without_reaping(child: &Child) -> Result<bool> {
    let mut info: libc::siginfo_t = unsafe { std::mem::zeroed() };
    let result = unsafe {
        libc::waitid(
            libc::P_PID,
            child.id(),
            &mut info,
            libc::WEXITED | libc::WNOHANG | libc::WNOWAIT,
        )
    };
    if result == -1 {
        return Err(std::io::Error::last_os_error().into());
    }
    Ok(info.si_signo == libc::SIGCHLD)
}

fn stop_group(child: &Child) -> Result<()> {
    signal_group(child, libc::SIGKILL)
}

fn signal_group(child: &Child, signal: libc::c_int) -> Result<()> {
    let group = -(child.id() as i32);
    if unsafe { libc::kill(group, signal) } == 0 {
        return Ok(());
    }
    let error = std::io::Error::last_os_error().raw_os_error();
    if error == Some(libc::ESRCH) {
        return Ok(());
    }
    // macOS reports EPERM when only the exited leader remains as a zombie.
    // A leader that is still in the process group must not be treated as stopped.
    if error == Some(libc::EPERM)
        && unsafe { libc::getpgid(child.id() as i32) } == -1
        && std::io::Error::last_os_error().raw_os_error() == Some(libc::ESRCH)
    {
        return Ok(());
    }
    Err(Error::new(
        "Could not stop command descendants; inspect repository state before retrying.",
    ))
}

fn reap_group(child: &mut Child) -> Result<std::process::ExitStatus> {
    // Also reap on failed group signaling; never return with an owned leader alive.
    let stopped = stop_group(child);
    let reaped = child.wait();
    stopped?;
    Ok(reaped?)
}

fn terminate_group(child: &mut Child) -> Result<()> {
    reap_group(child)?;
    Ok(())
}

fn capture(mut pipe: impl Read) -> std::io::Result<Vec<u8>> {
    // Four bytes per UTF-8 character suffice to detect the character-count cap.
    // Drain the remainder so the child cannot block on its stdout pipe.
    let mut bytes = Vec::new();
    pipe.by_ref()
        .take((OUTPUT_LIMIT * 4 + 4) as u64)
        .read_to_end(&mut bytes)?;
    std::io::copy(&mut pipe, &mut std::io::sink())?;
    Ok(bytes)
}

#[cfg(test)]
#[path = "../tests/support/process.rs"]
mod tests;
