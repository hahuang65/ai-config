import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { installFixture } from "./fixtures/install-script";

for (const file of ["command-invocations.ts", "dangerous-command-guard.ts", "recursive-delete-guard.ts", "remote-execution-guard.ts",
  "shell-parser.ts", "shell-values.ts", "shell-directory-tracking.ts", "system-command-guards.ts", "interpreter-input.ts", "vendor/tree-sitter.mjs",
  "vendor/web-tree-sitter.wasm", "vendor/tree-sitter-bash.wasm"]) {
  test(`shell installer requires guard/${file} before linking either adapter`, () => {
    const setup = installFixture();
    try {
      rmSync(join(setup.source, "guard", file));
      const result = setup.run();
      expect(result.status, file).not.toBe(0);
      expect(existsSync(join(setup.home, ".claude/CLAUDE.md"))).toBe(false);
      expect(existsSync(join(setup.home, ".pi/agent/AGENTS.md"))).toBe(false);
    } finally { setup.clean(); }
  }, 30_000);
}

for (const kind of ["symlink", "hard link", "directory", "FIFO"]) {
  test(`shell installer refuses a ${kind} directory-tracking dependency before linking adapters`, () => {
    const setup = installFixture();
    try {
      const dependency = join(setup.source, "guard/shell-directory-tracking.ts");
      const outside = join(setup.temporary, "outside.ts");
      const original = readFileSync(dependency);
      writeFileSync(outside, original);
      rmSync(dependency);
      if (kind === "symlink") symlinkSync(outside, dependency);
      else if (kind === "hard link") linkSync(outside, dependency);
      else if (kind === "directory") mkdirSync(dependency);
      else expect(spawnSync("mkfifo", [dependency]).status).toBe(0);
      const result = setup.run();
      expect(result.status).not.toBe(0);
      expect(readFileSync(outside)).toEqual(original);
      expect(existsSync(join(setup.home, ".claude/CLAUDE.md"))).toBe(false);
      expect(existsSync(join(setup.home, ".pi/agent/AGENTS.md"))).toBe(false);
      expect(existsSync(join(setup.home, ".local/state/ai-config/installation.json"))).toBe(false);
    } finally { setup.clean(); }
  }, 30_000);
}

for (const kind of ["symlink", "hard link", "directory", "FIFO", "duplicate keys", "invalid UTF-8",
  "malformed JSON", "non-object JSON", "overdeep JSON", "oversized JSON", "unowned matching value"]) {
  test(`shell installer refuses ${kind} settings before changing managed resources`, () => {
    const setup = installFixture();
    try {
      mkdirSync(join(setup.home, ".pi/agent"), { recursive: true });
      const settings = join(setup.home, ".pi/agent/settings.json");
      const outside = join(setup.temporary, "outside.json");
      const original = '{"personal":"do-not-log-this-fixture"}\n';
      writeFileSync(outside, original);
      if (kind === "symlink") symlinkSync(outside, settings);
      else if (kind === "hard link") linkSync(outside, settings);
      else if (kind === "directory") mkdirSync(settings);
      else if (kind === "FIFO") expect(spawnSync("mkfifo", [settings]).status).toBe(0);
      else if (kind === "duplicate keys") writeFileSync(settings, '{"personal":"do-not-log-this-fixture","personal":2}');
      else if (kind === "malformed JSON") writeFileSync(settings, '{"personal":"do-not-log-this-fixture", broken}');
      else if (kind === "non-object JSON") writeFileSync(settings, '["do-not-log-this-fixture"]');
      else if (kind === "overdeep JSON") writeFileSync(settings, '{"personal":"do-not-log-this-fixture","nested":' + '['.repeat(129) + '0' + ']'.repeat(129) + '}');
      else if (kind === "oversized JSON") writeFileSync(settings, '{"personal":"do-not-log-this-fixture","padding":"' + 'x'.repeat(16 * 1024 * 1024) + '"}');
      else if (kind === "unowned matching value") writeFileSync(settings, '{"personal":"do-not-log-this-fixture","theme":"catppuccin-mocha"}');
      else writeFileSync(settings, Buffer.concat([Buffer.from('{"personal":"'), Buffer.from([0xff]), Buffer.from('"}') ]));
      const before = lstatSync(settings).isFile() ? readFileSync(settings) : undefined;
      const result = setup.run();
      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).not.toContain("do-not-log-this-fixture");
      expect(readFileSync(outside, "utf8")).toBe(original);
      if (before) expect(readFileSync(settings)).toEqual(before);
      expect(existsSync(join(setup.home, ".claude/CLAUDE.md"))).toBe(false);
      expect(existsSync(join(setup.home, ".local/bin/wt"))).toBe(false);
      expect(existsSync(join(setup.home, ".local/state/ai-config/installation.json"))).toBe(false);
      expect(existsSync(join(setup.home, ".local/state/ai-config/install.lock.d"))).toBe(false);
    } finally { setup.clean(); }
  }, 30_000);
}
