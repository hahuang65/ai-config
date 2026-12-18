import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("commit retains explicit authority, consumes the normal check gate, and logs only tracked work", () => {
  const skill = read("skills/commit/SKILL.md");
  for (const text of ["name: commit", "global instruction symlink target", "~/.gitmessage", "wl progress ID",
    "only when the user explicitly requests", "git diff --cached", "Always run the required project checks for each commit",
    "Never use earlier verification to skip this commit's checks", "normal pre-commit hook", "Commit success alone is not proof"]) {
    expect(skill).toContain(text);
  }
  expect(skill).not.toContain("~/.dotfiles/ai");
  expect(skill).not.toContain("pi-minimal");
});

test("the Git rule retains A5 and parent-repository staging protections", () => {
  const rule = read("rules/git-commit.md");
  expect(rule).toContain("global or system Git configuration");
  expect(rule).toContain("Repository-local configuration cannot grant A5 status");
  for (const path of ["CONTEXT.md", "docs/adr/**", "docs/features/**", "domain-documentation.json", "~/.dotfiles", "~/.gitmessage"]) {
    expect(rule).toContain(path);
  }
  expect(rule).not.toContain("~/.dotfiles/ai");
});
