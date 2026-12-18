import type { ExtensionAPI, ExtensionToolContext } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { retainClarification } from "./scope-clarifications";
import { askBatch, display, type BatchResult, type ChoiceQuestion } from "./question-batch";

const question = Type.String({ minLength: 1, maxLength: 2000, pattern: "\\S" });
const options = Type.Array(Type.Object({
  label: Type.String({ minLength: 1, maxLength: 100, pattern: "\\S" }),
  description: Type.String({ minLength: 1, maxLength: 1000, pattern: "\\S" }),
}, { additionalProperties: false }), { minItems: 2, maxItems: 4 });
const single = Type.Object({ question, options: Type.Optional(options) }, { additionalProperties: false });
const parameters = Type.Object({ questions: Type.Union([
  Type.Array(single, { minItems: 1, maxItems: 1 }),
  Type.Array(Type.Object({ question, options }, { additionalProperties: false }), { minItems: 2, maxItems: 4 }),
]) }, { additionalProperties: false });
const choice = Type.Object({ kind: Type.Literal("choice"), index: Type.Integer({ minimum: 0 }), label: Type.String() });
const singleOutput = Type.Union([
  Type.Object({ status: Type.Literal("answered"), question: Type.String(), answer: Type.Union([
    choice,
    Type.Object({ kind: Type.Literal("text"), text: Type.String({ minLength: 1, maxLength: 4000 }) }),
  ]) }),
  Type.Object({ status: Type.Literal("cancelled"), question: Type.String(), reason: Type.String() }),
  Type.Object({ status: Type.Literal("unavailable"), question: Type.String(), reason: Type.String() }),
]);
export type QuestionInput = Static<typeof single>;
export type Result = Static<typeof singleOutput>;
const output = Type.Union([singleOutput,
  Type.Object({ status: Type.Literal("answered"), answers: Type.Array(Type.Object({ question,
    answer: Type.Union([choice, Type.Object({ kind: Type.Literal("follow_up") })]) })) }),
  Type.Object({ status: Type.Union([Type.Literal("cancelled"), Type.Literal("unavailable")]), reason: Type.String() }),
]);

function respond<T extends Result | BatchResult>(value: T) {
  const text = JSON.stringify(value).replace(/\p{Cc}/gu, character =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return { content: [{ type: "text" as const, text }], details: value, structuredContent: value };
}

async function textAnswer(question: string, signal: AbortSignal | undefined, ctx: ExtensionToolContext) {
  const text = await ctx.ui.input(display(question), "Your answer", { signal });
  if (signal?.aborted) return respond({ status: "cancelled", question, reason: "aborted" });
  if (text === undefined) return respond({ status: "cancelled", question, reason: "dismissed" });
  if (typeof text !== "string" || text.length > 4000) {
    return respond({ status: "unavailable", question, reason: "invalid_response" });
  }
  if (!text.trim()) return respond({ status: "cancelled", question, reason: "empty" });
  return respond({ status: "answered", question, answer: { kind: "text", text } });
}

async function choose(input: QuestionInput, signal: AbortSignal | undefined, ctx: ExtensionToolContext) {
  if (signal?.aborted) return respond({ status: "cancelled", question: input.question, reason: "aborted" });
  if (!ctx.hasUI) return respond({ status: "unavailable", question: input.question, reason: "no_ui" });
  const options = input.options ?? [];
  if (!options.length) return textAnswer(input.question, signal, ctx);
  const labels = options.map((option, index) => `${index + 1}. ${display(option.label)}`);
  const title = [display(input.question), ...options.map((option, index) =>
    `${labels[index]} — ${display(option.description)}`)].join("\n\n");
  const custom = "Type my own answer...";
  const selection = await ctx.ui.select(title, [...labels, custom], { signal });
  if (signal?.aborted) return respond({ status: "cancelled", question: input.question, reason: "aborted" });
  if (selection === undefined) return respond({ status: "cancelled", question: input.question, reason: "dismissed" });
  if (selection === custom) return textAnswer(input.question, signal, ctx);
  const index = labels.indexOf(selection);
  if (index < 0) return respond({ status: "unavailable", question: input.question, reason: "invalid_response" });
  return respond({ status: "answered", question: input.question,
    answer: { kind: "choice", index, label: options[index].label } });
}

export default function questions(pi: ExtensionAPI) {
  const semanticEnabled = process.env.AI_JEV_SCOPE === "1";
  function register(exposure: "hidden" | "model-only") {
    pi.registerTool({
      name: "ask_user_question", label: "Ask a question", exposure,
      description: "Ask a brief clarification question or a small batch of independent choices about requirements or preferences. " +
        "Supply a questions list of 1–4 entries. For one question, include 2–4 choices with trade-offs or omit options for free text. " +
        "For two or more questions, include choices for every question; each allows Follow up with chat instead of an answer. " +
        "Use only for real intent decisions, not routine checkpoints. Ask dependent questions separately. " +
        "Do not request secrets. Not an artifact approval, finding decision, or authorization to commit, install, deliver, or publish. " +
        "Ask in ordinary chat if unavailable. Never treat cancellation as an answer or repeatedly reopen a dismissed question.",
      parameters, outputSchema: output, executionMode: "sequential",
      async execute(id, { questions }, signal, _update, ctx) {
        if (questions.length > 1) {
          if (!questions.every((item): item is ChoiceQuestion => item.options !== undefined)) {
            throw new Error("Each batch question requires choices.");
          }
          const result = await askBatch(questions, signal, ctx);
          if (semanticEnabled && result.status === "answered") {
            for (const [index, { question, answer }] of result.answers.entries()) {
              if (answer.kind === "choice") retainClarification(pi, ctx, id, questions[index], { status: "answered", question, answer });
            }
          }
          return respond(result);
        }
        const [input] = questions;
        try {
          const result = await choose(input, signal, ctx);
          if (semanticEnabled && !signal?.aborted) retainClarification(pi, ctx, id, input, result.details);
          return result;
        }
        catch {
          return signal?.aborted
            ? respond({ status: "cancelled", question: input.question, reason: "aborted" })
            : respond({ status: "unavailable", question: input.question, reason: "ui_error" });
        }
      },
    });
  }
  register("model-only");
  pi.on("session_start", (_event, ctx) => { if (!ctx.hasUI) register("hidden"); });
}
