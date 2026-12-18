use crate::error::Result;
use serde_json::Value;
use std::io::{self, Write};

pub fn print(value: &Value, json: bool) -> Result<()> {
    let mut out = io::stdout().lock();
    if json {
        writeln!(out, "{value}")?;
    } else if let Some(tasks) = value["items"].as_array() {
        let mut project = None;
        for task in tasks {
            if project != task["project"].as_str() {
                project = task["project"].as_str();
                writeln!(out, "{}", project.unwrap_or_default())?;
            }
            writeln!(
                out,
                "  {}  {}  {}",
                task["id"],
                text(task, "status"),
                text(task, "title")
            )?;
        }
        if value["omitted"].as_u64().unwrap_or(0) > 0 {
            writeln!(
                out,
                "{} more tasks; use wl list --all to see all",
                value["omitted"]
            )?;
        }
    } else if let Some(projects) = value["projects"].as_array() {
        for project in projects {
            writeln!(out, "{}", project.as_str().unwrap_or_default())?;
        }
    } else if value.get("id").is_some() {
        writeln!(
            out,
            "{}  {}  {}  {}",
            value["id"],
            text(value, "status"),
            text(value, "project"),
            text(value, "title")
        )?;
        if let Some(description) = value["description"].as_str() {
            writeln!(out, "{description}")?;
        }
        if let Some(details) = value["details"].as_str() {
            writeln!(out, "\n{details}")?;
        }
        if let Some(history) = value["history"].as_array() {
            for item in history {
                writeln!(out, "{}  {}", text(item, "at"), text(item, "summary"))?;
            }
        }
    } else {
        writeln!(out, "Linked {}", text(value, "project"))?;
    }
    Ok(())
}

fn text<'a>(value: &'a Value, key: &str) -> &'a str {
    value[key].as_str().unwrap_or_default()
}
