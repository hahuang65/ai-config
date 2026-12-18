# Guarded native delegation

The owned Pi `subagent` tool runs one of four read-only specialists or one writable foreground `worker` through pinned pi-subagents **0.83.0**.
It is ordinary task assistance, not the restricted snapshot reviewer or the standalone `consult` helper.
Claude continues using its own native `Agent` tool and the unchanged shared role files.
This describes package source, not a live installation or permission to call a model.

## Interface

The model supplies only `agent` and `task`:

```json
{ "agent": "api-designer", "task": "Explain the existing API contract and compatibility risks. Do not edit." }
```

The allowed names are `api-designer`, `database-reviewer`, `fact-checker`, `frontend-architect`, and `worker`.
The task must be nonblank and at most 16,384 UTF-8 bytes.
Unknown fields and roles are rejected before delegation.
The tool is model-only and sequential, not callable from codemode.
Specialist calls do not create an unbounded parallel model fleet; check/review concurrency uses separate native subprocesses.
Delegation stays within the user's existing task and model-call authorization.
It is optional advice, never an automatic team or a required extra planning step.

Every launch is local, foreground, and fresh.
A fresh specialist receives the task plus inherited global/project instructions and the discovered skill catalogue, not the parent's full conversation.
The adapter reads the canonical role body without changing its Claude-style metadata.
It registers private runtime names prefixed with `ai-config-`, avoiding collisions with installed shared role files.
Those internal names may appear in engine artifacts.

A specialist gets only `read`, `grep`, `find`, and `ls`. The worker also gets `edit`, `write`, and `bash` for authorized implementation and focused checks in the current checkout.
The parent owns the resulting diff and is not another writer while the worker runs. Delegation does not authorize commit, deployment, or publication. The interface grants neither role nested delegation, external machines, background execution, or worktree switching.
The `change-reviewer` role is excluded.
Required change reviews still use `review-change`, its restricted runner, immutable evidence, and human finding decisions.

## Enforcement and configuration

The adapter uses the package's public runtime-agent, required-child-extension, and capability-ceiling APIs.
It requires the owned `guard-policies` bundle in each child, independent of checkout navigation and browser feedback.
Only local native children can meet that extension requirement.
It does not set `denyExtensions: true`, which would conflict with the required guards.
A failed host-floor registration leaves the tool unable to launch, even though native lifecycle errors can otherwise be reported without stopping a session.

The owned engine policy disables missions, schedules, auto-resume, slash commands, optional workflow/admin features, external-machine options, and coordination UI.
The public facade exposes no engine workflow or lifecycle controls.
Specialists default to two minutes per launch and 30 seconds per tool. The implementation worker allows up to ten minutes per launch and three minutes per tool.
The package also limits logical admissions per run and session.
The native engine supplies cancellation, child execution, and result handling rather than an owned replacement orchestration runtime.

Installation owns two resources:

- `~/.pi/agent/extensions/specialists.ts` links to the owned adapter bundle.
- `~/.pi/agent/extensions/subagent/config.json` links to the owned read-only engine policy.

Existing unrecorded files are refused, even when their bytes match.
Private model/authentication settings and unrelated extensions remain independently configured.
The adapter checks the pinned engine, active host override, and policy at startup and before every delegation.
Missing build outputs or an engine-loading incompatibility disable specialists with an actionable warning, without registering the specialist tool.
Policy and guard failures still fail closed.
It refuses a missing or changed policy and does not quote malformed private configuration in errors.
Do not separately register the full upstream extension alongside this adapter.
No parent discovery allowlist is introduced.

## Build and host identity

`make build` restores locked library dependencies with lifecycle scripts and peer installation disabled.
It copies the pinned engine and runtime dependencies into ignored `target/pi-subagents/`, preserving the upstream layout and licenses.
The engine installer is not run.
Runtime peer links point to the selected Pi SDK, agent core, AI, terminal, and TypeBox packages.
An installed Node SDK is reused directly.
For a standalone binary, `make build-pi-sdk` reads `pi --version` and restores that exact SDK release under ignored `target/pi-sdk/VERSION/`.
It uses npm with lifecycle scripts and executable links disabled, retaining a local lockfile and marking only successful restores ready.
Each explicit SDK build runs `npm ci` after the initial `npm install`, replacing the dependency tree instead of diagnosing arbitrary cache corruption.
Discovery checks only the restoration marker, SDK package identity/version, and SDK entry file.
Node and npm own module resolution and dependency integrity.
Builds and real SDK-loading tests check the consumed interfaces.
Cached runtime peer links stay within the restored tree.
Unsafe cache-root directories and root metadata links are refused before writes or npm execution.
The root `node_modules` must be an actual directory before restoration can start.
Retained SDK metadata reads require contained regular files.
Rerun `make build-pi-sdk` if these disposable files are damaged.
Version discovery and npm restoration use hard-kill deadlines.
Missing releases fail rather than falling back to another version.
Ordinary discovery and test assertions do not download dependencies.
No second command-line client is installed or upgraded, and no live settings or PATH entries change.

In Node and standalone hosts, the adapter loads the engine through Jiti with virtual-module bindings to the running Pi's SDK, agent core, AI, terminal, and TypeBox modules.
Bare SDK imports and absolute SDK entries resolve to that host module, including an entry from a retained build-time installation.
This avoids native imports bypassing Pi's extension loader or mixing two host versions.
The downloaded SDK still supplies build helpers, Node-based tests, and build-time library peers.
The owned adapter remains bundled for the installed loader.

The build records the binary path, package root, and SDK root/version.
Those records and peer links describe the build, not a runtime version requirement.
Compatible Pi upgrades do not require rebuilding solely because their version or installation path changed.
Future incompatible host APIs can still require an adapter update or rebuild.
Startup does not rewrite peer links, download dependencies, or run a build.
An incompatible explicit subagent SDK override is rejected without changing the environment.
See [the host-binding decision](adr/0049-bind-specialists-to-the-running-pi-host.md).
Native tests exercise Pi **1.5.0** with a synthetic, credential-free provider.
This does not certify every future SDK or platform.
`make build` does not install or retarget live resources.
Live installation still needs the explicit installer and separate authorization.

### Upgrade without breaking running processes

A running Pi process can lazily import provider and OAuth modules from its original installation.
Deleting that installation can produce `OAuth auth derivation failed` with `Cannot find module`, independently of this adapter.
An extension reload does not restart Node or replace its existing module graph.
Do not redirect an old version's chunk paths to a new version or change credentials to address missing code.

The safest workflow is to exit Pi before upgrading, then restart it and resume the saved conversation.
If old processes must remain open during a Homebrew upgrade, suppress automatic cleanup for that command:

```sh
HOMEBREW_NO_INSTALL_CLEANUP=1 brew upgrade pi-coding-agent
```

Restart those processes before a later cleanup or another Homebrew operation can remove the retained files.
From the same working directory, use `pi --continue` for the newest saved session or `pi --resume` to select one.
Already deleted files cannot be restored by this adapter.
This guidance does not change Homebrew settings or run an upgrade, and does not guarantee hot-upgrade support inside Pi.

## Verification and review concurrency

At implementation completion, run source-producing build steps first.
Then overlap independent deterministic checks with the existing restricted review when the host supports safe concurrency.
Use bounded native subprocesses and separate logs, not shell-enabled specialist agents.
Respect the repository's existing test and browser concurrency limits.
Wait for both jobs before repairs or source edits, then verify that the checked and reviewed source is still current.
If checks rewrite source, serialize that work before freezing review evidence.
In this repository, run `make build build-evaluation-debug build-artifact-debug` first, then use `make test-prepared` for the complete assertion phase alongside review.
Its recipes are shared with normal `make test`, and a command-plan test checks identical coverage without source-generating preparation.
The normal gate and commit hook still build first.
Unsupported or unsafe concurrency remains serial and must be reported honestly.

A ten-minute test suite still takes about ten minutes.
Overlap can reduce the additional review wait, but resource contention can reduce that benefit.
No general wall-clock or model-quality improvement is established by synthetic tests.
The shared workflow tests check instructions, not model compliance with them.

Commits always run required checks, normally through their known pre-commit hook.
Follow the [delivery rule](../commands/deliver.md): reuse proven checks when their inputs are unchanged, and rerun checks when inputs changed or evidence is missing. A different commit ID alone does not invalidate source-only checks. Keep required commit-hook checks separate.
There is no new verification cache, hook bypass, automatic repair, or publication authority.

## Evidence and limits

- `test/package-pi-specialists.test.ts` exercises the actual adapter, native child, role/context inheritance, tool declarations, guard refusal, and failed-startup containment.
  Upgrade cases replace all build-time host peers with missing or deliberately failing old modules and verify guarded delegation through the active SDK.
  A missing-runtime case verifies a warning, no specialist tool, and continued ordinary tool availability.
- `test/package-pi-standalone.test.ts` checks exact-version discovery, fresh locked restoration, interrupted restores, hard deadlines, bounded diagnostics, and private-SDK footer bundling.
- `test/package-pi-standalone-runtime.test.ts` exercises a real installed standalone binary and read-only specialist with a synthetic provider, when that installation format is available.
- `test/package-pi-sdk-cache.test.ts` checks restoration locks and filesystem refusals that preserve external files.
- Export-map emulation, dependency-graph inspection, and arbitrary cache-corruption detection are deliberately outside this design.
- `test/package-install-specialists.test.ts` checks recorded upgrades, preference preservation, and unowned-resource refusal.
- Discovery tests retain ordinary personal/project resources.
- Shared workflow tests cover parallel completion guidance and nonduplicative delivery policy.

Read-only tools are not snapshot confinement or an operating-system sandbox.
Guard patterns are not exhaustive credential protection, and loaded extensions remain trusted code.
Native package sessions and artifacts persist under the agent's normal private state.
Real-provider quality, cost, RPC/TUI interaction, cancellation, reload/resume/compaction, crash recovery, and every other project's configuration are not established by the focused tests.
Keep WT lifecycle, restricted review, repair decisions, commits, installation, and publication under their existing separate authority.
