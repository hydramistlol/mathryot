import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { getAdditionChainStep } from "./addition-chain.ts";
import { createStaticAdditionPreview } from "./addition-preview.ts";
import {
  additionCarryPlaces, additionHasCarry, additionHasCarryAtPlace,
  createGeneratorHistory, exerciseKey, getAvailableAdditionCarryPlaces,
  nextProblem, operands, operandQuality, restoreGenerator, snapshotGenerator, displayedResult, subtractionBorrowPlaces,
} from "./arithmetic-generator.ts";
import type { GeneratorSettings, Operation, Problem, RangeKey } from "./arithmetic-generator.ts";

function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function settings(operation: Operation, range: RangeKey = "1000-9999"): GeneratorSettings {
  return {
    enabled: { addition: operation === "addition", subtraction: operation === "subtraction",
      multiplication: operation === "multiplication", division: operation === "division" },
    ranges: { addition: range, subtraction: range, multiplication: range, division: range },
    multiplication: { methods: [], multipliers: [], tables: [] },
    addition: { mode: "custom", carry: "any", carryPlace: "any", taskKind: "sum", addends: 2,
      digitLengthMode: "same", digitLengths: [1, 2, 3, 4] },
  };
}

function validate(problem: Problem, config: GeneratorSettings) {
  assert.ok(config.enabled[problem.operation]);
  const terms = operands(problem);
  assert.ok(terms.every((term) => Number.isFinite(term) && term > 0));
  assert.ok(Number.isFinite(problem.answer) && problem.answer > 0);
  switch (problem.operation) {
    case "addition": {
      const sum = terms.reduce((a, b) => a + b, 0);
      assert.equal(problem.answer, problem.missingAddendIndex === undefined ? sum : terms[problem.missingAddendIndex]);
      const a = config.addition;
      assert.equal(terms.length, a.mode === "mixed" ? 2 : a.mode === "chain" ? 3 : a.addends);
      if (a.mode !== "mixed" && a.carry !== "any") assert.equal(additionHasCarry(terms), a.carry === "yes");
      if (a.mode !== "mixed" && a.carry === "yes" && a.carryPlace !== "any") {
        assert.ok(additionHasCarryAtPlace(terms, a.carryPlace));
      }
      if (a.mode === "custom") assert.equal(problem.missingAddendIndex !== undefined, a.taskKind === "missing");
      if (a.mode === "chain") assert.equal(problem.missingAddendIndex, undefined);
      if (a.digitLengthMode === "different") {
        assert.ok(terms.every((term) => a.digitLengths.includes(String(term).length)));
        assert.equal(new Set(terms.map((term) => String(term).length)).size, Math.min(terms.length, a.digitLengths.length));
      } else assert.equal(new Set(terms.map((term) => String(term).length)).size, 1);
      break;
    }
    case "subtraction": assert.equal(problem.answer, problem.left - problem.right); break;
    case "multiplication": assert.equal(problem.answer, Math.round(problem.left * problem.right * 100) / 100); break;
    case "division":
      assert.equal(problem.left % problem.right, 0);
      assert.equal(problem.answer, problem.left / problem.right);
      assert.ok(problem.right > 1);
      break;
  }
  const customMultiplication = problem.operation === "multiplication"
    && (config.multiplication.methods.length || config.multiplication.tables.length || config.multiplication.multipliers.length);
  const different = problem.operation === "addition" && config.addition.digitLengthMode === "different";
  const range = config.ranges[problem.operation];
  if (!customMultiplication && !different && range !== "off") {
    const digits = range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : 4;
    assert.ok(terms.every((term) => String(term).length === digits), JSON.stringify(problem));
  }
  const specialEndingOne = problem.poolKey?.includes("two-digit-ending-in-1");
  if (!specialEndingOne) {
    terms.forEach((term, index) => {
      if (index === 1 && problem.fixedRight) return;
      const digits = String(Math.trunc(Math.abs(term)));
      assert.equal(new Set(digits).size, digits.length, `repeated digit in ${JSON.stringify(problem)}`);
    });
  }
  if (problem.operation === "addition" && terms.length === 3 && Math.max(...terms) >= 10) {
    for (let place = 1; place <= Math.max(...terms); place *= 10) {
      const active = terms.filter((term) => term >= place);
      if (active.length === 3) assert.ok(new Set(active.map((term) => Math.floor(term / place) % 10)).size > 1,
        `all three column digits equal: ${JSON.stringify(problem)}`);
    }
  }
}

const ranges: RangeKey[] = ["1-9", "10-99", "100-999", "1000-9999", "off"];

test("addition chain uses three valid addends and advances through both sums", () => {
  for (const range of ranges) {
    for (const carry of ["any", "no", "yes"] as const) {
      for (const digitLengthMode of ["same", "different"] as const) {
        const config = settings("addition", range);
        config.addition = {
          ...config.addition,
          mode: "chain",
          carry,
          taskKind: "missing",
          addends: 2,
          digitLengthMode,
        };
        const history = createGeneratorHistory(seeded(range.length * 97 + carry.length + digitLengthMode.length));
        const problem = nextProblem(config, history);
        const preview = createStaticAdditionPreview(range, config.addition);
        validate(problem, config);
        const terms = operands(problem);
        const firstStep = getAdditionChainStep(problem, 0);
        const secondStep = getAdditionChainStep(problem, 1);

        assert.equal(terms.length, 3);
        assert.equal(problem.missingAddendIndex, undefined);
        assert.equal(operands(preview).length, 3);
        assert.equal(preview.missingAddendIndex, undefined);
        assert.equal(firstStep.answer, terms[0] + terms[1]);
        assert.deepEqual(operands(secondStep), [terms[0] + terms[1], terms[2]]);
        assert.equal(secondStep.answer, problem.answer);
        assert.throws(() => getAdditionChainStep(problem, 2), /шаг цепочки/);
      }
    }
  }
});

test("addition chain honors every available carry position", () => {
  for (const range of ["10-99", "100-999", "1000-9999", "off"] as const) {
    const base = settings("addition", range);
    base.addition = { ...base.addition, mode: "chain", carry: "yes" };
    const places = getAvailableAdditionCarryPlaces(range, base.addition).filter((place) => place !== "any");
    for (const carryPlace of places) {
      const config = structuredClone(base);
      config.addition.carryPlace = carryPlace;
      const history = createGeneratorHistory(seeded(range.length * 131 + carryPlace.length));
      const problem = nextProblem(config, history);
      const preview = createStaticAdditionPreview(range, config.addition);
      assert.equal(operands(problem).length, 3);
      assert.equal(additionHasCarryAtPlace(operands(problem), carryPlace), true);
      assert.equal(additionHasCarryAtPlace(operands(preview), carryPlace), true);
    }
  }
});

test("four-digit chain preview survives sparse no-carry settings", () => {
  for (const carry of ["any", "no"] as const) {
    const config = {
      ...settings("addition", "1000-9999").addition,
      mode: "chain" as const,
      carry,
      digitLengthMode: "same" as const,
      digitLengths: [2, 4],
    };
    const preview = createStaticAdditionPreview("1000-9999", config);
    const terms = operands(preview);
    assert.equal(terms.length, 3);
    assert.ok(terms.every((term) => String(term).length === 4));
    assert.equal(additionHasCarry(terms), false);
    assert.deepEqual(preview, createStaticAdditionPreview("1000-9999", config));
  }
});

test("addition preview follows every same-length range and custom option", () => {
  let checked = 0;
  for (const range of ranges) for (const carry of ["any", "no", "yes"] as const) {
    for (const taskKind of ["sum", "missing"] as const) for (const addends of [2, 3] as const) {
      const config = settings("addition", range).addition;
      Object.assign(config, { carry, taskKind, addends });
      const preview = createStaticAdditionPreview(range, config);
      const terms = operands(preview);
      const total = terms.reduce((sum, term) => sum + term, 0);
      assert.equal(terms.length, addends);
      assert.equal(preview.missingAddendIndex !== undefined, taskKind === "missing");
      assert.equal(preview.answer, taskKind === "missing" ? terms[preview.missingAddendIndex!] : total);
      assert.equal(createStaticAdditionPreview(range, config).terms?.join(","), terms.join(","),
        "preview should stay deterministic");
      if (carry !== "any") assert.equal(additionHasCarry(terms), carry === "yes");
      if (range !== "off") {
        const digits = range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : 4;
        assert.ok(terms.every((term) => String(term).length === digits));
      }
      assert.ok(terms.every((term) => new Set(String(term)).size === String(term).length));
      assert.equal(new Set(terms).size, terms.length);
      checked += 1;
    }
  }
  console.log(`Static addition previews: ${checked} settings checked`);
});

test("custom preview honors selected digit lengths for every supported combination", () => {
  let checked = 0;
  for (let mask = 1; mask < 16; mask += 1) {
    const digitLengths = [1, 2, 3, 4].filter((_, index) => mask & (1 << index));
    if (digitLengths.length < 2) continue;
    for (const addends of [2, 3] as const) for (const taskKind of ["sum", "missing"] as const) {
      const config = settings("addition", "off").addition;
      Object.assign(config, {
        mode: "custom", addends, taskKind, digitLengthMode: "different", digitLengths,
      });
      for (const carry of ["any", "no", "yes"] as const) {
        config.carry = carry;
        const preview = createStaticAdditionPreview("off", config);
        const terms = operands(preview);
        const lengths = terms.map((term) => String(term).length);
        assert.equal(terms.length, addends);
        assert.ok(lengths.every((length) => digitLengths.includes(length)));
        assert.equal(new Set(lengths).size, Math.min(addends, digitLengths.length));
        assert.equal(additionHasCarry(terms), carry === "yes");
        assert.equal(preview.missingAddendIndex !== undefined, taskKind === "missing");
        assert.equal(preview.answer, taskKind === "missing"
          ? terms[preview.missingAddendIndex!] : terms.reduce((sum, term) => sum + term, 0));
        assert.deepEqual(preview, createStaticAdditionPreview("off", config));
        checked += 1;
      }
    }
  }
  console.log(`Mixed-digit addition previews: ${checked} settings checked`);
});

test("mixed-mode preview stays representative while following selected range controls", () => {
  let checked = 0;
  for (const range of ranges) {
    for (const digitLengthMode of ["same", "different"] as const) {
      for (let mask = 1; mask < 16; mask += 1) {
        const digitLengths = [1, 2, 3, 4].filter((_, index) => mask & (1 << index));
        if (digitLengthMode === "different" && digitLengths.length < 2) continue;
        const config = settings("addition", range).addition;
        Object.assign(config, { mode: "mixed", addends: 3, taskKind: "sum",
          carry: "yes", digitLengthMode, digitLengths });
        const preview = createStaticAdditionPreview(range, config);
        const terms = operands(preview);
        const lengths = terms.map((term) => String(term).length);
        assert.equal(terms.length, 2, "mixed mode preview represents its default two addends");
        assert.notEqual(preview.missingAddendIndex, undefined,
          "mixed mode preview represents the missing-number format");
        assert.equal(additionHasCarry(terms), false,
          "one stable representative should demonstrate the no-carry variant");
        if (digitLengthMode === "same" && range !== "off") {
          const digits = range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : 4;
          assert.deepEqual(lengths, [digits, digits]);
        } else if (digitLengthMode === "different") {
          assert.ok(lengths.every((length) => digitLengths.includes(length)));
          assert.equal(new Set(lengths).size, Math.min(2, digitLengths.length));
        } else assert.equal(new Set(lengths).size, 1);
        assert.equal(preview.answer, terms[preview.missingAddendIndex!]);
        checked += 1;
      }
    }
  }
  console.log(`Mixed-mode addition previews: ${checked} settings checked`);
});

test("carry place detection includes carry-in from the previous column", () => {
  assert.deepEqual(additionCarryPlaces([19, 81]), ["units", "tens"]);
  assert.equal(additionHasCarryAtPlace([19, 81], "units"), true);
  assert.equal(additionHasCarryAtPlace([19, 81], "tens"), true);
  assert.equal(additionHasCarryAtPlace([19, 81], "hundreds"), false);
});

test("unavailable carry positions fail explicitly instead of silently falling back", () => {
  const config = settings("addition", "1-9");
  config.addition.carry = "yes";
  config.addition.carryPlace = "tens";
  assert.throws(() => nextProblem(config, createGeneratorHistory(seeded(801))), /недоступен/);
  assert.throws(() => createStaticAdditionPreview("1-9", config.addition), /недоступен/);
});

test("carry place does not constrain the existing mixed carry setting", () => {
  const config = settings("addition", "10-99");
  config.addition.carry = "any";
  config.addition.carryPlace = "tens";
  const history = createGeneratorHistory(seeded(802));
  const observedCarry = new Set<boolean>();
  for (let index = 0; index < 40; index += 1) {
    const problem = nextProblem(config, history);
    validate(problem, config);
    observedCarry.add(additionHasCarry(operands(problem)));
  }
  assert.deepEqual(observedCarry, new Set([false, true]));
});

test("targeted carry generation and preview honor every available column", () => {
  let checked = 0;
  for (const range of ranges) {
    for (const addends of [2, 3] as const) {
      const config = settings("addition", range);
      Object.assign(config.addition, { addends, carry: "yes" as const });
      for (const carryPlace of getAvailableAdditionCarryPlaces(range, config.addition).slice(1)) {
        for (const taskKind of ["sum", "missing"] as const) {
          config.addition.taskKind = taskKind;
          config.addition.carryPlace = carryPlace;
          const preview = createStaticAdditionPreview(range, config.addition);
          const previewTerms = operands(preview);
          validate(preview, config);
          assert.ok(additionHasCarryAtPlace(previewTerms, carryPlace));
          assert.deepEqual(preview, createStaticAdditionPreview(range, config.addition));

          const history = createGeneratorHistory(seeded(900 + checked));
          const seen = new Set<string>();
          for (let index = 0; index < 5; index += 1) {
            const problem = nextProblem(config, history);
            validate(problem, config);
            assert.ok(additionHasCarryAtPlace(operands(problem), carryPlace),
              `${range} ${addends} ${taskKind} ${carryPlace}: ${JSON.stringify(problem)}`);
            assert.ok(!seen.has(exerciseKey(problem)), `repeated targeted exercise: ${exerciseKey(problem)}`);
            seen.add(exerciseKey(problem));
            checked += 1;
          }
        }
      }
    }
  }

  for (let mask = 1; mask < 16; mask += 1) {
    const digitLengths = [1, 2, 3, 4].filter((_, index) => mask & (1 << index));
    if (digitLengths.length < 2) continue;
    for (const addends of [2, 3] as const) {
      const config = settings("addition", "off");
      Object.assign(config.addition, {
        addends,
        carry: "yes" as const,
        digitLengthMode: "different" as const,
        digitLengths,
      });
      for (const carryPlace of getAvailableAdditionCarryPlaces("off", config.addition).slice(1)) {
        config.addition.carryPlace = carryPlace;
        for (const taskKind of ["sum", "missing"] as const) {
          config.addition.taskKind = taskKind;
          const preview = createStaticAdditionPreview("off", config.addition);
          validate(preview, config);
          assert.ok(additionHasCarryAtPlace(operands(preview), carryPlace));
          const history = createGeneratorHistory(seeded(1200 + checked));
          const seen = new Set<string>();
          for (let index = 0; index < 4; index += 1) {
            const problem = nextProblem(config, history);
            validate(problem, config);
            assert.ok(additionHasCarryAtPlace(operands(problem), carryPlace),
              `different ${digitLengths} ${addends} ${taskKind} ${carryPlace}: ${JSON.stringify(problem)}`);
            assert.ok(!seen.has(exerciseKey(problem)), `repeated targeted exercise: ${exerciseKey(problem)}`);
            seen.add(exerciseKey(problem));
            checked += 1;
          }
        }
      }
    }
  }
  console.log(`Targeted carry examples: ${checked} generated and checked`);
});

test("all addition ranges × carry × count × task: valid and no premature repeats", () => {
  let checked = 0;
  for (const range of ranges) for (const carry of ["any", "no", "yes"] as const) {
    for (const addends of [2, 3] as const) for (const taskKind of ["sum", "missing"] as const) {
      const config = settings("addition", range);
      Object.assign(config.addition, { carry, addends, taskKind });
      const history = createGeneratorHistory(seeded(150 + checked));
      const seenByPool = new Map<string, Set<string>>();
      for (let i = 0; i < 35; i += 1) {
        const problem = nextProblem(config, history);
        validate(problem, config);
        const seen = seenByPool.get(problem.poolKey!) ?? new Set();
        const pool = history.pools.get(problem.poolKey!)!;
        // A finite domain is allowed to restart only after its complete cycle.
        if (pool.seen.size === 1) seen.clear();
        assert.ok(!seen.has(exerciseKey(problem)), `premature repeat ${problem.poolKey}: ${exerciseKey(problem)}`);
        seen.add(exerciseKey(problem));
        seenByPool.set(problem.poolKey!, seen);
        checked += 1;
      }
    }
  }
  console.log(`Addition matrix: ${checked} exercises`);
});

test("all mixed digit selections, both counts/carry/task settings", () => {
  let checked = 0;
  for (let mask = 1; mask < 16; mask += 1) {
    const digitLengths = [1, 2, 3, 4].filter((_, i) => mask & (1 << i));
    if (digitLengths.length < 2) continue;
    for (const carry of ["no", "yes", "any"] as const) {
      for (const addends of [2, 3] as const) for (const taskKind of ["sum", "missing"] as const) {
        const config = settings("addition", "off");
        Object.assign(config.addition, { digitLengthMode: "different", digitLengths, carry, addends, taskKind });
        const history = createGeneratorHistory(seeded(4000 + checked));
        for (let i = 0; i < 12; i += 1) {
          validate(nextProblem(config, history), config);
          checked += 1;
        }
      }
    }
  }
  console.log(`Mixed-digit matrix: ${checked} exercises`);
});

test("missing tasks diversify the visible total, not only the hidden answer, in every range", () => {
  let checked = 0;
  for (const range of ranges) for (const carry of ["no", "yes", "any"] as const) {
    for (const addends of [2, 3] as const) {
      const config = settings("addition", range);
      Object.assign(config.addition, { taskKind: "missing", carry, addends });
      let history = createGeneratorHistory(seeded(80000 + checked));
      const totals: number[] = [];
      const positions = new Set<number>();
      for (let i = 0; i < 60; i += 1) {
        if (i === 30) {
          const before = snapshotGenerator(history);
          history = restoreGenerator(before);
          history.random = seeded(90000 + checked);
          assert.deepEqual(history.recentAdditionTotals, totals.slice(-8));
        }
        const p = nextProblem(config, history);
        validate(p, config);
        const total = displayedResult(p);
        assert.equal(total, operands(p).reduce((sum, term) => sum + term, 0));
        positions.add(p.missingAddendIndex!);
        totals.push(total);
        // Very small finite pools can force a repeated total at cycle exhaustion.
        if (range !== "1-9" && range !== "off") {
          assert.notEqual(total, totals.at(-2), `${range}/${carry}/${addends}: visible total repeated`);
        }
        checked += 1;
      }
      assert.ok(new Set(totals).size >= (range === "1-9" ? 5 : range === "10-99" ? 16 : 30),
        `${range}/${carry}/${addends}: clustered visible totals: ${totals}`);
      assert.equal(positions.size, addends, "every blank position must appear");
      console.log(`Visible totals ${range}, ${carry}, ${addends} terms: ${new Set(totals).size}/60 distinct`);
    }
  }
  console.log(`Missing-total range matrix: ${checked} exercises`);
});

test("missing totals and hidden digit lengths vary for all mixed-length selections", () => {
  let checked = 0;
  for (let mask = 1; mask < 16; mask += 1) {
    const digitLengths = [1, 2, 3, 4].filter((_, i) => mask & (1 << i));
    if (digitLengths.length < 2) continue;
    for (const carry of ["no", "yes", "any"] as const) for (const addends of [2, 3] as const) {
      const config = settings("addition", "off");
      Object.assign(config.addition, { taskKind: "missing", digitLengthMode: "different", digitLengths, carry, addends });
      const history = createGeneratorHistory(seeded(100000 + checked));
      const totals = new Set<number>();
      const hiddenLengths = new Set<number>();
      for (let i = 0; i < 36; i += 1) {
        const p = nextProblem(config, history);
        validate(p, config);
        totals.add(displayedResult(p));
        hiddenLengths.add(String(p.answer).length);
        checked += 1;
      }
      assert.ok(totals.size >= 12, `${digitLengths}/${carry}/${addends}: too few visible totals`);
      assert.deepEqual([...hiddenLengths].sort(), [...digitLengths].sort(), "every selected hidden length must appear");
    }
  }
  console.log(`Missing-total mixed-length matrix: ${checked} exercises`);
});

test("two-digit three-addend missing exercises do not mostly end their totals in nine", () => {
  const config = settings("addition", "10-99");
  Object.assign(config.addition, { carry: "no", addends: 3, taskKind: "missing" });
  for (const seed of [14, 283, 1057]) {
    const history = createGeneratorHistory(seeded(seed));
    const totals = Array.from({ length: 60 }, () => displayedResult(nextProblem(config, history)));
    assert.ok(totals.filter((total) => total % 10 === 9).length <= 24, `totals clustered at nine: ${totals}`);
  }
});

test("subtraction, multiplication and exact division in all ranges", () => {
  let checked = 0;
  for (const operation of ["subtraction", "multiplication", "division"] as const) for (const range of ranges) {
    const config = settings(operation, range);
    const history = createGeneratorHistory(seeded(6000 + checked));
    let previous: number | undefined;
    for (let i = 0; i < 70; i += 1) {
      const problem = nextProblem(config, history);
      validate(problem, config);
      if (operation !== "division" || range !== "1-9") {
        assert.notEqual(problem.answer, previous, `${operation}/${range}: adjacent answers ${problem.answer}`);
      }
      previous = problem.answer;
      checked += 1;
    }
  }
  console.log(`Other operations: ${checked} exercises`);
});

test("all fixed multipliers, special methods and multiplication tables", () => {
  let checked = 0;
  for (const range of ranges) {
    for (const multiplier of [0.2, 0.25, 0.5, 2, 3, 4, 5, 6, 7, 8, 9, 50, 75, 99]) {
      const config = settings("multiplication", range);
      config.multiplication.multipliers = [multiplier];
      const history = createGeneratorHistory(seeded(9000 + checked));
      for (let i = 0; i < 12; i += 1) {
        const problem = nextProblem(config, history);
        validate(problem, config);
        assert.equal(problem.right, multiplier);
        if (range !== "off") assert.equal(String(problem.left).length, range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : 4);
        checked += 1;
      }
    }
  }
  for (const method of ["two-digit-by-11", "two-digit-ending-in-1"] as const) {
    const config = settings("multiplication");
    config.multiplication.methods = [method];
    const history = createGeneratorHistory(seeded(18));
    for (let i = 0; i < 35; i += 1) {
      const p = nextProblem(config, history);
      validate(p, config);
      assert.ok(p.left >= 10 && p.left <= 99);
      if (method === "two-digit-by-11") assert.equal(p.right, 11);
      else { assert.equal(p.left % 10, 1); assert.equal(p.right % 10, 1); }
      checked += 1;
    }
  }
  for (let table = 2; table <= 9; table += 1) {
    const config = settings("multiplication");
    config.multiplication.tables = [table];
    const history = createGeneratorHistory(seeded(table));
    const seen = new Set<number>();
    for (let i = 0; i < 8; i += 1) {
      const p = nextProblem(config, history);
      validate(p, config);
      assert.equal(p.right, table);
      assert.ok(!seen.has(p.left));
      seen.add(p.left);
    }
    assert.equal(seen.size, 8);
    checked += 8;
  }
  console.log(`Special multiplication: ${checked} exercises`);
});

test("four digit three-addend exercises are not zero/one-heavy or duplicate operands", () => {
  for (const carry of ["no", "yes"] as const) {
    const config = settings("addition");
    Object.assign(config.addition, { addends: 3, carry });
    const history = createGeneratorHistory(seeded(100));
    let repeatedDigits = 0;
    let repeatedColumns = 0;
    let nearRound = 0;
    let previous: number | undefined;
    const samples: string[] = [];
    for (let i = 0; i < 150; i += 1) {
      const problem = nextProblem(config, history);
      const terms = operands(problem);
      validate(problem, config);
      assert.equal(new Set(terms).size, 3);
      assert.notEqual(problem.answer, previous);
      previous = problem.answer;
      for (const term of terms) {
        const digits = String(term);
        repeatedDigits += digits.length - new Set(digits).size;
        nearRound += /00|^(\d)\1{3}$/.test(digits) ? 1 : 0;
      }
      for (let place = 1; place <= 1000; place *= 10) {
        const digits = terms.map((n) => Math.floor(n / place) % 10);
        if (new Set(digits).size === 1) repeatedColumns += 1;
      }
      assert.ok(operandQuality(problem) < 18, JSON.stringify(problem));
      if (i < 8) samples.push(`${terms.join(" + ")} = ${problem.answer}`);
    }
    assert.ok(repeatedDigits < 45, `repeated digits ${carry}: ${repeatedDigits}`);
    assert.equal(nearRound, 0);
    assert.ok(repeatedColumns < 10, `identical columns ${carry}: ${repeatedColumns}`);
    console.log(`${carry === "no" ? "No carry" : "Carry"} samples: ${samples.join("; ")}`);
  }
});

test("balanced operations, digit ranges, mixed formats and selected multiplication modes", () => {
  const config = settings("addition", "off");
  config.enabled = { addition: true, subtraction: true, multiplication: true, division: true };
  config.addition.mode = "mixed";
  config.multiplication = { methods: ["two-digit-by-11"], tables: [3, 7], multipliers: [0.25, 75] };
  const history = createGeneratorHistory(seeded(4));
  const counts = new Map<string, number>();
  for (let i = 0; i < 160; i += 1) {
    const p = nextProblem(config, history);
    validate(p, config);
    counts.set(p.operation, (counts.get(p.operation) ?? 0) + 1);
  }
  assert.deepEqual([...counts.values()], [40, 40, 40, 40]);
  assert.throws(() => nextProblem({ ...config, enabled: { addition: false, subtraction: false, multiplication: false, division: false } }, history));
});

test("session history survives reload and excludes earlier commutative exercises", () => {
  const config = settings("addition", "100-999");
  const history = createGeneratorHistory(seeded(22));
  const seen = new Set<string>();
  for (let i = 0; i < 80; i += 1) seen.add(exerciseKey(nextProblem(config, history)));
  const restored = restoreGenerator(JSON.parse(JSON.stringify(snapshotGenerator(history))));
  restored.random = seeded(33);
  for (let i = 0; i < 80; i += 1) assert.ok(!seen.has(exerciseKey(nextProblem(config, restored))));
  assert.deepEqual(snapshotGenerator(restoreGenerator({ version: 1, pools: [{ key: 4, seen: [] }] })).pools, []);
  assert.equal(exerciseKey({ operation: "multiplication", left: 23, right: 45, answer: 1035 }),
    exerciseKey({ operation: "multiplication", left: 45, right: 23, answer: 1035 }));
});

test("open tabs survive additive hot updates to the generator history shape", () => {
  const config = settings("addition", "100-999");
  const history = createGeneratorHistory(seeded(112));
  const first = nextProblem(config, history);
  Reflect.deleteProperty(history, "seenKeys");
  Reflect.deleteProperty(history, "operationAnswers");
  const snapshot = snapshotGenerator(history);
  assert.ok(snapshot.seenKeys?.includes(exerciseKey(first)));
  validate(nextProblem(config, history), config);
});

test("changing sum/missing settings cannot resurrect an already shown exercise", () => {
  const config = settings("addition", "100-999");
  config.addition.carry = "no";
  const history = createGeneratorHistory(seeded(181));
  const seen = new Set<string>();
  for (let i = 0; i < 600; i += 1) seen.add(exerciseKey(nextProblem(config, history)));
  config.addition.taskKind = "missing";
  const restored = restoreGenerator(snapshotGenerator(history));
  restored.random = seeded(182);
  for (let i = 0; i < 80; i += 1) {
    const p = nextProblem(config, restored);
    assert.ok(!seen.has(exerciseKey(p)));
    seen.add(exerciseKey(p));
  }
});

test("mixed carry does not lock training into a permanent low/high alternation", () => {
  const config = settings("addition", "10-99");
  const history = createGeneratorHistory(seeded(212));
  const carry: boolean[] = [];
  for (let i = 0; i < 40; i += 1) carry.push(additionHasCarry(operands(nextProblem(config, history))));
  assert.equal(carry.filter(Boolean).length, 20);
  assert.ok(carry.some((value, i) => i > 0 && value === carry[i - 1]));
});

test("large domains do not repeat a task during a 1000-exercise session", () => {
  for (const operation of ["addition", "subtraction", "multiplication", "division"] as const) {
    const config = settings(operation);
    config.addition.carry = "no";
    const history = createGeneratorHistory(seeded(4242));
    const seen = new Set<string>();
    const started = performance.now();
    for (let i = 0; i < 1000; i += 1) {
      const p = nextProblem(config, history);
      validate(p, config);
      assert.ok(!seen.has(exerciseKey(p)), `${operation}: ${exerciseKey(p)}`);
      seen.add(exerciseKey(p));
    }
    const duration = performance.now() - started;
    console.log(`${operation}: 1000 unique exercises, ${(duration / 1000).toFixed(2)} ms/exercise`);
    assert.ok(duration < 30000, `Generation too slow: ${duration}ms`);
  }
});

test("three-digit division exhausts all valid pairs before repeating, including after reload", () => {
  const config = settings("division", "100-999");
  const distinct = (value: number) => new Set(String(value)).size === 3;
  const expected = new Set<string>();
  for (let divisor = 100; divisor <= 499; divisor += 1) {
    for (let dividend = divisor * 2; dividend <= 999; dividend += divisor) {
      if (distinct(dividend) && distinct(divisor)) expected.add(`division:${dividend},${divisor}`);
    }
  }
  let history = createGeneratorHistory(seeded(2026));
  const shown = new Set<string>();
  for (let index = 0; index < expected.size; index += 1) {
    if (index === Math.floor(expected.size / 2)) history = restoreGenerator(snapshotGenerator(history));
    const key = exerciseKey(nextProblem(config, history));
    assert.ok(expected.has(key));
    assert.ok(!shown.has(key), `pair repeated before exhaustion: ${key}`);
    shown.add(key);
  }
  assert.equal(shown.size, expected.size);
  assert.ok(expected.has(exerciseKey(nextProblem(config, history))));
});

test("three-number subtraction preserves missing operands and selected borrowing", () => {
  const config = settings("subtraction");
  config.operandLengths = { subtraction: { mode: "different", lengths: [2, 4] } };
  for (const borrow of ["no", "yes"] as const) {
    config.subtraction = { mode: "custom", taskKind: "missing", operands: 3, borrow, borrowPlace: "tens" };
    const history = createGeneratorHistory(seeded(96));
    for (let index = 0; index < 30; index++) {
      const problem = nextProblem(config, history);
      const terms = operands(problem);
      assert.equal(terms.length, 3);
      assert.deepEqual([...new Set(terms.map((term) => String(term).length))].sort(), [2, 4]);
      assert.equal(problem.answer, terms[problem.missingAddendIndex!]);
      assert.ok(displayedResult(problem) > 0);
      const borrowPlaces = subtractionBorrowPlaces(terms);
      if (borrow === "no") assert.deepEqual(borrowPlaces, []);
      else assert.ok(borrowPlaces.includes("tens"));
    }
  }
});

test("adaptive probes advance a level for the next series and keep the current series locked", async () => {
  const { adaptivePlan, chooseAdaptiveExercise, newAdaptiveProgress, recordAdaptiveAnswer } = await import("./adaptive-practice.ts");
  const plan = adaptivePlan({
    enabled: { addition: true, subtraction: false, multiplication: false, division: false },
    ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
    multiplication: { methods: [], tables: [], multipliers: [] },
    addition: { mode: "custom", carry: "no", carryPlace: "any", taskKind: "sum", addends: 2,
      digitLengthMode: "same", digitLengths: [1, 2, 3, 4] },
  }, "addition", { enabled: true, start: "1-9", ceiling: "10-99", reset: 0 })!;
  const regular = { correct: true, ms: 1000, format: "base" };
  let progress = newAdaptiveProgress();
  for (let index = 0; index < 8; index++) {
    const exercise = chooseAdaptiveExercise(plan.levels, plan.key, progress, 0, false);
    assert.equal(exercise.probe, false);
    progress = recordAdaptiveAnswer(progress, exercise, regular);
  }
  for (let index = 0; index < 3; index++) {
    const probe = chooseAdaptiveExercise(plan.levels, plan.key, progress, 0, false);
    assert.equal(probe.index, 1);
    assert.equal(probe.probe, true);
    progress = recordAdaptiveAnswer(progress, probe, { correct: index !== 1, ms: 1500, format: "probe" });
    if (index === 2) continue;
    for (let gap = 0; gap < 2; gap++) {
      const exercise = chooseAdaptiveExercise(plan.levels, plan.key, progress, 0, false);
      assert.equal(exercise.probe, false);
      progress = recordAdaptiveAnswer(progress, exercise, regular);
    }
  }
  assert.equal(chooseAdaptiveExercise(plan.levels, plan.key, progress, 0, false).base, 0);
  assert.equal(chooseAdaptiveExercise(plan.levels, plan.key, progress, undefined, true).base, 1);
  for (let index = 0; index < 8 && progress.index > 0; index++) {
    const exercise = chooseAdaptiveExercise(plan.levels, plan.key, progress, undefined, false);
    progress = recordAdaptiveAnswer(progress, exercise, { correct: false, ms: 1000, format: "probe" });
  }
  assert.equal(progress.index, 0);
});

test("continuous checks survive a 10-task boundary and promote, review and demote independently", async () => {
  const { adaptivePlan, continuousExercise, newAdaptiveProgress, recordAdaptiveAnswer, progressStatus } = await import("./adaptive-practice.ts");
  const config = { enabled: true, start: "1-9", ceiling: "100-999", reset: 0 } as const;
  const plans = (["addition", "subtraction", "multiplication", "division"] as const)
    .map(op => adaptivePlan(settings(op), op, config)!);
  const profiles = new Map<string, ReturnType<typeof newAdaptiveProgress>>();
  function solve(plan: typeof plans[number], correct = true) {
    const progress = profiles.get(plan.key) ?? newAdaptiveProgress();
    const task = continuousExercise(plan.levels, plan.key, progress);
    const next = recordAdaptiveAnswer(progress, task, { correct, ms: 1000, format: String(task.index) });
    profiles.set(plan.key, JSON.parse(JSON.stringify(next)));
    return task;
  }
  for (const plan of plans) {
    for (let i = 0; i < 10; i++) assert.equal(solve(plan).probe, i >= 8);
    assert.equal(progressStatus(plan.levels, profiles.get(plan.key)!), "Проверка 2 из 3");
  }
  for (const plan of plans) {
    assert.equal(solve(plan, false).probe, true);
    for (let i = 0; i < 3; i++) assert.equal(solve(plan).base, 1);
    assert.equal(solve(plan).review, true);
    for (let i = 0; i < 3; i++) solve(plan, false);
    assert.equal(profiles.get(plan.key)!.index, 0);
    for (let i = 0; i < 11; i++) solve(plan, i < 8);
    assert.equal(profiles.get(plan.key)!.index, 0);
    assert.equal(profiles.get(plan.key)!.probes.length, 0);
  }
});

test("mixed practice balances categories, bounds streaks and gaps and resumes a batch", async () => {
  const { mixedOperation } = await import("./arithmetic-generator.ts");
  for (const n of [2, 3, 4]) {
    const enabled = (["addition", "subtraction", "multiplication", "division"] as Operation[]).slice(0, n);
    const random = seeded(1234 + n);
    let history = createGeneratorHistory(random);
    const counts = Array(n).fill(0);
    const seen = Array(n).fill(-1);
    let streak = 0, repeats = 0, previous = -1;
    for (let i = 0; i < 5000; i++) {
      if (i % 79 === 5) {
        const restored = restoreGenerator(snapshotGenerator(history));
        assert.deepEqual(restored.pendingOperations, history.pendingOperations);
        history = { ...restored, random };
      }
      const op = mixedOperation(history, enabled);
      history.recentKeys.push(op + ":1,2");
      const index = enabled.indexOf(op);
      assert.ok(index >= 0);
      streak = previous === index ? streak + 1 : 1;
      if (streak > 1) repeats++;
      previous = index;
      seen[index] = i;
      counts[index]++;
      assert.ok(streak <= (n === 2 ? 3 : 2));
      assert.ok(i - Math.min(...seen) <= 2 * n);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 2);
    }
    assert.ok(repeats > 100);
  }
});

test("adaptive fixed factors use only the first operand for the level", async () => {
  const { adaptivePlan, defaultAdaptiveOptions } = await import("./adaptive-practice.ts");
  const config = settings("multiplication");
  for (const factor of [0.25, 0.5, 0.2, 50, 75, 99]) {
    config.multiplication.multipliers = [factor];
    const plan = adaptivePlan(config, "multiplication", { ...defaultAdaptiveOptions, enabled: true })!;
    assert.deepEqual(plan.levels.map(level => level.range), ["1-9", "10-99", "100-999"]);
    for (const level of plan.levels) {
      const example = nextProblem(level.settings, createGeneratorHistory(seeded(17)));
      assert.equal(example.right, factor);
      assert.equal(String(example.left).length, level.settings.adaptiveDigits);
    }
  }
});

test("adaptive selections keep the same key across reordered choices and old saves", async () => {
  const { adaptivePlan, defaultAdaptiveOptions, normalizeAdaptiveKey } = await import("./adaptive-practice.ts");
  const config = settings("multiplication");
  config.multiplication.multipliers = [2, 3];
  const key = () => adaptivePlan(config, "multiplication", { ...defaultAdaptiveOptions, enabled: true })!.key;
  const before = key();
  config.multiplication.multipliers.reverse();
  assert.equal(key(), before);
  assert.equal(normalizeAdaptiveKey(before.replace("[2,3]", "[3,2]")), before);
  config.multiplication.multipliers.pop();
  assert.notEqual(key(), before);
});

test("hidden custom choices do not split mixed adaptive profiles", async () => {
  const { adaptivePlan, defaultAdaptiveOptions } = await import("./adaptive-practice.ts");
  const config = settings("addition");
  config.addition.mode = "mixed";
  const key = () => adaptivePlan(config, "addition", { ...defaultAdaptiveOptions, enabled: true })!.key;
  const before = key();
  config.addition.addends = 3;
  config.addition.carry = "yes";
  assert.equal(key(), before);
  config.addition.digitLengthMode = "different";
  assert.notEqual(key(), before);
});

test("hints exclude correct answers from pace and replace probes without resetting progress", async () => {
  const { newAdaptiveProgress, recordAdaptiveAnswer } = await import("./adaptive-practice.ts");
  const progress = newAdaptiveProgress();
  const task = { key: "addition", index: 0, base: 0, probe: false, review: false };
  const sample = { correct: true, ms: 200, format: "sum" };
  assert.equal(recordAdaptiveAnswer(progress, task, sample, true), progress);
  assert.equal(recordAdaptiveAnswer(progress, task, { ...sample, correct: false }, true).recent.length, 1);
  const probe = { ...task, index: 1, probe: true };
  const checking = { ...progress, probes: [sample, sample] };
  for (const correct of [true, false]) {
    assert.equal(recordAdaptiveAnswer(checking, probe, { ...sample, correct }, true), checking);
  }
  assert.equal(recordAdaptiveAnswer(checking, probe, sample).index, 1);
});

test("adaptive tables repeat misses, keep every selected fact and separate reversed pairs", async () => {
  const { memoryTask, memoryKey, recordFact, emptyMemory, mastery } = await import("./multiplication-memory.ts");
  const config = settings("multiplication");
  config.multiplication.tables = [2, 3];
  const history = createGeneratorHistory(seeded(42));
  let memory = emptyMemory();
  let last = "";
  const counts = new Map<string, number>();
  for (let i = 0; i < 400; i++) {
    const problem = nextProblem(config, history, () => memoryTask(config, history, memory));
    const key = memoryKey(problem)!;
    assert.notEqual(key, last);
    assert.equal(problem.answer, problem.left * problem.right);
    assert.ok([2, 3].includes(problem.right));
    last = key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    memory = recordFact(memory, key, key !== "2x3", false);
  }
  assert.equal(counts.size, 16);
  assert.ok(counts.get("2x3")! > counts.get("3x2")! * 2);
  assert.equal(mastery(memory, [2, 3], last).value, "Освоено 15 из 16");
  assert.equal(mastery(memory, [2], last).value, "Освоено 8 из 8");
  assert.deepEqual(recordFact(memory, "2x3", true, true).entries["2x3"].answers, memory.entries["2x3"].answers);
});

test("tables and techniques stay available outside digit bounds and rotate with fixed factors", async () => {
  const { memoryTask, emptyMemory } = await import("./multiplication-memory.ts");
  const { adaptivePlan, defaultAdaptiveOptions } = await import("./adaptive-practice.ts");
  const config = settings("multiplication");
  config.multiplication = { methods: ["two-digit-by-11"], tables: [2], multipliers: [5] };
  const history = createGeneratorHistory(seeded(2));
  const plan = adaptivePlan(config, "multiplication", { ...defaultAdaptiveOptions, enabled: true, start: "100-999" })!;
  for (let i = 0; i < 5; i++) {
    const batch = Array.from({ length: 3 }, () => nextProblem(config, history,
      () => memoryTask(config, history, emptyMemory()) ?? plan.levels[0].settings));
    assert.deepEqual(batch.map(p => p.right).sort((a,b) => a-b), [2,5,11]);
    for (const p of batch) assert.equal(String(p.left).length, p.right === 2 ? 1 : p.right === 11 ? 2 : 3);
  }
});

test("adaptive practice skips an unchecked middle length in all four operations", async () => {
  const { adaptivePlan, defaultAdaptiveOptions } = await import("./adaptive-practice.ts");
  for (const operation of ["addition", "subtraction", "multiplication", "division"] as const) {
    const config = settings(operation);
    const lengths = [1, 3, 4];
    if (operation === "addition") {
      Object.assign(config.addition, { digitLengthMode: "different", digitLengths: lengths, carryPlace: "tens" });
    } else {
      config.operandLengths = { [operation]: { mode: "different", lengths } };
      if (operation === "subtraction") {
        config.subtraction = { mode: "custom", operands: 2, taskKind: "difference", borrow: "any", borrowPlace: "any" };
      }
    }
    const options = { ...defaultAdaptiveOptions, enabled: true, start: "1-9", ceiling: "100-999" } as const;
    const plan = adaptivePlan(config, operation, options)!;
    assert.ok(plan.levels.length > 0, operation);
    for (const level of plan.levels) {
      assert.equal(level.range, "100-999");
      const history = createGeneratorHistory(seeded(23));
      for (let i = 0; i < 10; i++) {
        const problem = nextProblem(level.settings, history);
        assert.deepEqual(operands(problem).map(n => String(n).length).sort(), [1, 3], operation);
      }
    }
    assert.equal(adaptivePlan(config, operation, { ...options, ceiling: "10-99" })!.levels.length, 0);
  }
});

test("inactive carry and borrowing columns share progress, including legacy keys", async () => {
  const { adaptivePlan, defaultAdaptiveOptions, normalizeAdaptiveKey } = await import("./adaptive-practice.ts");
  for (const op of ["addition", "subtraction"] as const) {
    const config = settings(op);
    config.subtraction = { mode: "custom", operands: 2, taskKind: "difference", borrow: "no", borrowPlace: "any" };
    config.addition.carry = "no";
    const key = () => adaptivePlan(config, op, { ...defaultAdaptiveOptions, enabled: true })!.key;
    const before = key();
    config.addition.carryPlace = "tens";
    config.subtraction.borrowPlace = "tens";
    assert.equal(key(), before);
    assert.equal(normalizeAdaptiveKey(before.replace('Place":"any"', 'Place":"tens"')), before);
    config.addition.carry = "yes";
    config.subtraction.borrow = "yes";
    const targeted = key();
    config.addition.carryPlace = "any";
    config.subtraction.borrowPlace = "any";
    assert.notEqual(key(), targeted);
  }
});

test("adaptive preview includes the current length and fixed factors can fall back to tables", async () => {
  const { adaptivePlan, defaultAdaptiveOptions } = await import("./adaptive-practice.ts");
  for (const digits of [3, 4]) {
    const config = settings("addition");
    config.addition.digitLengthMode = "different";
    config.addition.carry = "no";
    const p = createStaticAdditionPreview(digits === 3 ? "100-999" : "1000-9999", config.addition, digits);
    assert.equal(Math.max(...operands(p).map(n => String(n).length)), digits);
  }
  const config = settings("multiplication");
  config.operandLengths = { multiplication: { mode: "different", lengths: [1, 2] } };
  config.multiplication = { methods: [], tables: [2], multipliers: [3] };
  const options = { ...defaultAdaptiveOptions, enabled: true, start: "100-999" } as const;
  const plan = adaptivePlan(config, "multiplication", options)!;
  assert.deepEqual(plan.levels[0].settings.multiplication.multipliers, []);
  assert.deepEqual(config.multiplication.multipliers, [3]);
  config.multiplication.tables = [];
  assert.equal(adaptivePlan(config, "multiplication", options)!.levels.length, 0);
});

test("pace is judged before inserting the answer and never retroactively changes", async () => {
  const { newAdaptiveProgress, recordAdaptiveAnswer, comfortable } = await import("./adaptive-practice.ts");
  let progress = newAdaptiveProgress();
  const task = { base: 0, index: 0, key: "test", review: false, probe: false };
  for (const ms of [1000, 1000, 1000, 1000, 3000, 3000, 3000, 3000]) {
    progress = recordAdaptiveAnswer(progress, task, { correct: true, ms, format: "sum" });
  }
  assert.deepEqual(progress.recent.map(item => comfortable(item, progress.pace)),
    [true, true, true, true, false, false, false, false]);
});

test("every eight-attempt window agrees with the promotion gate and displayed credit", async () => {
  const { adaptivePlan, continuousExercise, creditWindow, newAdaptiveProgress, recordAdaptiveAnswer } =
    await import("./adaptive-practice.ts");
  const plan = adaptivePlan(settings("addition"), "addition",
    { enabled: true, start: "1-9", ceiling: "100-999", reset: 0 })!;
  for (let pattern = 0; pattern < 3 ** 8; pattern++) {
    let progress = newAdaptiveProgress();
    let hits = 0;
    for (let n = 0; n < 8; n++) {
      const exercise = continuousExercise(plan.levels, plan.key, progress);
      assert.equal(exercise.probe, false);
      const outcome = Math.floor(pattern / 3 ** n) % 3;
      // Use independent baselines to exercise every hit/slow/miss ordering.
      const format = String(n);
      progress.pace[format] = [1000, 1000, 1000, 1000];
      progress = recordAdaptiveAnswer(progress, exercise, {
        correct: outcome !== 0, ms: outcome === 1 ? 1601 : 1600, format,
      });
      if (outcome === 2) hits++;
      assert.equal(creditWindow(progress).count, hits);
    }
    assert.equal(continuousExercise(plan.levels, plan.key, progress).probe, hits >= 7);
  }
});

test("each probe outcome, review and level boundary respects independent adaptive profiles", async () => {
  const { adaptivePlan, continuousExercise, newAdaptiveProgress, recordAdaptiveAnswer } =
    await import("./adaptive-practice.ts");
  for (const op of ["addition", "subtraction", "multiplication", "division"] as const) {
    const plan = adaptivePlan(settings(op), op,
      { enabled: true, start: "1-9", ceiling: "1000-9999", reset: 0 })!;
    for (let base = 0; base < plan.levels.length; base++) {
      for (let mask = 0; mask < 8; mask++) {
        let progress = newAdaptiveProgress(base);
        let checked = 0, passed = 0;
        for (let n = 0; n < 18 && checked < 3; n++) {
          const exercise = continuousExercise(plan.levels, plan.key, progress);
          assert.ok(plan.levels[exercise.index]);
          assert.equal(exercise.base, base);
          const correct = !exercise.probe || !!(mask & (1 << checked));
          if (exercise.probe) {
            checked++;
            if (correct) passed++;
          }
          const before = progress.recent;
          progress = recordAdaptiveAnswer(progress, exercise, { correct, ms: 1000, format: "fixed" });
          if (exercise.review) assert.deepEqual(progress.recent, before);
          progress = JSON.parse(JSON.stringify(progress));
        }
        assert.equal(checked, base === plan.levels.length - 1 ? 0 : 3);
        assert.equal(progress.index, base + Number(passed >= 2));
      }
      for (let mask = 0; mask < 64; mask++) {
        let progress = newAdaptiveProgress(base);
        let seen = 0, wrong = 0;
        while (seen < 6) {
          const exercise = continuousExercise(plan.levels, plan.key, progress);
          const correct = !!(mask & (1 << seen));
          if (!exercise.review) {
            seen++;
            if (!correct) wrong++;
          }
          progress = recordAdaptiveAnswer(progress, exercise, { correct, ms: 1000, format: "fixed" });
        }
        assert.equal(progress.index, Math.max(0, base - Number(wrong >= 3)));
      }
    }
  }
});

test("every combination of disabled, 10, 20 and 30 tasks completes exactly once", async () => {
  const { getSeriesProgress, initialSettings, makeSeriesPlan, operations } = await import("../arithmetic/settings.ts");
  // Four independent choices for each operation. Exclude the all-disabled form.
  for (let mask = 1; mask < 4 ** operations.length; mask++) {
    const config = structuredClone(initialSettings);
    config.seriesEnabled = true;
    const expected: Operation[] = [];
    const counts = { addition: 0, subtraction: 0, multiplication: 0, division: 0 };
    operations.forEach((op, index) => {
      const tasks = (Math.floor(mask / 4 ** index) % 4) * 10;
      config.enabled[op] = tasks > 0;
      if (!tasks) return;
      config.seriesLengths[op] = tasks as 10 | 20 | 30;
      for (let n = 0; n < tasks; n++) expected.push(op);
    });
    const plan = makeSeriesPlan(config);
    for (const op of expected) {
      const current = getSeriesProgress(plan, counts)!;
      assert.equal(current.stage.operation, op);
      assert.equal(current.completed, counts[op]);
      assert.equal(current.stage.length, config.seriesLengths[op]);
      counts[op]++;
    }
    assert.equal(getSeriesProgress(plan, counts), null);
    config.seriesEnabled = false;
    assert.deepEqual(makeSeriesPlan(config), []);
  }
});

test("adaptive tables balance available groups and retain mastery across sessions", async () => {
  const { memoryTask, recordFact, emptyMemory, mastery } = await import("./multiplication-memory.ts");
  const config = settings("multiplication");
  config.multiplication.tables = [2, 3];
  let memory = emptyMemory();
  for (let n = 2; n <= 7; n++) memory = recordFact(memory, n + "x2", n <= 4, false);
  const history = createGeneratorHistory(seeded(123));
  const totals = { fresh: 0, learning: 0, weak: 0 };
  for (let i = 0; i < 20; i++) {
    const task = memoryTask(config, history, memory)!;
    const entry = memory.entries[task.tableLeft + "x" + task.multiplication.tables[0]];
    totals[!entry ? "fresh" : entry.answers[0] ? "learning" : "weak"]++;
  }
  assert.deepEqual(totals, { fresh: 12, learning: 5, weak: 3 });
  for (let i = 0; i < 4; i++) memory = recordFact(memory, "2x2", true, false);
  const saved = JSON.parse(JSON.stringify(memory));
  assert.deepEqual(mastery(saved, [2, 3], "2x2").counts,
    { mastered: 1, learning: 2, weak: 3, new: 10 });
  config.multiplication.tables = [2, 3, 4, 5, 6, 7, 8, 9];
  let progress = emptyMemory();
  for (let i = 0; i < 21; i++) {
    const task = memoryTask(config, history, progress)!;
    progress = recordFact(progress, task.tableLeft + "x" + task.multiplication.tables[0], true, false);
  }
  assert.ok(Object.keys(progress.entries).length >= 14);
});

test("table progress counts partial streaks only in selected columns", async () => {
  const { emptyMemory, recordFact, mastery } = await import("./multiplication-memory.ts");
  let memory = emptyMemory();
  const percent = () => mastery(memory, [2], "2x2").percent;
  for (let round = 1; round <= 5; round++) {
    for (let n = 2; n <= 9; n++) memory = recordFact(memory, n + "x2", true, false);
    assert.equal(percent(), round * 20);
  }
  memory = recordFact(memory, "2x3", false, false);
  assert.equal(percent(), 100);
  memory = recordFact(memory, "2x2", false, false);
  assert.equal(percent(), 88);
  memory = recordFact(memory, "2x2", true, true);
  assert.equal(percent(), 88);
});

test("two multiplication modes vary order while retaining equal shares", async () => {
  const { memoryTask, emptyMemory } = await import("./multiplication-memory.ts");
  const config = settings("multiplication", "10-99");
  const methods = ["two-digit-by-11", "two-digit-ending-in-1"] as const;
  const tables = [2, 3, 4, 5, 6, 7, 8, 9];
  const variants: GeneratorSettings["multiplication"][] = [
    { methods: [], tables, multipliers: [0.2] },
    { methods: [methods[0]], tables, multipliers: [] },
    { methods: [methods[0]], tables: [], multipliers: [0.2] },
    { methods: [...methods], tables: [], multipliers: [] },
    { methods: [], tables: [], multipliers: [0.2, 5] },
  ];
  for (const modes of variants) {
    config.multiplication = modes;
    const history = createGeneratorHistory(seeded(128));
    const memory = emptyMemory();
    const sequence = Array.from({ length: 24 }, () => {
      const p = nextProblem(config, history, () => memoryTask(config, history, memory) ??
        { ...config, multiplication: { methods: [], tables: [], multipliers: modes.multipliers } });
      return p.poolKey!.startsWith("multiplication:table:") ? "table" : p.poolKey!;
    });
    assert.equal(new Set(sequence).size, 2);
    assert.equal(sequence.filter(x => x === sequence[0]).length, 12);
    assert.ok(sequence.some((x, i) => x === sequence[i - 1]));
    assert.ok(sequence.every((x, i) => i < 3 || sequence.slice(i - 3, i).some(y => y !== x)));
  }
});

test("binary task formats do not force alternating answers or blank positions", () => {
  for (const op of ["addition", "subtraction", "multiplication", "division"] as const) {
    const config = settings(op, "10-99");
    config.addition.mode = "mixed";
    config.subtraction = { mode: "mixed", operands: 2, taskKind: "difference", borrow: "any", borrowPlace: "any" };
    config.productTasks = { multiplication: "missing", division: "missing" };
    const history = createGeneratorHistory(seeded(27));
    const sequence = Array.from({ length: 16 }, () => {
      const p = nextProblem(config, history);
      return op === "addition" || op === "subtraction" ? p.missingAddendIndex !== undefined : p.missingAddendIndex === 0;
    });
    assert.equal(sequence.filter(Boolean).length, 8, op);
    assert.ok(sequence.some((x, i) => x === sequence[i - 1]), op);
  }
});

test("series limits are independent with all four operations enabled", async () => {
  const { initialSettings, makeSeriesPlan } = await import("../arithmetic/settings.ts");
  const config = structuredClone(initialSettings);
  config.enabled = { addition: true, subtraction: true, multiplication: true, division: true };
  config.seriesEnabled = true;
  config.seriesLengths.addition = 10;
  assert.deepEqual(makeSeriesPlan(config), [{ operation: "addition", length: 10 }]);
  config.seriesLengths.division = 20;
  config.seriesLengths.addition = null;
  assert.deepEqual(makeSeriesPlan(config), [{ operation: "division", length: 20 }]);
  config.enabled.division = false;
  assert.deepEqual(makeSeriesPlan(config), []);
});
