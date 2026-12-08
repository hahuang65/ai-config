import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { coreClient, locationLabels, matchesLabels, ownTerminal, setLocation,
  type Core, type Identity, type Labels } from "./location-core";

type Coordinator = { active?: symbol; reportOwner?: symbol; tail: Promise<void> };
const key = Symbol.for("ai-config.pi-location.v1");

function coordinator(): Coordinator {
  const registry = globalThis as unknown as Record<symbol, Coordinator | undefined>;
  return registry[key] ??= { tail: Promise.resolve() };
}

function warning(context: ExtensionContext, message: string) {
  if (context.hasUI) context.ui.notify(message, "warning");
  else console.error(message);
}

class LocationReporter {
  private readonly shared = coordinator();
  private readonly owner = Symbol();
  private readonly run: Core;
  private readonly identity: Identity;
  private retired = false;
  private attempted?: Labels;
  private pending?: Promise<void>;
  private retry?: ReturnType<typeof setTimeout>;
  private failures = 0;

  constructor(pi: ExtensionAPI, private readonly context: ExtensionContext, terminal: string) {
    this.run = coreClient(pi);
    this.identity = { terminal, pid: process.pid };
    this.shared.active = this.owner;
  }

  private current() { return !this.retired && this.shared.active === this.owner; }

  private serial(work: () => Promise<void>) {
    const result = this.shared.tail.then(work);
    this.shared.tail = result.catch(() => {});
    return result;
  }

  private warn() {
    warning(this.context, "Pi directory reporting is unavailable. Check hc and the Core terminal, then reload Pi.");
  }

  publish(): Promise<void> {
    if (this.pending || !this.current()) return this.pending ?? Promise.resolve();
    this.pending = this.serial(async () => {
      if (!this.current()) return;
      await ownTerminal(this.run, this.identity);
      const labels = await locationLabels(this.context.sessionManager.getCwd(), this.identity);
      if (!this.current()) return;
      this.attempted = labels;
      this.shared.reportOwner = this.owner;
      await setLocation(this.run, this.identity, labels);
      this.failures = 0;
    }).catch(() => {
      if (!this.current()) return;
      const delay = [250, 1000][this.failures++];
      if (delay === undefined) { this.warn(); return; }
      this.retry = setTimeout(() => { this.retry = undefined; void this.publish(); }, delay);
      this.retry.unref?.();
    }).finally(() => { this.pending = undefined; });
    return this.pending;
  }

  recover() {
    if (this.failures < 3) return;
    this.failures = 0;
    return this.publish();
  }

  async stop() {
    if (this.retired) return;
    this.retired = true;
    clearTimeout(this.retry);
    await this.serial(async () => {
      try {
        if (this.shared.reportOwner !== this.owner || !this.attempted) return;
        const terminal = await ownTerminal(this.run, this.identity);
        if (this.shared.reportOwner === this.owner && matchesLabels(terminal.labels, this.attempted)) {
          await setLocation(this.run, this.identity);
        }
      } finally {
        if (this.shared.reportOwner === this.owner) this.shared.reportOwner = undefined;
        if (this.shared.active === this.owner) this.shared.active = undefined;
      }
    }).catch(() => this.warn());
  }
}

export function registerLocationReporting(pi: ExtensionAPI) {
  let reporter: LocationReporter | undefined;
  pi.on("session_start", async (_event, ctx) => {
    const terminal = process.env.HC_TERMINAL_ID;
    if (!terminal) return;
    if (!/^t[0-9a-z]+$/.test(terminal)) {
      warning(ctx, "Pi directory reporting requires a bare local Core terminal ID.");
      return;
    }
    if (reporter) await reporter.stop();
    reporter = new LocationReporter(pi, ctx, terminal);
    await reporter.publish();
  });
  pi.on("session_shutdown", async () => { await reporter?.stop(); });
  pi.on("agent_start", async () => { await reporter?.recover(); });
}
