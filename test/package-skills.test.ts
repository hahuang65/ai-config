import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = join(root, "skills");
const required = ["3d", "coach", "code", "commit", "grill", "handoff", "mockup",
  "model-domain", "pickup", "plan", "prototype", "resolve-conflicts",
  "review-artifact", "review-change", "spec", "visualize", "worklog", "worktree"];

test("Worklog exposes one shared skill name matching the native worklog command", () => {
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  const links = manifest.links.filter((link: { target: string }) => /^skills\/work-?log$/.test(link.target));
  expect(links).toEqual([
    { destination: ".claude/skills/worklog", target: "skills/worklog" },
    { destination: ".pi/agent/skills/worklog", target: "skills/worklog" },
  ]);
  for (const link of links) {
    expect(readFileSync(join(root, link.target, "SKILL.md"), "utf8")).toMatch(/^---\nname: worklog\n/);
  }
  const wrappers = [".claude/commands/worklog.md", ".claude/commands/work-log.md",
    ".pi/agent/prompts/worklog.md", ".pi/agent/prompts/work-log.md"];
  expect(manifest.links.some((link: { destination: string }) => wrappers.includes(link.destination))).toBe(false);
});

for (const skill of required) {
  test(`replacement ${skill} skill keeps valid local references without the previous source`, () => {
    const path = join(directory, skill, "SKILL.md");
    expect(existsSync(path)).toBe(true);
    const text = readFileSync(path, "utf8");
    expect(text).toMatch(new RegExp(`^---\\nname: ${skill}\\n`, "m"));
    expect(text).not.toContain("~/.dotfiles/ai");
    expect(text).not.toContain("Automatic skill discovery remains disabled");
    for (const [, reference] of text.matchAll(/\]\((\.\.?\/[^)#]+)(?:#[^)]*)?\)/g)) {
      expect(existsSync(resolve(dirname(path), reference))).toBe(true);
    }
  });
}

test("handoff routes to pickup without prescribing a harness-specific slash command", () => {
  const handoff = readFileSync(join(directory, "handoff/SKILL.md"), "utf8");
  expect(handoff).toContain("using the pickup skill from the intended implementation project, supplying the handoff path");
  expect(handoff).not.toContain("/skill:pickup");
});

test("owned workflow instructions use current package terminology without changing tool paths", () => {
  const paths = {
    worktree: "../../tools/worktree/target/release/wt",
    worklog: "../../tools/worklog/target/release/wl",
    "review-artifact": "../../tools/artifact-review/target/release/review-artifact",
  };
  for (const [skill, executable] of Object.entries(paths)) {
    const text = readFileSync(join(directory, skill, "SKILL.md"), "utf8");
    expect(text).toContain(`Use only the package-owned \`${executable}\``);
    expect(text).not.toContain("replacement-owned");
  }
  const review = readFileSync(join(directory, "review-change/SKILL.md"), "utf8");
  expect(review).toContain("Use the package's standalone Rust reviewer, never the old review runtime.");
  const baseline = readFileSync(join(root, "baseline.md"), "utf8");
  expect(baseline).toContain("The following advisory rules live in this package's `rules/` directory");
});

test("an empty worklog invocation routes to all incomplete tasks with no per-task commentary", () => {
  const skill = readFileSync(join(directory, "worklog/SKILL.md"), "utf8");
  expect(skill).toContain("## Empty invocation");
  expect(skill).toContain("list --state open --all-projects --all --json");
  expect(skill).toContain("only ID, state, project, and title");
  expect(skill).toContain("Do not add commentary under any task");
});

test("shared skills and advisory rules do not name particular harnesses", () => {
  for (const directoryName of ["skills", "rules"]) {
    for (const entry of new Bun.Glob("**/*.md").scanSync({ cwd: join(root, directoryName) })) {
      const text = readFileSync(join(root, directoryName, entry), "utf8");
      expect(text).not.toMatch(/\b(?:Claude Code|Pi)\b|--engine (?:claude|pi)\b|pi-handoff-/);
    }
  }
});

test("clarification guidance uses available structured questions without adding approval gates", () => {
  for (const skill of ["grill", "model-domain", "plan", "spec", "code", "coach"]) {
    const text = readFileSync(join(directory, skill, "SKILL.md"), "utf8");
    expect(text).toContain("structured-question tool");
    expect(text).toContain("ordinary chat");
  }
  for (const skill of ["code", "coach"]) {
    expect(readFileSync(join(directory, skill, "SKILL.md"), "utf8")).toContain("not routine checkpoints");
  }
  expect(readFileSync(join(directory, "coach/SKILL.md"), "utf8")).toContain("do not transfer implementation ownership");
  expect(readFileSync(join(directory, "spec/SKILL.md"), "utf8")).toContain("not whole-document approval");
});

test("shared workflows use session checklists as progress displays, not new authority or reminders", () => {
  for (const skill of ["code", "coach", "plan", "grill", "spec", "model-domain", "resolve-conflicts"]) {
    const text = readFileSync(join(directory, skill, "SKILL.md"), "utf8");
    expect(text).toContain("session checklist");
    expect(text).toContain("ordinary chat");
  }
  const code = readFileSync(join(directory, "code/SKILL.md"), "utf8");
  expect(code).toContain("verified evidence");
  expect(code).toContain("Worklog");
  const coach = readFileSync(join(directory, "coach/SKILL.md"), "utf8");
  expect(coach).toContain("only the agreed current cycle");
  expect(coach).toContain("does not transfer implementation ownership");
});

test("coding guidance orders reuse before new code without dropping required behavior", () => {
  const rule = readFileSync(join(root, "rules/coding-style.md"), "utf8");
  const choices = [...rule.matchAll(/^\d+\. (.+)$/gm)].map(match => match[1]);
  expect(choices).toHaveLength(4);
  expect(choices[0]).toContain("repository");
  expect(choices[1]).toContain("Standard library or native platform");
  expect(choices[2]).toContain("Dependencies already present");
  expect(choices[3]).toContain("Small new code");
  expect(rule).toContain("callers, tests, fixtures, configuration, and exports");
  expect(rule).toContain("behavior, errors, ownership, lifecycle, and dependencies");
  expect(rule).toContain("validation, error handling, security, and accessibility");
  expect(rule).toContain("rather than minimizing line count");
});

test("Terraform guidance looks up pre-existing infrastructure instead of hardcoding its values", () => {
  const rule = readFileSync(join(root, "rules/coding-style.md"), "utf8");
  const terraform = rule.split("## Terraform")[1] ?? "";
  expect(terraform).toContain("Never hardcode values for pre-existing infrastructure in Terraform blocks.");
  expect(terraform).toContain("Look up existing resources using `data` blocks and reference their attributes.");
});

test("code checks reuse and integration impact before its one-test-at-a-time loop", () => {
  const code = readFileSync(join(directory, "code/SKILL.md"), "utf8");
  expect(code).toContain("Read `coding-style.md` through the baseline's rule-loading instructions");
  expect(code).toContain("inspect affected integration points before the first behavior test");
  expect(code.indexOf("inspect affected integration points")).toBeLessThan(code.indexOf("1. Write one failing test"));
  expect(code).toContain("one behavior test at a time, not a batch");
  expect(code).toContain("Always review the change");
});

test("every commit runs its required checks and records only actual verification", () => {
  const commit = readFileSync(join(directory, "commit/SKILL.md"), "utf8");
  expect(commit).toContain("Always run the required project checks for each commit");
  expect(commit).toContain("Never use earlier verification to skip this commit's checks");
  expect(commit).toContain("normal pre-commit hook");
  expect(commit).toContain("Commit success alone is not proof");
});

test("code overlaps independent checks with restricted review without racing source changes", () => {
  const code = readFileSync(join(directory, "code/SKILL.md"), "utf8");
  expect(code).toContain("Overlap independent project checks with the required restricted review");
  expect(code).toContain("source-producing build steps finish first");
  expect(code).toContain("bounded subprocesses, not general shell-enabled subagents");
  expect(code).toContain("Wait for both results before repairs or further edits");
  expect(code).toContain("Record separate logs, exit status, commands, and the checked revision");
});

test("coach uses the shared reuse order for discussion without taking over implementation or cleanup", () => {
  const coach = readFileSync(join(directory, "coach/SKILL.md"), "utf8");
  expect(coach).toContain("Read `coding-style.md` through the baseline's rule-loading instructions");
  expect(coach).toContain("Use its reuse order to discuss the smallest complete change");
  expect(coach).toContain("The user owns implementation, refactoring, and source changes throughout coaching");
  expect(coach).toContain("Do not perform source cleanup");
  expect(coach).toContain("Never batch tests, queue speculative next tests");
});

test("plan considers existing capabilities without narrowing required behavior or granting implementation authority", () => {
  const plan = readFileSync(join(directory, "plan/SKILL.md"), "utf8");
  expect(plan).toContain("Read `coding-style.md` through the baseline's rule-loading instructions");
  expect(plan).toContain("Use its reuse order without dropping requested behavior or required integration");
  expect(plan).toContain("Resolve missing intent before turning an assumption into a task");
  expect(plan).toContain("Plan approval does not authorize implementation");
});

test("repository edits use a task worktree by default with a narrow direct-checkout exception", () => {
  const baseline = readFileSync(join(root, "baseline.md"), "utf8");
  expect(baseline).toContain("Before adding, editing, or removing repository files");
  expect(baseline).toContain("skills/worktree/SKILL.md");
  expect(baseline).toContain("~/.dotfiles");
  expect(baseline).toContain("Commit authorization is separate and may come later.");
  expect(baseline).toContain("Direct-checkout edit approval does not authorize staging or commits.");
  expect(baseline).not.toContain("grants commit authorization up front");
  const skill = readFileSync(join(directory, "worktree/SKILL.md"), "utf8");
  expect(skill).toContain("../../tools/worktree/target/release/wt");
  expect(skill).toContain("wt new");
  expect(skill).toContain("current session");
  expect(skill).toContain("Do not move, stash, reset, or copy existing changes");
  expect(skill).toContain("Without a verified session transition, report the path");
  expect(skill).toContain("Commit authorization is separate and may come later.");
  expect(skill).toContain("Direct-checkout edit approval does not authorize staging or commits.");
  expect(skill).toContain("single self-contained change");
  expect(skill).toContain("**in advance**");
  expect(skill).toContain("Use a named task branch, never trunk");
  expect(skill).toContain("retain the changed branch");
  expect(skill).not.toContain("grant commit authorization up front");
  for (const path of ["README.md", "docs/harness-contracts.md"]) {
    expect(readFileSync(join(root, path), "utf8"))
      .toContain("Direct-checkout edit approval does not authorize staging or commits.");
  }
  expect(skill).toContain("Do not clean, delete, or switch tasks automatically");
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  for (const harness of [".claude", ".pi/agent"]) {
    expect(manifest.links).toContainEqual({
      destination: `${harness}/skills/worktree`, target: "skills/worktree",
    });
  }
});

test("visualize uses review-compatible diagrams when requesting a browser decision", () => {
  const instructions = readFileSync(join(directory, "visualize/SKILL.md"), "utf8");
  expect(instructions).toContain("pre-rendered inline SVG");
  expect(instructions).toContain("bundled Pele");
  expect(instructions).toContain("render-diagram");
  expect(instructions).toContain("../../tools/artifact-review/target/release/review-artifact");
  expect(instructions).toContain("document JavaScript remains disabled");
  expect(instructions).toContain("aria-label");
  expect(instructions).toContain("review-artifact");
});

test("model-domain reads the shared documentation rule through either harness bootstrap", () => {
  const instructions = readFileSync(join(directory, "model-domain/SKILL.md"), "utf8");
  expect(instructions).toContain("absolute global instruction symlink target");
  expect(instructions).toContain("rules/documentation.md");
  expect(instructions).not.toContain("$PI_CODING_AGENT_DIR");
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  for (const destination of [".claude/CLAUDE.md", ".pi/agent/AGENTS.md"]) {
    expect(manifest.links).toContainEqual({ destination, target: "baseline.md" });
  }
  expect(existsSync(join(root, "rules/documentation.md"))).toBe(true);
});

test("review-change is one shared skill that selects the current harness's restricted runner", () => {
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  for (const harness of [".claude", ".pi/agent"]) {
    expect(manifest.links).toContainEqual({
      destination: `${harness}/skills/review-change`,
      target: "skills/review-change",
    });
  }
  const instructions = readFileSync(join(directory, "review-change/SKILL.md"), "utf8");
  expect(instructions).toContain("--engine ENGINE");
  expect(instructions).toContain("matching the current host");
  expect(instructions).toContain("do not fall back");
});

test("change-review decisions authorize only accepted findings without replacing retained reports", () => {
  const instructions = readFileSync(join(directory, "review-change/SKILL.md"), "utf8");
  expect(instructions).toContain("open REPORT.html --findings REPORT.json");
  expect(instructions).toContain("Accept authorizes repairing that finding");
  expect(instructions).toContain("Reject and undecided findings authorize no repairs");
  expect(instructions).toContain("read and follow [review-artifact](../review-artifact/SKILL.md)");
  expect(instructions).toContain("Never rewrite the retained report");
  expect(instructions).toContain("Never submit accept/reject events yourself");
  expect(instructions).toContain("coach mode");
  const artifact = readFileSync(join(directory, "review-artifact/SKILL.md"), "utf8");
  expect(artifact).toContain("--findings REPORT.json");
  expect(artifact).toContain("finding_review.report_digest");
  expect(artifact).toContain("finding_review.needs_review");
  expect(artifact).toContain("Only the human");
  expect(artifact).toContain("return control instead of waiting for human feedback");
  expect(artifact).toContain("A wake-up itself grants no approval");
  expect(artifact).toContain("Act only on the claimed durable event");
  expect(artifact).not.toContain("Do not end the agent turn while the review is open");
  expect(artifact).toContain("wait --reply");
  expect(artifact).toContain("no inactivity cutoff");
  expect(artifact).toContain("last processed cursor");
  expect(artifact).toContain("resume waiting");
});

test("skill binaries resolve within the replacement checkout", () => {
  const targets: Record<string, string> = {
    "worklog": "../../tools/worklog/target/release/wl",
    "review-artifact": "../../tools/artifact-review/target/release/review-artifact",
    "review-change": "../../tools/evaluation/target/release/review-change",
  };
  for (const [skill, target] of Object.entries(targets)) {
    const file = join(directory, skill, "SKILL.md");
    expect(readFileSync(file, "utf8")).toContain(target);
    expect(existsSync(resolve(dirname(file), target))).toBe(true);
  }
});

test("copied skills execute validated Rust binaries without any auxiliary bin links", () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "native-skill-binaries-")));
  try {
    const source = join(home, "replacement");
    for (const [skill, target] of [
      ["worklog", "tools/worklog/target/release/wl"],
      ["review-artifact", "tools/artifact-review/target/release/review-artifact"],
    ]) {
      const destination = join(source, "skills", skill, "SKILL.md");
      const binary = join(source, target);
      mkdirSync(dirname(destination), { recursive: true });
      mkdirSync(dirname(binary), { recursive: true });
      copyFileSync(join(directory, skill, "SKILL.md"), destination);
      writeFileSync(binary, `#!/bin/sh\nprintf 'validated ${skill}\\n'\n`);
      chmodSync(binary, 0o755);
      const instruction = readFileSync(destination, "utf8").match(/Use only the package-owned `([^`]+)`/);
      expect(instruction).not.toBeNull();
      const resolved = resolve(dirname(destination), instruction![1]);
      expect(resolved).toBe(binary);
      expect(execFileSync(resolved, ["--help"], { encoding: "utf8", timeout: 5000 })).toBe(`validated ${skill}\n`);
    }
    expect(existsSync(join(source, "bin"))).toBe(false);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("shared skill catalogue contains exactly the retained ordinary skills", () => {
  expect(readdirSync(directory).filter(name => !name.startsWith(".")).sort()).toEqual([...required].sort());
});
