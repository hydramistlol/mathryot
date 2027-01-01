import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "masikov-test-"));
const example = randomUUID();
process.env.COMPROMISED_PASSWORD_FILE = join(dir, "test");
writeFileSync(
  process.env.COMPROMISED_PASSWORD_FILE,
  createHash("sha256").update(example).digest("hex"),
);
const { guard, count, passwordError, allowMessage, validState, validTree } =
  await import("./src/routes/guard.ts");
rmSync(dir, { recursive: true });
test("local blocklist and minimum length", () => {
  assert.ok(passwordError(example));
  assert.ok(passwordError("short"));
  assert.ok(passwordError("12345678"));
  assert.ok(passwordError("F7mxZ4k"));
  assert.equal(passwordError("F7mxZ4kQ"), "");
  assert.ok(passwordError("x".repeat(18)));
  assert.equal(passwordError(randomUUID()), "");
});
test("time windows reset, duplicate mail suppressed", () => {
  assert.equal(count("test", 1000, 1), 1);
  assert.equal(count("test", 1000, 2), 2);
  assert.equal(count("test", 1000, 1001), 1);
  assert.ok(allowMessage("user@example.test", "verify"));
  assert.ok(!allowMessage("USER@example.test", "verify"));
  assert.ok(allowMessage("user@example.test", "reset"));
});
test("bounded state", () => {
  assert.ok(!validTree({ value: Infinity }));
  assert.ok(!validState("settings", { seriesEnabled: 1 }));
  assert.ok(validState("settings", { seriesLengths: { addition: 10, division: null } }));
  assert.ok(!validState("settings", { seriesLengths: { addition: 11 } }));
  assert.ok(
    validState("memory", {
      turn: 1,
      entries: { item: { last: 1, answers: [true] } },
    }),
  );
  assert.ok(!validState("adaptive", { item: { index: 99 } }));
});
test("registration quota in memory only", async () => {
  const req = {
    method: "POST",
    ip: "local-test",
    path: "/register",
    body: { rules: "terms-v1", email: "user@example.test", password: randomUUID() },
  };
  for (let i = 1; i <= 7; i++) {
    const res = Object.assign(new EventEmitter(), {
      code: 200,
      set() {
        return this;
      },
      status(c) {
        this.code = c;
        return this;
      },
      json() {},
    });
    await guard(req, res, () => res.emit("finish"));
    assert.equal(res.code, i <= 6 ? 200 : 429);
  }
});

test("server computes outcomes, including missing operands", async () => {
  const { grade } = await import("./src/routes/grade.ts");
  for (const [category, expression, answer] of [
    ["addition", "1 + 3 + 2", "6"],
    ["subtraction", "15 − ? − 2 = 9", "4"],
    ["multiplication", "24 × 0,25", "6"],
    ["multiplication", "? × 0,2 = 0,6", "3"],
    ["division", "24 ÷ ? = 6", "4"],
    ["division", "? ÷ 4 = 6", "24"],
  ]) {
    assert.equal(grade(category, expression, answer, "wrong"), "correct");
    assert.equal(grade(category, expression, "0", "correct"), "wrong");
    assert.equal(grade(category, expression, null, "timeout"), "timeout");
  }
  assert.equal(grade("division", "10 ÷ 0", "3", "correct"), null);
  assert.equal(grade("addition", "1 + ?", "4", "correct"), null);
});

test("transactional mail has one recipient and a UTF-8 body", async () => {
  const { message } = await import("./src/routes/mail.ts");
  const text = "Смена пароля\nhttps://example.test/#reset=example";
  const from = "info@example.test";
  for (const to of ["a@example.test,b@example.test", "a@example.test\r\nBcc: other@example.test"])
    assert.throws(() => message(from, to, "Тест", text));
  const mail = message(from, "a+1@example.test", "Смена пароля", text);
  const [headers, body] = mail.split("\r\n\r\n");
  assert.ok(!headers.includes("reset="));
  assert.equal(Buffer.from(body, "base64").toString(), text);
});
