---
name: grill
description: Work through an idea collaboratively before implementation, using focused questions, recommendations, and local domain and architecture records.
---

# Grill

Understand what the user wants and investigate the relevant code and documentation.
Find facts yourself; ask the user to settle intent and trade-offs.

Use this skill proactively when a consequential choice needs exploration.
Ask focused questions with a recommendation and its main reason. Batch a few only if their answers cannot change the other questions.
Settle foundational choices before questions that depend on them.
Use concrete scenarios to challenge assumptions and expose missing behavior.
Do not keep interviewing once the important choices are clear enough to proceed.
Use a session checklist only when an agreed investigation has several meaningful steps, not for every question.
Prefer available native task-list tools, otherwise a concise list in ordinary chat; the list does not authorize implementation.
Use the structured-question tool for a concrete choice when selectable options help. Include brief trade-offs and a free-text alternative.
Use ordinary chat for open discussion or for a batch when the tool only supports one question.
Respect cancellation without assuming an answer or reopening the question automatically.

Read `documentation.md` from the shared rule directory. Resolve ambiguous terms and durable choices within this conversation, not as a second interview.
Write agreed domain knowledge to local context files and significant architecture decisions to Markdown ADRs as they become clear.
Distinguish current behavior from proposed behavior.

Suggest a mockup, prototype, or specialist review when it would answer a real open question.
Explain the question it would answer; do not make it a prerequisite or silently import the old agent catalog.

Finish with a concise summary of agreements and any open questions.
Use [worklog](../worklog/SKILL.md) for one meaningful-progress entry when the discussion has advanced a task or project, not for every answer.
Discussion does not itself start implementation or a queued task.
Use `spec` when several tasks need a shared behavior contract or examples would prevent a costly misunderstanding. Otherwise keep acceptance criteria in chat or the Worklog task. Do not make a spec a required phase.
