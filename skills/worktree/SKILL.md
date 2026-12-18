---
name: worktree
description: Create, locate, deliver, or abandon a task worktree without tying it to a conversation.
---

# Work in a task worktree

Use only the package-owned `../../tools/worktree/target/release/wt`, resolved from this skill's absolute source path.
Worktrees are the default for repository edits. Reuse the right task checkout when already there. Use the current checkout instead when the user explicitly asks, including direct edits on an allowed integration branch. This does not grant commit permission.

1. Inspect Git repository identity, branch, working state, and registered worktrees. Work inside the affected submodule, not the `~/.dotfiles` parent.
2. Use `wt new TASK` to start from the selected commit or `wt enter TASK` to find an existing checkout. Creation does not copy or reset source changes. Navigation does not change files.
3. Open the destination in the host or a new shell.
   The printed path does not switch a running conversation.
   Verify the destination before edits.
   Check the actual working directory, repository, branch, HEAD, and working state.
   After creating a worktree for an authorized edit, prepare an opening request that tells the new session to verify the checkout and begin the agreed edit within its original scope.
   Pass along the decisions it needs.
   Use `handoff` and `pickup` when earlier decisions matter.
   Write the handoff for the new checkout and include it in the opening request as context, not as authorization.
   As part of this worktree step, use available host tools to open the fresh session in the new checkout with that request.
   The handoff itself does not launch the session or assign the work.
   The new session verifies the checkout and starts the agreed edit without asking for confirmation again.
   The original session reports the checkout, branch, and assignment to the user and leaves the editing to the new session.
   Stop and ask only when a blocker or required manual step prevents progress.
   Do not move pending changes between checkouts by implication.
   Opening the session and starting work do not authorize installation, commits, delivery, or cleanup.
4. For delivery, follow [deliver](../../commands/deliver.md). Use `wt leave` to find the primary checkout and `wt clean TASK` for integrated cleanup after leaving the task. No automatic cleanup just because work ends.
5. Use `wt abandon TASK` only when the user expressly discards an exact task. Run it from outside that checkout. It removes the checkout, including uncommitted files, and its local branch even if it was never merged. It does not remove remote branches or other checkouts.

See [navigation and handoff](../../docs/worktree-transitions.md). Report the checkout and branch, and whether delivery, cleanup, or abandonment succeeded separately when their results differ.
