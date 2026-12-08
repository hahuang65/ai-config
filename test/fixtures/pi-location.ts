import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import footer from "../../harnesses/pi/status-footer.bundle.ts";

type Handler = (event: Record<string, unknown>, context: unknown) => unknown;
type FooterFactory = (tui: unknown, theme: unknown, data: unknown) => { render(width: number): string[] };

export async function until(check: () => boolean, timeout = 2500) {
  const deadline = Date.now() + timeout;
  while (!check() && Date.now() < deadline) await Bun.sleep(10);
  if (!check()) throw new Error("Location fixture did not reach the expected state");
}

export function locationFixture() {
  const root = mkdtempSync(join(tmpdir(), "pi-location-"));
  const initial = join(root, "project");
  const logical = join(root, "task-worktree");
  mkdirSync(initial); mkdirSync(logical);
  const previous = process.env.HC_TERMINAL_ID;
  process.env.HC_TERMINAL_ID = "t1";
  const handlers = new Map<string, Handler[]>();
  const labels: Record<string, string> = { unrelated: "keep" };
  const calls: Array<{ command: string; args: string[]; options: unknown }> = [];
  const notices: string[] = [];
  const record = { address: "t1", state: "live", foreground: { pid: process.pid }, labels };
  const core = { id: "fixture-core" };
  let component: ReturnType<FooterFactory> | undefined;
  const context = { mode: "rpc", hasUI: true, cwd: initial,
    sessionManager: { getCwd: () => logical, getBranch: () => [] },
    ui: { notify: (message: string) => notices.push(message), setFooter(factory: FooterFactory) {
      component = factory({ requestRender() {} }, { fg: (_color: string, text: string) => text },
        { getGitBranch: () => "fixture" });
    } } };
  const api = {
    on(name: string, handler: Handler) { handlers.set(name, [...handlers.get(name) ?? [], handler]); },
    async exec(command: string, args: string[], options: unknown) {
      calls.push({ command, args, options });
      let value: unknown;
      if (args[0] === "server") value = { core };
      else if (args[0] === "get") value = record;
      else if (args[0] === "label") {
        for (const entry of args.slice(2).filter(argument => argument !== "--json")) {
          const index = entry.indexOf("=");
          const key = entry.slice(0, index), value = entry.slice(index + 1);
          if (value) labels[key] = value; else delete labels[key];
        }
        value = record;
      } else throw new Error("Unexpected Core command");
      return { code: 0, stdout: JSON.stringify(value), stderr: "", killed: false, truncated: false };
    },
  };
  footer(api as never);
  const emit = async (name: string, event: Record<string, unknown> = {}) => {
    for (const handler of handlers.get(name) ?? []) await handler(event, context);
  };
  const replacement = (cwd = initial) => {
    const listeners = new Map<string, Handler[]>();
    const fresh = { ...context, cwd, sessionManager: { ...context.sessionManager, getCwd: () => cwd } };
    footer({ ...api, on(name: string, handler: Handler) {
      listeners.set(name, [...listeners.get(name) ?? [], handler]);
    } } as never);
    return async (name: string, event: Record<string, unknown> = {}) => {
      for (const handler of listeners.get(name) ?? []) await handler(event, fresh);
    };
  };
  return { root, initial, logical, labels, calls, notices, record, core, context, api, emit, replacement,
    render: () => component?.render(120),
    async clean() {
      await emit("session_shutdown", { reason: "quit" });
      if (previous === undefined) delete process.env.HC_TERMINAL_ID; else process.env.HC_TERMINAL_ID = previous;
      rmSync(root, { recursive: true, force: true });
    } };
}
