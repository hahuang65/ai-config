import { stat } from "node:fs/promises";
import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export const locationKeys = ["pi.location.v", "pi.location.cwd", "pi.location.pid", "pi.location.core"] as const;
export type Labels = Record<string, string>;
export type Identity = { terminal: string; pid: number; core?: string };
type ObjectValue = Record<string, unknown>;
export type Core = (args: string[]) => Promise<ObjectValue>;
const controls = /[\u0000-\u001f\u007f-\u009f]/;

function object(value: unknown): ObjectValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid Core metadata");
  return value as ObjectValue;
}

export function coreClient(pi: ExtensionAPI): Core {
  return async (args) => {
    const result = await pi.exec("hc", [...args, "--json"], { timeout: 1500, maxBuffer: 1024 * 1024 });
    if (result.code !== 0 || result.killed || result.truncated || Buffer.byteLength(result.stdout) > 1024 * 1024) {
      throw new Error("Core command unavailable");
    }
    return object(JSON.parse(result.stdout));
  };
}

async function verifyCore(run: Core, identity: Identity) {
  const id = object((await run(["server", "status"])).core).id;
  if (typeof id !== "string" || !id || id.length > 128 || controls.test(id)) throw new Error("Invalid Core identity");
  if (identity.core !== undefined && identity.core !== id) throw new Error("Core identity changed");
  identity.core = id;
}

export async function ownTerminal(run: Core, identity: Identity): Promise<ObjectValue> {
  await verifyCore(run, identity);
  const terminal = await run(["get", identity.terminal]);
  if (terminal.address !== identity.terminal || terminal.state !== "live"
    || object(terminal.foreground).pid !== identity.pid) throw new Error("Terminal identity changed");
  await verifyCore(run, identity);
  return terminal;
}

export async function locationLabels(cwd: unknown, identity: Identity): Promise<Labels> {
  if (typeof cwd !== "string" || !path.isAbsolute(cwd) || controls.test(cwd)
    || Buffer.byteLength(cwd) > 4096 || !(await stat(cwd)).isDirectory()) throw new Error("Invalid logical directory");
  return { "pi.location.v": "1", "pi.location.cwd": cwd,
    "pi.location.pid": String(identity.pid), "pi.location.core": identity.core! };
}

export function matchesLabels(value: unknown, expected: Labels): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return locationKeys.every((key) => (value as ObjectValue)[key] === expected[key]);
}

export async function setLocation(run: Core, identity: Identity, labels?: Labels) {
  const result = await run(["label", identity.terminal, ...locationKeys.map((key) => `${key}=${labels?.[key] ?? ""}`)]);
  const acknowledged = labels ? matchesLabels(result.labels, labels)
    : locationKeys.every((key) => object(result.labels)[key] === undefined);
  if (result.address !== identity.terminal || result.state !== "live"
    || object(result.foreground).pid !== identity.pid || !acknowledged) throw new Error("Core did not acknowledge the report");
}
