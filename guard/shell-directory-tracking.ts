import path from "node:path";
import { commandNode, literalWord, stageNode } from "./bash-command";
import { anyInvocation, invocation } from "./command-invocations";
import { field, named, parseShell, ShellSyntaxError, type ShellNode } from "./shell-parser";
import { staticShellValue } from "./shell-values";

interface DirectoryContext { cwd?: string; home?: string }
interface DirectoryAssignment { name: string; value: string }
interface DirectoryState {
  cwd?: string;
  resolutionLost: boolean;
  safePrefix: boolean;
  assignment: DirectoryAssignment | null;
}

/** AND chains continue only on success; unconditional statements also inherit every failure state. */
export function shellDirectoryAccess(
  command: string,
  context: DirectoryContext,
  referencesState: (statement: string, cwd: string | undefined) => boolean,
  protectedDirectory: (cwd: string) => boolean,
): boolean {
  let states: DirectoryState[] = [{ cwd: context.cwd, resolutionLost: false, safePrefix: true, assignment: null }];
  for (const group of named(parseShell(command)).filter((node) => node.type !== "comment")) {
    let active = states;
    let failed: DirectoryState[] = [];
    for (const statement of andChain(group)) {
      const next: DirectoryState[] = [];
      for (const state of active) {
        if (referencesState(statement, state.cwd)) return true;
        const outcome = directoryStep(statement, state, context.home);
        if (!outcome || outcome.success.cwd && protectedDirectory(outcome.success.cwd)) return true;
        next.push(outcome.success);
        failed.push(outcome.failure);
      }
      active = distinctStates(next);
      failed = distinctStates(failed);
    }
    states = distinctStates([...active, ...failed]);
  }
  return false;
}

function andChain(node: ShellNode): string[] {
  if (node.type === "list") {
    // Other control flow remains opaque, so a nested cd still fails closed.
    if (node.children.some((child) => child.type === "||")) return [node.text];
    return named(node).filter((child) => child.type !== "comment").flatMap(andChain);
  }
  const body = node.type === "redirected_statement" ? field(node, "body") : undefined;
  if (body?.type !== "list") return [node.text];
  const statements = andChain(body);
  // The grammar wraps the list, but these redirects belong to its final command.
  const suffix = node.text.slice(body.end - node.start);
  return statements.map((statement, index) => index === statements.length - 1 ? statement + suffix : statement);
}

function distinctStates(states: DirectoryState[]): DirectoryState[] {
  const unique = new Map(states.map((state) => [JSON.stringify(state), state]));
  if (unique.size > 64) throw new ShellSyntaxError("The Bash directory-state analysis exceeds the inspection limits.");
  return [...unique.values()];
}

function directoryStep(statement: string, state: DirectoryState, home?: string): { success: DirectoryState; failure: DirectoryState } | null {
  const directoryChange = invocation(statement)[0] === "cd";
  const executable = anyInvocation(statement, () => true);
  const node = stageNode(statement);
  const body = node?.type === "redirected_statement" ? field(node, "body") : node;
  if (state.resolutionLost && !directoryChange && executable) return null;
  // The reference check inspects subshells recursively; their directory changes cannot escape.
  if (!directoryChange && !commandNode(node) && body?.type !== "subshell"
    && anyInvocation(statement, ([name]) => name === "cd")) return null;
  if (directoryChange) {
    const cwd = changedDirectory(statement, state, home);
    return {
      success: { cwd, resolutionLost: cwd === undefined, safePrefix: false, assignment: null },
      failure: { ...state, safePrefix: false, assignment: null },
    };
  }
  const assignment = state.safePrefix ? safeDirectoryAssignment(node, home) : null;
  const success = state.safePrefix && statement.trim() === "set -eu" ? { ...state, assignment: null }
    : assignment ? { ...state, assignment }
      : executable || node?.type === "variable_assignment" ? { ...state, safePrefix: false, assignment: null } : state;
  return { success, failure: success };
}

function safeDirectoryAssignment(node: ShellNode | undefined, home?: string): DirectoryAssignment | null {
  if (node?.type !== "variable_assignment") return null;
  const name = field(node, "name")?.text;
  const valueNode = field(node, "value");
  if (!name || name === "HOME" || !valueNode) return null;
  const value = staticShellValue(valueNode, home ? { HOME: home } : {});
  return value !== null && path.isAbsolute(value) ? { name, value } : null;
}

function changedDirectory(statement: string, state: DirectoryState, home?: string): string | undefined {
  const command = commandNode(stageNode(statement));
  const args = command?.children.filter((child) => child.field === "argument") ?? [];
  const optionsEnded = !!args[0] && literalWord(args[0]) === "--";
  const operands = optionsEnded ? args.slice(1) : args;
  if (operands.length === 0) return home;
  if (operands.length !== 1) return undefined;
  const assignment = state.safePrefix ? state.assignment : null;
  const variables = { ...(home ? { HOME: home } : {}), ...(assignment ? { [assignment.name]: assignment.value } : {}) };
  const candidate = staticShellValue(operands[0], variables);
  if (candidate === null || candidate === "-" || /[$`]/.test(candidate)) return undefined;
  if (!optionsEnded && candidate.startsWith("-")) return undefined;
  if (!state.cwd && !path.isAbsolute(candidate)) return undefined;
  return path.resolve(state.cwd ?? "/", candidate);
}
