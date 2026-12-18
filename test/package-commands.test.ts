import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import manifest from "../manifest.json";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the shared deliver and rebase commands handle conflicts without an implicit push", () => {
  for (const name of ["deliver", "rebase"]) {
    const target = `commands/${name}.md`;
    for (const destination of [`.claude/commands/${name}.md`, `.pi/agent/prompts/${name}.md`]) {
      expect(manifest.links).toContainEqual({ destination, target });
    }
    const instructions = read(target);
    expect(instructions).toContain("resolve-conflicts");
    expect(instructions).not.toMatch(/orchard|~\/.dotfiles\/ai/i);
    expect(instructions).toMatch(/never (?:push|authorizes pushing)/i);
  }
});

test("delivery routes an active rebase before considering a new commit", () => {
  const delivery = read("commands/deliver.md");
  const check = delivery.indexOf("Inspect the selected checkout for an active Git operation");
  const resolution = delivery.indexOf("use `resolve-conflicts` before considering a new commit");
  const commit = delivery.indexOf("invoke `commit`");
  expect(check).toBeGreaterThan(-1);
  expect(resolution).toBeGreaterThan(check);
  expect(commit).toBeGreaterThan(resolution);
  expect(delivery).toContain("Stop for any other active or uncertain Git operation");
});

test("delivery preserves verification, fast-forward and cleanup boundaries", () => {
  const delivery = read("commands/deliver.md");
  for (const line of ["Stop before integration if required checks or review fail or remain incomplete",
    "git merge --ff-only", "resulting tip equals it", "Use `review-change` for a needed authorized review",
    "Reuse current review evidence for unchanged source and intent", "`wt clean TASK` from outside the task checkout",
    "PR preparation is not integration and does not authorize cleanup", "Do not bypass commit hooks"]) expect(delivery).toContain(line);
});

test("rebase and delivery reuse checks for unchanged inputs rather than unchanged commit IDs only", () => {
  const delivery = read("commands/deliver.md");
  expect(delivery).toContain("tested files and other relevant inputs are unchanged");
  expect(delivery).toContain("A rewritten commit ID alone does not invalidate source-only checks");
  expect(delivery).toContain("Verify a different rebased tree before integration");
  const rebase = read("commands/rebase.md");
  expect(rebase).toContain("Reuse checks for the tested file tree when their inputs are unchanged");
  expect(rebase).toContain("Verify a different file tree before integration");
  expect(rebase).toContain("A real-provider `review-change` is a separate workflow");
  expect(rebase).toContain("Never push, delete a branch, integrate, or clean a worktree here");
});
