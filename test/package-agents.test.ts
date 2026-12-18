import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const agents = fileURLToPath(new URL("../agents/", import.meta.url));
const retiredRoles = ["architecture-reviewer", "change-fixer", "refactorer", "tdd-guide"];
const names = ["api-designer", "change-reviewer", "database-reviewer",
  "fact-checker", "frontend-architect"];

test("Claude-discovered specialists expose read-only tools instead of inheriting edit and shell tools", () => {
  for (const name of names) {
    const body = readFileSync(join(agents, `${name}.md`), "utf8");
    const header = body.split("\n---\n", 1)[0];
    expect(header).toContain('tools: ["Read", "Grep", "Glob"]');
  }
});

test("an ordinary change-reviewer agent cannot claim the restricted review workflow", () => {
  const body = readFileSync(join(agents, "change-reviewer.md"), "utf8");
  expect(body).toContain("Ordinary agent discovery does not provide a frozen review snapshot");
  expect(body).toContain("review-change skill");
  expect(body).toContain("not a verified change review");
});

test("change reviewer discovery advertises consultation and the required review route", () => {
  const role = readFileSync(join(agents, "change-reviewer.md"), "utf8");
  const description = role.match(/^description: (.+)$/m)?.[1] ?? "";
  expect(description).toContain("Ordinary invocation is consultation, not a verified change review");
  expect(description).toContain("use the review-change skill");
  expect(role).toContain("When a frozen snapshot is supplied");
  expect(role).toContain("Otherwise, use the caller's task scope and source paths for consultation");
});

test("the shared reviewer grounds implementation concerns and separates optional refactors", () => {
  const role = readFileSync(join(agents, "change-reviewer.md"), "utf8");
  expect(role).toContain("only when `scope.pull_request` in the launcher-generated `scope.json` is non-null.");
  expect(role).toContain("Report defects only for observed failures or concrete divergences from intended behavior.");
  expect(role).toContain("Name the actual consumer, data, deployment, or requirement a safeguard protects.");
  expect(role).toContain("Label refactoring and reuse suggestions as optional, not defects or blockers.");
  expect(role).toContain("For pull-request reviews, also look for behavior-preserving simplification");
});

test("database consultation requests task scope and sources without requiring snapshot artifacts", () => {
  const role = readFileSync(join(agents, "database-reviewer.md"), "utf8");
  const description = role.match(/^description: (.+)$/m)?.[1] ?? "";
  expect(description).toContain("Supply the task scope and relevant source paths");
  expect(description).toContain("never executes SQL or migrations");
  expect(role).toContain("Use scope.json, patch.diff, and relevant snapshot files when supplied; they are not prerequisites for ordinary consultation.");
  expect(role).toContain("Ask for missing scope or source paths rather than inventing them.");
  expect(role).toContain("Never connect to a database");
});

test("retired roles do not remain beside the replacement specialists", () => {
  for (const name of retiredRoles) expect(existsSync(join(agents, `${name}.md`))).toBe(false);
  for (const name of names) expect(existsSync(join(agents, `${name}.md`))).toBe(true);
});

test("replacement owns all ordinary specialist definitions without the old source", () => {
  expect(readdirSync(agents).sort()).toEqual(names.map((name) => `${name}.md`).sort());
  for (const name of names) {
    const file = join(agents, `${name}.md`);
    expect(existsSync(file)).toBe(true);
    const body = readFileSync(file, "utf8");
    expect(body).toMatch(new RegExp(`^---\\nname: ${name}\\n`, "m"));
    expect(body).not.toContain("~/.dotfiles/ai");
  }
});
