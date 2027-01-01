import { test } from "node:test";
import assert from "node:assert/strict";

test("account queue retains every answer and the most recent progress snapshot", async () => {
  const values = { "math-account": "demo", "masikov-settings": "guest" };
  globalThis.localStorage = Object.assign(values, {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
    removeItem: (key) => {
      delete values[key];
    },
  });
  globalThis.window = new EventTarget();
  const calls = [];
  let release;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/me")) return Response.json({ id: "demo", state: {} });
    calls.push(JSON.parse(options.body));
    if (calls.length === 1) await blocked;
    return Response.json({});
  };
  const { initialize, saveState, saveAnswer, scoped, switchUser } =
    await import("../src/lib/account.ts");
  await initialize();
  assert.equal(localStorage.getItem(scoped("masikov-settings")), null);
  saveState("settings", { level: 1 });
  saveState("settings", { level: 2 });
  saveAnswer({ outcome: "correct" });
  saveAnswer({ outcome: "skip" });
  release();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 4);
  assert.equal(calls.at(-1).data.level, 2);
  assert.notEqual(calls[1].id, calls[2].id);
  assert.equal(values["masikov-settings"], "guest");
  assert.equal(
    Object.keys(values).some((key) => key.startsWith("math-queue")),
    false,
  );
  const { hasRejectedJobs, retryRejectedJobs } = await import("../src/lib/account.ts");
  let reject = true;
  const sent = [];
  globalThis.fetch = async (_, options) => {
    const body = JSON.parse(options.body);
    sent.push(body);
    return Response.json({}, { status: reject && body.ms === 1 ? 400 : 200 });
  };
  saveAnswer({ ms: 1 });
  saveAnswer({ ms: 2 });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent.map(row => row.ms), [1, 2]);
  assert.equal(hasRejectedJobs(), true);
  reject = false;
  retryRejectedJobs();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent[2].id, sent[0].id);
  assert.equal(hasRejectedJobs(), false);
  values["masikov-multiplication-memory:demo"] = "pending";
  values["math-queue:demo:memory"] = "pending";
  values["masikov-settings:second"] = "another";
  globalThis.location = { replace() {} };
  switchUser("");
  assert.equal(values["masikov-settings:demo"], undefined);
  assert.equal(values["masikov-settings:second"], "another");
  assert.equal(values["masikov-settings"], "guest");
  assert.equal(values["masikov-multiplication-memory:demo"], "pending");
  assert.equal(values["math-queue:demo:memory"], "pending");
});

test("sign-in clears only the guest checkpoint and preserves account pages", async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.location = { replace() {} };
  const values = {
    "masikov-active-practice": "guest",
    "masikov-practice-page:0": "tail",
    "masikov-practice-page:batch": "batch",
    "masikov-active-practice:demo": "account",
    ":demomasikov-practice-page:0": "account tail",
  };
  globalThis.sessionStorage = Object.assign(values, {
    removeItem(key) { delete values[key]; },
  });
  const { switchUser } = await import("../src/lib/account.ts?guest");
  switchUser("demo");
  assert.equal(values["masikov-active-practice"], undefined);
  assert.equal(values["masikov-practice-page:0"], undefined);
  assert.equal(values["masikov-practice-page:batch"], undefined);
  assert.equal(values["masikov-active-practice:demo"], "account");
  assert.equal(values[":demomasikov-practice-page:0"], "account tail");
});
