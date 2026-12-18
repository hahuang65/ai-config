import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const [sdkPath, root, scenarioFile, aiPath] = process.argv.slice(2);
const sdk = await import(sdkPath);
const { Check } = await import(createRequire(sdkPath).resolve("typebox/value"));
const scenario = JSON.parse(readFileSync(scenarioFile, "utf8"));
const agentDir = join(root, "home/.pi/agent");
const eventBus = sdk.createEventBus();
const publishedEvents = [];
const emit = eventBus.emit;
eventBus.emit = (channel, data) => {
  publishedEvents.push(channel);
  emit(channel, data);
};
const loader = new sdk.DefaultResourceLoader({ cwd: root, agentDir, eventBus, settingsManager: sdk.SettingsManager.inMemory() });
await loader.reload();
const { extensions, errors } = loader.getExtensions();
if (errors.length) throw new Error(JSON.stringify(errors));
const controller = new AbortController();
const dialogs = [];
let selectionIndex = 0;
const ui = {
  async custom(factory) {
    let answer;
    const keys = { "tui.select.up": "up", "tui.select.down": "down", "tui.select.confirm": "enter", "tui.select.cancel": "escape" };
    const component = factory({ requestRender() {} }, { fg: (_, text) => text },
      { matches: (key, name) => keys[name] === key }, value => { answer = value; });
    dialogs.push({ method: "custom", lines: component.render(48) });
    for (const key of scenario.keys ?? []) component.handleInput(key);
    component.dispose?.();
    return answer;
  },
  async select(title, options, opts) {
    dialogs.push({ method: "select", title, options, hasSignal: opts?.signal === controller.signal });
    if (scenario.abort === "select") controller.abort();
    if (scenario.failure === "select") throw new Error("PRIVATE_UI_FAILURE");
    return Object.hasOwn(scenario, "selection") ? scenario.selection : options[scenario.choices?.[selectionIndex++] ?? scenario.choice ?? 0];
  },
  async input(title, placeholder, opts) {
    dialogs.push({ method: "input", title, hasSignal: opts?.signal === controller.signal });
    if (scenario.abort === "input") controller.abort();
    if (scenario.failure === "input") throw new Error("PRIVATE_UI_FAILURE");
    return scenario.text;
  },
};
const ctx = { cwd: root, mode: scenario.mode ?? "tui", hasUI: scenario.hasUI ?? true, ui };
for (const extension of extensions) {
  for (const handler of extension.handlers.get("session_start") ?? []) await handler({ type: "session_start" }, ctx);
}
const tool = extensions.flatMap(e => [...e.tools.values()]).find(t => t.definition.name === "ask_user_question")?.definition;
if (scenario.abort === "before") controller.abort();
let result = null;
if (tool) {
  result = Check(tool.parameters, scenario.input)
    ? await tool.execute("fixture", scenario.input, controller.signal, undefined, ctx)
    : { validationError: true };
  if (result.structuredContent && !Check(tool.outputSchema, result.structuredContent)) throw new Error("Invalid output schema");
}
async function anthropicSchema() {
  const { normalizeContext } = await import(aiPath);
  const { anthropicProvider } = await import(new URL("./providers/anthropic.js", pathToFileURL(aiPath)));
  const provider = anthropicProvider();
  const model = { ...provider.getModels()[0], baseUrl: "https://unused.invalid" };
  let schema;
  const { name, description, parameters } = tool;
  const context = normalizeContext({
    messages: [{ role: "user", content: "Ask me a question.", timestamp: 0 }],
    tools: [{ name, description, parameters }],
  });
  const stream = provider.stream(model, context, {
    apiKey: "fixture-only",
    maxRetries: 0,
    async fetch(_url, request) {
      const body = JSON.parse(request.body);
      schema = body.tools.find(entry => entry.name === tool.name)?.input_schema;
      return Response.json({ type: "error", error: { type: "invalid_request_error", message: "Fixture stops after capturing the request" } }, { status: 400 });
    },
  });
  const response = await stream.result();
  if (!schema) throw new Error(`Anthropic request was not captured: ${response.errorMessage}`);
  return { schema, accepts: scenario.anthropicInputs.map(input => Check(schema, input)) };
}
const anthropic = aiPath ? await anthropicSchema() : undefined;
console.log(JSON.stringify({ found: !!tool, exposure: tool?.exposure, executionMode: tool?.executionMode, dialogs, publishedEvents, result, anthropic }));
