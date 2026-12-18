---
name: spec
description: Write a concise HTML specification grounded in the discussion and code, then review its behavior, scope, and testing approach in the browser.
---

# Spec

Use a spec when several tasks need a shared behavior contract or worked examples would prevent a costly misunderstanding. Use a Worklog task or chat when it is enough. Link to a separate spec from its tasks, rather than duplicating it.
For substantial work, an optional session checklist can track research, drafting, and review using available native task-list tools or ordinary chat.
Track progress rather than copying the specification into a second model; checklist completion is not whole-document approval.
Read the relevant local context files, ADRs, and code.
Suggest grilling, a mockup, or specialist consultation when it would resolve important uncertainty, but do not require these for every spec.
Ask targeted questions when essential intent is missing.
Use an available structured-question tool for requirements choices, with trade-offs, a recommendation, and a free-text alternative.
Use ordinary chat when the tool is absent or unavailable.
These answers are clarification, not whole-document approval.
Use the shared `documentation.md` rule for domain terms and significant architecture choices.

Write one spec in the project's normal format. Use semantic HTML when browser feedback or a diagram is useful. Do not keep a parallel Markdown or HTML copy.
Use plain language and a readable layout with clear headings and stable section identifiers.
Include only what helps the reader:

- The problem, goal, and expected behavior.
- Important examples and acceptance criteria.
- Scope exclusions and remaining questions.
- Module boundaries and interfaces where they matter.
- How public behavior and failure cases will be tested.
- References to relevant context and ADRs instead of copying them.

Keep examples and file paths when they clarify the design.
Do not bury uncertainty or make unsupported promises.
Use [review-artifact](../review-artifact/SKILL.md) for browser feedback when useful, or for explicit whole-document approval when requested. Optional diagrams can use its renderer. Apply feedback to the same file.
If the review tool is unavailable, report that limit and do not claim a browser review or approval occurred.

Approval covers the reviewed spec, not automatic implementation, task creation, or delivery.
After review, summarize its outcome and use [worklog](../worklog/SKILL.md) for meaningful progress without marking implementation complete.
