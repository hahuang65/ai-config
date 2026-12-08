import { expect, test } from "bun:test";
import { locationFixture, until } from "./fixtures/pi-location";

test("the existing Pi integration publishes its logical directory instead of the process directory", async () => {
  const setup = locationFixture();
  try {
    expect(setup.logical).not.toBe(process.cwd());
    expect(setup.context.cwd).not.toBe(setup.logical);
    setup.context.mode = "tui";
    await setup.emit("session_start", { reason: "startup" });
    expect(setup.labels).toEqual({ unrelated: "keep", "pi.location.v": "1",
      "pi.location.cwd": setup.logical, "pi.location.pid": String(process.pid), "pi.location.core": "fixture-core" });
    expect(setup.render()).toHaveLength(2);
    expect(setup.render()).toHaveLength(2);
    expect(setup.calls.map(call => call.args[0])).toEqual(["server", "get", "server", "label"]);
    for (const call of setup.calls) {
      expect(call.command).toBe("hc");
      expect(call.args.at(-1)).toBe("--json");
      expect(call.options).toEqual({ timeout: 1500, maxBuffer: 1024 * 1024 });
    }
  } finally { await setup.clean(); }
});

test("Pi reporting is inert outside Core and never starts commands while rendering", async () => {
  const setup = locationFixture();
  try {
    expect(setup.calls).toEqual([]);
    delete process.env.HC_TERMINAL_ID;
    setup.context.mode = "tui";
    await setup.emit("session_start", { reason: "startup" });
    expect(setup.render()).toHaveLength(2);
    expect(setup.render()).toHaveLength(2);
    expect(setup.calls).toEqual([]);
    expect(setup.notices).toEqual([]);
  } finally { await setup.clean(); }
});

test("Pi refuses remote or malformed terminal identities without querying Core", async () => {
  for (const terminal of ["server/t1", "name", "t1;exit", "t1\n"]) {
    const setup = locationFixture();
    try {
      process.env.HC_TERMINAL_ID = terminal;
      await setup.emit("session_start", { reason: "startup" });
      expect(setup.calls).toEqual([]);
      expect(setup.labels).toEqual({ unrelated: "keep" });
      expect(setup.notices).toHaveLength(1);
    } finally { await setup.clean(); }
  }
});

test("Pi verifies its exact live terminal, foreground PID, and stable Core before writing labels", async () => {
  for (const fault of ["terminal", "finished", "pid", "core", "reply", "truncated", "killed", "oversized"]) {
    const setup = locationFixture();
    const exec = setup.api.exec.bind(setup.api);
    if (fault === "terminal") setup.record.address = "t2";
    if (fault === "finished") setup.record.state = "finished";
    if (fault === "pid") setup.record.foreground.pid++;
    setup.api.exec = async (...args) => {
      const result = await exec(...args);
      if (fault === "core" && args[1][0] === "get") setup.core.id = "different-core";
      return fault === "reply" ? { ...result, stdout: "[]" }
        : fault === "truncated" ? { ...result, truncated: true }
          : fault === "killed" ? { ...result, killed: true }
            : fault === "oversized" ? { ...result, stdout: " ".repeat(1024 * 1024 + 1) } : result;
    };
    try {
      await setup.emit("session_start", { reason: "startup" });
      expect(setup.calls.some(call => call.args[0] === "label"), fault).toBe(false);
      expect(setup.labels).toEqual({ unrelated: "keep" });
    } finally { await setup.clean(); }
  }
});

test("Pi rejects unusable logical directories instead of substituting its process directory", async () => {
  for (const cwd of ["relative", "/tmp/pi-location-does-not-exist", "/tmp/invalid\ndirectory"]) {
    const setup = locationFixture();
    setup.context.sessionManager.getCwd = () => cwd;
    try {
      await setup.emit("session_start", { reason: "startup" });
      expect(setup.calls.some(call => call.args[0] === "label"), cwd).toBe(false);
    } finally { await setup.clean(); }
  }
});

test("Pi shutdown invalidates only its own report and preserves unrelated labels", async () => {
  const setup = locationFixture();
  try {
    await setup.emit("session_start", { reason: "startup" });
    await setup.emit("session_shutdown", { reason: "quit" });
    expect(setup.labels).toEqual({ unrelated: "keep" });
    const count = setup.calls.length;
    await setup.emit("session_shutdown", { reason: "quit" });
    expect(setup.calls).toHaveLength(count);
  } finally { await setup.clean(); }
});

test("Pi reports an unacknowledged shutdown invalidation instead of claiming cleanup succeeded", async () => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  try {
    await setup.emit("session_start", { reason: "startup" });
    setup.api.exec = async (command, args, options) => args.includes("pi.location.v=")
      ? exec(command, ["get", "t1", "--json"], options) : exec(command, args, options);
    await setup.emit("session_shutdown", { reason: "quit" });
    expect(setup.labels["pi.location.v"]).toBe("1");
    expect(setup.notices).toHaveLength(1);
  } finally { await setup.clean(); }
});

test("Pi shutdown does not remove a newer report from the same process", async () => {
  const setup = locationFixture();
  const fresh = setup.replacement();
  try {
    await setup.emit("session_start", { reason: "startup" });
    await fresh("session_start", { reason: "resume" });
    expect(setup.labels["pi.location.cwd"]).toBe(setup.initial);
    const count = setup.calls.length;
    await setup.emit("session_shutdown", { reason: "resume" });
    expect(setup.labels["pi.location.cwd"]).toBe(setup.initial);
    expect(setup.calls).toHaveLength(count);
  } finally { await fresh("session_shutdown", { reason: "quit" }); await setup.clean(); }
});

test.each(["old-first", "replacement-first"])("Pi invalidates a previous report after a replacement fails before writing (%s)", async (order) => {
  const setup = locationFixture();
  const fresh = setup.replacement(`${setup.logical}/missing-directory`);
  try {
    await setup.emit("session_start", { reason: "startup" });
    await fresh("session_start", { reason: "resume" });
    expect(setup.labels["pi.location.cwd"]).toBe(setup.logical);
    if (order === "old-first") {
      await setup.emit("session_shutdown", { reason: "resume" });
      await fresh("session_shutdown", { reason: "quit" });
    } else {
      await fresh("session_shutdown", { reason: "quit" });
      await setup.emit("session_shutdown", { reason: "resume" });
    }
    expect(setup.labels).toEqual({ unrelated: "keep" });
  } finally { await fresh("session_shutdown", { reason: "quit" }); await setup.clean(); }
});

test.each(["old-first", "replacement-first"])("Pi retains previous report ownership after replacement metadata failure (%s)", async (order) => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  let unavailable = false;
  setup.api.exec = async (...args) => {
    if (unavailable) throw new Error("Transient Core lookup failure");
    return exec(...args);
  };
  const fresh = setup.replacement();
  try {
    await setup.emit("session_start", { reason: "startup" });
    unavailable = true;
    await fresh("session_start", { reason: "resume" });
    unavailable = false;
    if (order === "old-first") {
      await setup.emit("session_shutdown", { reason: "resume" });
      await fresh("session_shutdown", { reason: "quit" });
    } else {
      await fresh("session_shutdown", { reason: "quit" });
      await setup.emit("session_shutdown", { reason: "resume" });
    }
    expect(setup.labels).toEqual({ unrelated: "keep" });
  } finally { unavailable = false; await fresh("session_shutdown", { reason: "quit" }); await setup.clean(); }
});

test("old report cleanup does not disable a replacement's scheduled recovery", async () => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  let unavailable = false;
  setup.api.exec = async (...args) => {
    if (unavailable) throw new Error("Transient Core lookup failure");
    return exec(...args);
  };
  const fresh = setup.replacement();
  try {
    await setup.emit("session_start", { reason: "startup" });
    unavailable = true;
    await fresh("session_start", { reason: "resume" });
    unavailable = false;
    await setup.emit("session_shutdown", { reason: "resume" });
    expect(setup.labels).toEqual({ unrelated: "keep" });
    await until(() => setup.labels["pi.location.cwd"] === setup.initial);
  } finally { unavailable = false; await fresh("session_shutdown", { reason: "quit" }); await setup.clean(); }
});

test("Pi serializes an in-flight old report, replacement report, and late shutdown", async () => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let writing = false;
  setup.api.exec = async (...args) => {
    if (args[1][0] === "label" && !writing) { writing = true; await held; }
    return exec(...args);
  };
  const fresh = setup.replacement();
  try {
    const old = setup.emit("session_start", { reason: "startup" });
    await until(() => writing);
    const replacement = fresh("session_start", { reason: "resume" });
    const shutdown = setup.emit("session_shutdown", { reason: "resume" });
    release();
    await Promise.all([old, replacement, shutdown]);
    expect(setup.labels["pi.location.cwd"]).toBe(setup.initial);
    expect(setup.calls.filter(call => call.args[0] === "label")).toHaveLength(2);
  } finally { release(); await fresh("session_shutdown", { reason: "quit" }); await setup.clean(); }
});

test("Pi exposes persistent failures and retries on a later agent start without continuous polling", async () => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  let unavailable = true, attempts = 0;
  setup.api.exec = async (...args) => {
    attempts++;
    if (unavailable) throw new Error("private diagnostic must not be shown");
    return exec(...args);
  };
  try {
    await setup.emit("session_start", { reason: "startup" });
    await until(() => setup.notices.length > 0);
    expect(attempts).toBe(3);
    expect(setup.notices).toHaveLength(1);
    expect(setup.notices[0]).not.toContain("private diagnostic");
    unavailable = false;
    await setup.emit("agent_start");
    expect(setup.labels["pi.location.cwd"]).toBe(setup.logical);
  } finally { await setup.clean(); }
});

test("Pi makes persistent reporting failures visible without a UI", async () => {
  const setup = locationFixture();
  const stderr = console.error;
  const notices: string[] = [];
  setup.context.hasUI = false;
  setup.api.exec = async () => { throw new Error("private diagnostic"); };
  console.error = (message: string) => { notices.push(message); };
  try {
    await setup.emit("session_start", { reason: "startup" });
    await until(() => notices.length > 0);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("Pi directory reporting is unavailable");
    expect(notices[0]).not.toContain("private diagnostic");
  } finally { await setup.clean(); console.error = stderr; }
});

test("Pi shutdown cancels scheduled startup recovery", async () => {
  const setup = locationFixture();
  let attempts = 0;
  setup.api.exec = async () => { attempts++; throw new Error("Unavailable"); };
  try {
    await setup.emit("session_start", { reason: "startup" });
    await setup.emit("session_shutdown", { reason: "quit" });
    await Bun.sleep(350);
    expect(attempts).toBe(1);
    expect(setup.notices).toEqual([]);
  } finally { await setup.clean(); }
});

test("Pi retries transient startup metadata failures without overlapping reports", async () => {
  const setup = locationFixture();
  const exec = setup.api.exec.bind(setup.api);
  let failed = false;
  let active = 0, maximum = 0;
  setup.api.exec = async (...args) => {
    active++; maximum = Math.max(maximum, active);
    try {
      if (!failed) { failed = true; throw new Error("Core is still starting"); }
      return await exec(...args);
    } finally { active--; }
  };
  try {
    await setup.emit("session_start", { reason: "startup" });
    await until(() => setup.labels["pi.location.cwd"] === setup.logical);
    expect(maximum).toBe(1);
    expect(setup.calls.filter(call => call.args[0] === "label")).toHaveLength(1);
    expect(setup.notices).toEqual([]);
  } finally { await setup.clean(); }
});
