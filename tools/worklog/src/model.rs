use crate::error::{Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};

#[derive(Default, Serialize, Deserialize)]
pub struct Tasks {
    pub projects: BTreeMap<String, Option<PathBuf>>,
    pub tasks: Vec<Task>,
}

#[derive(Serialize, Deserialize)]
pub struct Task {
    pub id: usize,
    pub project: String,
    pub title: String,
    pub description: Option<String>,
    pub details: Option<String>,
    pub status: Status,
    pub history: Vec<Milestone>,
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Open,
    Active,
    Done,
    Abandoned,
}

#[derive(Serialize, Deserialize)]
pub struct Milestone {
    at: String,
    kind: String,
    summary: String,
}

impl Tasks {
    pub fn name_for(&self, repo: &Path) -> Option<&str> {
        self.projects
            .iter()
            .find(|(_, binding)| binding.as_deref() == Some(repo))
            .map(|(name, _)| name.as_str())
    }

    pub fn link(&mut self, name: &str, repo: &Path) -> Result<()> {
        if self.name_for(repo).is_some_and(|existing| existing != name) {
            return Err(Error::usage(
                "this repository already belongs to another project",
            ));
        }
        let binding = self.projects.entry(name.into()).or_default();
        if binding.as_deref().is_some_and(|existing| existing != repo) {
            return Err(Error::usage(
                "project name is linked to another repository; use wl link with a distinct name",
            ));
        }
        *binding = Some(repo.to_owned());
        Ok(())
    }

    pub fn get(&self, id: usize) -> Result<&Task> {
        self.tasks
            .iter()
            .find(|task| task.id == id)
            .ok_or_else(|| Error::usage("unknown task ID; see wl list"))
    }

    pub fn get_mut(&mut self, id: usize) -> Result<&mut Task> {
        self.tasks
            .iter_mut()
            .find(|task| task.id == id)
            .ok_or_else(|| Error::usage("unknown task ID; see wl list"))
    }

    pub fn add(
        &mut self,
        project: String,
        title: String,
        description: Option<String>,
        details: Option<String>,
    ) -> &Task {
        self.projects.entry(project.clone()).or_default();
        let id = self.tasks.len() + 1;
        self.tasks.push(Task {
            id,
            project,
            title,
            description,
            details,
            status: Status::Open,
            history: Vec::new(),
        });
        &self.tasks[id - 1]
    }
}

impl Task {
    pub fn open(&self) -> bool {
        matches!(self.status, Status::Open | Status::Active)
    }

    pub fn view(&self, details: bool, history: bool) -> Value {
        let mut row = json!({"id": self.id, "project": self.project, "title": self.title,
            "description": self.description, "status": self.status});
        if details {
            row["details"] = json!(self.details);
        }
        if history {
            row["history"] = json!(self.history);
        }
        row
    }

    pub fn update(&mut self, status: Status, kind: &'static str, summary: &str) -> Result<()> {
        if !self.open() {
            return Err(Error::usage("the task is already closed"));
        }
        let at = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|_| Error::corrupt())?;
        self.status = status;
        self.history.push(Milestone {
            at,
            kind: kind.into(),
            summary: summary.into(),
        });
        Ok(())
    }
}
