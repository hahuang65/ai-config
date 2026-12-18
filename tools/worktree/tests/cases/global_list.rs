use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Output},
};

struct Fixture {
    _home: tempfile::TempDir,
    home: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        let directory = tempfile::tempdir().unwrap();
        Self {
            home: directory.path().canonicalize().unwrap(),
            _home: directory,
        }
    }

    fn wt(&self, cwd: &Path, args: &[&str]) -> Output {
        self.command(env!("CARGO_BIN_EXE_wt"), cwd)
            .env_remove("WT_ROOT")
            .args(args)
            .output()
            .unwrap()
    }

    fn command(&self, program: &str, cwd: &Path) -> Command {
        let mut command = Command::new(program);
        command
            .current_dir(cwd)
            .env("HOME", &self.home)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1");
        command
    }

    fn git(&self, cwd: &Path, args: &[&str]) {
        success(self.command("git", cwd).args(args).output().unwrap());
    }

    fn detached(&self, repo: &Path, path: &Path) {
        self.git(
            repo,
            &[
                "worktree",
                "add",
                "--detach",
                "--no-checkout",
                path.to_str().unwrap(),
            ],
        );
    }

    fn repo(&self, name: &str) -> PathBuf {
        let path = self.home.join(name);
        fs::create_dir(&path).unwrap();
        crate::repository::initialize(&path);
        path
    }

    fn trees(&self) -> PathBuf {
        self.home.join(".worktrees")
    }

    fn json(&self, args: &[&str]) -> Value {
        let output = self.wt(&self.home, args);
        assert!(
            output.stderr.is_empty(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        serde_json::from_slice(&success(output)).unwrap()
    }
}

fn success(output: Output) -> Vec<u8> {
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    output.stdout
}

#[test]
fn global_inventory_groups_only_registered_paths_under_the_root() {
    let fixture = Fixture::new();
    let first = fixture.repo("first with spaces");
    let second = fixture.repo("second");
    fixture.git(&first, &["config", "wt.project", "alpha"]);
    success(fixture.wt(&second, &["new", "task-z", "--local"]));
    success(fixture.wt(&first, &["new", "task-a", "--local"]));
    let unmanaged = fixture.trees().join("unmanaged checkout");
    let outside = fixture.home.join("outside");
    for tree in [&unmanaged, &outside] {
        fixture.detached(&first, tree);
    }
    let unknown = fixture.repo("no-owner");
    fixture.detached(&unknown, &fixture.trees().join("unknown"));
    fs::create_dir(fixture.trees().join("unregistered")).unwrap();
    fs::create_dir(fixture.trees().join("zz-alias")).unwrap();
    fs::copy(
        fixture.trees().join("alpha/.repository"),
        fixture.trees().join("zz-alias/.repository"),
    )
    .unwrap();
    // Inventory does not need delivery settings or a valid integration branch.
    fixture.git(&first, &["config", "wt.remote", "nonexistent"]);
    let receipt = fixture.json(&["list", "--global", "--json"]);
    assert_eq!(
        receipt,
        json!({
            "protocolVersion": 1,
            "command": "list",
            "scope": "global",
            "projects": [
                {"name": "alpha", "root": first, "worktrees": [
                    {"branch": "tu/task-a", "path": fixture.trees().join("alpha/task-a")},
                    {"branch": "", "path": unmanaged},
                ]},
                {"name": "second", "root": second, "worktrees": [
                    {"branch": "tu/task-z", "path": fixture.trees().join("second/task-z")},
                ]},
            ],
        })
    );
    assert_eq!(
        receipt,
        fixture.json(&["list", "--global", "--all", "--json"])
    );
    let human =
        String::from_utf8(success(fixture.wt(&fixture.home, &["list", "--global"]))).unwrap();
    assert!(
        human.contains(&format!("alpha  {}\n", first.display())),
        "{human}"
    );
    assert!(
        human.contains(&format!("  detached  {}\n", unmanaged.display())),
        "{human}"
    );
    assert!(!human.contains("outside"), "{human}");
}

#[test]
fn global_inventory_uses_a_submodules_checkout_and_accepts_wt_root() {
    let fixture = Fixture::new();
    let source = fixture.repo("source");
    let parent = fixture.repo("parent");
    fixture.git(
        &parent,
        &[
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "--name",
            "stored-module",
            source.to_str().unwrap(),
            "component with spaces",
        ],
    );
    let component = parent.join("component with spaces");
    fixture.git(&component, &["config", "wt.project", "component"]);
    fixture.git(&component, &["config", "wt.base", "main"]);
    fixture.git(&component, &["config", "wt.initials", "tu"]);
    let root = fixture.home.join("custom root");
    let from = |cwd: &Path, args: &[&str]| {
        success(
            fixture
                .command(env!("CARGO_BIN_EXE_wt"), cwd)
                .env("WT_ROOT", &root)
                .args(args)
                .output()
                .unwrap(),
        )
    };
    from(&component, &["new", "task", "--local"]);
    let output = from(&fixture.home, &["list", "--global", "--json"]);
    let receipt: Value = serde_json::from_slice(&output).unwrap();
    assert_eq!(
        receipt["projects"],
        json!([{
            "name": "component", "root": component,
            "worktrees": [{"branch": "tu/task", "path": root.join("component/task")}],
        }])
    );
    fixture.git(
        &component,
        &[
            "worktree",
            "remove",
            root.join("component/task").to_str().unwrap(),
        ],
    );
    let trace = fixture.home.join("git-inventory.jsonl");
    let output = success(
        fixture
            .command(env!("CARGO_BIN_EXE_wt"), &fixture.home)
            .env("WT_ROOT", root)
            .env("GIT_COMMON_DIR", fixture.home.join("wrong-common-dir"))
            .env("GIT_TRACE2_EVENT", &trace)
            .args(["list", "--global", "--json"])
            .output()
            .unwrap(),
    );
    let receipt: Value = serde_json::from_slice(&output).unwrap();
    assert_eq!(receipt["projects"], json!([]));
    let starts: Vec<Value> = fs::read_to_string(trace)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str::<Value>(line).unwrap())
        .filter(|record| record["event"] == "start")
        .collect();
    assert_eq!(starts.len(), 1, "{starts:?}");
    let argv = starts[0]["argv"].as_array().unwrap();
    assert_eq!(
        argv[argv.len() - 4..],
        ["worktree", "list", "--porcelain", "-z"]
    );
}

#[test]
fn a_stale_owner_exits_nonzero_without_losing_readable_projects() {
    let fixture = Fixture::new();
    let active = fixture.repo("active");
    success(fixture.wt(&active, &["new", "task", "--local"]));
    let stale = fixture.trees().join("stale");
    fs::create_dir(&stale).unwrap();
    fs::write(
        stale.join(".repository"),
        format!("{}\n", fixture.home.join("missing/.git").display()),
    )
    .unwrap();
    let output = fixture.wt(&fixture.home, &["list", "--global", "--json"]);
    assert_eq!(output.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&output.stderr).contains("stale"));
    let receipt: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(receipt["projects"][0]["root"], json!(active));
    assert_eq!(receipt["projects"].as_array().unwrap().len(), 1);
}

#[test]
fn global_inventory_is_empty_when_no_worktree_root_exists() {
    let fixture = Fixture::new();
    let receipt = fixture.json(&["list", "--global", "--json"]);
    assert_eq!(receipt["projects"], json!([]));
    assert!(!fixture.trees().exists());
    let invalid = fixture.wt(&fixture.home, &["clean", "--global"]);
    assert_eq!(invalid.status.code(), Some(2));
}

#[test]
fn global_inventory_does_not_apply_the_local_fifty_entry_limit() {
    let fixture = Fixture::new();
    let repo = fixture.repo("project");
    success(fixture.wt(&repo, &["new", "seed", "--local"]));
    for number in 0..50 {
        let tree = fixture.trees().join(format!("project/linked-{number:02}"));
        fixture.detached(&repo, &tree);
    }
    let receipt = fixture.json(&["list", "--global", "--json"]);
    let worktrees = receipt["projects"][0]["worktrees"].as_array().unwrap();
    assert_eq!(worktrees.len(), 51);
}
