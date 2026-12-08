// Real SDK lifecycle and Core labels, with an offline synthetic model only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { transitionModel } from "./worktree-pi-model.mjs";

const [root, cwd, sdkFile, aiFile, footer, worktree, hc, expectedCore] = process.argv.slice(2);
process.env.HOME = join(root, "home");
process.env.PI_CODING_AGENT_DIR = join(root, "home/.pi/agent");
process.env.WT_ROOT = join(root, "trees");
process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";
process.env.PI_OFFLINE = "1";
mkdirSync(process.env.PI_CODING_AGENT_DIR, { recursive: true });
assert.match(process.env.HC_TERMINAL_ID ?? "", /^t[0-9a-z]+$/);
const sdk = await import(sdkFile);
const { modelRuntime, model } = await transitionModel(sdk, aiFile, () => {});
const agentDir = process.env.PI_CODING_AGENT_DIR;
const errors = [];
const core = (...args) => JSON.parse(execFileSync(hc, [...args, "--json"], {
  timeout: 5000, maxBuffer: 1024 * 1024, encoding: "utf8",
}));
const terminal = process.env.HC_TERMINAL_ID;
assert.equal(core("server", "status").core.id, expectedCore, "Never use the user's Core");
core("label", terminal, "unrelated=keep");

const factory = async ({ cwd, sessionManager, sessionStartEvent }) => {
  const settingsManager = sdk.SettingsManager.inMemory({ cacheWarming: "off", retry: { enabled: false } });
  settingsManager.setProjectTrusted(true);
  const services = await sdk.createAgentSessionServices({ cwd, agentDir, settingsManager, modelRuntime,
    resourceLoaderOptions: { additionalExtensionPaths: [footer, worktree] } });
  assert.deepEqual(services.resourceLoader.getExtensions().errors, []);
  return { ...await sdk.createAgentSessionFromServices({ services, sessionManager, sessionStartEvent,
    model, thinkingLevel: "off" }), services, diagnostics: services.diagnostics };
};
const manager = sdk.SessionManager.create(cwd);
manager.appendMessage({ role: "user", content: "Private publisher lifecycle fixture", timestamp: Date.now() });
const original = manager.getSessionFile();
const runtime = await sdk.createAgentSessionRuntime(factory, { cwd, agentDir, sessionManager: manager });
const bind = () => runtime.session.bindExtensions({ mode: "tui", onError: error => errors.push(error.error),
  commandContextActions: { waitForIdle: () => runtime.session.waitForIdle(),
    switchSession: (file, options) => runtime.switchSession(file, options) } });
runtime.setRebindSession(bind);
const evidence = [];
function reported(directory) {
  const value = core("get", terminal);
  assert.equal(value.foreground.pid, process.pid);
  assert.deepEqual(value.labels, { unrelated: "keep", "pi.location.v": "1", "pi.location.cwd": directory,
    "pi.location.pid": String(process.pid), "pi.location.core": expectedCore });
  assert.equal(process.cwd(), cwd, "Native replacement must not require process.chdir");
  evidence.push({ logical: directory, process: process.cwd(), pid: process.pid });
}
try {
  await bind();
  reported(cwd);
  await runtime.session.prompt("/wt new location --local");
  assert.deepEqual(errors, [], "Native entry must succeed");
  const task = runtime.session.sessionManager.getCwd();
  assert.notEqual(task, cwd);
  const saved = runtime.session.sessionFile;
  reported(task);
  await runtime.session.prompt("/wt leave");
  reported(cwd);
  await runtime.switchSession(saved);
  reported(task);
  await runtime.switchSession(original);
  reported(cwd);
  assert.deepEqual(errors, []);
} finally {
  await runtime.dispose();
}
assert.deepEqual(core("get", terminal).labels, { unrelated: "keep" }, "Shutdown must invalidate only owned labels");
writeFileSync(join(root, "result.json"), JSON.stringify({ evidence, errors, shutdown: true }));
