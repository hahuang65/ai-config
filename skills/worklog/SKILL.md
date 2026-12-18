---
name: worklog
description: Capture and find tasks across projects, and record milestones and working details for a tracked task.
---

# Worklog

Use only the package-owned `../../tools/worklog/target/release/wl`, resolved from this skill's absolute source path.
Worklog is a global task list grouped by project. Worktrees of a linked repository share its project; a named project can exist before it has a repository.

- `wl add 'Short objective'` uses the current repository. Outside a repository use `--project NAME`. Use `--description` only if the title needs a short explanation, and `--details` for agent working notes, acceptance criteria, or a checklist.
- An empty invocation runs `wl --json` and shows open tasks grouped by project, with only ID, status, and objective. Use repeatable `wl list --project NAME` to filter. Never start a listed task automatically.
- Use `wl show ID --details --history --json` to understand a task before working on it. Do not show private working details or milestone history in ordinary listings or replies unless requested.
- Capture clear later-work reminders. When the user picks up a tracked task, use `wl start ID` and record meaningful milestones with `wl progress ID 'Summary'`. Update working details with `wl details ID 'Text'` when needed. Use `wl finish ID` or `wl abandon ID` only for established outcomes.

Do not create history entries for ordinary untracked work. Do not log every tool call, repeated check, or raw transcript. Keep secrets and customer data out of task records.
A logging failure does not block otherwise authorized work. Report it and return to the next authorized step under the [continuation policy](../../baseline.md#keep-work-moving).
Do not open, import, or migrate the retired Worklog history.
