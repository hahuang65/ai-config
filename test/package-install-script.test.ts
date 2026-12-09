import { expect, test } from "bun:test";
import { existsSync, linkSync, mkdirSync, readFileSync, readlinkSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { installFixture, installerScenarioGuard } from "./fixtures/install-script";

const coreutilsTools = ["mv", "stat", "dd", "sync", "head", "readlink"];

test("install.sh accepts Cargo hard-linked executables at the exact generated tool paths", () => {
  const setup = installFixture();
  try {
    for (const relative of ["worktree/target/release/wt", "worklog/target/release/wl",
      "evaluation/target/release/review-change", "evaluation/target/release/consult",
      "artifact-review/target/release/review-artifact"]) {
      const binary = join(setup.source, "tools", relative);
      linkSync(binary, `${binary}-hashed-artifact`);
    }
    const result = setup.run();
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
    expect(readlinkSync(join(setup.home, ".local/bin/wt"))).toBe(join(setup.source, "tools/worktree/target/release/wt"));
  } finally { setup.clean(); }
}, 30_000);

test("Cargo hard-link acceptance does not permit hard-linked source resources or redirected private tools", () => {
  for (const kind of ["source hard link", "private tool parent", "private tool symlink"]) {
    const setup = installFixture();
    try {
      if (kind === "source hard link") {
        linkSync(join(setup.source, "baseline.md"), join(setup.temporary, "other-source"));
      } else {
        const path = join(setup.source, "tools/artifact-review/target",
          ...(kind === "private tool symlink" ? ["release/review-artifact"] : []));
        const outside = join(setup.temporary, "redirected-tool");
        renameSync(path, outside);
        symlinkSync(outside, path);
      }
      const result = setup.run();
      expect(result.status, kind).toBe(1);
      expect(result.stderr, kind).toMatch(/Hard-linked|redirected|non-symlink/);
      expect(existsSync(join(setup.home, ".local")), kind).toBe(false);
    } finally { setup.clean(); }
  }
}, 30_000);

test("install.sh refuses a package missing its shared writing rule before changing managed resources", () => {
  const setup = installFixture();
  try {
    unlinkSync(join(setup.source, "rules/writing.md"));
    const result = setup.run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("rules/writing.md");
    expect(existsSync(join(setup.home, ".claude/CLAUDE.md"))).toBe(false);
    expect(existsSync(join(setup.home, ".pi/agent/AGENTS.md"))).toBe(false);
    expect(existsSync(join(setup.home, ".local/state/ai-config/installation.json"))).toBe(false);
  } finally { setup.clean(); }
}, 30_000);

test("install.sh refuses a missing jq before building or changing the home", () => {
  const setup = installFixture();
  try {
    symlinkSync(Bun.which("dirname")!, join(setup.bin, "dirname"));
    const result = setup.run([], { PATH: setup.bin });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("jq is required");
    expect(result.stdout).toBe("");
    expect(setup.calls()).toBe("");
    expect(existsSync(join(setup.home, ".local/state/ai-config"))).toBe(false);
  } finally { setup.clean(); }
});

test("install.sh refuses a missing mise before building or changing the home", () => {
  const setup = installFixture();
  try {
    unlinkSync(join(setup.bin, "mise"));
    for (const tool of ["dirname", "jq", "mv", "stat", "dd", "sync", "head", "readlink", "iconv", "find"]) {
      symlinkSync(Bun.which(tool)!, join(setup.bin, tool));
    }
    const result = setup.run([], { PATH: setup.bin });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("mise is required");
    expect(setup.calls()).toBe("");
    expect(existsSync(join(setup.home, ".local"))).toBe(false);
  } finally { setup.clean(); }
});

test("install.sh refuses missing GNU coreutils before building or installing", () => {
  const setup = installFixture();
  try {
    for (const tool of coreutilsTools) {
      writeFileSync(join(setup.bin, tool), "#!/bin/sh\nexit 64\n", { mode: 0o755 });
      const result = setup.run();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`GNU coreutils (${tool}) is required`);
      expect(result.stdout).toBe("");
      expect(setup.calls()).toBe("");
      expect(existsSync(join(setup.home, ".local/state/ai-config"))).toBe(false);
      unlinkSync(join(setup.bin, tool));
    }
  } finally { setup.clean(); }
}, installerScenarioGuard(coreutilsTools.length));

test("install.sh manages ownership and settings in a disposable home without touching unrelated resources", () => {
  const setup = installFixture();
  try {
    mkdirSync(join(setup.home, ".pi/agent"), { recursive: true });
    const settings = join(setup.home, ".pi/agent/settings.json");
    writeFileSync(settings, JSON.stringify({ defaultProvider: "personal-provider", defaultModel: "personal-model" }));
    const claudeSettings = join(setup.home, ".claude/settings.json");
    mkdirSync(join(setup.home, ".claude"));
    writeFileSync(claudeSettings, JSON.stringify({ model: "personal-model" }));
    const personal = join(setup.home, ".pi/agent/personal.md");
    writeFileSync(personal, "unrelated resource\n");
    const result = setup.run();
    expect({ status: result.status, error: result.error, stderr: result.stderr }).toEqual({ status: 0, error: undefined, stderr: "" });
    expect(readlinkSync(join(setup.home, ".pi/agent/AGENTS.md"))).toBe(join(setup.source, "baseline.md"));
    expect(readlinkSync(join(setup.home, ".claude/CLAUDE.md"))).toBe(join(setup.source, "baseline.md"));
    expect(JSON.parse(readFileSync(settings, "utf8"))).toMatchObject({
      defaultProvider: "personal-provider", defaultModel: "personal-model", theme: "catppuccin-mocha",
    });
    const pi = join(setup.home, ".pi/agent/keybindings.json");
    const claude = join(setup.home, ".claude/keybindings.json");
    expect(readlinkSync(pi)).toBe(join(setup.source, "harnesses/pi/keybindings.json"));
    expect(readlinkSync(claude)).toBe(join(setup.source, "harnesses/claude/keybindings.json"));
    expect(JSON.parse(readFileSync(pi, "utf8"))).toEqual({
      "tui.editor.cursorUp": ["up", "ctrl+p"],
      "tui.editor.cursorDown": ["down", "ctrl+n"],
      "tui.altScreen.halfPageUp": "ctrl+shift+u",
      "tui.altScreen.halfPageDown": "ctrl+shift+d",
      "app.model.cycleForward": [],
      "app.model.cycleBackward": [],
      "app.session.togglePath": [],
      "app.session.toggleNamedFilter": [],
    });
    expect(JSON.parse(readFileSync(claude, "utf8"))).toEqual({ bindings: [{
      context: "Scroll",
      bindings: { "ctrl+shift+u": "scroll:halfPageUp", "ctrl+shift+d": "scroll:halfPageDown" },
    }] });
    const installedClaude = JSON.parse(readFileSync(claudeSettings, "utf8"));
    expect(installedClaude.tui).toBe("fullscreen");
    expect(installedClaude.model).toBe("personal-model");
    expect(readFileSync(personal, "utf8")).toBe("unrelated resource\n");
    const record = join(setup.home, ".local/state/ai-config/installation.json");
    const ownership = readFileSync(record, "utf8");
    expect(setup.run().status).toBe(0);
    expect(readFileSync(record, "utf8")).toBe(ownership);
    expect(existsSync(join(setup.home, ".review-publication"))).toBe(false);
    expect(existsSync(join(setup.home, ".agentmemory"))).toBe(false);
  } finally { setup.clean(); }
}, 30_000);

test("install.sh refuses a HOME inside its own source before creating state or building", () => {
  const setup = installFixture();
  try {
    const result = setup.run([], { HOME: setup.source });
    expect(result.status).toBe(1);
    expect(setup.calls()).toBe("");
    expect(result.stderr).toContain("inside the configuration source");
    expect(existsSync(join(setup.source, ".local"))).toBe(false);
  } finally { setup.clean(); }
}, 30_000);

test("install.sh preserves a provisioning failure without building or changing the home", () => {
  const setup = installFixture();
  try {
    const result = setup.run([], { PROVISION_STATUS: "19" });
    expect(result.status).toBe(19);
    expect(setup.provisionCalls()).toBe(`${setup.source}\ninstall\n`);
    expect(setup.calls()).toBe("");
    expect(existsSync(join(setup.home, ".local"))).toBe(false);
  } finally { setup.clean(); }
});

test("install.sh preserves a failed build's status and never starts installation", () => {
  const setup = installFixture();
  try {
    const result = setup.run([], { BUILD_STATUS: "17" });
    expect(result.status).toBe(17);
    expect(setup.calls()).toBe(`${setup.source}\nbuild\n`);
    expect(existsSync(join(setup.home, ".local"))).toBe(false);
  } finally { setup.clean(); }
});

test("install.sh refuses to adopt matching personal keybinding files", () => {
  for (const [destination, target] of [
    [".claude", "harnesses/claude"],
    [".pi/agent", "harnesses/pi"],
  ]) {
    const setup = installFixture();
    try {
      mkdirSync(join(setup.home, destination), { recursive: true });
      const file = join(setup.home, destination, "keybindings.json");
      const contents = readFileSync(join(setup.source, target, "keybindings.json"), "utf8");
      writeFileSync(file, contents);
      const result = setup.run();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`Refusing an unrelated destination: ${destination}/keybindings.json`);
      expect(readFileSync(file, "utf8")).toBe(contents);
      expect(existsSync(join(setup.home, ".local/state/ai-config/installation.json"))).toBe(false);
    } finally { setup.clean(); }
  }
}, installerScenarioGuard(2));

test("install.sh reports installation failure without adopting an unrelated file", () => {
  const setup = installFixture();
  try {
    mkdirSync(join(setup.home, ".claude"));
    const collision = join(setup.home, ".claude/CLAUDE.md");
    writeFileSync(collision, "personal instructions\n");
    const result = setup.run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unrelated destination");
    expect(readFileSync(collision, "utf8")).toBe("personal instructions\n");
    expect(existsSync(join(setup.home, ".local/state/ai-config/installation.json"))).toBe(false);
    expect(existsSync(join(setup.home, ".pi"))).toBe(false);
  } finally { setup.clean(); }
}, 30_000);

test("install.sh help describes effects without building or installing", () => {
  const setup = installFixture();
  try {
    for (const flag of ["--help", "-h"]) {
      const result = setup.run([flag]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Usage: install.sh");
      expect(result.stdout).toContain("mise install");
      expect(result.stdout).toContain("mise exec -- make build");
      expect(result.stdout).toContain("network");
      expect(setup.provisionCalls()).toBe("");
      expect(result.stdout).toContain("HOME");
      expect(result.stderr).toBe("");
      expect(setup.calls()).toBe("");
    }
  } finally { setup.clean(); }
});

test("install.sh rejects unsupported arguments before any build or installation", () => {
  const setup = installFixture();
  try {
    for (const args of [["--force"], ["install"], ["--root", "/other"], ["--help", "extra"]]) {
      const result = setup.run(args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("Usage: install.sh");
      expect(result.stdout).toBe("");
      expect(setup.calls()).toBe("");
      expect(setup.provisionCalls()).toBe("");
    }
  } finally { setup.clean(); }
});

test("install.sh provisions then builds its own checkout through mise when called from another directory", () => {
  const setup = installFixture();
  try {
    const result = setup.run();
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
    expect(setup.calls()).toBe(`${setup.source}\nbuild\n`);
    expect(setup.provisionCalls()).toBe(`${setup.source}\ninstall\n${setup.source}\nexec -- make build\n`);
    const record = JSON.parse(readFileSync(join(setup.home, ".local/state/ai-config/installation.json"), "utf8"));
    expect(record.source).toBe(setup.source);
  } finally { setup.clean(); }
}, 30_000);
