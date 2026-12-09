# Shared Claude and Pi configuration

This checkout is the currently installed, unified configuration source for ordinary Claude Code and Pi.
Keep its source and built release tools available while installed links point here.
The evaluation checkout is retained as the former source, not the live bootstrap.

## Installed package

`manifest.json` declares the installation-owned resources.
Shared resources live directly in `skills/`, `agents/`, `commands/`, `rules/`, and `guard/`, with `baseline.md` at the root.
Harness-specific source lives in `harnesses/claude/` and `harnesses/pi/`; the standalone Rust tools live in `tools/`.
The restricted reviewer also uses root `reviewer.md` and `harnesses/pi/review-scope.ts` as checked support files, not ordinary installed resources.
See the [tool inventory](docs/tool-inventory.md) for executable entry points, aliases, installer responsibilities, installed-state limits, and the selected pruning work.
Its [harness inventory](docs/harness-tool-inventory.md) distinguishes model tools from skills, hooks, language servers, and independently configured integrations.
The broader [harness contracts catalogue](docs/harness-contracts.md) covers all owned resources, settings, adapters, workflows, safety contracts, legitimate differences, and verification limits.
Use the [new-harness checklist](docs/new-harness-checklist.md) for concrete implementation and conformance requirements.

The installed package provides:

- Shared baseline instructions and guarded tool-call adapters for both harnesses, using tree-sitter-bash for command syntax and documented [dangerous-command boundaries and limits](docs/command-guards.md).
  Always-loaded guidance requires factual grounding, explicit uncertainty, and user resolution of missing intent or consequential trade-offs without unnecessary implementation checkpoints.
  It also requires native write/edit tools for agent-authored file content, while allowing test/build command output to be redirected to logs.
- Shared [STE-inspired writing guidance](rules/writing.md) for replies, documents, comments, and commit messages.
  These practical defaults preserve technical meaning without a plugin, automatic enforcement, or a claim of ASD-STE100 compliance.
- The familiar two-line Claude and Pi status displays and Catppuccin themes, without agentmemory.
  The existing Pi integration also publishes its verified logical directory through public Core terminal labels, without commands in footer rendering.
  It does nothing outside a Core terminal; see [Pi location reporting](docs/pi-location-report.md) for lifecycle, privacy, and rollout limits.
- Claude's feature-disable settings and a [shared language-server catalogue](docs/language-servers.md) for Python, Ruby, Lua, Go, Shell, Terraform, TypeScript/JavaScript, and Rust.
  Claude consumes a generated language-server-only plugin; Pi provides an on-demand `lsp` tool for navigation and diagnostics.
  Server tools are declared in `mise.toml` and provisioned explicitly, never by the harness adapters.
- An owned Pi `ask_user_question` tool for one choice or free-text clarification, using native TUI/RPC dialogs and explicit cancellation/unavailability.
  Terminal dialogs report waiting status to the independent Herdr observer; completion remains tied to Pi settlement.
  Shared skills use it only when useful and fall back to ordinary chat; see [clarification contracts and limits](docs/clarification.md).
- A small Pi `todo` tool and `/todos` command for a branch-aware session checklist, with a compact editor panel and RPC/headless fallbacks.
  Ongoing work appears first, completed steps fold underneath, and a finished checklist hides until a new task replaces it.
  It tracks the current task, not Worklog reminders or action authority; see [session checklist contracts](docs/session-checklist.md).
- Pi `/worklog REQUEST` uses the existing Jev connection to distinguish background reminders from other Worklog operations.
  Clear reminders capture during an active run without steering, aborting, queueing a prompt, or another conversation-model/completion event.
  Other requests and uncertain classifications go to the `worklog` skill after current work.
  Claude's shared `worklog` skill exposes `/worklog` directly, without a second command wrapper.
  Empty `/worklog`, the empty shared `worklog` skill, and bare `wl` list incomplete work across projects; see [Worklog capture contracts](docs/worklog-capture.md).
- Optional [Jev review assistance and scope objections](docs/jev-assistance.md), off by default.
  `review-change --jev` shares bounded eligible evidence for reading priorities, focused checklists, and visible finding assessments.
  `AI_JEV_SCOPE=1` adds native scope objections in both harnesses.
  Pi includes successful owned clarification dialogs as branch-local context, never action authorization.
  Neither feature filters required review coverage, discards findings, overrides deterministic denials, or grants approval.
- Explicit `/deliver` and `/rebase` commands in both harnesses; `/resolve-conflicts` is the shared skill for a rebase already in progress.
- An explicit allowance for Claude's native `AskUserQuestion` to clarify requirements and preferences, without changing artifact review or action-authorization boundaries.
  An approved installation removes its formerly owned denial; independently configured personal, project, or managed deny rules remain effective.
- Curated shared skills under `skills/`; the optional `review-change` skill selects the current harness's independently restricted reviewer.
  Shared [handoff and pickup metadata](skills/handoff/references/format.md) distinguishes discovery from intended implementation projects, so target-repository pickup does not ask again about a known discovery-project difference.
- Shared specialist roles: API designer, change reviewer, database reviewer, fact checker, and frontend architect.
  The source adds a guarded Pi `subagent` adapter for the four ordinary read-only roles, backed by pinned pi-subagents 0.83.0 and the installed host SDK.
  It preserves role bodies, inherited instructions/skills, mandatory guards, and the dedicated restricted review path; see [native specialist contracts](docs/native-specialists.md).
- Public `wt`/`worktree`, `wl`/`worklog`, and `review-change` symlinks, plus source-local `review-artifact` and `consult` helpers resolved by their consumers without PATH aliases.
  Worklog's [`finish` alias and file input](tools/worklog/docs/cli.md#claude-code-worktree-compatibility) avoid native Claude worktree-classifier false positives without disabling isolation.
  Opt-in [Bash directory switching](tools/worktree/README.md#bash-directory-switching), enabled with `source <(wt shell-init bash)`, makes plain `wt enter TASK` and `worktree enter TASK` change the calling shell's directory.
  Plain `wt leave` and `worktree leave` return that shell to the repository's primary checkout without removing the task.
  JSON, help, failures, and other subcommands retain executable behavior; this does not move a running harness session or edit startup files.
  Installation owns `~/.local/share/ai-config/bash/wt.bash` so separately managed Bash startup configuration can load the same functions directly when present.
  Repository-local [`wt.link` settings](tools/worktree/README.md#local-file-links) can share selected untracked files with new tasks without editing shared project files or running setup commands.
  Terraform initialization stays manual, with separate `.terraform` state for each worktree.
  Installation includes [Bash completion entries](tools/worktree/README.md#bash-completion) for both WT names, with read-only managed task-name completion for `enter` and `clean`.
  An existing `bash-completion` loader discovers them automatically; WT also prints manual setup without that package.
- `review-change [SUBJECT]` for a PR URL, branch/worktree, GitHub branch URL, Git range, or the current branch plus outstanding changes; human reviews open directly in `review-artifact` without a manual intent field.
  Human CLI runs keep timestamped start/end logs, per-step elapsed times, and verified evidence-read activity, with a live overall stage bar and total time in terminals.
  Redirected logs remain plain, and `--json` stays silent except for its receipt and diagnostics.
- Bundled Pele 1.8.0 for diagram and chart authoring through source-local `review-artifact render-diagram FILE`.
  It generates SVG using the configured Node without a global renderer or runtime downloads; browser reviews still disable document scripts.
  See [diagram authoring](tools/artifact-review/diagrams.md).
- Local change-review annotations and per-finding Accept/Reject controls: Accept authorizes that finding's repair only; commits and publication remain separate.
- PR reports include a clickable PR link and prefilled editable Markdown comments with bold section headings, never repair decisions; one Publish button below the document confirms the selected text, destinations, account and PR.
  The sidebar stays for agent feedback, and uncertain outcomes reconcile the same persisted attempt.
- Readable artifact pages show prominent submitted/completed status banners and browser-tab labels, with distinct warnings for changed reports and uncertain publication.
  Sending feedback does not close the review or imply approval.
- Agent review feedback attaches to the originating saved conversation and returns replies to the browser without a foreground wait.
  Pi queues native follow-ups while busy and uses `/review-feedback` to resume after interruption.
  Claude uses native wake-up hooks with automatic 55-minute idle renewal, which can add maintenance turns and token usage.
  Native processing does not grant publication or commit authority.
- Standalone CLI reviews use on-demand restricted responders for browser discussion, without an idle model or source repairs.
  Retained engine options and frozen evidence stay bound to the report, and initial generation still completes before the command exits.
- Event-driven foreground artifact-review waits remain available for compatibility, plus revision-only refreshes that preserve current HTML/image hashing and approval safety.

Both status displays place the directory, Git branch, and available session name on the first row, with token/cache usage, cost, and context on the second.
Claude right-aligns model/thinking on the first row; Pi keeps it on the second.
Claude emits exactly two occupied rows without a trailing newline; its built-in permission-mode, effort, and update badges are separate host-owned footer rows, not positioned by this script.
Claude uses the current [status-line input](https://code.claude.com/docs/en/statusline): `session_name`, `effort.level`, and `thinking.enabled`, retaining the older `thinking_level` fallback.
Disabled thinking displays `thinking off`; enabled thinking without an effort value displays `thinking on`; missing thinking data stays omitted.
The displays use each harness's supplied usage data, not identical accounting: Claude falls back to the latest request's cache counts when cumulative counts are absent, while Pi sums its conversation branch.
Claude fits the display to `COLUMNS` (up to 4096) with the existing four-column host margin; it does not read transcripts or restore agentmemory.

TypeSafe and Herdr remain independently configured.
Worklog data stays in its existing private store; no old Work log history is queried or imported.
Ordinary user and project resources remain discoverable, while restricted reviewers use isolated snapshots.
Failed change reviews retain [bounded, credential-safe diagnostics](docs/review-change-cli.md#reviewer-failures), not raw provider output or a publishable report.
The installer changes only recorded owned links and narrow guardrail settings; it preserves unrelated resources, login, models, sessions, and project trust.
Explicit installation provisions the active mise tool configuration before building; it never touches services or deletes private state.

The [ordinary-work continuation policy](baseline.md#keep-work-moving) keeps authorized tasks moving after progress updates, worklog checkpoints, and completed workflow steps.
Completion, explicit user pauses, required decisions/approvals/manual actions, or forced interruptions are stopping points; a checkpoint does not renew or widen authorization.
This is shared instruction guidance, not a background restart mechanism or a guarantee of model compliance.

Before a repository edit, use a verified task worktree; `skills/worktree/SKILL.md` describes safe creation, entry, and cleanup with `wt` or `worktree`.
A direct-checkout exception requires the user's up-front choice to edit one self-contained change on a named task branch.
Direct-checkout edit approval does not authorize staging or commits.
Commit authorization is separate and may come later.
[Native task adapters](docs/worktree-transitions.md) own the entry, resume, return, and cleanup procedures for each harness, including conversation verification and unsupported modes.
They carry the current conversation into a new task and resume the saved task conversation for an existing one, without converting between harnesses.
The [shared continuation contract](docs/worktree-transitions.md#shared-continuation-contract) resumes already-requested work once after verified native completion, without new authorization.
Claude's interactive `/resume` still requires a subsequent `continue` message.
Creating a worktree through the standalone CLI does not move a running conversation; use the documented native transition.
This package does not install the former agentmemory or background publication services.
The commands never push automatically or clean merely because work ends.
Local delivery requires project checks and a verified fast-forward; provider review is a separate, explicitly requested workflow that may run during delivery when needed and authorized.
Commits always run required checks; delivery reuses only proven results for an unchanged verified revision and reruns invalidated checks after rebase, before integration.
Implementation completion can overlap independent checks and restricted review after source-producing builds finish, with bounded processes, separate logs, and a final source-freshness check.
An explicit local delivery request also includes a native session return to the primary directory and safe worktree cleanup.
Cleanup also deletes the local task branch with exact-tip ancestry or [synchronized merged-PR proof](tools/worktree/README.md#cleanup-safety), including squash and rebase merges.
Incomplete transitions retain the worktree, and incomplete branch deletion is reported separately.
GitHub delivery retains the branch and worktree for a separately authorized PR workflow.
Dated historical decision records may describe retired experiments; they are not part of this package.

## Build and verify

Use the mise-managed tools declared in `mise.toml` directly; do not install tools as a testing side effect.
Bun, Node, Python 3.11.4, Rust, ShellCheck, and language servers have fixed versions; Pi is a separately installed prerequisite, not declared in `mise.toml`.
Python 3.11.4 is compiled from source when missing because no attested prebuilt artifact is available for that version.
The npm backend uses npm rather than selecting a package manager implicitly.
Provision missing tools explicitly with `mise install` before development.
That command uses active configuration, including global tools and the shared language servers; review the selection before running it.
Install and update Pi separately using your preferred package manager, such as Homebrew on macOS or AUR on Arch Linux.
Build/test SDK discovery and footer bundling use the first executable `pi` on an absolute PATH entry, skipping mise shims without invoking mise.
Discovery follows CLI symlinks and supported launchers to reuse an installed Node SDK.
For standalone binaries, it runs only `pi --version` with a hard-kill deadline.
`make build-pi-sdk`, included in `make build`, restores that exact SDK release into ignored `target/pi-sdk/VERSION/` using npm with lifecycle scripts and executable links disabled.
Each explicit SDK build recreates the dependency tree with `npm ci`, using the checkout-local lockfile after the initial `npm install`.
Restoration explicitly enables local lockfile generation and requires the lockfile before marking the SDK ready.
These are disposable build files, not a separately managed package installation.
Discovery checks the successful-restoration marker, SDK package name/version, and SDK entry file.
It does not inspect dependency graphs or reproduce Node's export resolution.
The real build and SDK-loading tests check integration, while npm and Node own package integrity and module resolution.
Rerun `make build-pi-sdk` to rebuild damaged SDK files from the retained lockfile.
Unsafe cache-root directories, root metadata links, and a linked root `node_modules` are refused before writes or npm execution.
SDK restoration also uses a hard-kill deadline.
Discovery and test assertions never download an SDK themselves.
No global package, PATH entry, installed Pi binary, or harness setting changes.
An unpublished version fails with guidance rather than selecting a different release.
Missing Pi produces installation guidance; builds/tests never provision or update it, and the toolchain does not pin its version.
Restricted reviewers discover their native executable independently on absolute PATH entries, also skipping mise Pi shims while preserving reviewed-source exclusions.
Removing the project declaration does not uninstall an existing mise Pi or remove its shim; any previously installed copy needs separate cleanup after this change is integrated.

```sh
make build
make lint
make test
```

`make build` creates the Pi guard, status-footer, worktree, LSP, clarification, checklist, specialist, and Worklog bundles, the shared catalogue's Claude plugin projection, and Rust release binaries; it **does not provision tools or install harness resources**.
Cargo build, test, and lint commands retain `--locked` but may fetch missing dependencies from the network.
The guard-parser build likewise restores frozen Bun library dependencies with lifecycle scripts disabled and regenerates the local WASM/runtime/license assets in `guard/vendor/`.
The Pele build bundles its pinned library and license into the artifact helper; only the explicit authoring command starts Node, never the review server.
The specialist build preserves the pinned engine and licenses in ignored `target/pi-subagents/`, using runtime dependencies copied from the locked install and peer links to the selected Pi SDK.
Standalone foreground specialists use Pi's embedded SDK through its virtual-module loader, not native Bun imports of the downloaded SDK.
The exact-version SDK supplies Node tests, build helpers, and library peers without installing another command-line client.
Specialists bind to the running Pi's modules rather than a historical build's installation path, so compatible host upgrades do not require a rebuild solely for a version change.
Incompatible APIs or damaged build outputs can still require rebuilding.
Restart older Pi processes after upgrading; retain their installation files until they exit to avoid missing lazy provider imports.
See [upgrade guidance](docs/native-specialists.md#upgrade-without-breaking-running-processes).
`package.json` and `bun.lock` pin web-tree-sitter and tree-sitter-bash; ordinary harness execution needs neither network access nor `node_modules` for parsing.
Restricted-reviewer offline flags and synthetic-provider isolation are unchanged.
`make lint` checks that generated Claude LSP definitions still match the catalogue.
Tests use disposable homes and fake providers, not the live harness state.
Use the [focused test targets](test/README.md#focused-checks) during iteration instead of rerunning unrelated suites; `make test` and the commit hook still run the complete gate.
For safe overlap with a restricted review, first run `make build build-evaluation-debug build-artifact-debug` against the current source.
After that preparation succeeds, `make test-prepared` runs the same complete test recipes without rerunning source-generating prerequisites.
Freeze the review only after preparation, keep the source unchanged while both jobs run, and validate freshness afterward.
The normal `make test` and commit hook still prepare everything themselves; this is not a test subset or a verification cache.
WT parity uses at most four isolated case workers; `WT_TEST_JOBS=1` selects serial execution without changing coverage.
Ordinary package files run in two isolated Bun worker processes; `PACKAGE_TEST_JOBS=1` runs them serially.
Installer files run in a separate two-worker stage; `INSTALL_TEST_JOBS=1` runs those workers serially.
The Pi and native Claude runtime files each run separately with at most two concurrent cases.
Ordinary package workers, installer workers, and native runtime groups never overlap with one another; browser integration stays serial.

## Install

After a disposable-home rehearsal and **separate approval for a live home**, run:

```sh
./install.sh
```

`install.sh` runs `mise install` and then `mise exec -- make build` in its own checkout before ownership validation, link placement, settings merging, and rollback.
It works when invoked by path from another directory and stops before resource installation if provisioning or building fails, preserving that command's exit status.
It requires Bash, mise, jq, GNU coreutils on PATH, make, iconv, and find; it does not provision these platform prerequisites.
Mise provisions active configured tools, including global tools and language servers; Cargo and Bun may download locked build dependencies.
Provisioning/build caches are not rolled back by the later resource transaction.
Missing prerequisites produce a clear error before provisioning, building, or installing resources.
The system find on macOS is supported; GNU findutils is not required.
Run `./install.sh --help` for help without building or installing; other arguments, including the retired `--force`, are rejected before effects.
The destination is the absolute `HOME` directory, not the caller's working directory; installation into the configuration source is refused.
Use a disposable `HOME` for rehearsals; automated installer fixtures replace mise and build commands so they never provision tools.
Real provisioning or installer rehearsals require separate approval and an explicit choice of isolated mise state and caches.
`make build`, `make lint`, and `make test` never install into the live home; installation remains a separate explicit action.

Installation owns `~/.local/share/bash-completion/completions/wt` and `worktree`, linking both to the same Bash adapter source.
With `bash-completion` already enabled, future Bash sessions load these entries on demand.
The installer does not install that optional package or modify Bash startup files.
Already-open shells can load completion with `source <(wt completions bash)`.

The installer links the complete [Claude](harnesses/claude/keybindings.json) and [Pi](harnesses/pi/keybindings.json) keybinding files into their config roots and sets Claude's `tui` to `fullscreen`.
In fullscreen, `Ctrl+Shift+U` and `Ctrl+Shift+D` scroll by half a page when the terminal forwards them, and the built-in `Ctrl+End` returns to the latest message.
Before installing these managed resources for the first time, move any existing `~/.claude/keybindings.json` and `~/.pi/agent/keybindings.json` aside as backups.
If `~/.claude/settings.json` already contains a personal `tui` setting, back up that file and remove only the `tui` field before installing.
The installer refuses to replace unowned files or settings, even when they match.

Installation also owns `~/.local/share/ai-config/bash/wt.bash`, linked to `tools/worktree/src/shell.bash`.
A guarded loader in independently managed Bash configuration can source it at startup when the installed WT executable and fragment exist.
The AI installer never rewrites `.bashrc`, `.bash_profile`, or another repository's configuration.
The fragment uses the same ownership, upgrade, refusal, and rollback checks as other managed links.

JSON-only filters and the package catalogue live under `tools/install/`; they do not perform installation or filesystem changes.
Required skills share a metadata batch and the `skills.jq` front-matter check, retaining each file's 64 KiB limit and independent UTF-8 check.
Settings retain unrelated fields, exact unknown numeric tokens, and existing permissions; duplicate JSON keys, redirected files, and unrecorded collisions are refused.
Only exact generated executable paths in the installer catalogue allow multiple hard links, as Cargo may link release binaries to hashed artifacts.
Those executables still require safe parents, a bounded regular non-symlink file, and execute permission; source/support resources and settings retain single-link checks.
The installer switches only declared links and settings and records ownership privately under `~/.local/state/ai-config/installation.json`.
An atomic `install.lock.d` directory serializes transactions; an existing lock is never automatically broken.
Atomic replacements share one private staging directory per destination parent, with ancestor and device/inode checks before reuse.
Each replacement gets a separate tracked staging entry so a failed rename cannot block rollback with leftover data.
Cleanup removes only tracked entries; unexpected staging contents retain the recovery files and lock for inspection.
Handled failures restore completed changes only when their current bytes, targets, and modes still match the transaction.
Concurrent edits or incomplete rollback retain private recovery files and the lock for human inspection.
This is not crash-atomic installation: after an uncatchable termination, inspect the lock's `workspace` reference and saved transaction before manually recovering; do not simply delete the lock and retry.
The generic `evaluation` and `ai-config` executables, Rust installation library, WT Python installer, and one-time unrecorded adoption mode are retired.
Version-one and version-two ownership-record upgrades remain supported; matching but unrecorded resources are still refused.
See [the adoption decision](docs/adr/0041-retire-unrecorded-installation-adoption.md) and [coverage migration](test/installer-migration.md).
Other checkouts may retain stale compiled installation binaries; do not run them alongside `install.sh` or treat source retirement as live cleanup.
A Git revert cannot retarget already installed links; recovery needs another explicit operation.
Do not run the removed legacy installer, delete `pi-evaluation`, stage, commit, push, or change the parent submodule pointer by implication.
