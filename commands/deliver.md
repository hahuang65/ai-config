---
description: Verify and deliver one local task through its repository's integration policy.
argument-hint: "[exact-task-name]"
---

# Deliver a task

An explicit delivery request authorizes committing the selected task, rebasing it, resolving its conflicts, verifying the result, integrating locally, and cleaning the integrated task. It never authorizes pushing or abandoning a task.

1. Identify the exact task and its integration branch with `wt list --json` and Git. Do not deliver the `~/.dotfiles` parent or include unrelated changes. Use `wt.delivery` when configured; otherwise prefer local delivery except for A5 projects, which use GitHub delivery.
2. Inspect the selected checkout for an active Git operation.
   If a rebase is in progress, use `resolve-conflicts` before considering a new commit. Do not start a second rebase while it is active.
   Stop for any other active or uncertain Git operation.
   Once no Git operation is active, check the task state again. If needed, invoke `commit` for the selected work.
   Rebase onto the intended current local integration tip if the task does not already contain it. If that rebase hits a conflict, use `resolve-conflicts` to continue it. Preserve both changes' intent. Ask when their intended behavior conflicts.
3. Reuse successful checks when the tested files and other relevant inputs are unchanged. A rewritten commit ID alone does not invalidate source-only checks. Rerun checks that depend on changed metadata or configuration. Verify a different rebased tree before integration, including this package's full gate if its files changed. Do not assume what an earlier hook tested.
   Use `review-change` for a needed authorized review. Reuse current review evidence for unchanged source and intent. Stop before integration if required checks or review fail or remain incomplete.
4. For local delivery, confirm the primary checkout is clean and on the verified integration branch. Run `git merge --ff-only` to the tested task tip and confirm the resulting tip equals it. Do not force integration. For GitHub delivery, retain the branch and checkout. PR preparation is not integration and does not authorize cleanup.
5. After local integration, use `wt clean TASK` from outside the task checkout. If the current session is still there, report delivery as complete and use `handoff` / `pickup` if context is needed in a new session. Keep the checkout until you have actually left it. Report integration and cleanup separately.

When practical, update the base before the final verification pass so it tests the version being integrated. Do not bypass commit hooks or repeat valid checks solely because integration is a separate action.
