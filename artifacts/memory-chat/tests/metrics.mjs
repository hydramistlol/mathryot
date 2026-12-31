import test from "node:test";
import assert from "node:assert/strict";
import { summary, start } from "../src/lib/metrics.ts";
test("period boundaries clamp to the last calendar day", () => {
  assert.equal(start("2024-03-31", "month"), "2024-03-01");
  assert.equal(start("2024-02-29", "year"), "2023-03-01");
  assert.equal(start("2026-01-03", "week"), "2025-12-28");
  assert.equal(start("2026-03-31", "half"), "2025-10-01");
});
test("assisted errors, timeouts and legacy counters have separate denominators", () => {
  const sample = {
    category: "addition",
    mode: "free",
    correct: 3,
    wrong: 2,
    solo_wrong: 1,
    independent: 2,
    assisted: 1,
    manual: 2,
    timeouts: 1,
    skipped: 3,
    timed: 5,
    answered_ms: 10000,
    ms: 20000,
  };
  const s = summary([
    sample,
    {
      ...sample,
      mode: "legacy",
      timed: 0,
      answered_ms: 0,
      solo_wrong: 0,
      independent: 0,
      assisted: 0,
    },
  ]);
  assert.equal(s.solved, 10);
  assert.equal(s.independence, 25);
  assert.equal(s.accuracy, 200 / 3);
  assert.equal(s.average, 2000);
  assert.equal(summary([]).accuracy, null);
});
