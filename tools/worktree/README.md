# Worktree — small, persistent task worktrees

Agents use `worktree`; the installed shell shortcut is `wt`.
The replacement installer also provides the `worktree` alias for that same Rust executable.
Compatibility identifiers such as `wt.*`, `WT_ROOT`, and ownership records remain unchanged.

Use a task worktree by default. Create it from a commit without changing source files or requiring a clean source checkout. Keep it until integrated cleanup or explicit abandonment.
There is no pool, background cleanup, automatic expiry, or dependency installation.
Orchard is not required and existing Orchard worktrees are left alone.

## Rust migration

The user approved a Rust rewrite, recorded in [ADR 0002](docs/adr/0002-reimplement-the-cli-in-rust.md).
The Rust implementation is built in this checkout; installing or switching the ai-config source is a separate explicit operation.
The previous Python implementation remains as a compatibility reference.
It does not preserve private docs; do not use it for ordinary task cleanup.
Shared regression tests track deliberate behavior changes, including removal of the legacy PID-based session-lock exception.
Rust 1.99.0 is pinned through mise.
The Rust checks cover existing command behavior, saved ownership-record compatibility, and cleanup safety.

## Install

Requires Git and macOS or Linux at runtime, plus the mise-managed Rust toolchain to build.
Python 3.11.4 is the reference interpreter for the retained exact-output compatibility tests.
Newer Python releases change argument parsing and diagnostics; they are not interchangeable test references.
The installed Rust command has no Python dependency.
See [verification notes](docs/testing.md) for the Linux filename evidence and test prerequisites.
GitHub cleanup also requires an authenticated `gh` CLI.
Use your mise-managed tools directly.

```sh
cd /path/to/ai-config
make build
make test
```

The component Makefile never installs or removes links.
Only the package-root `./install.sh`, run with separate live-home approval, owns installation into `~/.local/bin/wt` and refuses unrelated paths.
It builds that checkout and records ownership itself; the standalone Python installer is retired.
Keep the selected source checkout available; do not remove existing launchers outside the package ownership operation.
Cargo resolves pinned build dependencies from `Cargo.lock`; the installed executable needs no Python or Node runtime.
No shell startup changes or background services are installed.

## Use

From a project with an initial commit, in Bash:

```bash
source <(wt shell-init bash)
wt new invoice-search
wt enter invoice-search
wt list
wt leave
wt clean invoice-search --check
wt clean invoice-search
```

`new` first prints existing worktrees to standard error as a cleanup reminder.
It creates `~/.worktrees/<project>/<task>` on `<initials>/<task>` and prints the path to standard output.
Initials come from Git's user name unless `wt.initials` is set.
It never switches or changes files in the main checkout.
Repository-local `wt.link` entries can opt individual untracked files into [local file links](#local-file-links).
The executable cannot change its parent shell's directory.
Open the printed path in your front end, or use the Bash functions above to change directory in your shell.

`enter` prints an existing managed task's path. It does not change files or need a saved session. A paused rebase is navigable when Git identifies the original task branch. See [navigation and handoff](../../docs/worktree-transitions.md).
An explicitly Git-locked task is not entered by this standalone command; inspect its lock reason before changing that protection.

`leave` prints this repository's primary checkout path, including when called from a task subdirectory.
It never removes a worktree or branch, changes files, or requires unfinished work to be committed.
It needs no write access to the Git administrative directory and does not acquire the WT operation lock.
For a submodule, it returns that submodule's main checkout, not its parent repository or Git administrative directory.

`list` shows this project's registered Git worktrees, including unmanaged ones.
For a submodule, the main checkout is its working directory, not the administrative directory under the parent repository's `.git/modules`.
Listing and return-before-cleanup use that working directory without changing the parent repository.
A missing main checkout stops the operation; a linked task cannot replace it.
It does not contact GitHub.
The default limit is 50; use `--all` for every worktree in the current project.

`wt list --global` works from any directory and groups all registered linked worktrees under `~/.worktrees` (or `WT_ROOT`) by their main checkout.
WT discovers projects through existing `.repository` ownership markers, then asks Git for the current registrations.
It includes unmanaged worktrees for those projects if their registered paths are under that root.
It does not search other directories for projects, need `--all`, or check worktree status.
Projects without matching paths are omitted.

Use `wt list --global --json` for a protocol-version-1 object with `command: "list"`, `scope: "global"`, and a `projects` array.
Each project contains `name`, `root` (its main checkout), and `worktrees` with `path` and `branch` for each entry.
An empty branch means a detached HEAD.
An empty inventory succeeds with `projects: []`.
If WT cannot read a project, it reports the problem on stderr and exits 1. Any list it prints in that case is partial.
The existing `wt list --json` format is unchanged.

`clean TASK` verifies and removes one task.
`clean` checks all managed tasks, removes eligible ones, and reports why others remain.
`--check` never copies or removes anything.
If invoked inside the worktree being removed, cleanup requests a return to the main checkout instead of deleting the current directory.
Leave the checkout before cleanup, and use handoff and pickup if another session needs context.
After removing the worktree, WT deletes the local task branch when its exact tip is integrated into the recorded local integration branch.
For squash and rebase merges, an exact-head merged PR plus synchronized, matching-tree proof also permits branch deletion.
GitHub-mode cleanup without that local proof still removes only the worktree and retains the branch.
No remote branch is deleted, and branch deletion is never forced.
Successful removal adds `branchRemoved` to JSON output; retained branches include `branchReason`.
When private docs exist, checks include `docsToPreserve` and successful removal includes `docsPreserved`, both file counts.
Human output distinguishes planned preservation from verified copies in the primary checkout.
If branch deletion fails after worktree removal, `cleanupIncomplete` is true and the command exits nonzero, preserving the branch and reporting the partial result.

`abandon TASK` removes the exact worktree and its local branch even if it was never integrated. It discards files inside the checkout, including uncommitted work, and never touches remote branches. Leave the target first. The command respects explicit Git locks. It deletes only the verified task branch tip and reports incomplete removal if the ref moves.

All lifecycle commands support `--json` for protocol-version-1 output.
Diagnostics stay on standard error.
Exit codes are 0 for success, 1 for an operational failure or incomplete single/batch cleanup, 2 for invalid arguments, and 130 for interruption.
A successful empty batch explicitly reports zero managed tasks.

## Bash directory switching

Enable directory switching for the current Bash shell:

```bash
source <(wt shell-init bash)
wt enter invoice-search
# The same shell now runs in the selected worktree.
wt leave
# Back in this repository's primary checkout. The task remains available.
```

This defines shell functions for both `wt` and `worktree`.
Successful plain `enter TASK` and `leave` change directory, using Bash's built-in `cd` with the returned path as literal data.
They print no path on success.
`leave` returns to the primary checkout, not the task directory's filesystem parent, and is a no-op when already there.
`--json`, help, errors, and every other subcommand pass through to the executable without changing directory.
In particular, `new` still creates a worktree without entering it, and cleanup behavior is unchanged.
Git locks and normal entry validation remain effective.

Use `command wt enter TASK` or `command worktree enter TASK` to bypass the function and print the path.
Use `command wt leave` to print the primary path without changing directory.
Use the sourced functions for exact-path navigation.
Do not put printed paths in command substitution for navigation: Bash removes trailing newlines from the path.
Scripts can invoke the executable directly. Shell functions cannot move a running harness session.

The setup command works outside a Git repository and changes no files or settings.
It is separate from completion setup and supports Bash only.

Package installation also owns `~/.local/share/ai-config/bash/wt.bash`, a link to the same function source.
Independently managed Bash configuration can load this installed fragment without invoking WT during startup:

```bash
if [[ -x "$HOME/.local/bin/wt" &&
      -r "$HOME/.local/share/ai-config/bash/wt.bash" ]]; then
  source "$HOME/.local/share/ai-config/bash/wt.bash"
fi
```

With that loader in place, installation makes the functions available in new shells, and missing files are silently ignored.
Existing shells still need to source the fragment or run the manual setup command.
The installer owns only its fragment link, preserving unrelated files and recorded ownership through upgrades and rollback.
It never edits shell startup files or adds a loader to another repository.

## Bash completion

Package installation places owned links at `~/.local/share/bash-completion/completions/wt` and `worktree`.
An existing `bash-completion` loader discovers either command's entry on demand in future Bash sessions.
The installer preserves personal completion files, refuses unrecorded collisions, and does not edit Bash startup files or install the optional `bash-completion` package.

For an already-open shell, or without a `bash-completion` loader, the Rust CLI prints manual setup for both names:

```bash
source <(wt completions bash)
```

Run this in Bash after building and selecting the updated executable.
Without `bash-completion`, add the same line to your Bash startup file if you want future shells to enable it.
The setup command itself does not install anything.
Manual setup requires no bash-completion package, Python, jq, or additional runtime service.
Other shells are not currently supported.

Completion offers public subcommands and managed task names, not flags.
For `wt enter fe<TAB>` and `wt clean fe<TAB>`, it reads the current project's managed task names and matches the literal prefix.
Names still complete after typed flags such as `--json` or `--check`, and after `--`.
Flags remain valid command arguments but are never suggested.
Unmanaged worktrees are not suggested, and the normal `wt list` 50-entry display limit does not hide matching managed tasks.
Suggestions do not bypass entry or cleanup safety checks.
`new` task names stay free text; starting-revision completion for `new --base` is not included.

Task completion reads current Git inventory and ownership records without fetching, creating worktrees, taking the WT operation lock, or changing repository state.
It works from a main checkout or a linked task, with no persistent completion cache.
Outside a usable repository, task-name completion returns no suggestions or diagnostics.
Subcommand completion remains available without a repository.
The printed Bash function uses the internal `__complete` callback; it is not an agent workflow or another installed executable.
Callback arguments are bounded to 256 values and 32 KiB in total, with invalid contexts silently returning no candidates.

## Starting branch

The remote's symbolic default branch identifies the integration branch.
If that is missing, run `git remote set-head origin -a` yourself or configure `wt.base`.
Local-only repositories use `main` or `master` when unambiguous.

Creation fetches the configured integration branch before choosing its exact starting commit.
A local branch ahead of the remote is preserved; divergent branches require an explicit choice.
Fetch failure stops creation.
Use `--local` only when you deliberately want local history without a fetch.
Use `--base REF` for dependent work; this changes the starting commit, not the cleanup destination.
WT does not reset branches, move existing changes, initialize submodules, or install dependencies.

## Project settings

These optional Git settings keep normal commands short:

```sh
git config wt.base main
git config wt.remote origin
git config wt.initials hh
git config wt.project unique-project-name
git config wt.delivery local
# For projects completed through GitHub pull requests instead:
git config wt.delivery github
```

The default delivery mode is `local`, except for A5 repositories classified by effective global or system `ai.projectFamily=a5`, which use `github`.
Repository-local classification cannot grant A5 status.
An explicit `wt.delivery` setting selects the workflow without any dependency on Orchard settings.
For project-name collisions, set a unique `wt.project`; WT never adopts another repository's directory.
Set `WT_ROOT` only when you intentionally want a different worktree root, such as in tests.
Do not change naming or root settings while managed tasks remain without first moving or cleaning those tasks deliberately.

## Local file links

Opt individual untracked files into new worktrees through this repository's local Git configuration:

```sh
git config --local --add wt.link terraform/aws/application/terraform.tfvars
git config --local --add wt.link path/to/another-local-file
git config --local --get-all wt.link
wt new invoice-search
```

Each value is one literal path relative to the primary checkout, including when `wt new` runs from another linked checkout.
Repeat `--add` for multiple files.
Repeated identical entries create only one link.
There is no shell, glob, environment-variable, or home-directory expansion.
Only values stored directly in the repository-local config are used, not global, system, included, or per-worktree config values.
WT never changes tracked project files, ignore rules, or Git configuration to enable links.

Sources must already exist as regular, untracked files in the primary checkout.
Directories, source symlinks, symlinked parents, absolute paths, parent traversal, and `.git` or `.terraform` components are refused.
A link cannot replace tracked content in the starting revision, including a parent file, symlink, or submodule.
Checks also reject filesystem aliases of tracked paths, such as different casing on a case-insensitive checkout, regardless of `core.ignoreCase`.
Keep local files excluded through existing ignore rules or the repository-local `.git/info/exclude` when they should not appear in status.
The same shared exclusion file applies to linked worktrees.
Non-ignored links remain untracked and trigger the normal dirty-worktree protections.
Links under `docs/` remain subject to the existing manual-preservation requirement for symlinks.

**These are shared files, not isolated copies.**
An edit through any link changes the primary file and is visible to every worktree that links it.
WT reads file metadata, not file contents, to create the links.
It creates missing destination parent directories, but never overwrites an existing file or follows a destination-parent symlink.
Invalid settings and tracked collisions stop creation before a worktree or branch is made.
If a later checkout hook or filesystem change causes link setup to fail, the managed worktree and branch remain for inspection.
No successful path or JSON receipt is printed for that failure, and WT does not force a rollback.

Only `new` adds links.
Changing `wt.link` does not retrofit existing tasks, and `enter` does not repair incomplete links.
To stop linking files into future tasks:

```sh
git config --local --unset-all wt.link
```

### Terraform stays on demand

WT never runs `terraform init`, `make init`, or a `wt.setup` command.
Most tasks do not need Terraform.
Run the project's documented initialization command manually, from its Terraform directory, only when needed.
Each worktree keeps its own `.terraform` directory because it records backend and selected-workspace information, including dev/prod selection.
Never link that directory between worktrees.

To avoid repeated provider downloads, configure a personal provider cache in `~/.terraformrc`, outside the repository:

```hcl
plugin_cache_dir = "/absolute/path/to/terraform-plugin-cache"
```

Create that cache directory yourself before initialization.
The cache shares provider packages, not `.terraform` workspace or backend state.
It does not eliminate backend/module initialization or the need to select the correct workspace.
Serialize initialization runs that use the same provider cache unless your Terraform version explicitly supports concurrent cache writes.
WT does not create the cache, edit `~/.terraformrc`, initialize Terraform, or install providers.

## Cleanup safety

Local mode normally requires the task's exact HEAD to be an ancestor of the local integration branch.
If ancestry does not hold, local mode can instead use the synchronized merged-PR proof below.
GitHub mode requires a merged pull request whose head commit, source repository, branch, destination repository, and integration branch match the task.
This supports squash and rebase merges without treating a merely closed PR as integrated.
New commits after a PR merge prevent cleanup.
Fork-based PRs are not currently supported; they fail closed.
The GitHub query is read-only and bounded to 100 matching closed PRs; no match retains the task.

For full cleanup after a squash or rebase merge, all of these conditions must hold:

- The exact task tip has a matching merged GitHub PR as described above.
- The recorded local integration branch and its remote-tracking branch have the same commit.
- A bounded, read-only `git ls-remote` query confirms that the remote still advertises that exact commit.
- The task tip and integration commit have identical Git trees, including file modes and submodule references.

WT does not fetch or advance the integration branch during cleanup.
Fetch and fast-forward it explicitly before retrying a synchronization refusal.
This proof uses the task's recorded remote and integration branch, not an unrelated branch upstream.
WT rechecks synchronized evidence and the task identity before worktree removal, then rechecks proof before compare-and-delete branch removal.
A failed post-removal recheck retains the branch and reports partial cleanup.
GitHub-mode cleanup without synchronized proof retains its existing worktree-only behavior.
Local mode without either ancestry or synchronized merged-PR proof retains both the worktree and branch.

Modified tracked files, non-ignored untracked files, in-progress Git operations, changed task branches, and locks prevent integrated cleanup.
Non-ignored untracked docs also block cleanup. Leaving the checkout does not require cleaning it.
Before otherwise-safe removal, WT copies ignored regular `docs/` files into the primary checkout at the same relative paths.
It skips tracked docs, never overwrites existing files, and verifies copies byte-for-byte.
An identical existing file is left unchanged; a different file stops cleanup before copying.
Symlinks, special files, and nested Git metadata under `docs/` require manual preservation.
Copy or verification failure retains the task; copies already made can remain in primary and are never staged.
WT rechecks integration and working state after copying, then uses ordinary `git worktree remove` without `--force`.
It does not unlink individual source docs, quarantine the task, or audit unrelated ignored directories.
Other ignored files remain disposable; their contents are not inspected for preservation.
Use ordinary local checkout directories, not bind-mounted aliases of the task's files.
Nested submodules or concurrent external Git changes may cause removal to fail; inspect the retained worktree rather than forcing it.

WT takes the operation lock for `new`, `clean`, and `abandon`.
The read-only commands `enter`, `leave`, and `list` do not acquire it.
Git lists the worktrees. A small record in each Git administrative directory identifies WT ownership and the selected integration policy.
Stop other work in the selected checkout before cleanup or abandonment. WT cannot detect every external editor or shell.
An explicit Git lock is separate from the operation lock. Inspect its reason before unlocking the worktree.
WT refuses cleanup or abandonment when the task branch points to another ref instead of directly to a commit.
Before removing the checkout, WT locks the task ref through Git and checks its exact tip.
An unavailable ref lock leaves the checkout in place.
Branch deletion checks the verified tip again and never follows a symbolic ref to another branch.

## Open a task in another session

Open the path from `wt new TASK`, `wt enter TASK`, or `wt leave` in your front end.
If you have enabled the Bash functions, use `command wt enter TASK` or `command wt leave` to print the path instead of changing directories.
WT does not bind or move conversations. Use [navigation and handoff](../../docs/worktree-transitions.md) when the new session needs context.
Leave the task checkout before cleanup or abandonment.

## Limits and recovery

Worktrees require an initial project commit.
WT never creates that commit on your behalf.
A failure after Git creates a worktree leaves it available for inspection instead of trying destructive rollback.
If its ownership record could not be saved, the worktree remains visible as unmanaged.
Use `git worktree list` to inspect it; resolve it manually before retrying the same task name.
Deleting repositories, migrating tasks, delivery orchestration, and prepared dependency pools are outside this tool's scope.
