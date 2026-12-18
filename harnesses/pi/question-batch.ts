import type { ExtensionToolContext } from "@earendil-works/pi-coding-agent";
import { Key, matchesKey, wrapTextWithAnsi } from "@earendil-works/pi-tui";

export type ChoiceQuestion = { question: string; options: { label: string; description: string }[] };
export type Choice = { kind: "choice"; index: number; label: string };
export type BatchAnswer = { question: string; answer: Choice | { kind: "follow_up" } };
export type BatchResult = { status: "answered"; answers: BatchAnswer[] }
  | { status: "cancelled"; reason: "dismissed" | "aborted" }
  | { status: "unavailable"; reason: "no_ui" | "ui_error" | "invalid_response" };

export const display = (text: string) => text.replace(/\p{Cc}/gu, " ");
const followUp = "Follow up with chat";

export async function askBatch(questions: ChoiceQuestion[], signal: AbortSignal | undefined, ctx: ExtensionToolContext): Promise<BatchResult> {
  if (signal?.aborted) return { status: "cancelled", reason: "aborted" };
  if (!ctx.hasUI) return { status: "unavailable", reason: "no_ui" };
  try {
    const choices = ctx.mode === "tui"
      ? await askInTerminal(questions, signal, ctx)
      : await askInDialogs(questions, signal, ctx);
    if (signal?.aborted) return { status: "cancelled", reason: "aborted" };
    if (!choices) return { status: "cancelled", reason: "dismissed" };
    if (choices.length !== questions.length || choices.some((value, i) =>
      !Number.isInteger(value) || value < 0 || value > questions[i].options.length)) {
      return { status: "unavailable", reason: "invalid_response" };
    }
    return { status: "answered", answers: questions.map(({ question, options }, i) => ({ question,
      answer: choices[i] === options.length ? { kind: "follow_up" } :
        { kind: "choice", index: choices[i], label: options[choices[i]].label } })) };
  } catch {
    return signal?.aborted ? { status: "cancelled", reason: "aborted" } : { status: "unavailable", reason: "ui_error" };
  }
}

async function askInDialogs(questions: ChoiceQuestion[], signal: AbortSignal | undefined, ctx: ExtensionToolContext) {
  const chosen: number[] = [];
  for (const [i, question] of questions.entries()) {
    if (signal?.aborted) return;
    const labels = question.options.map((option, index) => `${index + 1}. ${display(option.label)}`);
    const title = [`${i + 1}/${questions.length}. ${display(question.question)}`,
      ...question.options.map((option, index) => `${labels[index]} — ${display(option.description)}`)].join("\n\n");
    const options = [...labels, followUp];
    const selection = await ctx.ui.select(title, options, { signal });
    if (selection === undefined || signal?.aborted) return;
    chosen.push(options.indexOf(selection));
  }
  return chosen;
}

function askInTerminal(questions: ChoiceQuestion[], signal: AbortSignal | undefined, ctx: ExtensionToolContext) {
  return ctx.ui.custom<number[] | undefined>((tui, theme, keys, done) => {
    const answers = questions.map(() => -1);
    let page = 0;
    let row = 0;
    let warning = "";
    const abort = () => done(undefined);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) queueMicrotask(abort);
    const go = (next: number) => {
      page = (next + questions.length + 1) % (questions.length + 1);
      row = Math.max(0, answers[page] ?? 0);
      warning = "";
    };
    return {
      invalidate() {},
      dispose() { signal?.removeEventListener("abort", abort); },
      handleInput(data: string) {
        const question = questions[page];
        if (keys.matches(data, "tui.select.cancel")) return done(undefined);
        if (matchesKey(data, Key.left) || matchesKey(data, Key.shift("tab"))) go(page - 1);
        else if (matchesKey(data, Key.right) || matchesKey(data, Key.tab)) go(page + 1);
        else if (question && keys.matches(data, "tui.select.up")) row = Math.max(0, row - 1);
        else if (question && keys.matches(data, "tui.select.down")) row = Math.min(question.options.length, row + 1);
        else if (keys.matches(data, "tui.select.confirm") || matchesKey(data, Key.space)) {
          if (question) {
            answers[page] = row;
            go(page + 1);
          } else {
            const missing = answers.indexOf(-1);
            if (missing < 0) return done(answers);
            go(missing);
            warning = "Choose an answer or follow up with chat before submitting.";
          }
        } else return;
        tui.requestRender();
      },
      render(width: number) {
        const question = questions[page];
        const lines = [theme.fg("accent", question ? `Question ${page + 1} of ${questions.length}` : "Submit answers")];
        if (question) {
          lines.push(display(question.question), ...question.options.map((option, i) =>
            `${row === i ? ">" : " "} (${answers[page] === i ? "•" : " "}) ${display(option.label)} — ${display(option.description)}`));
          lines.push(`${row === question.options.length ? ">" : " "} [${answers[page] === question.options.length ? "x" : " "}] ${followUp}`);
        } else {
          lines.push(...questions.map(({ options }, i) => `${i + 1}. ${answers[i] === options.length ? followUp :
            answers[i] < 0 ? "Unanswered" : display(options[answers[i]].label)}`));
        }
        if (warning) lines.push(theme.fg("warning", warning));
        lines.push(theme.fg("muted", "←/→ question · ↑/↓ option · Enter select or submit · Esc cancel"));
        return lines.flatMap(line => wrapTextWithAnsi(line, Math.max(1, width)));
      },
    };
  }, { blocked: { kind: "question", message: "Answer questions" } });
}
