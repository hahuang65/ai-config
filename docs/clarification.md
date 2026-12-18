# Clarification questions

Use structured questions to settle requirements and preferences, not to add workflow approval gates.
Use them for real choices in `grill`, `spec`, or ordinary development, not for routine checkpoints.
Use ordinary chat when the host has no question tool or its UI is unavailable.
Cancellation leaves the question unresolved.
Do not invent an answer or reopen it automatically.

## Native interfaces

Claude uses its native `AskUserQuestion`, explicitly allowed by the package.
An approved installation retires the formerly owned denial, but independent deny rules can still block it.

Pi provides the owned `ask_user_question` tool from [source](../harnesses/pi/ask-user-question.ts).
The installer links its generated bundle at `~/.pi/agent/extensions/ask-user-question.ts`.
Single questions use native `select` and `input` in TUI and RPC. A batch uses a terminal questionnaire or sequential RPC selectors.
Trade-offs appear in the wrapped dialog title, with short numbered choices below.
A single choice question includes **Type my own answer...**.
Omit `options` for a single open text question instead of inventing alternatives.

Example model-call arguments:

```json
{
  "questions": [
    {
      "question": "Where should the prototype store its data?",
      "options": [
        {"label": "SQLite (recommended)", "description": "Simple local setup; one writer."},
        {"label": "Postgres", "description": "Shared writes; requires a service."}
      ]
    }
  ]
}
```

The `questions` list accepts one to four entries.
One entry opens the single-question dialog. For two or more entries, each question must have two to four choices.
Each batch question has one selected answer or **Follow up with chat**.
Submit returns the full set, with deferred questions marked `follow_up`; do not treat these as answers or checkpoints.
It runs sequentially and is `model-only`, so codemode scripts and nested tool calls cannot invoke it.
Headless sessions withdraw its declaration; stale execution returns `unavailable` without opening a dialog.
Pi owns the native dialog lifecycle, and the tool publishes no extension events.
The tool starts no processes, opens no external editor, and adds no answer channel, service, or separate state store.
Normal tool results remain in the conversation, so do not request secrets.
With the separate `AI_JEV_SCOPE=1` opt-in, successful owned dialogs also append branch-local native clarification records for [scope objections](jev-assistance.md).
These records survive reopening, do not add user-role messages, and do not change any authorization gate.

## Results and limits

Pi returns the same data in model-facing JSON text, `details`, and `structuredContent`, with a declared output schema:

- `answered`: the question and an `answer` containing either `kind: "choice"`, a zero-based `index`, and `label`, or `kind: "text"` and `text`.
- `cancelled`: the question and `reason` of `dismissed`, `empty`, or `aborted`. No answer is supplied.
- `unavailable`: the question and `reason` of `no_ui`, `ui_error`, or `invalid_response`. Ask in ordinary chat if clarification is still needed.

Dialog calls receive the tool's abort signal, and late answers after cancellation are discarded.
Question and choice sizes are schema-bounded; custom answers are limited to 4000 UTF-16 code units.
Invalid client responses are not accepted as answers, terminal controls are neutralized for display, and private UI exceptions are not returned.

Question answers do not replace revision-bound whole-document approval, retained finding decisions, or exact publication confirmation.
They do not authorize staging, commits, live installation, delivery, or publication, and do not transfer implementation ownership in coaching.
RPC clients and trusted extensions can automate UI interactions; this is not proof of human presence.
Batch choices are single-select. The checkbox defers only its question, and the agent follows up in ordinary chat. No previews, notes, or separate answer channels.

## Verification

`test/package-pi-questions.test.ts` uses disposable manifest links, controlled TUI/RPC dialog responses, schema checks, and source-to-bundle parity.
It verifies that choice and custom-text dialogs do not publish events on the shared extension bus.
It also captures the tool declaration serialized by the installed Pi Anthropic adapter without contacting Anthropic.
Installer tests cover recorded upgrades, preservation of personal settings/extensions, and refusal to adopt an unowned matching file.
These tests do not establish live installation, keyboard layout, or a real RPC client's rendering or response transport.
