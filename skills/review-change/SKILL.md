---
name: review-change
description: Run a fresh, isolated review of the whole task, or a specified change or pull request.
---

# Review a change

Use the package's standalone Rust reviewer, never the old review runtime. Resolve `../../tools/evaluation/target/release/review-change` from this skill's source path. Select the engine matching the current host; do not fall back to another engine if it fails.

```text
review-change --repo ABSOLUTE_CHECKOUT --engine ENGINE --intent TEXT --json
review-change review local --repo ABSOLUTE_CHECKOUT --engine ENGINE --intent TEXT --json
review-change BASE..HEAD --repo ABSOLUTE_CHECKOUT --engine ENGINE --intent TEXT --json
review-change PR_URL --engine ENGINE --intent TEXT --json
```

No subject covers the current branch and outstanding changes since the merge base with trunk. Use `review local` for changes since HEAD only, or a range for committed changes only. Verify that the selected scope covers the whole intended task and excludes unrelated changes. Use the [CLI contract](../../docs/review-change-cli.md) for unusual targets or runner errors.

Give the reviewer the reason for the change, intended behavior, observed relevant checks, and known facts about users, data, and deployment. Do not send the implementation conversation or its conclusions. The reviewer reads frozen evidence and cannot execute it. Report concrete defects and distinct optional simplifications briefly; mention only material gaps in evidence. An unavailable review is incomplete, not clean.

Read the result and retained report. Summarize a clean result on one line. For browser interaction, read and follow [review-artifact](../review-artifact/SKILL.md) with `open REPORT.html --findings REPORT.json`. Return control after opening it. Accept authorizes repairing that finding only. Reject and undecided findings authorize no repairs. Never submit accept/reject events yourself. Verify selected repairs and get a fresh review of the changed scope.

Never rewrite the retained report to change decisions. Use the owned revision interface for wording changes. PR reports never authorize repairs. Only the human can select and confirm exact publication in the browser. Do not post or change publication selections through model tools.
