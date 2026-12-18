use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

struct World {
    temp: tempfile::TempDir,
    repo: PathBuf,
}

impl World {
    fn new() -> Self {
        let temp = tempfile::tempdir().unwrap();
        let repo = temp.path().join("garden");
        std::fs::create_dir(&repo).unwrap();
        git(&repo, &["init", "-q"]);
        git(
            &repo,
            &[
                "-c",
                "user.name=Test",
                "-c",
                "user.email=test@example.invalid",
                "commit",
                "-qm",
                "initial",
                "--allow-empty",
            ],
        );
        Self { temp, repo }
    }

    fn run(&self, cwd: &Path, args: &[&str]) -> Output {
        Command::new(env!("CARGO_BIN_EXE_wl"))
            .current_dir(cwd)
            .env("WL_ROOT", self.temp.path().join("log"))
            .args(args)
            .output()
            .unwrap()
    }

    fn ok(&self, cwd: &Path, args: &[&str]) -> Value {
        let output = self.run(cwd, args);
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        serde_json::from_slice(&output.stdout).unwrap()
    }
}

fn git(path: &Path, args: &[&str]) {
    let output = Command::new("git")
        .current_dir(path)
        .args(args)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn planning_before_git_links_by_name_and_listing_is_global() {
    let world = World::new();
    let home = world.temp.path();
    world.ok(
        home,
        &[
            "add",
            "Choose a watering schedule",
            "--project",
            "garden",
            "--json",
        ],
    );
    world.ok(
        home,
        &["add", "Set up the lab", "--project", "lab", "--json"],
    );
    let linked = home.join("task-one");
    git(
        &world.repo,
        &["worktree", "add", "--detach", linked.to_str().unwrap()],
    );
    let task = world.ok(&linked, &["add", "Install the soil sensor", "--json"]);
    assert_eq!(task["project"], "garden");
    assert_eq!(world.ok(&world.repo, &["list", "--json"])["total"], 3);
    assert_eq!(
        world.ok(home, &["list", "--project", "garden", "--json"])["total"],
        2
    );
    assert_eq!(
        world.ok(
            home,
            &["list", "--project", "garden", "--project", "lab", "--json"]
        )["total"],
        3
    );
}

#[test]
fn detailed_notes_and_milestones_are_opt_in_and_tasks_use_global_ids() {
    let world = World::new();
    let home = world.temp.path();
    world.ok(
        &world.repo,
        &[
            "add",
            "Install sensor",
            "--description",
            "Measure moisture",
            "--details",
            "- [ ] Calibrate probe",
            "--json",
        ],
    );
    world.ok(home, &["start", "1", "--json"]);
    world.ok(home, &["progress", "1", "Bench test passed", "--json"]);
    let list = world.run(home, &["list"]);
    let text = String::from_utf8(list.stdout).unwrap();
    assert!(text.contains("garden") && text.contains("Install sensor"));
    assert!(!text.contains("Calibrate") && !text.contains("Bench"));
    let normal = world.ok(home, &["show", "1", "--json"]);
    assert!(normal.get("details").is_none() && normal.get("history").is_none());
    let detail = world.ok(home, &["show", "1", "--details", "--history", "--json"]);
    assert_eq!(detail["details"], "- [ ] Calibrate probe");
    assert_eq!(detail["history"][1]["summary"], "Bench test passed");
    world.ok(home, &["finish", "1", "--json"]);
    assert_eq!(world.ok(home, &["--json"])["total"], 0);
    assert_eq!(world.ok(home, &["show", "1", "--json"])["status"], "done");
}

#[test]
fn add_and_progress_do_not_silently_accept_legacy_file_input() {
    let world = World::new();
    let file = world.temp.path().join("note");
    std::fs::write(
        &file,
        format!("Short prefix{}lost ending", " ".repeat(2051)),
    )
    .unwrap();
    let file = file.to_str().unwrap();
    let add = world.run(&world.repo, &["add", "--text-file", file, "--json"]);
    assert_eq!(add.status.code(), Some(2));
    let task = world.ok(&world.repo, &["add", "Install a sensor", "--json"]);
    assert_eq!(task["id"], 1);
    let progress = world.run(
        &world.repo,
        &["progress", "1", "--text-file", file, "--json"],
    );
    assert_eq!(progress.status.code(), Some(2));
    assert_eq!(
        world.ok(&world.repo, &["show", "1", "--history", "--json"])["history"],
        serde_json::json!([])
    );
}

#[test]
fn missing_project_cannot_write_noninteractively_and_legacy_files_are_ignored() {
    let world = World::new();
    let home = world.temp.path();
    let events = home.join("log/events");
    std::fs::create_dir_all(&events).unwrap();
    let legacy = events.join("old.json");
    std::fs::write(&legacy, b"legacy data").unwrap();
    assert_eq!(world.ok(home, &["--json"])["total"], 0);
    let output = world.run(home, &["add", "No project", "--json"]);
    assert_eq!(output.status.code(), Some(2));
    assert!(String::from_utf8_lossy(&output.stderr).contains("--project"));
    world.ok(&world.repo, &["add", "New task", "--json"]);
    assert_eq!(std::fs::read(&legacy).unwrap(), b"legacy data");
}
