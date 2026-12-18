import { expect, test } from "bun:test";
import manifest from "../manifest.json";

const skills = ["3d", "commit", "grill", "handoff", "pickup", "resolve-conflicts", "review-artifact", "review-change", "spec", "worklog", "worktree"];

test("the lean manifest retains the useful workflows without installing duplicate ones", () => {
  for (const prefix of [".claude/skills/", ".pi/agent/skills/"]) {
    const names = manifest.links.filter(link => link.destination.startsWith(prefix)).map(link => link.destination.slice(prefix.length));
    expect(names.sort()).toEqual(skills);
  }
});

test("worktree navigation, Worklog task capture, and checklists do not require native adapters", () => {
  const destinations = manifest.links.map(link => link.destination);
  for (const obsolete of [".claude/hooks/worktree.ts", ".pi/agent/extensions/worktree.ts",
    ".pi/agent/extensions/worklog.ts", ".pi/agent/extensions/todo.ts"]) {
    expect(destinations).not.toContain(obsolete);
  }
  expect(JSON.stringify(manifest.settings)).not.toContain("hooks/worktree.ts");
  for (const retained of [".local/bin/wt", ".local/bin/wl", ".local/bin/review-change", ".claude/hooks/review-feedback.ts",
    ".pi/agent/extensions/review-feedback.ts", ".pi/agent/extensions/guard-policies.ts", ".pi/agent/extensions/lsp.ts",
    ".pi/agent/extensions/ask-user-question.ts"]) {
    expect(destinations).toContain(retained);
  }
});
