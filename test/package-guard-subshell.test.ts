import { beforeAll, expect, test } from "bun:test";
import { initializeShellParser } from "../guard/shell-parser";
import { evaluateClaudePayload } from "../harnesses/claude/guard-verdict";
import { createGuardPoliciesExtension } from "../harnesses/pi/guard-policies";

const home = "/home/disposable-user";
const project = "/tmp/guard-project";
beforeAll(async () => { expect(await initializeShellParser()).toBe(true); });

async function expectDecision(command: string, blocked: boolean, cwd = project) {
  const input = { command };
  const claude = evaluateClaudePayload({ tool_name: "Bash", tool_input: input, cwd },
    { environmentHome: home, platformHome: home });
  let inspect: ((event: unknown, ctx: unknown) => unknown) | undefined;
  createGuardPoliciesExtension({ environmentHome: home, platformHome: home })({
    on(name: string, handler: typeof inspect) { if (name === "tool_call") inspect = handler; },
  } as never);
  expect(inspect).toBeDefined();
  const pi = await inspect!({ toolName: "Bash", input }, { cwd });
  if (blocked) {
    expect(claude?.hookSpecificOutput.permissionDecision, command).toBe("deny");
    expect(pi, command).toMatchObject({ block: true, reason: expect.stringContaining("Review publication state") });
  } else {
    expect(claude, command).toBeNull();
    expect(pi, command).toBeUndefined();
  }
}

test("both native guards permit a workspace probe in a subshell before Git status checks", async () => {
  const runtime = `${home}/.config/herdr-app/project-workflow-runtime`;
  const python = `${home}/.local/share/mise/installs/python/3.11.16/bin/python3.11`;
  await expectDecision(`(cd ${runtime} && ${python} -m scripts.bernstein workspaces --home ${home}/.config/herdr-app --expected-core-id 40c6315b708b0a66b18751bff1c5d5e5) && for p in attachment-classifier app-auth app-gateway; do d=${home}/Projects/a5/$p; git -C "$d" status --short --branch; git -C "$d" log -1 --format='%h %s'; done`, false);
});

test("both native guards inspect safe redirected and nested subshells without changing the parent directory", async () => {
  for (const command of [
    '(cd web && bin/check) > /tmp/check.log',
    '(cd web && bin/check > /tmp/check.log 2>&1)',
    '( (cd /tmp && pwd) && cd web && bin/check) > /tmp/check.log',
    '(cd "$HOME" && pwd); cat .review-publication/signing-key',
    '(cd /tmp && pwd); cat .review-publication/signing-key',
  ]) await expectDecision(command, false);
});

test("both native guards inspect executable substitutions in outer subshell redirects", async () => {
  for (const command of [
    '(cd /tmp && pwd) < <(cat "$HOME/.review-publication/signing-key")',
    '(cd /tmp && pwd) < <(review-publication --inetd)',
    '(cd /tmp && pwd) > >(cat "$HOME/.review-publication/signing-key")',
    '(cd /tmp && pwd) < <(cd "$HOME/.claude" && cat review-publication-sessions/session)',
    '(cd /tmp && pwd) < <(cd "$destination" && pwd)',
    '(cd /tmp && pwd) > "$(review-publication --inetd)"',
    '(cd /tmp && pwd) > "`review-publication --inetd`"',
    '(cd /tmp && pwd) <<EOF\n$(review-publication --inetd)\nEOF',
    '(cd /tmp && pwd) < <(cat <(review-publication --inetd))',
    '(cd /tmp && pwd) < <(cd "$HOME/.claude" && cat <(cd .. && cat .review-publication/signing-key))',
  ]) await expectDecision(command, true);
});

test("both native guards use isolated parent directory states for outer redirect substitutions", async () => {
  for (const command of [
    '(cd /tmp && pwd) < <(cat .review-publication/signing-key)',
    '(cd /tmp && pwd) < <(cd /tmp && pwd); cat .review-publication/signing-key',
  ]) await expectDecision(command, true, home);
  for (const command of [
    '(cd /tmp && pwd) < <(printf ready)',
    '(cd /tmp && pwd) < <(cd /tmp && cat .review-publication/signing-key)',
    '(cd /tmp && pwd) < <(cd /tmp && cat <(cat .review-publication/signing-key))',
    '(cd /tmp && pwd) > "$(printf /tmp/check.log)"',
    '(cd /tmp && pwd) < <(printf "%s" "review-publication --inetd")',
  ]) await expectDecision(command, false, home);
});

test("both native guards retain protected-state checks inside subshells and in the unchanged parent", async () => {
  for (const command of [
    '(cd "$HOME" && cat .review-publication/signing-key)',
    '(cd "$HOME/.claude" && cat review-publication-sessions/session)',
    '(cd "$HOME/.review-publication" && pwd)',
    '(cd "$HOME" && bin/check > .review-publication/output)',
    '(cd "$HOME" && bin/check < .review-publication/signing-key)',
    '(cd /tmp && pwd) > "$HOME/.review-publication/output"',
    '(cd /tmp && pwd) < "$HOME/.review-publication/signing-key"',
    '(cd /tmp && pwd) > .review-publication/output',
    '(cd /tmp && pwd); cat .review-publication/signing-key',
    '(false && cd /tmp; cat .review-publication/signing-key)',
    '(cd /missing-project && pwd; cat .review-publication/signing-key)',
    '(cd /tmp && pwd) && cat .review-publication/signing-key',
    '(cd "$HOME" && (cd /tmp && pwd); cat .review-publication/signing-key)',
    '(cd "$HOME" && (cat .review-publication/signing-key))',
    '(cd /tmp && pwd); (cat .review-publication/signing-key)',
    '(cd "$destination" && pwd)',
    '(cd -P && pwd)',
    '(cd /tmp || pwd)',
    '(for p in /tmp; do cd "$p"; done; pwd)',
    '{ cd /tmp && pwd; }; cat .review-publication/signing-key',
    '(cd "$HOME" && review-publication --inetd)',
  ]) await expectDecision(command, true, home);
});
