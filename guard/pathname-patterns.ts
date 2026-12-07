import { commandWords, literalWord, redirects, wordValue } from "./bash-command";
import { invocation, invocationNodes } from "./command-invocations";
import { field, named, ShellSyntaxError, type ShellNode } from "./shell-parser";

interface PathnameValue {
  value: string;
  pattern: boolean;
}

const MAGIC = /[*?{\[]/;
const MAX_VALUES = 64;

/** The grammar can split a backtick concatenation into adjacent argument nodes. */
export function pathnameWords(nodes: ShellNode[]): ShellNode[] {
  const words: ShellNode[] = [];
  for (const node of nodes) {
    const previous = words.at(-1);
    if (previous?.field === "argument" && node.field === "argument" && previous.end === node.start) {
      words[words.length - 1] = { ...previous, type: "concatenation", end: node.end,
        text: previous.text + node.text, children: [previous, node] };
    } else words.push(node);
  }
  return words;
}

/** Inspect visible expansion alternatives without executing or resolving arbitrary shell code. */
export function pathnameValues(node: ShellNode, deferred = false, splitting = true): PathnameValue[] {
  if (node.type === "variable_assignment") {
    const value = field(node, "value");
    return value ? assignedPathnameValues(value) : [];
  }
  if (node.type === "command_substitution") {
    const commands = substitutionCommands(node);
    if (commands.length > 1) throw new ShellSyntaxError("Multiple substitution producers cannot be safely reconstructed.");
    const alternatives = commands.flatMap((command) => {
      const formatted = printfValues(command, splitting);
      if (formatted) return formatted;
      const operands = pathnameWords(commandWords(command)).filter((word) => word.type !== "command_name");
      return [{ value: "", pattern: false }, ...operands.flatMap((operand) => pathnameValues(operand, true, splitting))];
    });
    return bounded(alternatives.length ? alternatives : [{ value: "", pattern: false }]);
  }
  if (["string", "translated_string"].includes(node.type)) {
    return joinValues(named(node).map((child) => pathnameValues(child, true, false)))
      .map(({ value, pattern }) => ({ value, pattern: deferred && pattern }));
  }
  if (["concatenation", "command_name"].includes(node.type)) {
    return joinValues(named(node).map((child) => pathnameValues(child, deferred, splitting)));
  }
  if (node.type === "expansion") {
    const alternatives = named(node).filter((child) => child.type !== "variable_name")
      .flatMap((child) => pathnameValues(child, true, splitting));
    const operator = field(node, "operator")?.text;
    if ((alternatives.length === 0 || ![":-", ":="].includes(operator ?? "")) && node.text !== "${HOME}") {
      alternatives.push({ value: "", pattern: false });
    }
    return bounded([{ value: wordValue(node), pattern: false }, ...alternatives]);
  }
  const value = wordValue(node);
  if (node.type === "simple_expansion" && node.text !== "$HOME") {
    return [{ value, pattern: false }, { value: "", pattern: false }];
  }
  const pattern = deferred ? MAGIC.test(value)
    : ["word", "brace_expression", "extglob_pattern"].includes(node.type)
      && MAGIC.test(node.text.replace(/\\[\s\S]/g, ""));
  return [{ value, pattern }];
}

/** Assignments do not split immediately; retain fields that a later unquoted use could expose. */
export function assignedPathnameValues(node: ShellNode): PathnameValue[] {
  return bounded(pathnameValues(node, true, false).flatMap((candidate) => {
    if (!/[ \t\n]/.test(candidate.value)) return [candidate];
    const fields = candidate.value.split(/[ \t\n]+/).filter(Boolean)
      .map((value) => ({ value, pattern: MAGIC.test(value) }));
    return [candidate, ...fields];
  }));
}

function substitutionCommands(node: ShellNode): ShellNode[] {
  const body = named(node).filter((child) => child.type !== "comment");
  if (body.some((child) => !["command", "variable_assignment"].includes(child.type)
    || child.type === "command" && redirects(child.text).length > 0)) {
    throw new ShellSyntaxError("Conditional, grouped, or redirected substitution output cannot be safely reconstructed.");
  }
  return body.filter((child) => child.type === "command");
}

function printfValues(command: ShellNode, splitting: boolean): PathnameValue[] | undefined {
  if (invocation(command.text)[0] !== "printf") return undefined;
  const operands = invocationNodes(command.text).slice(1);
  if (wordValue(operands[0] ?? command) === "--") operands.shift();
  const format = operands[0] && literalWord(operands.shift()!);
  if (format === null || format === undefined || format.startsWith("-")) return undefined;
  const tokens = format.match(/%s|%%|\\n|[^%\\]+/g) ?? [];
  if (tokens.join("") !== format) return undefined;
  const arity = tokens.filter((token) => token === "%s").length;
  if (operands.some((operand) => !stablePrintfOperand(operand))) {
    throw new ShellSyntaxError("Printf operand expansion can change argument cardinality and cannot be safely reconstructed.");
  }
  let outputs: PathnameValue[] = [{ value: "", pattern: false }];
  let index = 0;
  do {
    for (const token of tokens) {
      let part: PathnameValue[];
      if (token === "%s") {
        part = operands[index] ? pathnameValues(operands[index], true, false) : [{ value: "", pattern: false }];
        index += 1;
      } else {
        const value = token === "%%" ? "%" : token === "\\n" ? "\n" : token;
        part = [{ value, pattern: MAGIC.test(value) }];
      }
      outputs = joinValues([outputs, part]);
    }
  } while (arity > 0 && index < operands.length);
  outputs = outputs.map(({ value, pattern }) => ({ value: value.replace(/\n+$/, ""), pattern }));
  if (splitting && outputs.some(({ value }) => /[ \t\n]/.test(value))) {
    throw new ShellSyntaxError("Formatted substitution output with field splitting cannot be safely reconstructed.");
  }
  return outputs;
}

function stablePrintfOperand(node: ShellNode): boolean {
  if (["string", "translated_string"].includes(node.type)) return quotedPrintfOperand(node);
  if (literalWord(node) !== null) return true;
  return node.type === "concatenation" && named(node).every(stablePrintfOperand);
}

function quotedPrintfOperand(node: ShellNode): boolean {
  if (node.type === "command_substitution") return true;
  if (node.type === "expansion" && node.children[1]?.type === "#") return true;
  if (node.type === "special_variable_name" && node.text === "@") return false;
  if (node.type === "subscript") return field(node, "index")?.text !== "@";
  if (node.type === "expansion" && node.children.some((child) => child.type === "!")
    && node.children.some((child) => child.type === "@")) return false;
  if (node.type === "word" && node.text.replace(/\\[\s\S]/g, "").includes("$")) return false;
  return named(node).every(quotedPrintfOperand);
}

function joinValues(parts: PathnameValue[][]): PathnameValue[] {
  return parts.reduce((prefixes, suffixes) => bounded(prefixes.flatMap((prefix) => suffixes.map((suffix) => ({
    value: prefix.value + suffix.value,
    pattern: prefix.pattern || suffix.pattern,
  })))), [{ value: "", pattern: false }]);
}

function bounded(values: PathnameValue[]): PathnameValue[] {
  if (values.length > MAX_VALUES || values.some(({ value }) => Buffer.byteLength(value) > 65_536)) {
    throw new ShellSyntaxError("The Bash pathname alternatives exceed the inspection limit.");
  }
  return values;
}
