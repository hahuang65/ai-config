mod cli;
mod error;
mod git;
mod model;
mod output;
mod store;

use clap::Parser;
use cli::{Cli, Command};
use error::{Error, Result};
use model::{Status, Tasks};
use serde_json::{Value, json};
use std::{
    io::{self, IsTerminal, Write},
    process::ExitCode,
};
use store::Store;

fn main() -> ExitCode {
    let cli = Cli::parse();
    match run(cli.command, cli.json).and_then(|value| output::print(&value, cli.json)) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("wl: {error}");
            ExitCode::from(error.code)
        }
    }
}

fn run(command: Option<Command>, json_mode: bool) -> Result<Value> {
    let store = Store::locate()?;
    match command {
        None => Ok(list(&store.read()?, &[], false)),
        Some(Command::List { project, all }) => Ok(list(&store.read()?, &project, all)),
        Some(Command::Projects) => {
            Ok(json!({"projects": store.read()?.projects.keys().collect::<Vec<_>>()}))
        }
        Some(Command::Show {
            id,
            details,
            history,
        }) => Ok(store.read()?.get(id)?.view(details, history)),
        Some(Command::Add {
            title,
            project,
            description,
            details,
        }) => {
            let title = validate(&title, 160, false)?.to_owned();
            let description = optional(description, 400, false)?;
            let details = optional(details, 32_768, true)?;
            let repo = if project.is_none() {
                git::discover()?
            } else {
                None
            };
            let project = if repo.is_none() && project.is_none() {
                Some(prompt_project(&store.read()?, json_mode)?)
            } else {
                optional(project, 120, false)?
            };
            store.update(|tasks| {
                let name = match repo {
                    Some(repo) => {
                        let name = tasks
                            .name_for(&repo.common)
                            .unwrap_or(&repo.name)
                            .to_owned();
                        validate(&name, 120, false)?;
                        tasks.link(&name, &repo.common)?;
                        name
                    }
                    None => project.ok_or_else(project_required)?,
                };
                Ok(tasks
                    .add(name, title, description, details)
                    .view(false, false))
            })
        }
        Some(command) => mutate(&store, command),
    }
}

fn mutate(store: &Store, command: Command) -> Result<Value> {
    match command {
        Command::Link { project } => {
            let name = validate(&project, 120, false)?;
            let repo = git::discover()?
                .ok_or_else(|| Error::usage("run wl link from the repository to link"))?;
            store.update(|tasks| {
                tasks.link(name, &repo.common)?;
                Ok(json!({"project": name}))
            })
        }
        Command::Details { id, text } => {
            let details = validate(&text, 32_768, true)?.to_owned();
            store.update(|tasks| {
                let task = tasks.get_mut(id)?;
                task.details = Some(details);
                Ok(task.view(false, false))
            })
        }
        Command::Start { id } => milestone(store, id, Some(Status::Active), "start", "Started"),
        Command::Progress { id, summary } => milestone(store, id, None, "progress", &summary),
        Command::Finish { id, summary } => milestone(
            store,
            id,
            Some(Status::Done),
            "finish",
            summary.as_deref().unwrap_or("Finished"),
        ),
        Command::Abandon { id, summary } => milestone(
            store,
            id,
            Some(Status::Abandoned),
            "abandon",
            summary.as_deref().unwrap_or("Abandoned"),
        ),
        _ => unreachable!("read and add commands are handled before mutate"),
    }
}

fn milestone(
    store: &Store,
    id: usize,
    status: Option<Status>,
    kind: &'static str,
    summary: &str,
) -> Result<Value> {
    let summary = validate(summary, cli::MAX_TEXT_BYTES, false)?;
    store.update(|tasks| {
        let task = tasks.get_mut(id)?;
        if kind == "start" && task.status == Status::Active {
            return Ok(task.view(false, false));
        }
        task.update(status.unwrap_or(task.status), kind, summary)?;
        Ok(task.view(false, false))
    })
}

fn list(tasks: &Tasks, projects: &[String], all: bool) -> Value {
    let mut selected: Vec<_> = tasks
        .tasks
        .iter()
        .filter(|task| {
            (all || task.open()) && (projects.is_empty() || projects.contains(&task.project))
        })
        .collect();
    selected.sort_by(|a, b| (&a.project, a.id).cmp(&(&b.project, b.id)));
    let total = selected.len();
    let items: Vec<_> = selected
        .into_iter()
        .take(if all { total } else { 100 })
        .map(|task| task.view(false, false))
        .collect();
    json!({"total": total, "omitted": total - items.len(), "items": items})
}

fn prompt_project(tasks: &Tasks, json_mode: bool) -> Result<String> {
    if json_mode || !io::stdin().is_terminal() {
        return Err(project_required());
    }
    if !tasks.projects.is_empty() {
        eprintln!(
            "Projects: {}",
            tasks
                .projects
                .keys()
                .cloned()
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    eprint!("Project (existing or new): ");
    io::stderr().flush()?;
    let mut line = String::new();
    io::stdin().read_line(&mut line)?;
    Ok(validate(&line, 120, false)?.to_owned())
}

fn project_required() -> Error {
    Error::usage("outside a repository, use --project NAME")
}

fn optional(value: Option<String>, max: usize, multiline: bool) -> Result<Option<String>> {
    value
        .map(|value| validate(&value, max, multiline).map(str::to_owned))
        .transpose()
}

fn validate(value: &str, max: usize, multiline: bool) -> Result<&str> {
    let value = value.trim();
    if value.is_empty()
        || value.len() > max
        || value
            .chars()
            .any(|c| c.is_control() && !(multiline && matches!(c, '\n' | '\t')))
    {
        return Err(Error::usage(
            "provide nonblank text within the command's length and line limits",
        ));
    }
    Ok(value)
}
