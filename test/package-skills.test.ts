import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import manifest from "../manifest.json";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = join(root, "skills");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const required = manifest.links.filter(link => link.destination.startsWith(".pi/agent/skills/"))
  .map(link => link.target.slice("skills/".length));

for (const skill of required) {
  test(`${skill} uses current package paths and valid local references`, () => {
    const path = join(directory, skill, "SKILL.md");
    const text = readFileSync(path, "utf8");
    expect(text).toMatch(new RegExp(`^---\\nname: ${skill}\\n`, "m"));
    expect(text).not.toContain("~/.dotfiles/ai");
    expect(text).not.toContain("Automatic skill discovery remains disabled");
    for (const [, reference] of text.matchAll(/\]\((\.\.?\/[^)#]+)(?:#[^)]*)?\)/g)) {
      expect(existsSync(resolve(dirname(path), reference)), reference).toBe(true);
    }
  });
}

test("skills and advisory rules remain shared across hosts", () => {
  for (const area of ["skills", "rules"]) {
    for (const entry of new Bun.Glob("**/*.md").scanSync({ cwd: join(root, area) })) {
      expect(read(join(area, entry))).not.toMatch(/\b(?:Claude Code|Pi)\b|--engine (?:claude|pi)\b|pi-handoff-/);
    }
  }
  expect(readdirSync(directory).filter(name => !name.startsWith(".")).sort()).toEqual(required.sort());
});

test("plain chat retains test-first verification, fresh review, and scoped delegation", () => {
  const baseline = read("baseline.md");
  for (const rule of ["every change", "one writer per checkout", "including implementation",
    "Use a checklist only when it helps", "what a compatibility measure", "Rerun affected checks and review"]) {
    expect(baseline).toContain(rule);
  }
  const testing = read("rules/testing.md");
  expect(testing).toContain("a coherent batch fail for the expected reason");
  expect(testing).toContain("an existing test that reproduces the bug or write a new regression test");
  expect(testing).toContain("Do not run a full commit gate twice");
});

test("coding style preserves the reuse order and size is only a signal", () => {
  const style = read("rules/coding-style.md");
  const choices = [...style.matchAll(/^\d+\. (.+)$/gm)].map(match => match[1]);
  expect(choices).toHaveLength(4);
  for (const [index, text] of ["repository", "Standard library or native platform", "Dependencies already present", "Small new code"].entries()) {
    expect(choices[index]).toContain(text);
  }
  expect(style).toContain("signals, not limits");
  expect(style).toContain("validation, error handling, security, and accessibility");
  expect(style).toContain("Never hardcode values for pre-existing infrastructure in Terraform blocks.");
});

test("worktree navigation and context handoff do not imply delivery or deletion", () => {
  const baseline = read("baseline.md");
  expect(baseline).toContain("Default to a named task worktree");
  expect(baseline).toContain("including directly on an allowed integration branch");
  expect(baseline).toContain("Do not stage, commit, push, or deliver unless");
  const worktree = read("skills/worktree/SKILL.md");
  expect(worktree).toContain("does not copy or reset source changes");
  expect(worktree).toContain("Use `handoff` and `pickup`");
  expect(worktree).toContain("only when the user expressly discards an exact task");
  const handoff = read("skills/handoff/SKILL.md");
  expect(handoff).toContain("using the pickup skill from the intended implementation project, supplying the handoff path");
  expect(handoff).not.toContain("/skill:pickup");
});

test("clear reminders remain visible while task details are opt-in", () => {
  const text = read("skills/worklog/SKILL.md");
  expect(text).toContain("empty invocation runs `wl --json`");
  expect(text).toContain("with only ID, status, and objective");
  expect(text).toContain("Do not show private working details or milestone history");
  expect(text).toContain("Capture clear later-work reminders");
});

test("review scopes and human decisions remain explicit", () => {
  const change = read("skills/review-change/SKILL.md");
  for (const text of ["--engine ENGINE", "matching the current host", "do not fall back", "whole intended task",
    "open REPORT.html --findings REPORT.json", "Accept authorizes repairing that finding only", "Never submit accept/reject events yourself",
    "Never rewrite the retained report", "Only the human can select and confirm exact publication"]) expect(change).toContain(text);
  const artifact = read("skills/review-artifact/SKILL.md");
  for (const text of ["render-diagram", "finding_review.report_digest", "finding_review.needs_review", "A wake-up itself grants no approval",
    "Act only on the claimed durable event", "last processed cursor", "no inactivity cutoff",
    "Run `open` as its own command and leave its output unfiltered"]) expect(artifact).toContain(text);
});
