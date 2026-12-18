//! Cross-project discovery uses WT ownership markers; Git supplies the live inventory.
use crate::{Error, Result, args, git, process, repository, text};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Read};
use std::os::unix::{ffi::OsStrExt, fs::OpenOptionsExt};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

const MAX_WORKERS: usize = 8;
const MARKER_LIMIT: u64 = 16 * 1024;

#[derive(Serialize)]
struct Project {
    name: String,
    root: String,
    worktrees: Vec<Worktree>,
}

#[derive(Serialize)]
struct Worktree {
    path: String,
    branch: String,
}

pub fn list(cwd: &Path) -> Result<(Value, bool)> {
    let root = repository::worktree_root(cwd, &repository::home()?)?;
    let mut issues = Vec::new();
    let owners = discover(&root, &mut issues)?;
    let mut projects = load_projects(&root, &owners, &mut issues);
    if process::interrupted() {
        return Err(Error::new("Interrupted"));
    }
    projects.sort_by(|left, right| left.name.cmp(&right.name));
    issues.sort();
    for issue in &issues {
        text::diagnostic(&format!("{}: {issue}", args::program_name()));
    }
    Ok((
        json!({"protocolVersion": 1, "command": "list", "scope": "global", "projects": projects}),
        !issues.is_empty(),
    ))
}

fn discover(root: &Path, issues: &mut Vec<String>) -> Result<Vec<(PathBuf, String)>> {
    let directories = match fs::read_dir(root) {
        Ok(directories) => directories,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.into()),
    };
    let mut owners = BTreeMap::<PathBuf, String>::new();
    for entry in directories {
        if process::interrupted() {
            break;
        }
        let (name, kind, path) = match entry
            .and_then(|entry| Ok((entry.file_name(), entry.file_type()?, entry.path())))
        {
            Ok(entry) => entry,
            Err(error) => {
                issues.push(format!(
                    "Could not inspect a directory under WT_ROOT: {error}"
                ));
                continue;
            }
        };
        if !kind.is_dir() {
            continue;
        }
        let name = text::from_os(&name);
        match read_owner(&path.join(".repository")) {
            Ok(Some(common)) => {
                let selected = owners.entry(common).or_insert_with(|| name.clone());
                if name < *selected {
                    *selected = name;
                }
            }
            Ok(None) => (),
            Err(error) => issues.push(project_issue(&name, &error)),
        }
    }
    Ok(owners.into_iter().collect())
}

fn read_owner(marker: &Path) -> Result<Option<PathBuf>> {
    let file = match OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(marker)
    {
        Ok(file) => file,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(Error::new(format!("Could not read .repository: {error}"))),
    };
    let metadata = file.metadata()?;
    if !metadata.is_file() || metadata.len() > MARKER_LIMIT {
        return Err(Error::new("Expected a small regular .repository file."));
    }
    let mut bytes = Vec::new();
    file.take(MARKER_LIMIT + 1).read_to_end(&mut bytes)?;
    let path = Path::new(OsStr::from_bytes(
        bytes.strip_suffix(b"\n").unwrap_or(&bytes),
    ));
    if bytes.len() as u64 > MARKER_LIMIT || !path.is_absolute() || bytes.contains(&0) {
        return Err(Error::new(
            "Expected an absolute Git directory in .repository.",
        ));
    }
    let common = path.canonicalize().map_err(|error| {
        Error::new(format!(
            "Could not open the Git directory named by .repository: {error}"
        ))
    })?;
    if !common.is_dir() || common.join("commondir").try_exists()? {
        return Err(Error::new(
            "Expected a shared Git directory in .repository.",
        ));
    }
    Ok(Some(common))
}

fn load_projects(
    root: &Path,
    owners: &[(PathBuf, String)],
    issues: &mut Vec<String>,
) -> Vec<Project> {
    let next = AtomicUsize::new(0);
    std::thread::scope(|scope| {
        let workers: Vec<_> = (0..owners.len().min(MAX_WORKERS))
            .map(|_| scope.spawn(|| scan_projects(root, owners, &next)))
            .collect();
        let mut projects = Vec::new();
        for worker in workers {
            for result in worker.join().expect("inventory worker") {
                match result {
                    Ok(project) => projects.push(project),
                    Err(issue) => issues.push(issue),
                }
            }
        }
        projects
    })
}

fn scan_projects(
    root: &Path,
    owners: &[(PathBuf, String)],
    next: &AtomicUsize,
) -> Vec<std::result::Result<Project, String>> {
    let mut results = Vec::new();
    while !process::interrupted() {
        let Some((common, name)) = owners.get(next.fetch_add(1, Ordering::Relaxed)) else {
            break;
        };
        match load_project(root, common, name) {
            Ok(Some(project)) => results.push(Ok(project)),
            Ok(None) => (),
            Err(error) => results.push(Err(project_issue(name, &error))),
        }
    }
    results
}

fn load_project(root: &Path, common: &Path, name: &str) -> Result<Option<Project>> {
    let mut entries = git::inventory_at(common)?.into_iter();
    let mut primary = entries
        .next()
        .filter(|entry| !entry.contains_key("bare"))
        .ok_or_else(|| Error::new("Expected a non-bare repository with a main checkout."))?;
    let mut worktrees = Vec::new();
    for mut entry in entries {
        let path = entry.remove("worktree").expect("validated inventory path");
        let path_buf = text::pathbuf(&path);
        if path_buf.strip_prefix(root).is_ok_and(|relative| {
            !relative.as_os_str().is_empty()
                && relative
                    .components()
                    .all(|component| matches!(component, Component::Normal(_)))
        }) {
            let branch = entry.get("branch").map_or("", String::as_str);
            let branch = branch.strip_prefix("refs/heads/").unwrap_or(branch).into();
            worktrees.push(Worktree { path, branch });
        }
    }
    if worktrees.is_empty() {
        return Ok(None);
    }
    let path = primary
        .remove("worktree")
        .expect("validated inventory path");
    let main = git::main_checkout_at(common, path)?;
    if !text::pathbuf(&main).is_dir() {
        return Err(Error::new(
            "The main checkout is missing. Restore it before retrying.",
        ));
    }
    worktrees.sort_by(|left, right| left.path.cmp(&right.path));
    Ok(Some(Project {
        name: name.into(),
        root: main,
        worktrees,
    }))
}

fn project_issue(name: &str, error: &Error) -> String {
    format!("Could not list project {}: {error}", name.escape_debug())
}

pub fn render(result: &Value) -> String {
    use std::fmt::Write;
    let mut output = String::new();
    for project in result["projects"].as_array().expect("project array") {
        if !output.is_empty() {
            output.push('\n');
        }
        let name = field(project, "name").escape_debug();
        let root = field(project, "root").escape_debug();
        let _ = writeln!(output, "{name}  {root}");
        for tree in project["worktrees"].as_array().expect("worktree array") {
            let branch = field(tree, "branch");
            let branch = if branch.is_empty() {
                "detached"
            } else {
                branch
            };
            let branch = branch.escape_debug();
            let path = field(tree, "path").escape_debug();
            let _ = writeln!(output, "  {branch}  {path}");
        }
    }
    if output.is_empty() {
        output.push_str("No registered worktrees under WT_ROOT.\n");
    }
    output
}

fn field<'a>(value: &'a Value, key: &str) -> &'a str {
    value[key].as_str().expect("global listing text field")
}
