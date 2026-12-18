use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
};

struct Project {
    _temp: tempfile::TempDir,
    root: PathBuf,
    trees: PathBuf,
    task: PathBuf,
}
impl Project {
    fn new() -> Self {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap().join("project");
        fs::create_dir(&root).unwrap();
        let p = Self {
            trees: root.parent().unwrap().join("trees"),
            task: root.parent().unwrap().join("trees/project/feature"),
            root,
            _temp: temp,
        };
        crate::repository::initialize(&p.root);
        p.ok(&p.root, &["new", "feature", "--local", "--json"]);
        p
    }
    fn git(&self, cwd: &Path, args: &[&str]) -> String {
        let out = Command::new("git")
            .args(args)
            .current_dir(cwd)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap().trim().into()
    }
    fn mock_git(&self, script: &str) {
        use std::os::unix::fs::PermissionsExt;
        let bin = self.root.parent().unwrap().join("bin");
        fs::create_dir(&bin).unwrap();
        let wrapper = bin.join("git");
        fs::write(&wrapper, script).unwrap();
        fs::set_permissions(wrapper, fs::Permissions::from_mode(0o700)).unwrap();
    }

    fn command(&self, cwd: &Path, args: &[&str]) -> Command {
        let bin = self.root.parent().unwrap().join("bin");
        let path = std::env::join_paths(
            std::iter::once(bin).chain(std::env::split_paths(&std::env::var_os("PATH").unwrap())),
        )
        .unwrap();
        let mut command = Command::new(env!("CARGO_BIN_EXE_wt"));
        command
            .args(args)
            .current_dir(cwd)
            .env("WT_ROOT", &self.trees)
            .env("PATH", path)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1");
        command
    }
    fn run(&self, cwd: &Path, args: &[&str]) -> Output {
        self.command(cwd, args).output().unwrap()
    }
    fn ok(&self, cwd: &Path, args: &[&str]) -> Value {
        let out = self.run(cwd, args);
        assert!(
            out.status.success(),
            "{} {}",
            String::from_utf8_lossy(&out.stderr),
            String::from_utf8_lossy(&out.stdout)
        );
        serde_json::from_slice(&out.stdout).unwrap()
    }
}

#[path = "merged_cleanup.rs"]
mod merged;
#[path = "preserve_docs.rs"]
mod preserve_docs;
#[path = "preserve_docs_edges.rs"]
mod preserve_docs_edges;

#[test]
fn abandon_discards_an_unmerged_dirty_task_and_its_local_branch_only() {
    let p = Project::new();
    p.git(&p.task, &["commit", "--allow-empty", "-m", "unmerged"]);
    fs::write(p.task.join("in-progress"), "discard this").unwrap();
    fs::write(p.root.join("unrelated"), "keep this").unwrap();
    let main = p.git(&p.root, &["rev-parse", "HEAD"]);
    assert!(!p.run(&p.task, &["abandon", "feature"]).status.success());
    assert!(p.task.exists());
    let result = p.ok(&p.root, &["abandon", "feature", "--json"]);
    assert_eq!(result["removed"], true);
    assert_eq!(result["branchRemoved"], true);
    assert!(!p.task.exists());
    assert_eq!(p.git(&p.root, &["branch", "--list", "tu/feature"]), "");
    assert_eq!(p.git(&p.root, &["rev-parse", "HEAD"]), main);
    assert_eq!(
        fs::read_to_string(p.root.join("unrelated")).unwrap(),
        "keep this"
    );
}

fn pause_on_conflict(p: &Project) {
    for (checkout, contents) in [(&p.root, "main\n"), (&p.task, "task\n")] {
        fs::write(checkout.join("shared"), contents).unwrap();
        p.git(checkout, &["add", "shared"]);
        p.git(checkout, &["commit", "-m", "Add shared file"]);
    }
    let paused = Command::new("git")
        .current_dir(&p.task)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .args(["rebase", "main"])
        .output()
        .unwrap();
    assert!(!paused.status.success());
    assert!(String::from_utf8_lossy(&paused.stdout).contains("CONFLICT"));
}

#[test]
fn paused_rebase_can_be_reentered_and_explicitly_abandoned() {
    let p = Project::new();
    pause_on_conflict(&p);
    let entered = p.ok(&p.root, &["enter", "feature", "--json"]);
    assert_eq!(entered["worktree"]["path"].as_str(), p.task.to_str());
    assert!(!p.run(&p.root, &["clean", "feature"]).status.success());
    let discarded = p.ok(&p.root, &["abandon", "feature", "--json"]);
    assert_eq!(discarded["branchRemoved"], true);
    assert!(!p.task.exists());
    assert_eq!(p.git(&p.root, &["branch", "--list", "tu/feature"]), "");
    assert_eq!(fs::read_to_string(p.root.join("shared")).unwrap(), "main\n");
}

#[test]
fn a_rebase_of_a_distinct_ref_with_trailing_space_is_not_the_recorded_task() {
    let p = Project::new();
    let other = "tu/feature\u{a0}";
    p.git(&p.task, &["switch", "-c", other]);
    pause_on_conflict(&p);
    for operation in ["enter", "abandon"] {
        let output = p.run(&p.root, &[operation, "feature", "--json"]);
        assert!(
            !output.status.success(),
            "{operation} accepted the wrong branch"
        );
        assert!(p.task.is_dir());
    }
    assert_ne!(
        p.git(&p.root, &["rev-parse", "tu/feature"]),
        p.git(&p.root, &["rev-parse", other])
    );
}

#[test]
fn abandonment_refuses_a_symbolic_task_branch_before_removing_the_checkout() {
    let p = Project::new();
    p.mock_git(
        r#"#!/bin/sh
if [ "$1" = --no-pager ]; then shift; fi
case "$1 $2" in
  'symbolic-ref --quiet')
    if [ "$4" = refs/heads/tu/feature ]; then
      printf '%s\n' refs/heads/placeholder
      exit 0
    fi ;;
  'worktree remove'|'branch -D') exit 87 ;;
esac
if [ "$1" = update-ref ]; then exit 87; fi
exec /usr/bin/git "$@"
"#,
    );
    let output = p.run(&p.root, &["abandon", "feature"]);
    assert!(!output.status.success());
    let errors = String::from_utf8_lossy(&output.stderr);
    assert!(errors.contains("symbolic ref"), "{errors}");
    assert!(p.task.is_dir());
}

#[test]
fn abandonment_checks_the_ref_type_with_the_deletion_lock_held() {
    let p = Project::new();
    let tip = p.git(&p.root, &["rev-parse", "refs/heads/tu/feature"]);
    p.mock_git(
        r#"#!/bin/sh
if [ "$1" = --no-pager ]; then shift; fi
if [ "$1" = symbolic-ref ] && [ "$4" = refs/heads/tu/feature ] && [ ! -d .git/worktrees/feature ]; then
  test -f .git/refs/heads/tu/feature.lock || exit 87
  printf '%s\n' refs/heads/placeholder
  exit 0
fi
exec /usr/bin/git "$@"
"#,
    );
    let result = p.run(&p.root, &["abandon", "feature", "--json"]);
    assert!(!result.status.success());
    let receipt: Value = serde_json::from_slice(&result.stdout).unwrap();
    assert_eq!(receipt["removed"], true);
    assert_eq!(receipt["branchRemoved"], false);
    assert_eq!(receipt["cleanupIncomplete"], true);
    assert!(
        receipt["branchReason"]
            .as_str()
            .unwrap()
            .contains("symbolic ref")
    );
    assert_eq!(p.git(&p.root, &["rev-parse", "refs/heads/tu/feature"]), tip);
    assert!(!p.root.join(".git/refs/heads/tu/feature.lock").exists());
}

#[test]
fn abandonment_retains_a_branch_that_moves_at_the_deletion_boundary() {
    let p = Project::new();
    p.git(&p.task, &["commit", "--allow-empty", "-m", "unmerged"]);
    let main = p.git(&p.root, &["rev-parse", "HEAD"]);
    p.mock_git(
        r#"#!/bin/sh
if [ "$1" = --no-pager ]; then shift; fi
if [ "$1" = update-ref ] && [ ! -d .git/worktrees/feature ]; then
  /usr/bin/git update-ref refs/heads/tu/feature HEAD || exit
fi
exec /usr/bin/git "$@"
"#,
    );
    let output = p.run(&p.root, &["abandon", "feature", "--json"]);
    let receipt: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert!(!output.status.success());
    assert_eq!(receipt["removed"], true);
    assert_eq!(receipt["branchRemoved"], false);
    assert_eq!(receipt["cleanupIncomplete"], true);
    assert_eq!(p.git(&p.root, &["rev-parse", "tu/feature"]), main);
}

#[test]
fn creation_and_navigation_leave_dirty_original_files_in_place() {
    let p = Project::new();
    fs::write(p.root.join("unrelated"), "keep this").unwrap();
    let second = p.ok(&p.root, &["new", "second", "--local", "--json"]);
    let second = Path::new(second["worktree"]["path"].as_str().unwrap());
    assert!(p.git(second, &["status", "--porcelain"]).is_empty());
    fs::write(p.task.join("pending"), "keep that too").unwrap();
    assert_eq!(
        p.ok(&p.root, &["enter", "feature", "--json"])["worktree"]["path"].as_str(),
        p.task.to_str()
    );
    assert_eq!(
        p.ok(&p.task, &["leave", "--json"])["transition"]["targetPath"].as_str(),
        p.root.to_str()
    );
    assert!(p.root.join("unrelated").is_file());
    assert!(p.task.join("pending").is_file());
}

#[test]
fn cleanup_deletes_the_integrated_local_branch_but_check_and_inside_do_not() {
    let p = Project::new();
    p.git(&p.task, &["commit", "--allow-empty", "-m", "feature"]);
    p.git(&p.root, &["merge", "--ff-only", "tu/feature"]);
    p.ok(&p.root, &["clean", "feature", "--check", "--json"]);
    p.ok(&p.task, &["clean", "feature", "--json"]);
    assert!(p.task.exists());
    assert!(
        !p.git(&p.root, &["branch", "--list", "tu/feature"])
            .is_empty()
    );
    let result = p.ok(&p.root, &["clean", "feature", "--json"]);
    assert_eq!(result["removed"], true);
    assert!(!p.task.exists());
    assert_eq!(p.git(&p.root, &["branch", "--list", "tu/feature"]), "");
    assert_eq!(result["branchRemoved"], true);
}

#[test]
fn worktree_removal_holds_the_task_branch_lock() {
    for operation in ["clean", "abandon"] {
        let p = Project::new();
        p.mock_git(
            r#"#!/bin/sh
if [ "$1" = --no-pager ]; then shift; fi
if [ "$1" = worktree ] && [ "$2" = remove ]; then
  test -f .git/refs/heads/tu/feature.lock || exit 87
fi
exec /usr/bin/git "$@"
"#,
        );
        let result = p.ok(&p.root, &[operation, "feature", "--json"]);
        assert_eq!(result["removed"], true);
        assert_eq!(result["branchRemoved"], true);
        assert!(!p.root.join(".git/refs/heads/tu/feature.lock").exists());
    }
}

#[test]
fn interruption_during_ref_preparation_releases_the_lock() {
    use std::{
        os::unix::fs::PermissionsExt,
        thread,
        time::{Duration, Instant},
    };
    let p = Project::new();
    let hooks = p.root.join(".git/hooks");
    fs::create_dir(&hooks).unwrap();
    let hook = hooks.join("reference-transaction");
    fs::write(&hook, "#!/bin/sh\nif [ \"$1\" = prepared ]; then\n  touch .git/ref-preparation-started\n  sleep 15\nfi\n").unwrap();
    fs::set_permissions(&hook, fs::Permissions::from_mode(0o700)).unwrap();
    let mut wt = p.command(&p.root, &["clean", "feature"]).spawn().unwrap();
    let marker = p.root.join(".git/ref-preparation-started");
    let deadline = Instant::now() + Duration::from_secs(10);
    while !marker.exists() && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(10));
    }
    let lock = p.root.join(".git/refs/heads/tu/feature.lock");
    let was_preparing = marker.exists() && lock.exists();
    assert_eq!(unsafe { libc::kill(wt.id() as i32, libc::SIGTERM) }, 0);
    assert!(!wt.wait().unwrap().success());
    assert!(
        was_preparing,
        "Git did not reach the prepared hook with the lock held"
    );
    assert!(p.task.is_dir());
    assert!(
        !lock.exists(),
        "interrupted preparation left the branch locked"
    );
}

#[test]
fn a_ref_shutdown_failure_reports_checkout_removal_and_retains_the_branch() {
    for arguments in [
        &["clean", "--json"][..],
        &["clean", "feature", "--json"],
        &["abandon", "feature", "--json"],
    ] {
        let p = Project::new();
        p.mock_git(
            r#"#!/bin/sh
if [ "$1" = --no-pager ]; then shift; fi
if [ "$1" = update-ref ] && [ "$2" = --stdin ] && [ -d .git/worktrees/feature ]; then
  /usr/bin/git "$@" || exit
  exit 87
fi
exec /usr/bin/git "$@"
"#,
        );
        let output = p.run(&p.root, arguments);
        assert!(!output.status.success());
        assert!(!p.task.exists());
        let receipt: Value = serde_json::from_slice(&output.stdout).unwrap();
        let item = if arguments.len() == 2 {
            &receipt["results"][0]
        } else {
            &receipt
        };
        assert_eq!(item["removed"], true, "{arguments:?}: {receipt}");
        assert_eq!(item["branchRemoved"], false);
        assert_eq!(item["cleanupIncomplete"], true);
        assert!(item["branchReason"].as_str().unwrap().contains("ref lock"));
        assert!(
            !p.git(&p.root, &["branch", "--list", "tu/feature"])
                .is_empty()
        );
    }
}

#[test]
fn a_busy_branch_ref_prevents_checkout_removal() {
    let p = Project::new();
    let lock = p.root.join(".git/refs/heads/tu/feature.lock");
    fs::write(&lock, "held by another Git operation").unwrap();
    for operation in ["clean", "abandon"] {
        let output = p.run(&p.root, &[operation, "feature", "--json"]);
        assert!(!output.status.success());
        assert!(p.task.is_dir());
        assert!(
            !p.git(&p.root, &["branch", "--list", "tu/feature"])
                .is_empty()
        );
        assert_eq!(
            fs::read_to_string(&lock).unwrap(),
            "held by another Git operation"
        );
    }
}

#[test]
fn cleanup_uses_the_recorded_integration_branch_not_an_unrelated_upstream() {
    let p = Project::new();
    p.git(&p.root, &["branch", "unrelated"]);
    p.git(&p.task, &["commit", "--allow-empty", "-m", "feature"]);
    p.git(&p.task, &["branch", "--set-upstream-to=unrelated"]);
    p.git(&p.root, &["merge", "--ff-only", "tu/feature"]);
    let result = p.ok(&p.root, &["clean", "feature", "--json"]);
    assert_eq!(result["branchRemoved"], true);
    assert!(
        !p.git(&p.root, &["branch", "--list", "unrelated"])
            .is_empty()
    );
}
