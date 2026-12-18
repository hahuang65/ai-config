// harnesses/pi/ask-user-question.ts
import { Type } from "typebox";

// harnesses/pi/scope-clarifications.ts
var ENTRY = "ai-config.native-scope-clarification";
var LIMIT = 4096;
var INVALID = "Cannot establish native clarification evidence.";
var text = (value, limit) => typeof value === "string" && value.length <= limit && !!value.trim();
var keys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));
function valid(value) {
  return value && typeof value === "object" && keys(value, ["version", "callEntryId", "toolCallId", "question", "answer", "choice_description"]) && value.version === 1 && text(value.callEntryId, 256) && text(value.toolCallId, 256) && text(value.question, 2000) && text(value.answer, 4000) && (value.choice_description === undefined || text(value.choice_description, 1000));
}
function isCall(entry, id) {
  const content = entry?.type === "message" && entry.message?.role === "assistant" && entry.message.content;
  return Array.isArray(content) && content.length <= 512 && content.some((block) => block?.type === "toolCall" && block.name === "ask_user_question" && block.id === id);
}
function retainClarification(pi, ctx, toolCallId, input, result) {
  if (result.status !== "answered")
    return;
  const branch = ctx.sessionManager.getBranch().slice(-LIMIT);
  const source = branch.findLast((entry) => isCall(entry, toolCallId));
  const answer = result.answer;
  const value = {
    version: 1,
    callEntryId: source?.id ?? "",
    toolCallId,
    question: result.question,
    answer: answer.kind === "text" ? answer.text : answer.label,
    ...answer.kind === "choice" ? { choice_description: input.options?.[answer.index]?.description } : {}
  };
  if (!valid(value))
    throw Error(INVALID);
  pi.appendEntry(ENTRY, value);
}

// harnesses/pi/question-batch.ts
import { Key, matchesKey, wrapTextWithAnsi } from "@earendil-works/pi-tui";
var display = (text2) => text2.replace(/\p{Cc}/gu, " ");
var followUp = "Follow up with chat";
async function askBatch(questions, signal, ctx) {
  if (signal?.aborted)
    return { status: "cancelled", reason: "aborted" };
  if (!ctx.hasUI)
    return { status: "unavailable", reason: "no_ui" };
  try {
    const choices = ctx.mode === "tui" ? await askInTerminal(questions, signal, ctx) : await askInDialogs(questions, signal, ctx);
    if (signal?.aborted)
      return { status: "cancelled", reason: "aborted" };
    if (!choices)
      return { status: "cancelled", reason: "dismissed" };
    if (choices.length !== questions.length || choices.some((value, i) => !Number.isInteger(value) || value < 0 || value > questions[i].options.length)) {
      return { status: "unavailable", reason: "invalid_response" };
    }
    return { status: "answered", answers: questions.map(({ question, options }, i) => ({
      question,
      answer: choices[i] === options.length ? { kind: "follow_up" } : { kind: "choice", index: choices[i], label: options[choices[i]].label }
    })) };
  } catch {
    return signal?.aborted ? { status: "cancelled", reason: "aborted" } : { status: "unavailable", reason: "ui_error" };
  }
}
async function askInDialogs(questions, signal, ctx) {
  const chosen = [];
  for (const [i, question] of questions.entries()) {
    if (signal?.aborted)
      return;
    const labels = question.options.map((option, index) => `${index + 1}. ${display(option.label)}`);
    const title = [
      `${i + 1}/${questions.length}. ${display(question.question)}`,
      ...question.options.map((option, index) => `${labels[index]} — ${display(option.description)}`)
    ].join(`

`);
    const options = [...labels, followUp];
    const selection = await ctx.ui.select(title, options, { signal });
    if (selection === undefined || signal?.aborted)
      return;
    chosen.push(options.indexOf(selection));
  }
  return chosen;
}
function askInTerminal(questions, signal, ctx) {
  return ctx.ui.custom((tui, theme, keys2, done) => {
    const answers = questions.map(() => -1);
    let page = 0;
    let row = 0;
    let warning = "";
    const abort = () => done(undefined);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted)
      queueMicrotask(abort);
    const go = (next) => {
      page = (next + questions.length + 1) % (questions.length + 1);
      row = Math.max(0, answers[page] ?? 0);
      warning = "";
    };
    return {
      invalidate() {},
      dispose() {
        signal?.removeEventListener("abort", abort);
      },
      handleInput(data) {
        const question = questions[page];
        if (keys2.matches(data, "tui.select.cancel"))
          return done(undefined);
        if (matchesKey(data, Key.left) || matchesKey(data, Key.shift("tab")))
          go(page - 1);
        else if (matchesKey(data, Key.right) || matchesKey(data, Key.tab))
          go(page + 1);
        else if (question && keys2.matches(data, "tui.select.up"))
          row = Math.max(0, row - 1);
        else if (question && keys2.matches(data, "tui.select.down"))
          row = Math.min(question.options.length, row + 1);
        else if (keys2.matches(data, "tui.select.confirm") || matchesKey(data, Key.space)) {
          if (question) {
            answers[page] = row;
            go(page + 1);
          } else {
            const missing = answers.indexOf(-1);
            if (missing < 0)
              return done(answers);
            go(missing);
            warning = "Choose an answer or follow up with chat before submitting.";
          }
        } else
          return;
        tui.requestRender();
      },
      render(width) {
        const question = questions[page];
        const lines = [theme.fg("accent", question ? `Question ${page + 1} of ${questions.length}` : "Submit answers")];
        if (question) {
          lines.push(display(question.question), ...question.options.map((option, i) => `${row === i ? ">" : " "} (${answers[page] === i ? "•" : " "}) ${display(option.label)} — ${display(option.description)}`));
          lines.push(`${row === question.options.length ? ">" : " "} [${answers[page] === question.options.length ? "x" : " "}] ${followUp}`);
        } else {
          lines.push(...questions.map(({ options }, i) => `${i + 1}. ${answers[i] === options.length ? followUp : answers[i] < 0 ? "Unanswered" : display(options[answers[i]].label)}`));
        }
        if (warning)
          lines.push(theme.fg("warning", warning));
        lines.push(theme.fg("muted", "←/→ question · ↑/↓ option · Enter select or submit · Esc cancel"));
        return lines.flatMap((line) => wrapTextWithAnsi(line, Math.max(1, width)));
      }
    };
  }, { blocked: { kind: "question", message: "Answer questions" } });
}

// harnesses/pi/ask-user-question.ts
var question = Type.String({ minLength: 1, maxLength: 2000, pattern: "\\S" });
var options = Type.Array(Type.Object({
  label: Type.String({ minLength: 1, maxLength: 100, pattern: "\\S" }),
  description: Type.String({ minLength: 1, maxLength: 1000, pattern: "\\S" })
}, { additionalProperties: false }), { minItems: 2, maxItems: 4 });
var single = Type.Object({ question, options: Type.Optional(options) }, { additionalProperties: false });
var parameters = Type.Object({ questions: Type.Union([
  Type.Array(single, { minItems: 1, maxItems: 1 }),
  Type.Array(Type.Object({ question, options }, { additionalProperties: false }), { minItems: 2, maxItems: 4 })
]) }, { additionalProperties: false });
var choice = Type.Object({ kind: Type.Literal("choice"), index: Type.Integer({ minimum: 0 }), label: Type.String() });
var singleOutput = Type.Union([
  Type.Object({ status: Type.Literal("answered"), question: Type.String(), answer: Type.Union([
    choice,
    Type.Object({ kind: Type.Literal("text"), text: Type.String({ minLength: 1, maxLength: 4000 }) })
  ]) }),
  Type.Object({ status: Type.Literal("cancelled"), question: Type.String(), reason: Type.String() }),
  Type.Object({ status: Type.Literal("unavailable"), question: Type.String(), reason: Type.String() })
]);
var output = Type.Union([
  singleOutput,
  Type.Object({ status: Type.Literal("answered"), answers: Type.Array(Type.Object({
    question,
    answer: Type.Union([choice, Type.Object({ kind: Type.Literal("follow_up") })])
  })) }),
  Type.Object({ status: Type.Union([Type.Literal("cancelled"), Type.Literal("unavailable")]), reason: Type.String() })
]);
function respond(value) {
  const text2 = JSON.stringify(value).replace(/\p{Cc}/gu, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return { content: [{ type: "text", text: text2 }], details: value, structuredContent: value };
}
async function textAnswer(question2, signal, ctx) {
  const text2 = await ctx.ui.input(display(question2), "Your answer", { signal });
  if (signal?.aborted)
    return respond({ status: "cancelled", question: question2, reason: "aborted" });
  if (text2 === undefined)
    return respond({ status: "cancelled", question: question2, reason: "dismissed" });
  if (typeof text2 !== "string" || text2.length > 4000) {
    return respond({ status: "unavailable", question: question2, reason: "invalid_response" });
  }
  if (!text2.trim())
    return respond({ status: "cancelled", question: question2, reason: "empty" });
  return respond({ status: "answered", question: question2, answer: { kind: "text", text: text2 } });
}
async function choose(input, signal, ctx) {
  if (signal?.aborted)
    return respond({ status: "cancelled", question: input.question, reason: "aborted" });
  if (!ctx.hasUI)
    return respond({ status: "unavailable", question: input.question, reason: "no_ui" });
  const options2 = input.options ?? [];
  if (!options2.length)
    return textAnswer(input.question, signal, ctx);
  const labels = options2.map((option, index2) => `${index2 + 1}. ${display(option.label)}`);
  const title = [display(input.question), ...options2.map((option, index2) => `${labels[index2]} — ${display(option.description)}`)].join(`

`);
  const custom = "Type my own answer...";
  const selection = await ctx.ui.select(title, [...labels, custom], { signal });
  if (signal?.aborted)
    return respond({ status: "cancelled", question: input.question, reason: "aborted" });
  if (selection === undefined)
    return respond({ status: "cancelled", question: input.question, reason: "dismissed" });
  if (selection === custom)
    return textAnswer(input.question, signal, ctx);
  const index = labels.indexOf(selection);
  if (index < 0)
    return respond({ status: "unavailable", question: input.question, reason: "invalid_response" });
  return respond({
    status: "answered",
    question: input.question,
    answer: { kind: "choice", index, label: options2[index].label }
  });
}
function questions(pi) {
  const semanticEnabled = process.env.AI_JEV_SCOPE === "1";
  function register(exposure) {
    pi.registerTool({
      name: "ask_user_question",
      label: "Ask a question",
      exposure,
      description: "Ask a brief clarification question or a small batch of independent choices about requirements or preferences. " + "Supply a questions list of 1–4 entries. For one question, include 2–4 choices with trade-offs or omit options for free text. " + "For two or more questions, include choices for every question; each allows Follow up with chat instead of an answer. " + "Use only for real intent decisions, not routine checkpoints. Ask dependent questions separately. " + "Do not request secrets. Not an artifact approval, finding decision, or authorization to commit, install, deliver, or publish. " + "Ask in ordinary chat if unavailable. Never treat cancellation as an answer or repeatedly reopen a dismissed question.",
      parameters,
      outputSchema: output,
      executionMode: "sequential",
      async execute(id, { questions: questions2 }, signal, _update, ctx) {
        if (questions2.length > 1) {
          if (!questions2.every((item) => item.options !== undefined)) {
            throw new Error("Each batch question requires choices.");
          }
          const result = await askBatch(questions2, signal, ctx);
          if (semanticEnabled && result.status === "answered") {
            for (const [index, { question: question2, answer }] of result.answers.entries()) {
              if (answer.kind === "choice")
                retainClarification(pi, ctx, id, questions2[index], { status: "answered", question: question2, answer });
            }
          }
          return respond(result);
        }
        const [input] = questions2;
        try {
          const result = await choose(input, signal, ctx);
          if (semanticEnabled && !signal?.aborted)
            retainClarification(pi, ctx, id, input, result.details);
          return result;
        } catch {
          return signal?.aborted ? respond({ status: "cancelled", question: input.question, reason: "aborted" }) : respond({ status: "unavailable", question: input.question, reason: "ui_error" });
        }
      }
    });
  }
  register("model-only");
  pi.on("session_start", (_event, ctx) => {
    if (!ctx.hasUI)
      register("hidden");
  });
}
export {
  questions as default
};
