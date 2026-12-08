# ai-config

This repository is the currently installed configuration source for ordinary Claude Code and Pi.
Its managed resources are declared by root `manifest.json` and linked by `./install.sh`.
That explicit entry point provisions active mise tools and builds its own checkout, then owns link and settings transactions with JSON-only support under `tools/install/`; `make build` alone does not provision tools or install resources.
The former Orchard, `/build`, and review-pipeline vocabulary below is retained as historical context, not as installation or current workflow instructions.
See [`README.md`](README.md) for the current installation contract, and [`docs/review-change-cli.md`](docs/review-change-cli.md) for the retained review-risk limit.

## Language

### Core concepts

**Harness**:
The runtime program that drives an LLM through tool calls, system prompts, and a session UI — Claude Code and Pi are the two this repo configures.
Host-specific adapters live under `harnesses/claude/` and `harnesses/pi/`, with shared resources at the project root.
_Avoid_: Tool (overloaded with the Bash/Read/Edit primitives a harness gives the model), assistant, agent (overloaded with subagent), AI coding tool.

**Tool**:
A primitive the harness exposes to the model — `Bash`, `Read`, `Edit`, `Write`, `WebFetch`, `WebSearch`, `Glob`, `Grep`, and so on. Distinct from a harness, which is the program that hosts the tools.
_Avoid_: Capability, primitive in user-facing copy.

**Agent-facing CLI**:
A standalone executable whose shell interface is intentionally consumed by a model, even when it also provides a human-facing terminal presentation.
Its automation output is a public contract distinct from a harness **Tool**.
_Avoid_: AXI, agent tool, machine-only CLI.

**Skill**:
A file-backed capability pack discoverable by name, authored at `skills/<name>/SKILL.md` and linked into each harness's normal skill directory.
It is loaded as lightweight metadata in the system prompt and read on demand, and it is shared across all harnesses without per-harness translation.
Pi can resolve a matching request to a skill from its advertised name and description, while `/skill:<name>` remains available to force explicit invocation.
Therefore a shared skill does not need a same-purpose prompt merely to reproduce Claude Code's `/<name>` spelling in pi.

**Command**:
An explicit slash-workflow prompt authored under `commands/<name>.md`.
A command either aliases a differently named skill or composes multiple skills, and may not duplicate a same-named skill.
It exists only when the shortcut or composition adds value beyond automatic skill discovery.
Claude Code consumes commands from `~/.claude/commands/`, while pi consumes the same files as prompt templates from `~/.pi/agent/prompts/`.

**Handoff**:
A selective private routing summary for a later conversation, not a transcript, durable source of truth, or new authorization.
The shared format records discovery and intended implementation projects separately so pickup can find work in its target repository.

**Discovery project**:
The project where the information summarized in a handoff was gathered.
Its checkout, branch, and HEAD describe provenance, not the state an implementation checkout must reproduce.

**Intended implementation project**:
The verified project where the handoff's next work belongs.
It can differ from the discovery project and supplies the project identity used for version-two pickup selection.

**Agent** (subagent):
A specialized sub-runtime invoked by the main session through its subagent tool.
Shared role definitions live under `agents/` and restrict their tools in frontmatter.
_Avoid_: Worker, child session.

**Rule**:
A `rules/<name>.md` file holding guidance either harness reads on demand relative to the absolute source of its linked global instruction file.
It is distinct from mechanically enforced guard policies.

**Context files**:
The collective name for local `CONTEXT.md` and `CONTEXT-MAP.md` files.
They are the local form of **context documentation**.
_Avoid_: Context artifacts, context docs, glossary files.

**Context documentation**:
The selected durable record and navigation structure for a project's domain concepts and context relationships.
Every project and linked worktree uses local **context files**.
A5 projects keep these files private under the shared documentation and A5 rules.
_Avoid_: Context artifacts, context docs, glossary files.

**Decision record**:
A durable explanation of a hard-to-reverse, surprising choice that resulted from a real trade-off.
Use local Architectural Decision Records under `docs/adr/`.
A5 projects keep these records private.

**Session checklist**:
A short progress display for one authorized task on the current conversation branch.
It is separate from Worklog reminders and history, not a backlog, scheduler, competing specification, or approval record.
Completed steps remain visible only with ongoing work, and a new authorized task replaces the current checklist instead of carrying old steps forward.
Pending steps grant no authority to start work, and completed steps are reported progress rather than proof of verification.

**Review feedback**:
Durable browser comments and decisions processed separately from the foreground conversation's current request.
An agent-launched review routes feedback to its originating harness, saved conversation, and workspace.
An idle open conversation can resume automatically, while a busy conversation finishes its current work first.
A closed conversation retains feedback until that original conversation resumes.
A conversation that changes workspace leaves the original workspace's unclaimed feedback queued until re-entry.
An unavailable review does not block feedback for other reviews in the same conversation.
Standalone CLI change reviews instead use short-lived restricted responders that may discuss the review but never repair source.
The artifact path identifies the review, while rendered revision hashes bind feedback and decisions.

**Feedback processing state**:
The review runtime's Queued, Working, Answered, Updated, or Needs attention status, separate from approval and publication.
Queued means saved but not claimed by its responder.
Working requires an active claim, not merely an agent busy on unrelated work.
Answered supplies a response without implying changed content.
Updated does not imply a fresh source review or approval.
Needs attention retains interrupted or failed feedback without claiming completion.

**Review wait**:
The legacy foreground compatibility interface for consuming saved artifact events from a cursor without an inactivity cutoff.
It remains distinct from native background **review feedback** delivery and is not the default agent workflow.
Silence, a timeout, and browser closure grant no approval.

**Current review report**:
The single HTML/JSON report at an artifact path, updated in place when feedback changes its wording.
The owned revision command preserves source scope, finding identity, existing authorizations, and publication outcomes.
Unconfirmed drafts may be discarded, and a failed report can be regenerated instead of recovered.
Report updates do not retain a recovery journal or replay incomplete writes.
HTML, report JSON, individual renders, and aggregate decoded renders each have a 25 MiB bound.
Earlier report copies are not an archive requirement.
Frozen source evidence remains separate from report presentation.
Routine wording edits and retries do not reset authorization, while different work or publication content needs its own decision.
A verified wording update can refresh a decided or ended report without reopening its decisions or granting approval.

**Finding decision**:
A human's Accept or Reject for one finding in a specific retained local change-review report.
Accept authorizes repairing that finding; Reject and undecided findings authorize no repairs.
Decisions and annotations are stored separately from the current report.
A wording update retains the exact authorized finding, source scope, and original decision revision without retaining an earlier whole report.
An optional decision comment belongs to its specific finding's Accept or Reject; a comment alone grants no repair authority.
A decision never authorizes commits, installation, delivery, or publication, and rejection is not evidence of a fix.
An all-decided report is not blanket approval of the code.
PR reviews use publication selections instead, never repair decisions.
Historical PR Accept/Reject events remain in history but do not authorize repairs or choose publication comments.
This is the current local review-change workflow, distinct from the historical build-pipeline decision forms below.

**Publication selection**:
A checkbox selecting one PR finding's editable comment for publication.
The comment starts from the finding explanation without internal finding-ID prefixes and is submitted verbatim only to that finding's verified file, side, and line.
Selection and editing alone do not publish; the final Publish action confirms the selected set.
The exact confirmed publication payload and its outcome remain recorded even when report wording changes.

**Human review subject**:
The optional positional argument to `review-change`: a PR URL, branch/worktree name or path, GitHub branch/repository URL, or explicit two-dot Git range.
No subject selects the current branch plus outstanding changes from its merge base with trunk.
A selected registered worktree includes its outstanding changes; an unchecked-out branch is committed evidence only.
Collected PR and commit text is unverified context, not explicit acceptance criteria.
Report names and the short intent summary are human-facing presentation; exact revisions and full reviewer context remain in the retained record.

**Browser publication confirmation**:
The human's explicit Publish action after inspecting selected editable comments, their verified file/line destinations, the account, and PR context in `review-artifact`.
That inline view is the confirmation view; there is no separate Preview step.
It authorizes only the exact selected comment text and destinations, never repairs, and rechecks current report, account and PR scope before a new submission.
An uncertain attempt is reconciled from the same retained report, never blindly retried.
This is the current confirmation interface, distinct from the historical socket-publisher terms below, and does not prove human presence against arbitrary same-user code.

**Historical memory**:
An optional persistent record of prior sessions, preferences, lessons, and observations that can help locate evidence but does not define current project truth.
A workflow verifies a useful record against its current canonical source before use, and the absence of the memory service never blocks work.
_Avoid_: Long-term memory (implies current authority), source of truth, automatic context

**Ubiquitous language**:
The shared, canonical vocabulary that domain experts, users, documentation, tests, and code use with one consistent meaning to describe a project's domain.
Context documentation is its durable record and navigation structure, while the `model-domain` skill actively builds, augments, and audits it.
The documentation is not the language itself; the vocabulary becomes ubiquitous through consistent use.
_Avoid_: Domain language, project vocabulary, `CONTEXT.md` vocabulary.

### Harness-specific terms

**Language-server catalogue**:
The shared `language-servers.json` definitions of server identities, executable names, arguments, and file-extension-to-language-ID mappings.
Every harness consumes the same catalogue directly or through a generated, parity-checked projection.
A harness owns its client protocol and interface, not a separate language selection; tool provisioning remains an explicit mise operation.
See [language-server contracts](docs/language-servers.md) for client differences and future-harness checks.


**`.claude` / `~/.claude/`**:
Claude Code's normal config root.
The replacement links only declared resources into `~/.claude/`, retains unrelated resources, login, model preferences, saved conversations, and project trust, and supplies its small bootstrap through `~/.claude/CLAUDE.md`.
The replacement's Claude adapter sources are under `harnesses/claude/`, with shared rules, skills, and agents under root `rules/`, `skills/`, and `agents/`.

**`.pi` / `~/.pi/agent/`**:
Pi's normal config root.
The replacement links only declared resources into `~/.pi/agent/`, retains unrelated resources and private state, and supplies its small bootstrap through `~/.pi/agent/AGENTS.md`.
The replacement's Pi adapter sources are under `harnesses/pi/`, with shared rules, skills, and agents under root `rules/`, `skills/`, and `agents/`.

### Lifecycle terms

**Always-on context**:
Content the harness injects into every conversation's system prompt without the model having to ask for it.
The replacement keeps its shared global bootstrap at root `baseline.md`; both harnesses link to it under their native instruction filenames and read its advisory rules only when relevant.

**A5 project**:
A repository whose originating repository has effective global or system Git configuration `ai.projectFamily=a5`.
Repository-local configuration cannot grant this classification.
The Git dotfiles A5 include is the machine-readable source, so linked worktrees, disposable review copies, Orchard, and harness workflows share one classification.

### Historical Orchard worktree lifecycle terms

**Worktree intent**:
The concise normalized task identifier Orchard uses to name and select a worktree independently of its assigned branch name.
_Avoid_: Branch name, worktree path.

**Main project directory**:
The primary repository checkout from which changes are integrated into a task's **base branch**.
Delivery integration never runs from another linked worktree.
_Avoid_: Main worktree, root repo, original clone.

**Trunk**:
The repository's primary integration branch, resolved from repository metadata rather than assumed to be named `main`.
_Avoid_: Main (unless that is the branch's actual name), default branch when discussing integration policy.

**Base branch**:
The branch from which a task branch was created and into which Orchard delivers that task.
Orchard records **trunk** for an acquired task and records a converted branch's Git creation source when it can prove that source.
_Avoid_: Target branch (does not state the branch relationship), trunk (unless trunk is the actual base branch).

**Local task branch**:
A named feature branch worked directly in the **main project directory**.
It is the default home for ordinary work and may later be converted into a **task worktree**.
_Avoid_: Local branch (all non-remote Git branches are local), main-repo branch.

**Project group**:
The directory beneath `~/.orchard/` that owns one repository's worktree pool, lifecycle state, and lock.
Its ordinary name is the project basename; when that name is already owned by another repository, only the new group prepends the main project directory's parent name.

**Worktree pool**:
The reusable set of managed Git worktrees inside one **project group**.
Each member is either an **available worktree** or a **task worktree**.

**Available worktree**:
A clean, detached, pre-warmed member of a **worktree pool** aligned with **trunk** and eligible for acquisition.
_Avoid_: Empty worktree, spare clone.

**Task worktree**:
A **worktree pool** member exclusively assigned to one task and attached to that task's named feature branch.
It remains task-owned while dirty or not **landed**.
_Avoid_: Leased worktree (a lease is ownership metadata, not the worktree's lifecycle role), feature clone.

**Branch binding**:
The invariant that a **task worktree**'s registered path remains attached to its assigned branch throughout the task lifecycle.
_Avoid_: Current branch (describes an observation rather than the durable path-to-branch association).

**Quarantine**:
The durable fail-closed state that excludes a worktree from ordinary lifecycle operations when its identity or integrity is uncertain.
_Avoid_: Error state, disabled worktree.

**Repair**:
The explicit verified restoration of a quarantined **task worktree** after its recorded **branch binding** has been re-established.
_Avoid_: Refresh, unquarantine (each implies that current appearance alone is sufficient).

**Convert**:
The recoverable transition of a **local task branch** into a **task worktree** without changing branch identity.
Conversion records the branch's Git creation source as its **base branch** when that source can be proven.
Conversion preserves staged, unstaged, and untracked work; ignored files remain with their original working directory.
_Avoid_: Move (ambiguous about branch and working state), migrate (implies a permanent storage change).

**Orchard CLI**:
The standalone lifecycle authority installed by the Git dotfiles repository at `~/.local/bin/orchard`.
It owns Git and filesystem transitions without depending on an AI harness and exposes a versioned structured protocol for automation.
AI skills, prompts, and adapters invoke it as an external command rather than importing or duplicating its implementation.
Orchard owns **base branch** recording, delivery strategy selection from trusted Git configuration, synchronization, rebasing, local fast-forward integration, pull-request form opening, interactive commit prompting, and cleanup state.
_Avoid_: Orchard skill (the AI workflow surface), harness adapter (the native parent-session transition layer).

**Worktree transition**:
The Orchard-owned continuation of an interactive caller inside an acquired or selected **task worktree**.
A harness continues in its current visible interface through its native worktree or session-switching capability, while a terminal caller enters through its shell.
The **Orchard CLI** selects and validates the destination, while an AI harness adapter performs the native parent-session transition that a child process cannot perform itself.
Claude Code records a live Orchard ownership claim, enters through its native existing-worktree operation, returns through its native exit operation with keep behavior, and releases the exact claim so Orchard alone owns worktree cleanup.
Pi preloads a one-time authenticated transition command into an empty editor; the user presses Enter once so pi can run its privileged session-switching context without another model turn or typed command text.
`/build` delegates this transition to Orchard when it starts outside a linked worktree and executable preflight succeeds.
When preflight fails before acquisition, `/build` may continue on a **local task branch** only after warning and receiving explicit approval; that degraded path is not a worktree transition.
_Avoid_: Handoff (transfers work to an independently started session), relocation (describes only the directory change).

**Landed**:
The state in which a **task worktree**'s exact feature tip is proven integrated into its recorded **base branch**, or a read-only forge proves that an exact-head pull request was merged into any branch.
Git ancestry is authoritative for local integration.
Exact feature-tip identity is authoritative for forge evidence, including squash and rebase merges.
_Avoid_: Merged (does not prove exact local tip identity by itself), closed.

**Recycle**:
The verified transition of a clean, **landed** **task worktree** back into an **available worktree**.
Recycling detaches the worktree from its completed feature branch without discarding work that is not landed.
_Avoid_: Delete, reset, return (each describes only part of the transition).

### Harness-modularity & guardrail terms

**Configuration source**:
The AI configuration directory that owns the managed resources for both Claude Code and Pi.
The shared setup at `~/.dotfiles/ai` is the current live source after an explicitly authorized cutover; the evaluation checkout is retained but no longer supplies ordinary global instructions.
Ordinary development sessions retain normal user and project resource discovery.
_Avoid_: Alternative active source, reversible switch.

**Herdr configuration**:
The independently owned terminal workspace configuration used by both AI setups.
It stays in the Herdr configuration repository and is not changed by the AI cutover.

**Pi location report**:
Public Core terminal labels that report Pi's active logical session directory, not its operating-system process directory.
AI-config owns the publisher in its existing Pi integration; the independently configured Herdr package owns the GUI consumer and version-one public contract.
Terminal, foreground PID, and Core checks reject accidental identity mismatches, but same-user labels are not an authorization boundary or a guarantee of freshness after publisher failure.

**Native runner**:
A review or specialist execution adapter that uses the caller's harness without requiring the other harness or its authentication.
Claude Code and Pi use independent native runners with shared role instructions and equivalent safety requirements.

**Task conversation**:
The harness-specific conversation associated with a task worktree.
The agreed behavior is to carry the current conversation into a new task and resume the saved conversation for an existing task, without conversion between Claude Code and Pi.
The Pi adapter uses native session replacement and verifies destination tools and context.
The Claude adapter uses native worktree entry and `/resume`, with saved-conversation and directory checks.
WT stores only harness-specific conversation references in Git administrative metadata, never transcript content.
A task entry is verified only after the host's working directory, task branch, repository, and conversation agree.
A leave transition returns the current conversation to the verified primary directory without cleanup.
Pi carries a fork while preserving the saved task reference; Claude retains its conversation identity and records the verified primary location until native re-entry.
An explicitly requested successful local delivery returns the harness before cleaning the worktree; cleanup deletes its local branch only when integrated into the recorded local integration branch.
A saved conversation is a resume reference, not exclusive ownership of a worktree.
Adapters do not claim sessions, track process ownership, or acquire session locks; manual work remains independent.

**Harness module**:
The harness-specific adapters under `harnesses/claude/` or `harnesses/pi/`.
The root `manifest.json` declares which managed resources enter each **config root**; there is no per-harness installer or automatic discovery allowlist.
_Avoid_: harness folder, plugin, per-harness block.

**Config root**:
The normal home-directory location for one harness: `~/.claude/` for Claude Code or `~/.pi/agent/` for Pi.
A cutover changes managed configuration in both roots while retaining each harness's login, model preferences, and saved conversations.

**Installation ownership record**:
The private `~/.local/state/ai-config/installation.json` declaration of links and settings the installer may upgrade.
Version-one and version-two records remain supported; matching unrecorded resources are not owned and are not adopted automatically.
The former explicit legacy-adoption operation is retired.

**Isolation invariant**:
The guarantee that installer-managed resources come only from the harness's own module and curated shared set, never a sibling harness's module.
It does not disable normal user or project discovery in development sessions and is distinct from runtime sandboxing and restricted-reviewer isolation.

**Isolation test**:
The check asserting that installer-managed resources in each config root come only from its own module and the curated shared set; no managed symlink may resolve into a sibling harness's directory.
A leak fails CI.

**Advisory rule**:
A `rules/*.md` file that is pure guidance the model reads — shares verbatim across harnesses like a skill, with no mechanical enforcement. After the guardrail consolidation (ADR-0012), **`rules/` is advisory-only**: `a5`, `coding-style`, `testing`, `performance`, `cli-ergonomics`, `git-commit`, `html-routing`, `mise`, and `security` (its non-blockable principles). All *enforcement* moved to the **guard core**. Distinct from a **Guardrail policy**.
_Avoid_: rule (unqualified — the bare word hides the advisory-vs-guardrail split).

**Rule projection**:
How advisory rules reach a harness.
Claude Code and Pi locate root `rules/` beside the absolute symlink target of their shared global instruction bootstrap and read the relevant files on demand.
Enforcement, by contrast, travels through the **guard core** rather than through advisory rule text.

**Global instruction bootstrap**:
The small harness-neutral root `baseline.md` linked as Claude Code's `~/.claude/CLAUDE.md` and Pi's `~/.pi/agent/AGENTS.md`.
It contains critical cross-task constraints, rulebook locations, and load triggers, and differs from the repository-root `AGENTS.md` authoring instructions.

**Context file** (pi):
A file pi loads at startup: global `~/.pi/agent/AGENTS.md` (the bootstrap) and `SYSTEM.md` (replaces the system prompt), plus project `AGENTS.md`/`CLAUDE.md` discovered walking up from cwd. Pi reads named context files, not arbitrary rule directories, so detailed rule loading remains an explicit model action.

**Guardrail policy**:
A security/safety constraint with a *shared intent* but a *per-harness enforcement mechanism* (e.g. never read secrets, never write a secret literal, no curl-pipe-to-shell, no cloud teardown). Recorded once in the **policy registry** and projected into each harness via its adapter.
_Avoid_: rule, permission (a permission is the native allow/deny knob a policy may *project onto*, not the canonical constraint itself).

**Policy registry**:
The canonical, harness-neutral list of guardrail policies in `guard/policy-registry.ts` — one entry per policy: an **ID**, intent, enforcement metadata (check kind: `command` / `path` / `content` / `secret`; `floor` flag), and boundary examples (a violating `example` + benign `counterExample`). The single source of truth for *what* must be enforced.

**Guard core**:
The shared TypeScript module `guard/guard-core.ts` implementing the *detection* logic for guardrail policies over a normalized tool call (`tool`, `command`, `path`, and write **`content`**) — `isSecretPath`, `isCurlPipeShell`, `isHardcodedSecret`, …, imported unchanged by every harness whose hook API can run it. The single source of truth for *how* a policy is detected.
_Avoid_: hook (a harness's event surface), matcher.

**Enforcement tier** (a.k.a. **adapter archetype**):
The classification of a harness by *how* it can enforce policies — **A** programmable (runs the guard core in-process: pi), **B** command-hook (runs the guard core via an external command + shim: Claude Code), **C** declarative (static allow/deny patterns only), **D** sandbox (environment isolation, e.g. Gondolin), **E** guidance (prompt text only). A new harness maps to one or more tiers; each tier has a reusable adapter.
_Avoid_: harness type.

**Coverage matrix**:
The policy × harness table produced by the **conformance test**, recording how each policy is enforced — or an explicitly acknowledged gap — for each harness.

**Conformance test**:
The check that every harness covers the **mandatory policy floor** and that every other policy is either enforced or has an *explicit* (never silent) gap in the coverage matrix.

**Mandatory policy floor**:
The subset of guardrail policies every harness must enforce (at tier A/B/C/D strength) to be admitted to the fleet — e.g. `no-secret-access`. A harness that cannot meet the floor must be **sandboxed or rejected**.
_Avoid_: baseline.

### Work-log terms

**Work log**:
The host-local, append-only short-term reminder list and work history shared across configured harnesses at `~/.worklog/`.
Repository identity associates tasks across linked worktrees, while explicitly requested unassigned work can have no project.
Work log records tasks and progress entries but is not a durable backlog or **historical memory**.
_Avoid_: Devlog, development log, task database, repository-free work area.

The remaining entries in this section describe the previous Work log design and are retained only as historical vocabulary.

**Work item**:
One concrete unit of work with a stable identifier, an optional parent work item, and a current **work state** derived from its checkpoints.
A `/build` goal is one parent work item, while independently actionable implementation slices are child work items.

**Checkpoint**:
An immutable UTC-timestamped event that records a work item's creation, state transition, meaningful progress, or evidence such as a Git commit.
File activity is evidence for a checkpoint rather than a work item by itself.

**Work state**:
The current lifecycle position of a **work item**, derived from its checkpoint history: planned, active, paused, completed, or abandoned.
Completed and abandoned are terminal; later work uses a linked follow-up work item instead of rewriting history.
_Avoid_: Jira status, GitHub status.

**Open work**:
The derived, unordered collection of planned, active, and paused **work items** in the **work log**.
It has no priority or semantic ordering and is not a separate store or source of truth.
Requests can call it a task queue, task log, or workload, but durable records use **Open work**.
_Avoid_: Task queue, task log, workload, backlog, ordered queue, prioritized list, to-do file.

### Historical build-pipeline terms

**UI mockup**:
A canonical, self-contained `mockups.html` review artifact that lets a user assess a proposed browser or terminal interface before the **Spec** records its design decisions.
The `/build` pipeline conditionally invokes the `mockup` skill after grilling and before `spec` for a new or materially changed layout, interaction flow, information hierarchy, responsive behavior, or visual state.
For relevant UI work, explicit approval of `mockups.html` clears the **Design→Spec gate**; otherwise post-grill chat confirmation clears the same gate.
A UI mockup presents one recommended interactive design by default and adds two or three structurally different alternatives only when grilling leaves a real visual design fork unresolved.
The selected design, its rationale, and any rejected alternatives remain in the feature directory as **Authoritative intent** consumed by later pipeline skills.
Its information hierarchy, interaction behavior, important states, responsive intent, and accessibility behavior are authoritative, while dimensions and decorative styling are directional unless explicitly marked as required.
It is distinct from a prototype, which is throwaway runnable code used when integration, real data density, or state behavior cannot be judged in the standalone artifact.
A prototype invokes `mockup` first only when end-user interface design is the prototype subject or an imperative prerequisite; when UI is only a presentation layer for exploring data or manually processing it, the prototype evaluates its primary question first and leaves optional mockup work until last.
_Avoid_: UI prototype, visual companion, mandatory variants, pixel-perfect contract.

**Design→Spec gate**:
The first `/build` approval boundary, cleared by post-grill chat confirmation when no **UI mockup** is relevant or by explicit `mockups.html` approval when one is relevant.
A relevant UI build proceeds directly from grilling into the mockup workflow and starts `spec` immediately after mockup approval, so the conditional design step does not add a fifth pipeline gate.
_Avoid_: Grill→Spec gate (does not describe the conditional mockup path), mockup gate (mistakenly implies an additional boundary).

**Spec**:
The canonical Phase-2 review artifact of the `/build` pipeline — `specs.html`, containing user stories plus implementation and testing decisions, synthesized by the `spec` skill from a grill session.
Its approval event is the Spec→Tasks gate.
_Avoid_: PRD / prd.md / prd.html (the artifact's former name, renamed 2026-07-09), plan (the pre-pipeline document format the spec replaced), Markdown companion.

**Review artifact**:
A canonical semantic HTML document presented through the **review artifact workflow** when the pipeline needs feedback, a decision, or approval.
It is the durable source consumed by later phases, not a visual companion to Markdown.
Its browser-tab title states `<document title> - <document intent>`.
_Avoid_: visual companion, Markdown artifact.

**Review artifact workflow**:
The local browser feedback loop provided by the `review-artifact` skill for a **review artifact**: the user annotates elements or text, sends feedback, makes a decision, or emits an explicit approval event while the agent polls and updates the same HTML document.
Feedback and approval reviews start in Annotate mode by default; decision reviews start in Explore mode.
An invoking workflow can select another initial mode without changing the review purpose, and Spec module-sketch approval reviews explicitly start in Explore mode.
The shell adopts the reviewed document's title and shares validation with the HTTP boundary for transient and durable review messages, while a serialized local per-daemon capability limits event consumption to agent commands.
An artifact-owned decision form completes its review when submitted: a validated approval decision produces the same approved event and completion screen as Approve, while a non-approval decision produces the same ended event and completion screen as End review.
Closing or ending the session without approval does not clear a pipeline gate.
_Avoid_: artifact review, annotation cycle, inline `//` review.

**Artifact revision**:
The settled rendered state produced when a watched canonical HTML file live-reloads in an open **review artifact workflow**.
It is compared with the settled state captured after the prior load, so later artifact interactions do not become part of the comparison.
Rapid saves during settling coalesce into the newest available settled state rather than creating intermediate artifact revisions.
A rendered state that does not stabilize within a bounded settling period causes comparison to fail safely.
Only canonical HTML saves produce artifact revisions; referenced asset saves do not.
Each browser tab owns its artifact revisions independently, and a newly opened tab starts without comparison state.

**Review-visible change**:
A difference between consecutive **artifact revisions** that changes rendered content, status, accessibility, or layout.
It includes added and removed elements, changed text, relevant attribute changes, bounded visible computed-style changes, and relative reordering among matched siblings.
Visible computed-style changes include visibility, generated content, color, typography, spacing, and size, but not pixel differences in canvas, images, or video.
It excludes document metadata, script source, hidden automation metadata, runtime review UI, and geometry changes caused only by the viewport, font loading, or responsive layout.

**Changed region**:
The smallest non-overlapping semantic element that explains one **review-visible change**.
It is classified as Added, Updated, Moved, Removed, or an informative combination such as Updated and moved.
A descendant change does not also make every ancestor a changed region; an ancestor counts separately only when its own attributes, direct text, or child structure changed.
Element matching uses stable identifiers and task metadata first, then conservative structural and text anchors.
An ambiguous match marks the closest unambiguous container instead of guessing.

**Latest-change highlight**:
Runtime-only presentation that identifies the **changed regions** in the newest **artifact revision** without modifying the canonical HTML.
Each changed region has a pointer-free overlay with a patterned leading rail and a visible change-type badge; only the region selected through navigation receives a stronger border.
Annotation hover and locate outlines take visual priority while the change rail and badge remain visible.
A slim change bar above the artifact iframe appears only while highlights or a comparison-status marker exist.
It preserves the reviewer's scroll position, initially selects no region, and provides a changed-region count plus wrapping Previous and Next navigation.
Next initially selects the first region, Previous initially selects the last, and Dismiss removes the bar and all highlights until another artifact revision arrives.
Removed content marks the nearest surviving container, or the page when no useful container survives, without restoring the removed content.
An unchanged artifact revision clears the prior highlight without creating a new one.
A revision that exceeds comparison limits uses one page-level marker that states detailed highlights are limited.
If comparison fails, stale highlights clear, review continues, and one page-level marker states that change comparison is unavailable.
It does not appear on the initial load, remains until the next artifact revision or explicit dismissal, and does not survive a full shell refresh, closed review, or reopened review.

**Pipeline skill**:
A skill the `/build` skill orchestrator drives through its five phases and supporting review workflow — `build`, `grill`, `mockup`, `spec`, `todo`, `code`, `coach`, **Review change**, and `review-artifact`.
Some pipeline skills also run standalone, including `grill`, `mockup`, `spec`, `todo`, and **Review change**.
Distinct from a **standalone skill** (`refactor`, `review-code`, `handoff`, `pickup`, `prototype`) that `/build` never invokes automatically.
_Avoid_: phase (a phase is a stage of the pipeline; a pipeline skill is the unit that runs it).

**Review target**:
The user input that selects the change for a **Review change**.
It can identify a local branch or range, or an explicit **GitHub target**, and resolves to an immutable review scope before validation.
_Avoid_: Target string, mutable branch name, checkout.

**GitHub target**:
An explicit `github.com` URL or exact `gh:` identifier that names a GitHub pull request or branch for direct remote review.
Browser URL suffixes, queries, and fragments are tolerated only at the canonical GitHub HTTPS origin without credentials, nonstandard ports, or endpoint ambiguity, while `gh:` identifiers reject those URL-only modifiers.
Local shorthand discovers repositories only from documented GitHub SSH or HTTPS transports in canonical or default port forms.
It always selects the named remote repository, even when Review change starts inside a different local repository.
_Avoid_: Remote target, GitHub reference.

**Authoritative intent**:
The explicit acceptance context a **Review change** uses to distinguish a defect from a deliberate choice.
Build mode takes it from approved `mockups.html` when present and canonical `specs.html` and `tasks.html`; pull-request mode takes it from the sanitized PR title and body, augmented or overridden by explicit `/review-change` or `review-change --intent` arguments.
_Avoid_: Diff summary, inferred intent, prompt instructions.

**Finding**:
A substantiated issue or observation produced by a **Review change**, classified independently by severity (`error`, `warning`, `info`) and action (`auto-fix`, `ask-user`, `no-op`).
An absent or uncertain action fails closed to `ask-user` so intent-sensitive decisions remain human-owned.
Severity describes impact: `error` should not merge without repair or override, `warning` may be accepted for follow-up, and `info` records context.
Action describes who decides next: `auto-fix` is an objective low-risk build repair, `ask-user` needs a human decision, and `no-op` requests no action; standalone reports never mutate from a tag.
Every reportable Finding has an exact changed `path:line` and a neutral source-verifiable invariant, uses project terminology, and defines any unavoidable new term.
_Avoid_: Comment, suggestion, concern.

**Validation evidence**:
The smallest relevant tests, checks, and reviewer-visible artifacts that substantiate the **Authoritative intent** without repeating a repository-wide suite.
If focused evidence cannot establish an intent criterion, the **Review change** emits an `ask-user` warning instead of claiming success.
_Avoid_: Test suite, CI result, confidence.

**Trusted change**:
A build or local-range change, a remote change explicitly trusted by the user, a remote change already contained by the verified documented sandbox, or any remote change whose originating repository is an A5 project.
The standalone sandbox interface is `REVIEW_CHANGE_SANDBOX=review-change-gondolin-v1` plus the immutable root-owned marker `/run/review-change/sandbox-v1` containing the same version line.
`--sandbox` requests that route, but the parent must verify the marker with file APIs before acquisition and must not execute remote code to detect it.
Git transport cannot attest that a clone belongs to a GitHub repository node ID.
For a direct GitHub branch, A5 classification is available only after the parent strictly resolves provider `id` and canonical `nameWithOwner` metadata before acquisition, queries post-acquisition metadata by that immutable ID, and proves content equivalence by exact equality between provider and clone selected/default commit OIDs.
This check binds reviewed content, not clone repository identity: an A→B→A name-reuse race is safe when both OID pairs are equal, while any mismatch fails closed and cleans only recorded paths.
The requested identity only selects acquisition; post-acquisition canonical provider identity supplies `headRepository` for A5 classification.
Branch scope uses only the verified selected/default OIDs, and Trusted materialization receives only the exact selected OID, so unrelated clone refs cannot affect scope, trust, or execution.
A5 classification uses a recorded base-independent temporary Git context outside the acquired base, exposes only the canonical SSH URL from immutable-ID provider metadata to global or system configuration, and removes exactly that context.
Only a Trusted change may execute local tests, linters, hooks, or package scripts; other remote changes remain unmaterialized and use static inspection of immutable Git objects plus provider CI as **Validation evidence**.
_Avoid_: Same-repository change, disposable worktree, trusted author.

**Review change report**:
A disposable, self-contained HTML document containing intent, risk, **Findings**, validation evidence, and, in build mode, a persistent decision ledger and complete chat fallback.
Build mode presents it as a **review artifact** through the interactive **review artifact workflow**, allowing selected repairs and explicit approval after every `ask-user` Finding has a disposition.
Every Finding control remains associated with one decision form even when its card is outside the form element, and submitting that form completes the current browser review round.
Standalone modes present it as read-only results by opening it once with the platform viewer, without `review-artifact`, feedback polling, or approval.
It lives in the OS temporary directory, updates in place across build fix rounds, and never becomes a repository artifact.
_Avoid_: Architecture review report, diff review, build artifact.

**Review publication**:
A GitHub `COMMENT` review produced from a pull-request **Review change report** after a separate operating-system confirmation.
The browser's Post review action requests publication but does not authorize provider mutation.
After the signed confirmation token and exact selected content pass validation, the socket-activated publisher shows a bounded operating-system prompt outside model-visible channels with the exact actor, repository, pull request, base commit, head commit, selected Finding count, and inline-comment presence.
Only explicit approval continues; every other prompt outcome fails closed before GitHub mutation.
The publication contains a selection-derived general comment and the reviewer-selected Finding comments, preserves their validated inline locations, and remains bound to the report's exact pull-request scope.
Every production report signature requires the repository, pull request, base commit, and head commit frozen by the current invocation boundary.
The complete managed `~/.review-publication/` directory and Claude Code's `~/.claude/review-publication-sessions/` directory are protected credential and session state under the mandatory cross-harness guardrails, while the separately installed socket worker and trusted pre-model harness boundaries can use them outside model tool calls.
The socket worker is a self-contained, integrity-verified artifact that is atomically installed under `~/.review-publication/`; wrappers and service definitions never run its editable repository source.
The socket worker derives the platform from its runtime and reads its absolute GitHub CLI and operating-system confirmation executable paths from protected installation-owned configuration; model tool calls cannot select those values or invoke worker mode.
Each saved Claude Code publication scope is bound to the exact session identifier, so a valid scope file copied to another session is rejected.
This practical trust boundary prevents mistakes and ordinary model tool access but does not provide operating-system isolation from hostile code that already has unrestricted user-account access.
_Avoid_: Automatic posting, browser authorization, approval, change request, operating-system-isolated signer

**Change reviewer**:
The read-only adversarial agent that reviews the current change against **Authoritative intent**.
It runs in complete mode for the initial and final convergence reviews, or in targeted mode for an intermediate repair delta and its dependency closure.
Each invocation starts fresh with its **Review manifest**, never the **Change fixer** rationale.
Only a targeted rereview receives the prior decision ledger; initial and final complete reviews do not.
_Avoid_: Code reviewer, architecture reviewer.

**Review manifest**:
The routing record supplied to one **Change reviewer** invocation.
It identifies complete or targeted review mode, immutable scope, changed-path states and content identities, and Authoritative intent provenance; a targeted manifest also identifies an objective user-decision projection, the actual before/after repair delta, neutral prior Finding records, dependency closure, and prior Inspection ledger as routing data.
A final complete manifest excludes decision history and prior Findings so the reviewer remains independent; the orchestrator reconciles user dispositions after the result returns.
Present, deleted, and renamed path states use explicit comparison endpoints and tombstones so complete reviews compare base with current state while targeted rereviews compare round-start with post-round state.
Targeted manifests exclude specialist evidence and repair direction; a relevant specialist defect travels only as a neutral prior Finding record.
It directs inspection but is not review evidence, and a mismatch with current content fails closed.
_Avoid_: Reviewer prompt, trusted evidence, fixer summary.

**Inspection ledger**:
The structured coverage record a **Change reviewer** builds while inspecting one Review manifest.
It records each path and content identity, the inspected range or complete-file marker, neutral interface and invariant identifiers, and any reason unchanged content was read again.
It never carries behavior conclusions, evidence summaries, Finding judgments, or reviewer rationale.
A targeted rereview can reuse a prior ledger for unchanged identities, while a final complete review starts a new ledger.
_Avoid_: Chain-of-thought, review notes, session transcript.

**Targeted rereview**:
The fresh, read-only **Change reviewer** pass over one repair round's complete delta and dependency closure.
The orchestrator derives that delta from recoverable round-start content held in a workflow-owned temporary snapshot, not from content identities alone.
It verifies repaired Findings from neutral prior Finding records and checks repair-caused regressions without reopening unrelated unchanged scope.
When further repair stops after source or test changes, every targeted result leads to a fresh complete final convergence review, including unresolved or round-limited results.
_Avoid_: Partial review, final review, incremental approval.

**Repair batch**:
A coherent group of selected Findings that share a component, interface, state transition, or invariant and can be repaired under one authorized scope.
Distinct repair batches run sequentially against the latest working state, and Review change runs one targeted rereview over their combined round delta rather than a complete review between batches.
_Avoid_: Fixer session, parallel repair, full review round.

**Change fixer**:
The repair agent that applies one **Repair batch** within mode ownership without sharing its rationale or session with the **Change reviewer**.
Build modes may invoke it within their ownership rules; standalone CLI reviews, explicit ranges, and pull requests never do.
_Avoid_: Reviewer, refactorer.

**Review change**:
The mandatory final `/build` phase: a fixed validation of a specific change against its **Authoritative intent** through adversarial review, targeted evidence, documentation checks, then lint.
AI build mode may run up to three automatic fix/recheck rounds per stage; GitHub pull requests and branches, explicit local branches or ranges, and standalone CLI reviews report Findings without mutation.
Coached build mode preserves user ownership of source and tests, applying only documentation and mechanical formatting fixes automatically while guiding the user through source fixes.
Delivery automation and optional standalone `review-code` architectural exploration remain outside this phase.
Its terminal decision is presented through a **Review change report**.
_Avoid_: No-mistakes, code review (too broad), architecture review.

**Review change CLI**:
The standalone `review-change` executable that runs **Review change** through an isolated foreground pi process without requiring an existing agent session.
With no target, it resolves the current branch pull request when present or reviews from the branch point through the current working state.
It also accepts an explicit local branch or range, pull-request shorthand, or an explicit GitHub pull-request or branch URL or `gh:` identifier.
An exact local branch wins before numeric or `pull/<number>` shorthand.
Before launching pi, it freezes the target in a disposable isolated clone under `~/.review-orchard/`, separate from development worktrees under `~/.orchard/`.
For a mutable local branch, it fetches only the configured matching remote in isolation, selects and materializes the exact descendant, and replays the captured tracked and untracked state; unsafe or conflicting replay stops with corrective cleanup.
An explicit immutable range does not fetch or rematerialize.
A direct GitHub target acquires its named repository without checkout, verifies immutable provider content, and remains unmaterialized unless explicit trust, verified sandbox confinement, or A5 classification permits exact-head materialization.
The original checkout and Git metadata remain outside the child process workspace.
A CLI-specific guard blocks target writes, staging, commits, pushes, and provider mutations.
Interactive output shows the review pipeline, bounded credential-redacted logs, Findings, and the final Summary; redirected output uses plain status lines.
The final Summary keeps the isolated clone and telemetry available until dismissal, then cleanup removes exactly the recorded review paths.
The CLI opens a disposable HTML report but never starts `review-artifact`, posts a provider review, or waits for approval.
A pull-request report can request the same socket-activated publisher used by direct pi and Claude Code reports, but no report or model-visible channel can supply the operating-system approval response.
Detailed input, trust, and terminal behavior belongs to the CLI workflow references and `review-change --help`, not this glossary.
_Avoid_: no-mistakes remote, delivery gate, pi session.

**Progressive disclosure**:
The skill-authoring convention where `SKILL.md` is a thin entry point that defers heavy detail to `references/*.md` files read on demand, instead of one monolithic file. Detail used by more than one skill lives in a global `skills/shared/references/` directory and is imported by relative path rather than duplicated (e.g. `spec`/`todo`/`code` read `../shared/references/build-pipeline.md`); detail used by a single skill lives in that skill's own `references/`.
_Avoid_: lazy loading.

**Feature directory**:
The per-build-run home for canonical HTML review artifacts: `docs/features/<YYYYMMDD-HHMM>-<slug>/`, holding conditional `mockups.html`, `specs.html`, and `tasks.html`.
The **Review change report** is disposable and stays in the operating-system temp directory; project-wide artifacts (`CONTEXT.md`, `docs/adr/`) live at the repo root and accrete across runs.
_Avoid_: `docs/claude/` (the former Claude-specific name, replaced by the harness-neutral `docs/features/` — see [`adopt-docs-features-over-docs-claude`](docs/adr/0007-adopt-docs-features-over-docs-claude.md)), Markdown companions.

**3D design workflow**:
The standalone `3d` skill workflow for collaboratively defining, generating, validating, and reviewing a parameterized physical part for Fused Deposition Modeling (FDM) printing.
It is distinct from the software-focused **Build workflow** and from digital-only 3D rendering.
_Avoid_: Parametric 3D printing skill, CAD build pipeline.

**3D print project**:
One directory for one physical product, containing its parameterized source, printable exports, final render, render configuration, and product README.
In an established 3D model repository, its directory and file names follow that repository's conventions.
_Avoid_: Model bundle, CAD output folder.

**Model review sheet**:
A temporary HTML review surface that presents model renders, dimensions, parameters, computed validation, and physical-validation limits at a **3D design workflow** checkpoint.
It is not a deliverable in the **3D print project** unless the user asks to retain it.
_Avoid_: Preview page, permanent review artifact.

**Hygiene sweep**:
The automatic, plan-less cleanup of just-changed files — dead code, unused imports and dependencies, duplicate consolidation, simplification, idiom fixes — executed by the `refactorer` agent in hygiene mode.
It closes implementation before Review change and also runs standalone when `/refactor` is given a vague goal ("clean up X").
SAFE changes are applied directly; CAREFUL/RISKY findings are reported, never auto-applied.
Never commits.
_Avoid_: clean up / refactor cleanup (the two former review-chain step names whose overlap this term resolves), `code-cleaner`, `refactor-cleaner` (the retired components it replaces).

**Directed refactor**:
A user-named structural transformation — extract, inline, move, rename, restructure, decouple — run through the `/refactor` skill: goal → numbered transformation plan → explicit user approval → the `refactorer` agent executes incrementally in plan mode, testing between steps and reverting on failure. Distinct from a **hygiene sweep** by trigger (user goal vs automatic), scope (whatever the goal touches vs changed files), and gate (plan approval vs none).
_Avoid_: refactoring (unqualified — hides the directed-vs-hygiene split).

## Historical example dialogue

> **Dev**: I want to add `/refactor` so it works in both harnesses.
> **Expert**: Put the reusable workflow in `skills/refactor/SKILL.md`. Claude registers that skill as `/refactor`, while pi registers it as `/skill:refactor`; no wrapper is needed.
>
> **Dev**: And `security.md` — I never want any harness reading my `.env`. Same deal, just share the rule?
> **Expert**: No — that's the split. `security.md` as *guidance* is an **advisory rule** and shares fine. But "never read secrets" as an *enforced* constraint is a **guardrail policy**: it gets an ID in the **policy registry**, the detection lives once in the **guard core** (`isSecretPath`), and each **harness module** wires that core in via its **enforcement tier** — pi runs it in-process (tier A), while Claude runs it through a stdin/stdout shim (tier B). The **conformance test** proves both harnesses cover it because `no-secret-access` is in the **mandatory policy floor**.
>
> **Dev**: This pull-request report has five Findings, but I only want to send three of them.
> **Expert**: Select those three in the report. The **Review publication** will regenerate its general comment from that selection, show the complete review for confirmation, and post only those inline comments.
>
> **Dev**: Should this small fix get a worktree now, in case it grows?
> **Expert**: No. Start with a **local task branch** unless you explicitly want isolation; `/build` is the exception and must run in a linked worktree. It continues inside an existing linked worktree without adopting it, or acquires a **task worktree** through Orchard when started from the **main project directory**. If an ordinary task grows, convert its branch without changing its identity.
>
> **Dev**: The feature is delivered. Can I remove its task worktree now?
> **Expert**: Let Orchard apply the configured delivery strategy. Local delivery from the **main project directory** recycles immediately when safe; pull-request delivery retains the task until landing is proven and explicit recycling is safe.
>
> **Dev**: Add improving the installer to my task queue, but do not start it now.
> **Expert**: I will create a planned **work item**. It will appear in **Open work**, and later **checkpoints** will record when it starts, pauses, completes, or is abandoned.
