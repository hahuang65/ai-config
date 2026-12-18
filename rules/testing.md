---
description: Read before planning, writing, or changing tests.
---

# Testing

For a feature, make one test or a coherent batch fail for the expected reason, implement until green, then refactor as needed and recheck.
For a bug fix, run an existing test that reproduces the bug or write a new regression test. See it fail before fixing the bug, then make it pass and refactor as needed.
Cover observable outcomes, not private implementation details. Do not invent a new behavior test for a wording-only change.
During development, run focused checks plus the checks the project requires at that point. Do not run a full commit gate twice when the project hook will run it.
Write readable tests that show human intent through scenario, action, and outcome.
Keep tests independent; share setup only when it improves clarity.
Follow the existing test organization and ecosystem.
Never delete or weaken other tests merely to make a change pass.
Ask the user to decide when expectations conflict.
If meaningful automation is not possible, agree on alternative evidence with the user.
