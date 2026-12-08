import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { installedAiFile, installedSdkFile } from "./fixtures/installed-pi-sdk";

const hc = Bun.which("hc");

test.skipIf(!hc || !["linux", "darwin"].includes(process.platform))(
  "the installed Pi publisher follows native worktree entry, return, resume, and shutdown in a private Core", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-location-native-"));
    const cwd = join(root, "project with spaces");
    const env = { ...process.env, HOME: join(root, "home"), SHELL: "/bin/sh",
      HC_SESSION: "pl" + randomUUID().replaceAll("-", "").slice(0, 10), HC_SOCKET: join(root, "core.sock"),
      XDG_CONFIG_HOME: join(root, "config"), XDG_DATA_HOME: join(root, "data"),
      XDG_STATE_HOME: join(root, "state"), XDG_CACHE_HOME: join(root, "cache"),
      XDG_RUNTIME_DIR: join(root, "runtime"), GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    for (const key of ["HC_TERMINAL_ID", "BASH_ENV", "ENV", "PROMPT_COMMAND"]) delete env[key];
    for (const directory of [cwd, env.HOME, env.XDG_RUNTIME_DIR, join(root, "config/herdr-core")]) {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
    }
    writeFileSync(join(root, "config/herdr-core/config.toml"), 'shell = ["/bin/sh"]\nnotes = false\n');
    const manifest = JSON.parse(readFileSync(resolve("manifest.json"), "utf8"));
    const entry = manifest.links.find((link: { destination: string }) => link.destination === ".pi/agent/extensions/status-footer.ts");
    const footer = join(env.HOME, entry.destination);
    mkdirSync(join(env.HOME, ".pi/agent/extensions"), { recursive: true });
    symlinkSync(resolve(entry.target), footer);
    const run = (command: string, args: string[], timeout = 15_000) => {
      const result = Bun.spawnSync([command, ...args], { cwd, env, timeout, stdout: "pipe", stderr: "pipe" });
      expect(result.exitCode, result.stderr.toString() + result.stdout.toString()).toBe(0);
      return result.stdout.toString();
    };
    try {
      for (const args of [["init", "-b", "main"], ["config", "user.name", "Test User"],
        ["config", "user.email", "test@example.invalid"], ["config", "wt.project", "publisher"],
        ["commit", "--allow-empty", "-m", "Initial"]]) run("git", args);
      const id = JSON.parse(run(hc!, ["server", "status", "--json"])).core.id;
      const sdk = installedSdkFile();
      const launch = JSON.parse(run(hc!, ["run", "--bg", "--no-parent", "--no-notify", "--cwd", cwd,
        Bun.which("node")!, resolve("test/fixtures/pi-location-runtime.mjs"),
        root, cwd, sdk, installedAiFile(sdk), footer,
        resolve("harnesses/pi/worktree.bundle.ts"), hc!, id, "--json"]));
      run(hc!, ["wait", launch.address, "--timeout", "45", "--json"], 60_000);
      const terminal = JSON.parse(run(hc!, ["get", launch.address, "--json"]));
      const diagnostic = terminal.exit_code === 0 ? "" : run(hc!, ["read", launch.address, "--lines", "120"]);
      expect(terminal.exit_code, diagnostic).toBe(0);
      const result = JSON.parse(readFileSync(join(root, "result.json"), "utf8"));
      expect(result.evidence).toHaveLength(5);
      expect(result.evidence[1].logical).not.toBe(result.evidence[1].process);
      expect(result.shutdown).toBe(true);
      expect(result.errors).toEqual([]);
    } finally {
      Bun.spawnSync([hc!, "server", "stop"], { cwd, env, timeout: 10_000, stdout: "pipe", stderr: "pipe" });
      rmSync(root, { recursive: true, force: true });
    }
  }, 90_000);
