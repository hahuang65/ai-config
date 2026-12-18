# Worktree navigation and handoff

WT manages Git checkouts, not sessions. Creating a task checks out a commit without changing or moving any files in the source checkout. Looking up either checkout is independent of dirty files or a saved conversation.

- `wt new TASK` creates a worktree and prints its path. `wt enter TASK` prints the path of an existing task, including during a paused rebase of its recorded branch. `wt leave` prints the primary path.
- Open the returned directory in your shell, coding harness, or front end. The optional Bash function can change the calling shell's directory; it cannot change a running conversation.
- Start fresh for a straightforward task. When a discussion matters, write a [handoff](../skills/handoff/SKILL.md) for the destination checkout, open it, then use [pickup](../skills/pickup/SKILL.md) with that handoff. Do not transfer the transcript or assume a saved session owns the checkout.

Verify the actual destination before editing or cleaning. `wt clean TASK` is for integrated work. Run it after leaving the selected worktree. `wt abandon TASK` explicitly discards the selected checkout and its local branch without integration, including during a verified rebase of that branch. It retains a branch that moves while removal is in progress and never removes remote branches.

Browser review feedback is independent of WT. It can wake the original conversation where the harness supports it; changing checkout does not retarget review feedback to a new editing session.
