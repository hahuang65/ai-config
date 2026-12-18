import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { installedAiFile, installedSdkFile } from "./fixtures/installed-pi-sdk";

const question = { question: "Which storage approach?", options: [
  { label: "SQLite", description: "Simple local storage; one writer." },
  { label: "Postgres", description: "Shared writes; requires a service." },
] };

const processTimeoutMs = 15_000;
const invalidQuestions = [
  { ...question, question: " " }, { ...question, question: "x".repeat(2001) },
  { ...question, options: [question.options[0]] }, { ...question, options: Array(5).fill(question.options[0]) },
  { ...question, options: [{ label: "Missing trade-off" }, question.options[1]] },
  { ...question, multiSelect: true }, { ...question, notes: "Unrequested feature" },
].map(item => ({ questions: [item] }));

function ask(scenario: Record<string, unknown> = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "pi-questions-")));
  try {
    const extensions = join(root, "home/.pi/agent/extensions");
    mkdirSync(extensions, { recursive: true });
    writeFileSync(join(root, "scenario.json"), JSON.stringify({ input: { questions: [question] }, ...scenario }));
    const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
    const link = manifest.links.find((entry: { destination: string }) => entry.destination === ".pi/agent/extensions/ask-user-question.ts");
    if (link) symlinkSync(fileURLToPath(new URL(`../${link.target}`, import.meta.url)), join(extensions, "ask-user-question.ts"));
    const sdk = installedSdkFile();
    const run = Bun.spawnSync(["node", fileURLToPath(new URL("./fixtures/pi-questions.mjs", import.meta.url)),
      sdk, root, join(root, "scenario.json"), ...(scenario.anthropicInputs ? [installedAiFile(sdk)] : [])], { cwd: root, timeout: processTimeoutMs,
      env: { HOME: join(root, "home"), PATH: process.env.PATH, PI_CODING_AGENT_DIR: join(root, "home/.pi/agent"), PI_OFFLINE: "1" },
      stdout: "pipe", stderr: "pipe" });
    expect(run.exitCode, run.stderr.toString()).toBe(0);
    return JSON.parse(run.stdout.toString());
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("the shipped Pi question bundle matches its reviewed source", async () => {
  const build = await Bun.build({ entrypoints: [fileURLToPath(new URL("../harnesses/pi/ask-user-question.ts", import.meta.url))],
    target: "node", format: "esm", external: ["@earendil-works/pi-coding-agent", "@earendil-works/pi-tui", "typebox"] });
  expect(build.success, JSON.stringify(build.logs)).toBe(true);
  expect(await build.outputs[0].text()).toBe(readFileSync(new URL("../harnesses/pi/ask-user-question.bundle.ts", import.meta.url), "utf8"));
});

test("the public schema bounds questions and choices without accepting questionnaire features", () => {
  for (const input of invalidQuestions) {
    const result = ask({ input });
    expect(result.result).toEqual({ validationError: true });
    expect(result.dialogs).toEqual([]);
  }
}, (invalidQuestions.length + 1) * processTimeoutMs);

const batch = { questions: [question, { ...question, question: "Which task should go first?" }] };

test("the Anthropic request declares one input shape for a single question or a batch", () => {
  const open = { question: "What should this be called?" };
  const valid = [{ questions: [open] }, { questions: [question] }, batch, { questions: Array(4).fill(question) }];
  const invalid = [{}, question, { ...batch, question: open.question }, { questions: [] },
    { questions: Array(5).fill(question) }, { questions: [question, open] },
    { questions: [{ ...question, options: [question.options[0]] }] }];
  const inputs = [...valid, ...invalid];
  const { anthropic } = ask({ anthropicInputs: inputs });
  expect(anthropic.schema).toMatchObject({ type: "object", properties: { questions: expect.any(Object) },
    required: ["questions"], additionalProperties: false });
  for (const [index, input] of inputs.entries()) {
    expect(anthropic.accepts[index], JSON.stringify(input)).toBe(index < valid.length);
  }
});

test("batch questions return one answer or a chat deferral per question", () => {
  const run = ask({ input: batch, mode: "rpc", choices: [0, 2] });
  expect(run.dialogs).toHaveLength(2);
  expect(run.dialogs[1].options[2]).toBe("Follow up with chat");
  expect(run.result.structuredContent).toEqual({ status: "answered", answers: [
    { question: question.question, answer: { kind: "choice", index: 0, label: "SQLite" } },
    { question: batch.questions[1].question, answer: { kind: "follow_up" } },
  ] });
});

test("a terminal batch renders a per-question chat checkbox and submits the batch", () => {
  const run = ask({ input: batch, keys: ["enter", "down", "down", "enter", "enter"] });
  expect(run.dialogs[0].lines.join("\n")).toContain("[ ] Follow up with chat");
  expect(run.result.structuredContent.answers.map(({ answer }: { answer: { kind: string } }) => answer.kind))
    .toEqual(["choice", "follow_up"]);
});

test("the installed Pi question tool shows trade-offs and returns a model-only single choice", () => {
  const result = ask();
  expect(result.found).toBe(true);
  expect(result.exposure).toBe("model-only");
  expect(result.executionMode).toBe("sequential");
  expect(result.dialogs).toHaveLength(1);
  expect(result.dialogs[0].method).toBe("select");
  expect(result.dialogs[0].title).toContain(question.question);
  for (const option of question.options) expect(result.dialogs[0].title).toContain(option.description);
  expect(result.result.structuredContent).toEqual({ status: "answered", question: question.question,
    answer: { kind: "choice", index: 0, label: "SQLite" } });
  expect(JSON.parse(result.result.content[0].text)).toEqual(result.result.structuredContent);
  expect(result.publishedEvents).toEqual([]);
});

test("dismissing either native dialog returns cancelled without an answer", () => {
  for (const scenario of [{ choice: -1 }, { choice: 2 }]) {
    const result = ask(scenario);
    expect(result.result.structuredContent).toEqual({ status: "cancelled", question: question.question, reason: "dismissed" });
    expect(result.publishedEvents).toEqual([]);
  }
});

test("headless Pi withdraws the question tool and reports unavailable without opening UI", () => {
  const result = ask({ mode: "print", hasUI: false });
  expect(result.exposure).toBe("hidden");
  expect(result.dialogs).toEqual([]);
  expect(result.publishedEvents).toEqual([]);
  expect(result.result.structuredContent).toEqual({ status: "unavailable", question: question.question, reason: "no_ui" });
});

test("abort before or during a native dialog never accepts a late answer", () => {
  for (const scenario of [{ abort: "before" }, { abort: "select" }, { abort: "input", choice: 2, text: "Late answer" }]) {
    const result = ask(scenario);
    expect(result.result.structuredContent).toEqual({ status: "cancelled", question: question.question, reason: "aborted" });
    expect(result.publishedEvents).toEqual([]);
    if (scenario.abort === "before") expect(result.dialogs).toEqual([]);
  }
});

test("a failing UI returns unavailable without leaking private exception details", () => {
  for (const scenario of [{ failure: "select" }, { failure: "input", choice: 2 }]) {
    const result = ask(scenario);
    expect(result.result.structuredContent).toEqual({ status: "unavailable", question: question.question, reason: "ui_error" });
    expect(JSON.stringify(result)).not.toContain("PRIVATE_UI_FAILURE");
    expect(result.publishedEvents).toEqual([]);
  }
});

test("an open question needs no artificial choices and uses native text input", () => {
  const result = ask({ input: { questions: [{ question: "What should this be called?" }] }, text: "Workspace" });
  expect(result.dialogs.map((dialog: { method: string }) => dialog.method)).toEqual(["input"]);
  expect(result.publishedEvents).toEqual([]);
  expect(result.result.structuredContent).toEqual({ status: "answered", question: "What should this be called?",
    answer: { kind: "text", text: "Workspace" } });
});

test("empty custom text is cancellation, not a fabricated answer or a retry", () => {
  for (const text of ["", "  \t\n"]) {
    const result = ask({ choice: 2, text });
    expect(result.result.structuredContent).toEqual({ status: "cancelled", question: question.question, reason: "empty" });
    expect(result.dialogs).toHaveLength(2);
  }
});

test("unrecognized UI responses never select an option or enter the model as an answer", () => {
  for (const selection of ["Unlisted answer", 42]) {
    const result = ask({ mode: "rpc", selection });
    expect(result.result.structuredContent).toEqual({ status: "unavailable", question: question.question, reason: "invalid_response" });
  }
});

test("oversized or non-text custom answers return a bounded unavailable result", () => {
  for (const text of ["x".repeat(4001), 42]) {
    const result = ask({ choice: 2, text });
    expect(result.result.structuredContent).toEqual({ status: "unavailable", question: question.question, reason: "invalid_response" });
    expect(JSON.stringify(result.result).length).toBeLessThan(1000);
  }
});

test("model-provided terminal controls cannot reach the native dialog", () => {
  const input = { question: "Pick \u001b[31mstorage\u009b31m", options: [
    { label: "\u001b]52;c;QQ==\u0007SQLite", description: "Local\u009b31m only" }, question.options[1],
  ] };
  const result = ask({ input: { questions: [input] } });
  const dialog = result.dialogs[0];
  expect(dialog.title + dialog.options.join(" ")).not.toMatch(/[\u001b\u0007\u009b]/);
  expect(result.result.content[0].text).not.toMatch(/[\u001b\u0007\u009b]/);
  expect(JSON.parse(result.result.content[0].text)).toEqual(result.result.structuredContent);
  expect(result.result.structuredContent.status).toBe("answered");
});

for (const mode of ["tui", "rpc"]) {
  test(`Pi ${mode} supports a custom answer through native select and input dialogs`, () => {
    const result = ask({ mode, choice: 2, text: "Use a plain file for the prototype." });
    expect(result.dialogs.map((dialog: { method: string }) => dialog.method)).toEqual(["select", "input"]);
    expect(result.dialogs.every((dialog: { hasSignal: boolean }) => dialog.hasSignal)).toBe(true);
    expect(result.publishedEvents).toEqual([]);
    expect(result.result.structuredContent).toEqual({ status: "answered", question: question.question,
      answer: { kind: "text", text: "Use a plain file for the prototype." } });
  });
}
