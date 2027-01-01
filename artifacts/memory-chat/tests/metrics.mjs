import test from "node:test";
import assert from "node:assert/strict";
import { summary, start, trainingProgress } from "../src/lib/metrics.ts";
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

const sampleDay = (day, independent = 1, solo_wrong = 0, category = "addition") =>
  ({day, category, independent, solo_wrong, correct: independent, wrong: solo_wrong,
    mode:"series", skipped:0, manual:0, timeouts:0, assisted:0, timed:0, ms:0, answered_ms:0});

test("streak survives midnight, ignores duplicate days and ends after a missed day", () => {
  const days = ["2026-01-01","2025-12-30","2025-12-31","2025-12-31"].map(d => sampleDay(d));
  days.push({...sampleDay("2026-01-02",0,2), assisted:2, correct:2, skipped:3});
  const result = trainingProgress(days,"2026-01-02");
  assert.equal(result.current,3);
  assert.equal(result.trained,false);
  assert.equal(result.week.filter(d=>d.trained).length,3);
  assert.equal(trainingProgress(days,"2026-01-03").current,0);
  days.push(sampleDay("2026-01-04"));
  assert.equal(trainingProgress(days,"2026-01-04").best,3);
  assert.equal(trainingProgress(days,"2026-01-04").current,1);
});

test("weak categories require ten independent answers in thirty days", () => {
  const today="2026-03-31";
  const progress=trainingProgress([
    sampleDay(today,8,2),
    sampleDay(today,0,9,"division"),
    sampleDay("2026-03-01",0,10,"division"),
    {...sampleDay(today,0,15,"division"),mode:"legacy"},
    sampleDay("2026-03-02",6,4,"multiplication"),
    sampleDay(today,2,8,"subtraction")
  ],today);
  assert.deepEqual(progress.weak.map(x=>x.key),["subtraction","multiplication"]);
  assert.equal(progress.learning[0].attempts,9);
  assert.equal(trainingProgress([],today).weak.length,0);
});
