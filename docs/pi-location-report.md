# Publish Pi's logical directory

Pi can replace its active session without changing `process.cwd()`.
Herdr's GUI therefore needs Pi's logical directory to label a worktree correctly.
AI-config owns this publisher; Herdr owns the GUI consumer and the version-one public-label contract in its `docs/pi-location-report.md`.
The inspected Herdr contract is committed at `86d1e844ef764ead816f18e7e04878039e30833e`.
The packages remain independently configured.

## Existing integration, public metadata only

The publisher loads inside the existing `status-footer.ts` extension, not a second Herdr or Bernstein extension.
Its source is `harnesses/pi/location-report.ts` and `harnesses/pi/location-core.ts`, bundled with `harnesses/pi/status-footer.ts`.
The manifest's existing `.pi/agent/extensions/status-footer.ts` link remains unchanged.
No new model tools, prompts, conversation entries, or private state store are added.

On `session_start`, read `sessionManager.getCwd()` and publish `pi.location.v=1`, `pi.location.cwd`, `pi.location.pid`, and `pi.location.core` together through `hc label`.
The session manager supplies the directory; the process directory and terminal title are not substitutes.
The directory must exist, be absolute, contain no control characters, and fit within 4096 UTF-8 bytes.
No prompts, credentials, conversation contents, or session-file paths are published.

`HC_TERMINAL_ID` must contain a bare local terminal address.
Without it, the integration performs no Core commands and starts no recovery timers.
Before reporting, read `hc server status`, verify the exact live terminal and its foreground PID against `process.pid`, then verify Core identity again.
The first valid Core identity is pinned for that session instance; a changed Core is not silently adopted.
The write receipt must match the terminal, foreground PID, and requested labels.
Only the four owned label keys are changed; unrelated labels are preserved.

## Lifecycle and bounded recovery

Publish after startup, reload, and native session replacement, including worktree entry and return.
Do not run Core commands from footer rendering or from an extension factory that has not started a session.
Use argument arrays through Pi's `exec` API, never shell interpolation.
Each call requests a 1500 ms deadline and a combined 1 MiB output limit.
Pi may allow its documented five-second termination grace before force-killing an uncooperative subprocess.

A failed initial report retries after 250 ms and 1000 ms, for three attempts in total.
Reports share a process-local serialized queue, including across replacement extension instances.
There are no overlapping reports or continuous metadata polling.
After exhaustion, emit one generic UI warning, or stderr warning without a UI, without exposing raw Core diagnostics.
A later `agent_start` can begin another bounded recovery cycle.

On shutdown, cancel scheduled recovery and drain prior queued work before invalidating an owned report.
Reverify terminal and Core identity and clear only a report whose four values still match that instance's attempted report.
Active publisher generations and attempted-report ownership are tracked separately.
A replacement takes report ownership only when its serialized label write begins.
If it fails before writing, the previous instance can still invalidate its report without disabling the replacement's recovery.
Process-local report ownership prevents a late old shutdown from clearing a newer instance's report, even with the same PID.
Invalidation also requires an acknowledgement; failure produces a warning instead of claiming cleanup succeeded.
These checks are same-user safeguards, not compare-and-swap support in Core or a security boundary.
A crash, lost acknowledgement, or unavailable Core can leave stale labels; the consumer's validation remains necessary.

## Verification and rollout limits

`test/package-pi-location.test.ts` evaluates lifecycle behavior with a bounded in-memory Core double, including logical/process directory mismatch, identity failures, recovery, unrelated labels, and late shutdown ordering.
`test/package-pi-footer.test.ts` checks bundle parity and the existing two-row display.
`test/package-pi-location-runtime.test.ts` uses a private Core and the real Pi SDK with a synthetic offline model.
It verifies native worktree entry, return, session resume, unchanged process cwd, and shutdown invalidation through actual `hc` commands.
It skips only when native Core or the supported Unix host capability is unavailable.
No authenticated model or existing user terminal is used.

These tests do not prove the live GUI's original tab-label stall is resolved, behavior on every platform, or freshness after publisher failure.
Builds and tests do not install or activate the publisher.
Live installation and any deliberate reload of existing Pi sessions require separate authorization.
