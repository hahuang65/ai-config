import { beforeAll, expect, test } from "bun:test";
import { initializeShellParser, parseShell } from "../guard/shell-parser";
import { evaluateClaudePayload } from "../harnesses/claude/guard-verdict";
import { createGuardPoliciesExtension } from "../harnesses/pi/guard-policies";

const home = "/home/disposable-user";
beforeAll(async () => { expect(await initializeShellParser()).toBe(true); });

async function nativeVerdicts(command: string, cwd = "/tmp/project") {
  const claude = evaluateClaudePayload({ tool_name: "Bash", tool_input: { command }, cwd },
    { environmentHome: home, platformHome: home });
  let inspect: any;
  createGuardPoliciesExtension({ environmentHome: home, platformHome: home })({
    on(event: string, handler: any) { if (event === "tool_call") inspect = handler; },
  } as any);
  const pi = await inspect({ toolName: "bash", input: { command } }, { cwd });
  return [claude?.hookSpecificOutput.permissionDecision === "deny", pi?.block === true];
}

test("native guards retain deferred protection for fields stored in quoted assignments", async () => {
  for (const command of [
    'key="$(printf \'%s%s\\n\' /tmp/ first "$HOME/" .review-publication/signing-key)"; head $key',
    'env "key=$(printf \'%s%s\\n\' /tmp/ first "$HOME/" \'.review-publicatio?/signing-key\')" sh -c \'head $key\'',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards keep safe quoted assignment output non-splitting", async () => {
  for (const command of [
    'key="$(printf \'%s%s\\n\' /tmp/ first /tmp/ second)"; head "$key"',
    'env "key=$(printf \'%s%s\\n\' /tmp/ first /tmp/ second)" sh -c \'head "$key"\'',
    'key="$(printf %s \'/tmp/project/first file.md\')"; head "$key"',
    'env "key=$(printf %s \'/tmp/project/first file.md\')" sh -c \'head "$key"\'',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards reject quoted multiword printf operands", async () => {
  for (const operand of ['"$@"', '"${@}"', '"${values[@]}"', '"${guard_pattern:-$@}"', '"${!names@}"']) {
    for (const setup of ['set --; values=()', 'set -- safe other; values=(safe other)']) {
      const command = `${setup}; head "$(printf '${home}/%s' ${operand} .review-publication/signing-key)"`;
      expect(() => parseShell(command)).not.toThrow();
      expect(await nativeVerdicts(command)).toEqual([true, true]);
    }
  }
});

test("native guards preserve quoted printf operand cardinality", async () => {
  for (const command of [
    'head "$(printf \'/tmp/project/%s\' "$(unused=x)" safe.md)"',
    'head "$(printf \'/tmp/project/%s\' \'prefix-\'safe.md)"',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards already refuse the reported adjacent-backtick example", async () => {
  const command = `head "$(printf '${home}/%s' \`printf '%s' '.review-'\`publication/signing-key)"`;
  expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards refuse printf formatting with uncertain argument cardinality", async () => {
  for (const command of [
    `head "$(printf '${home}/%s' $(unused=x) .review-publication/signing-key)"`,
    `head "$(printf '${home}/%s' \${guard_pattern:-} .review-publication/signing-key)"`,
    `head "$(printf '${home}/%s' $empty .review-publication/signing-key)"`,
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards retain omitted empty parameter defaults", async () => {
  for (const command of [
    'unset guard_pattern; head "$HOME"/${guard_pattern:-}.review-publication/signing-key',
    'head "$HOME"/${guard_pattern:=}.review-publication/signing-key',
    'bin/check > "$HOME"/${guard_pattern:-}.review-publication/state',
    'head "$HOME/${guard_pattern:=}.review-publication/signing-key"',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards permit quoted formatted output without field splitting", async () => {
  const command = 'head "$(printf \'%s%s\\n\' /tmp/ first /tmp/ second)"';
  expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards fail closed for conditional and redirected producer groups", async () => {
  for (const command of [
    'head "$HOME"/$(if [[ 0 == 1 ]]; then printf /tmp/project/; fi).review-publication/signing-key',
    'head "$HOME"/$( { printf %s .review-publicatio; printf %s n; } 2>/dev/null)/signing-key',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards fail closed when assembled printf paths undergo field splitting", async () => {
  for (const command of [
    'head $(printf \'%s%s\\n\' "$HOME/" .review-publication/signing-key /tmp/ README.md)',
    'head $(printf \'%s%s\\n\' "$HOME/" .review-publicatio?/signing-key /tmp/ README.md)',
    'bin/check > $(printf \'%s%s\\n\' "$HOME/" .review-publication/state /tmp/ output)',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards fail closed for unsupported sequential substitution output", async () => {
  for (const command of [
    'head "$HOME"/$(printf %s .review-publicatio; printf %s n)/signing-key',
    'head "$HOME"/$(printf %s .review-publicatio; printf %s "?")/signing-key',
    'bin/check > "$HOME"/$(printf %s .review-publicatio; printf %s n)/state',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards preserve paths when printf output is redirected away", async () => {
  for (const command of [
    'head "$HOME"/$(printf /tmp/project/ >/dev/null).review-publication/signing-key',
    'head "$HOME"/$(printf /tmp/project/ 2>&1 >/dev/null).review-publicatio?/signing-key',
    'head "$HOME"/$( { printf /tmp/project/; } >/dev/null).review-publication/signing-key',
    'bin/check > "$HOME"/$(printf /tmp/project/ >/dev/null).review-publication/state',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards retain empty conditional parameter alternatives", async () => {
  for (const command of [
    'unset guard_pattern; head "$HOME"/${guard_pattern:+safe}.review-publication/signing-key',
    'head "$HOME"/${guard_pattern+safe}.review-publicatio?/signing-key',
    'bin/check > "$HOME"/${guard_pattern:+safe}.review-publication/state',
    'head "$HOME/${guard_pattern:+safe}.review-publication/signing-key"',
    'head "$HOME"/${guard_pattern:-$empty}.review-publication/signing-key',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards preserve protected paths around no-output substitutions", async () => {
  for (const command of [
    'head "$HOME"/$(unused=x).review-publicatio?/signing-key',
    'bin/check > "$HOME"/$(unused=x).review-publicatio?/state',
    'head "$HOME"/$(unused=x).review-publication/signing-key',
    'head "$HOME"/$().review-publicatio?/signing-key',
    'bin/check > "$HOME"/$().review-publicatio?/state',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards permit safe paths around assignment-only substitutions", async () => {
  for (const command of [
    'head /tmp/project/$(unused=x)*.md',
    'head "$HOME/$(unused=x).review-publicatio?/signing-key"',
    'key=/tmp/project/$(unused=x)*.md; head $key',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards protect reconstructed literal parameter defaults", async () => {
  for (const command of [
    'unset guard_pattern; head "$HOME"/${guard_pattern:-.review-publication}/signing-key',
    'head ${guard_pattern:-$HOME/.review-publication/signing-key}',
    'head "$HOME/${guard_pattern:-.review-publication}/signing-key"',
    'head "${guard_pattern:-$HOME/.review-publication/signing-key}"',
  ]) expect(await nativeVerdicts(command, home)).toEqual([true, true]);
});

test("native guards keep literal printf output prefixes before suffix globs", async () => {
  for (const command of [
    'head $(printf "%s" "/tmp/project/")*.md',
    'head $(printf -- "%s" "/tmp/project/")*.md',
    'head $(printf "%s%s" "/tmp/" "project/")*.md',
    'head $(printf "%s\\n" "/tmp/project/")*.md',
    'head `printf "%s" "/tmp/project/"`*.md',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards retain nested printf output within its outer prefix", async () => {
  const command = 'head $(printf "%s" "/tmp/project/$(printf "%s" "*.md")")';
  expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards protect each unquoted field emitted by printf", async () => {
  const command = 'head $(printf "%s\\n" "/tmp/project/" "$HOME/.review-publicatio?/signing-key")';
  expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards permit safe concatenated assignments from HOME", async () => {
  for (const command of [
    'env "key=/tmp/project/"\'*.md\' sh -c \'head $key\'',
    'key="/tmp/project/"\'*.md\'; head $key',
    'env "key=/tmp/project/""*.md" sh -c \'head $key\'',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards retain surrounding paths for substitution-produced patterns", async () => {
  for (const command of [
    'head "$HOME"/$(printf "%s" ".review-publicatio?")/signing-key',
    'head "$HOME"/$(printf "%s" ".review-publicatio?/signing-key")',
    'head "$HOME"/`printf "%s" ".review-publicatio?"`/signing-key',
    'key="$HOME"/$(printf "%s" ".review-publicatio?")/signing-key; head $key',
    'env key="$HOME"/$(printf "%s" ".review-publicatio?")/signing-key sh -c \'head $key\'',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});

test("native guards preserve quoting and complete safe expansion paths", async () => {
  for (const command of [
    'head "$HOME/${guard_pattern:-.review-publicatio?}/signing-key"',
    'head "$HOME/$(printf "%s" ".review-publicatio?")/signing-key"',
    'head /tmp/project/${guard_pattern:-*.md}',
    'head ${guard_pattern:-/tmp/project/*.md}',
    'head /tmp/project/$(printf "%s" "*.md")',
    'head /tmp/project/`printf "%s" "*.md"`',
    'env key="/tmp/project/"$(printf "%s" "*.md") sh -c \'head $key\'',
  ]) expect(await nativeVerdicts(command, home)).toEqual([false, false]);
});

test("native guards fail closed when visible pathname alternatives exceed their bound", async () => {
  const alternatives = Array.from({ length: 7 }, (_, index) => `\${part${index}:-safe}`).join("");
  expect(await nativeVerdicts(`head /tmp/project/${alternatives}`)).toEqual([true, true]);
});

test("native guards protect patterns produced by unquoted parameter expansions", async () => {
  for (const command of [
    'unset guard_pattern; head "$HOME"/${guard_pattern:-.review-publicatio?}/signing-key',
    'head "$HOME"/${guard_pattern:+.review-publicatio?}/signing-key',
    'head ${guard_pattern:-$HOME/.review-publicatio?/signing-key}',
  ]) expect(await nativeVerdicts(command)).toEqual([true, true]);
});
