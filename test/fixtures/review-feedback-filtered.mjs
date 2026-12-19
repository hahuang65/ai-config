// Native runtime fixture: a filtered open loses its receipt, then an unfiltered reopen delivers the retained feedback.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { feedbackModel } from "./review-feedback-model.mjs";
const [sdkFile, aiFile, cwd, extension, cli] = process.argv.slice(2);
const sdk = await import(sdkFile);
const file = join(cwd, "artifact.html");
writeFileSync(file, "<h1>Filtered open fixture</h1>");
const quote = text => `'${text.replaceAll("'", "'\\''")}'`;
const open = `${quote(cli)} open ${quote(file)} --no-browser`;
const command = args => JSON.parse(execFileSync(cli, args, { cwd, encoding: "utf8", timeout: 10_000 }));
const status = () => command(["poll", file, "--timeout", "0"]);
const attached = () => command(["attached", "--harness", "pi", "--conversation", session.sessionFile, "--workspace", cwd]).artifacts;
async function submit(id, message) {
  const descriptor = JSON.parse(readFileSync(join(process.env.AR_ROOT, createHash("sha256").update(file).digest("hex"), "server.json"), "utf8"));
  const origin = `http://127.0.0.1:${descriptor.port}`;
  const response = await fetch(`${origin}/submit`, { method: "POST", headers: {
    authorization: `Bearer ${descriptor.capability}`, origin, "content-type": "application/json",
  }, body: JSON.stringify({ id, action: "feedback", revision: status().current_revision, message, annotations: [] }) });
  assert.equal(response.status, 200);
}
let requests = 0;
let failure;
const reporting = respond => (request, count) => {
  try { return respond(request, count); } catch (error) { failure ??= error; throw error; }
};
const { modelRuntime, model } = await feedbackModel(sdk, aiFile, reporting((request, count) => {
  requests = count;
  if (count === 1) return { tool: { name: "bash", arguments: { command: `${open} | cut -c1-16` } } };
  if (count === 2) {
    const result = request.messages.find(message => message.role === "toolResult");
    const text = result.content.map(part => part.text).join("\n");
    assert.ok(text.startsWith('{"status":"open"'), "The filtered command output must stay first");
    assert.ok(text.includes("has no open receipt"), "A filtered open must tell the agent that feedback is not attached");
    assert.deepEqual(attached(), [], "A filtered open cannot attach the conversation");
    return { wait: submit("filtered-open-feedback-0001", "Explain the retained feedback."), tool: { name: "bash", arguments: { command: open } } };
  }
  if (count === 3) {
    assert.ok(!JSON.stringify(request.messages.at(-1)).includes("has no open receipt"), "An unfiltered open needs no notice");
    return { text: "Opened the review again with unfiltered output." };
  }
  if (count === 4) {
    assert.equal(status().processing.state, "working");
    return { text: "Explained the retained feedback." };
  }
  throw Error("Unexpected provider request");
}));
const settingsManager = sdk.SettingsManager.inMemory({ cacheWarming: "off", retry: { enabled: false } });
settingsManager.setProjectTrusted(true);
const services = await sdk.createAgentSessionServices({ cwd, agentDir: process.env.PI_CODING_AGENT_DIR,
  settingsManager, modelRuntime, resourceLoaderOptions: { additionalExtensionPaths: [extension] } });
assert.deepEqual(services.resourceLoader.getExtensions().errors, []);
const runtime = await sdk.createAgentSessionRuntime(async ({ sessionManager, sessionStartEvent }) => ({
  ...await sdk.createAgentSessionFromServices({ services, sessionManager, sessionStartEvent, model, thinkingLevel: "off" }),
  services, diagnostics: services.diagnostics,
}), { cwd, agentDir: process.env.PI_CODING_AGENT_DIR, sessionManager: sdk.SessionManager.create(cwd) });
const session = runtime.session;
const errors = [];
try {
  await session.bindExtensions({ mode: "rpc", onError: error => errors.push(error.error) });
  await session.prompt("Open the synthetic artifact review.");
  if (failure) throw failure;
  assert.deepEqual(attached(), [file], "The unfiltered reopen must attach the originating conversation");
  const deadline = Date.now() + 10_000;
  while (status().processing.state !== "answered") {
    if (failure) throw failure;
    if (Date.now() > deadline) throw Error(`Retained feedback was not delivered: requests=${requests}; errors=${JSON.stringify(errors)}`);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  await session.waitForIdle();
  assert.equal(requests, 4);
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log(JSON.stringify({ reported: true, attached: true, retainedAnswered: true }));
} finally {
  await runtime.dispose();
  try { command(["stop", file]); } catch {}
}
