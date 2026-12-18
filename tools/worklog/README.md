# Worklog

Worklog is a global local task list grouped by project, with optional working details and milestone history for each task.
Projects can exist before a repository. Adding from a linked repo needs no project flag.

Use `wl add 'Short objective'`, bare `wl`, `wl list --project NAME`, and `wl finish ID`. Use `wl show ID --details --history` when you want the full record.
See the [CLI contract](docs/cli.md) for agent output and project linking.

Build and test the Rust executable with `make build` and `make test` from this directory. Installation is owned by the package-root `./install.sh`, not this Makefile.
The new executable starts with a fresh task file and does not import or modify retired event records.
