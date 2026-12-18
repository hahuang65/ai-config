use clap::{Parser, Subcommand};

pub const MAX_TEXT_BYTES: usize = 2048;

#[derive(Parser)]
#[command(
    version,
    about = "Global tasks and per-task history",
    after_help = "Examples:\n  wl add 'Fix duplicate reminders'\n  wl add 'Plan the garden' --project garden\n  wl list --project garden --project lab\n  wl show 1 --details --history\n  wl finish 1"
)]
pub struct Cli {
    /// Emit JSON instead of human-readable output
    #[arg(long, global = true)]
    pub json: bool,
    #[command(subcommand)]
    pub command: Option<Command>,
}

#[derive(Subcommand)]
pub enum Command {
    /// Add a task, using the current repository if no project is given
    Add {
        title: String,
        #[arg(long)]
        project: Option<String>,
        #[arg(long)]
        description: Option<String>,
        #[arg(long, allow_hyphen_values = true)]
        details: Option<String>,
    },
    /// List open tasks across projects, or filter with repeatable --project
    List {
        #[arg(long)]
        project: Vec<String>,
        /// Include closed tasks and omit the default row limit
        #[arg(long)]
        all: bool,
    },
    /// Show one task by its global ID
    Show {
        id: usize,
        #[arg(long)]
        details: bool,
        #[arg(long)]
        history: bool,
    },
    /// Set or replace task details, such as an implementation checklist
    Details {
        id: usize,
        #[arg(allow_hyphen_values = true)]
        text: String,
    },
    /// Mark a task active
    Start { id: usize },
    /// Record a meaningful milestone
    Progress { id: usize, summary: String },
    /// Complete a task
    Finish { id: usize, summary: Option<String> },
    /// Close a task without completing it
    Abandon { id: usize, summary: Option<String> },
    /// List project names
    Projects,
    /// Link the current repository to a named project
    Link { project: String },
}
