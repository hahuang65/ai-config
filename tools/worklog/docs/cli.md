# Worklog CLI

Install `wl` through the package-root `./install.sh`. `wl` shows open tasks grouped by project. The short view has an ID, status, and title, with an optional description available through `show`.
All task IDs are global. Run task commands from any directory.

```sh
wl add 'Fix duplicate reminders'
wl add 'Plan the garden layout' --project garden
wl list --project garden --project ai
wl show 1
wl show 1 --details --history
wl start 1
wl details 1 '- [ ] Check planting dates'
wl progress 1 'Confirmed the planting dates'
wl finish 1
```

`add` uses the current repository, including linked worktrees. A matching unlinked named project is associated automatically. If the name belongs to a different repository, use `wl link NEW_NAME` from the current repo. An explicit `--project NAME` selects or creates a named project without changing repository links. Outside a repo, an interactive terminal prompts for a project when the flag is omitted. JSON and other noninteractive invocations require the flag there.

`list` defaults to open tasks across all projects and shows up to 100, with an omitted count. `--all` shows all matching tasks, including completed and abandoned ones. `--project` can be repeated. `show` includes agent details or milestones only when `--details` or `--history` is supplied. `details` replaces working notes; `progress` appends a dated milestone. `finish` and `abandon` close a task and accept an optional milestone summary.

Use `--json` for agents. Lists emit `items`, `total`, and `omitted`. Task commands emit a task summary. Only explicit `show` flags return details and history. Errors appear on stderr and return nonzero. Pass the objective or milestone directly as a literal text argument.

`wl` uses `$HOME/.worklog/tasks.json`, or `tasks.json` below an absolute `WL_ROOT`. It starts empty and never opens or converts the old event store. Writes serialize and replace the task file atomically. No service, account, or migration is required.
