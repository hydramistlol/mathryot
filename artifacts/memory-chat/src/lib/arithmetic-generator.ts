/**
 * Live exercises only. Preview examples deliberately do not use this engine.
 * Finite domains are exhausted before recycling; large domains keep session history.
 */
export type Operation = "addition" | "subtraction" | "multiplication" | "division";
export type RangeKey = "1-9" | "10-99" | "100-999" | "1000-9999" | "off";
export type MultiplicationMethodId = "two-digit-by-11" | "two-digit-ending-in-1";
export type MultiplicationSettings = {
  methods: MultiplicationMethodId[];
  multipliers: number[];
  tables: number[];
};
export type AdditionCarryPlace = "any" | "units" | "tens" | "hundreds" | "thousands";
export type AdditionSettings = {
  mode: "mixed" | "custom" | "chain";
  carry: "any" | "no" | "yes";
  carryPlace: AdditionCarryPlace;
  taskKind: "sum" | "missing";
  addends: 2 | 3;
  digitLengthMode: "same" | "different";
  digitLengths: number[];
};
export type SubtractionSettings = {
  mode: "mixed" | "custom";
  taskKind: "difference" | "missing";
  operands: 2 | 3;
  borrow: "any" | "no" | "yes";
  borrowPlace: AdditionCarryPlace;
};

export type OperandOperation = Exclude<Operation, "addition">;
export type OperandLengths = { mode: "same" | "different"; lengths: number[] };

export type ProductOperation = "multiplication" | "division";
export type ProductTask = "result" | "mixed" | "missing-left" | "missing-right" | "missing";

export type GeneratorSettings = {
  adaptiveDigits?: number;
  tableLeft?: number;
  enabled: Record<Operation, boolean>;
  ranges: Record<Operation, RangeKey>;
  multiplication: MultiplicationSettings;
  addition: AdditionSettings;
  subtraction?: SubtractionSettings;
  productTasks?: Partial<Record<ProductOperation, ProductTask>>;
  operandLengths?: Partial<Record<OperandOperation, OperandLengths>>;
};
export type Problem = {
  left: number;
  right: number;
  operation: Operation;
  answer: number;
  terms?: number[];
  missingAddendIndex?: number;
  poolKey?: string;
  digitLength?: number;
  generatorKey?: string;
  fixedRight?: boolean;
};
type Random = () => number;
type Pool = {
  seen: Set<string>;
  remaining?: Problem[];
  answerCounts: Map<number, number>;
  totalCounts: Map<number, number>;
  bandCounts: number[];
  recentBands: number[];
  recentAnswers: number[];
  recentOperands: number[];
  digitCounts: Map<string, number>;
};
export type GeneratorHistory = {
  pendingOperations?: Operation[];
  random: Random;
  decks: Map<string, string[]>;
  lastChoices: Map<string, string>;
  pools: Map<string, Pool>;
  recentKeys: string[];
  seenKeys: Set<string>;
  operationAnswers: Map<Operation, number[]>;
  recentAdditionTotals: number[];
};
export type StoredGeneratorHistory = {
  pendingOperations?: Operation[];
  version: 1;
  pools: Array<{
    key: string;
    seen: string[];
    recentAnswers: number[];
    recentOperands: number[];
    recentBands: number[];
    bandCounts: number[];
    digitCounts: Array<[string, number]>;
    answerCounts: Array<[number, number]>;
    totalCounts?: Array<[number, number]>;
  }>;
  recentKeys: string[];
  seenKeys?: string[];
  operationAnswers?: Array<[Operation, number[]]>;
  recentAdditionTotals?: number[];
};
const operations: Operation[] = ["addition", "subtraction", "multiplication", "division"];
const MAX_SEEN = 20000;
const CANDIDATES = 128;
export const additionCarryPlaceOptions = [
  { value: "units", label: "Единицы", minimumDigits: 1 },
  { value: "tens", label: "Десятки", minimumDigits: 2 },
  { value: "hundreds", label: "Сотни", minimumDigits: 3 },
  { value: "thousands", label: "Тысячи", minimumDigits: 4 },
] as const;
const additionCarryPlaceValues = Object.fromEntries(
  additionCarryPlaceOptions.map(({ value, minimumDigits }) => [value, 10 ** (minimumDigits - 1)]),
) as Record<Exclude<AdditionCarryPlace, "any">, number>;

export function isAdditionCarryPlace(value: unknown): value is AdditionCarryPlace {
  return value === "any" || additionCarryPlaceOptions.some((option) => option.value === value);
}

export function getAdditionCarryPlaceValue(place: AdditionCarryPlace) {
  return place === "any" ? null : additionCarryPlaceValues[place];
}

/** Returns the same feasible length combinations used by live addition generation. */
export function getAdditionLengthCombinations(allowedLengths: number[], count: 2 | 3) {
  const allowed = [...new Set(allowedLengths)]
    .filter((length) => Number.isInteger(length) && length >= 1 && length <= 4)
    .sort((left, right) => left - right);
  if (allowed.length < 2) return [];
  if (count === 2) {
    return allowed.flatMap((first, index) =>
      allowed.slice(index + 1).map((second) => [first, second]),
    );
  }
  if (allowed.length === 2) {
    const [first, second] = allowed;
    return [[first, first, second], [first, second, second]];
  }
  return allowed.flatMap((first, index) =>
    allowed.slice(index + 1).flatMap((second, offset) =>
      allowed.slice(index + offset + 2).map((third) => [first, second, third]),
    ),
  );
}

/** Lists target columns supported by at least one selected addend-length combination. */
export function getAvailableAdditionCarryPlaces(range: RangeKey, settings: AdditionSettings): AdditionCarryPlace[] {
  const count = settings.mode === "mixed" ? 2 : settings.mode === "chain" ? 3 : settings.addends;
  const combinations = settings.digitLengthMode === "different"
    ? getAdditionLengthCombinations(settings.digitLengths, count)
    : (range === "off" ? [1, 2, 3, 4] : [
      range === "1-9" ? 1
        : range === "10-99" ? 2
          : range === "100-999" ? 3 : 4,
    ]).map((digits) => Array(count).fill(digits));

  return [
    "any",
    ...additionCarryPlaceOptions
      .filter((option) => combinations.some((lengths) =>
        lengths.filter((length) => length >= option.minimumDigits).length >= 2,
      ))
      .map((option) => option.value),
  ];
}

function totalsFromKeys(keys: string[]) {
  return keys.filter((key) => /^addition:\d+(,\d+){1,2}$/.test(key))
    .slice(-8).map((key) => key.slice("addition:".length).split(",").reduce((sum, value) => sum + Number(value), 0));
}

export function createGeneratorHistory(random: Random = Math.random): GeneratorHistory {
  return {
    random, decks: new Map(), lastChoices: new Map(), pools: new Map(),
    recentKeys: [], seenKeys: new Set(), operationAnswers: new Map(), recentAdditionTotals: [],
  };
}

/** Additive development hot updates keep React refs created by an older engine version. */
function upgradeHistory(history: GeneratorHistory) {
  history.seenKeys ??= new Set([
    ...history.recentKeys,
    ...[...history.pools.values()].flatMap((pool) => [...pool.seen]),
  ].slice(-MAX_SEEN));
  history.operationAnswers ??= new Map();
  history.recentAdditionTotals ??= totalsFromKeys(history.recentKeys);
}

function integer(history: GeneratorHistory, min: number, max: number) {
  if (max < min) throw new Error(`Empty integer range: ${min}…${max}`);
  return min + Math.floor(history.random() * (max - min + 1));
}

function shuffle<T>(history: GeneratorHistory, values: T[]) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = integer(history, 0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Shuffle bags balance modes without a fixed repeating order. */
export function choice(history: GeneratorHistory, key: string, values: string[], avoidConsecutive = true) {
  if (!values.length) throw new Error(`No choices for ${key}`);
  const deckKey = `${key}:${[...values].sort().join(",")}`;
  const last = history.lastChoices.get(key);
  const pair = avoidConsecutive && values.length === 2 && values[0] !== values[1];
  let deck = history.decks.get(deckKey);
  if (!deck?.length) {
    if (pair) {
      // A strict no-repeat rule forces ABAB. Balance four draws and
      // prevent a run of four where two batches meet (drawn with pop).
      const [a, b] = shuffle(history, values);
      deck = a === last || history.random() < 0.5 ? [a, b, b, a] : [b, b, a, a];
    } else {
      deck = shuffle(history, values);
    }
    history.decks.set(deckKey, deck);
  }
  if (avoidConsecutive && !pair && deck.length > 1 && deck.at(-1) === last) {
    const alternative = deck.findIndex((value) => value !== last);
    if (alternative >= 0) [deck[alternative], deck[deck.length - 1]] = [deck[deck.length - 1], deck[alternative]];
  }
  const selected = deck.pop()!;
  history.lastChoices.set(key, selected);
  return selected;
}

function getPool(history: GeneratorHistory, key: string): Pool {
  let pool = history.pools.get(key);
  if (!pool) {
    pool = {
      seen: new Set(), answerCounts: new Map(), totalCounts: new Map(), bandCounts: Array(8).fill(0),
      recentBands: [], recentAnswers: [], recentOperands: [], digitCounts: new Map(),
    };
    history.pools.set(key, pool);
  }
  if (!pool.totalCounts) {
    pool.totalCounts = new Map();
    if (key.startsWith("addition:") && key.endsWith(":missing")) {
      pool.bandCounts = Array(8).fill(0);
      pool.recentBands = [];
    }
  }
  return pool;
}

export function operands(problem: Problem) {
  return problem.terms ?? [problem.left, problem.right];
}

/** The visible right-hand side, not the unknown operand used for answer checking. */
export function displayedResult(problem: Problem) {
  if (problem.operation === "addition") return operands(problem).reduce((sum, term) => sum + term, 0);
  if (problem.operation === "subtraction" && problem.terms) return subtractionDifference(problem.terms);
  if (problem.missingAddendIndex !== undefined) {
    if (problem.operation === "multiplication") return Math.round(problem.left * problem.right * 100) / 100;
    if (problem.operation === "division") return problem.left / problem.right;
  }
  return problem.answer;
}

/** Swapping commutative operands or moving the blank is not a new exercise. */
export function exerciseKey(problem: Problem) {
  const values = operands(problem);
  if (problem.operation === "addition" || problem.operation === "multiplication") {
    return `${problem.operation}:${[...values].sort((a, b) => a - b).join(",")}`;
  }
  if (problem.operation === "subtraction") {
    const [left, ...right] = values;
    return `subtraction:${[left, ...right.sort((a, b) => a - b)].join(",")}`;
  }
  return `${problem.operation}:${values.join(",")}`;
}

export function additionHasCarry(terms: number[]) {
  return additionCarryPlaces(terms).length > 0;
}

/** Returns each column that carries out, including carry-in from the previous column. */
export function additionCarryPlaces(terms: number[]): Exclude<AdditionCarryPlace, "any">[] {
  let carryIn = 0;
  const result: Exclude<AdditionCarryPlace, "any">[] = [];
  for (let place = 1; place <= Math.max(...terms); place *= 10) {
    const columnTotal = terms.reduce(
      (total, term) => total + Math.floor(term / place) % 10,
      carryIn,
    );
    const carryOut = Math.floor(columnTotal / 10);
    if (carryOut > 0) {
      const carryPlace = additionCarryPlaceOptions.find((option) =>
        10 ** (option.minimumDigits - 1) === place,
      );
      if (carryPlace) result.push(carryPlace.value);
    }
    carryIn = carryOut;
  }
  return result;
}

export function additionHasCarryAtPlace(terms: number[], place: AdditionCarryPlace) {
  return place === "any" || additionCarryPlaces(terms).includes(place);
}

function buildProblem(operation: Operation, terms: number[], missingAddendIndex?: number): Problem {
  let answer: number;
  switch (operation) {
    case "addition": answer = missingAddendIndex === undefined
      ? terms.reduce((sum, value) => sum + value, 0) : terms[missingAddendIndex]; break;
    case "subtraction": answer = terms[0] - terms[1]; break;
    case "multiplication": answer = Math.round(terms[0] * terms[1] * 100) / 100; break;
    case "division": answer = terms[0] / terms[1]; break;
  }
  return {
    operation, left: terms[0], right: terms[1], answer,
    ...(operation === "addition" ? { terms, missingAddendIndex } : {}),
  };
}

function bounds(digits: number) {
  return { min: 10 ** (digits - 1), max: 10 ** digits - 1 };
}

/**
 * No repeated digit inside a freely chosen multi-digit operand.
 * Fixed multipliers and special techniques are exempt (e.g. ×11 and ×99).
 */
function variedNumber(history: GeneratorHistory, digits: number) {
  let value = 0;
  const used = new Set<number>();
  for (let position = 0; position < digits; position += 1) {
    const options = Array.from({ length: 10 }, (_, digit) => digit)
      .filter((digit) => !used.has(digit) && (position > 0 || digit > 0));
    const digit = options[integer(history, 0, options.length - 1)];
    used.add(digit);
    value = value * 10 + digit;
  }
  return value;
}

type Column = number[];
const columnCache = new Map<string, Column[]>();
function columns(lengths: number[], place: number): Column[] {
  const minima = lengths.map((length) => length > place ? (length === place + 1 ? 1 : 0) : -1);
  const key = minima.join(",");
  const cached = columnCache.get(key);
  if (cached) return cached;
  const result: Column[] = [];
  const visit = (index: number, tuple: number[], total: number) => {
    if (index === minima.length) {
      if (total > 0) result.push(tuple);
      return;
    }
    if (minima[index] === -1) {
      visit(index + 1, [...tuple, 0], total);
      return;
    }
    for (let digit = minima[index]; digit <= 9 - total; digit += 1) {
      visit(index + 1, [...tuple, digit], total + digit);
    }
  };
  visit(0, [], 0);
  columnCache.set(key, result);
  return result;
}

/** Uniform feasible column tuples, not greedy remainder allocation to the last term. */
function noCarryTerms(history: GeneratorHistory, lengths: number[], diversifyTotal = false) {
  const terms = lengths.map(() => 0);
  const used = lengths.map(() => new Set<number>());
  for (let place = Math.max(...lengths) - 1; place >= 0; place -= 1) {
    const options = columns(lengths, place);
    const fresh = options.filter((tuple) => tuple.every((digit, index) =>
      lengths[index] <= place || !used[index].has(digit),
    ));
    // Some mixed-length/small columns cannot have all-distinct digits; constraints win.
    const available = fresh.length ? fresh : options;
    const totals = diversifyTotal
      ? [...new Set(available.map((tuple) => tuple.reduce((sum, digit) => sum + digit, 0)))] : [];
    const target = diversifyTotal ? totals[integer(history, 0, totals.length - 1)] : undefined;
    const matching = target === undefined ? available
      : available.filter((tuple) => tuple.reduce((sum, digit) => sum + digit, 0) === target);
    const tuple = matching[integer(history, 0, matching.length - 1)];
    tuple.forEach((digit, index) => {
      if (lengths[index] <= place) return;
      terms[index] += digit * 10 ** place;
      used[index].add(digit);
    });
  }
  return terms;
}

/** Intrinsic quality only; never force digits to occur equally in impossible columns. */
export function operandQuality(problem: Problem) {
  const values = operands(problem);
  let penalty = 0;
  values.forEach((value, index) => {
    const fixedRight = problem.fixedRight && index === 1;
    if (fixedRight) return;
    const digits = String(Math.trunc(Math.abs(value)));
    if (digits.length > 1) {
      penalty += (digits.length - new Set(digits).size) * 6;
      penalty += Math.max(0, [...digits].filter((digit) => digit === "0").length - 1) * 8;
      if (/0$/.test(digits)) penalty += 3;
      if (/^[1-9]0+$/.test(digits)) penalty += 12;
      if (/^(\d)\1+$/.test(digits)) penalty += 10;
    }
  });
  penalty += (values.length - new Set(values).size) * 18;
  if (problem.operation === "addition") {
    for (let place = 1; place <= Math.max(...values); place *= 10) {
      const active = values.filter((value) => value >= place);
      const digits = active.map((value) => Math.floor(value / place) % 10);
      penalty += (digits.length - new Set(digits).size) * 3;
    }
  }
  return penalty;
}

type Plan = {
  operation: Operation;
  key: string;
  digits: number;
  carryPlace?: AdditionCarryPlace;
  answerMin: number;
  answerMax: number;
  fixedRight?: boolean;
  allowRepeatedDigits?: boolean;
  allowEqualOperands?: boolean;
  hiddenDigits?: number;
} & (
  | { finite: () => Problem[]; generate?: () => Problem | undefined }
  | { finite?: undefined; generate: () => Problem | undefined }
);

function eligible(problem: Problem, plan: Plan) {
  const terms = operands(problem);
  if (problem.operation === "multiplication" && !plan.fixedRight && terms.includes(1)) return false;
  if (problem.operation === "addition" && plan.carryPlace && plan.carryPlace !== "any"
    && !additionHasCarryAtPlace(terms, plan.carryPlace)) return false;
  if (problem.operation === "addition" && terms.length === 3 && plan.digits > 1) {
    for (let place = 10; place <= Math.max(...terms); place *= 10) {
      const active = terms.filter((term) => term >= place);
      if (active.length === 3 && new Set(active.map((term) => Math.floor(term / place) % 10)).size === 1) return false;
    }
    if (new Set(terms.map((term) => term % 10)).size === 1) return false;
  }
  return terms.every((term, index) => {
    if (index === 1 && plan.fixedRight) return true;
    if (plan.allowRepeatedDigits) return true;
    const digits = String(Math.trunc(Math.abs(term)));
    return new Set(digits).size === digits.length;
  }) && (plan.allowEqualOperands || !terms.some((term, index) =>
    term >= 10 && terms.slice(0, index).includes(term)));
}

function enumerateAddition(lengths: number[], carry: boolean, missing: boolean) {
  const unique = new Map<string, Problem>();
  if (!carry) {
    const visitColumns = (place: number, terms: number[]) => {
      if (place === Math.max(...lengths)) {
        const problem = buildProblem("addition", terms, missing ? 0 : undefined);
        unique.set(exerciseKey(problem), problem);
        return;
      }
      for (const tuple of columns(lengths, place)) {
        visitColumns(place + 1, terms.map((term, i) => term + tuple[i] * 10 ** place));
      }
    };
    visitColumns(0, lengths.map(() => 0));
    return [...unique.values()];
  }
  const visit = (terms: number[]) => {
    if (terms.length === lengths.length) {
      if (additionHasCarry(terms) !== carry) return;
      const problem = buildProblem("addition", terms, missing ? 0 : undefined);
      unique.set(exerciseKey(problem), problem);
      return;
    }
    const { min, max } = bounds(lengths[terms.length]);
    for (let value = min; value <= max; value += 1) visit([...terms, value]);
  };
  visit([]);
  return [...unique.values()];
}

function subtractionDifference([left, ...right]: number[]) {
  return right.reduce((difference, term) => difference - term, left);
}

/** Columns where subtracting the operands requires borrowing from the next place. */
export function subtractionBorrowPlaces([left, ...right]: number[]) {
  let borrowed = 0;
  return additionCarryPlaceOptions.filter(({ minimumDigits }) => {
    const place = 10 ** (minimumDigits - 1);
    const column = Math.floor(left / place) % 10 - borrowed
      - right.reduce((sum, term) => sum + Math.floor(term / place) % 10, 0);
    borrowed = Math.max(0, Math.ceil(-column / 10));
    return borrowed > 0;
  }).map(({ value }) => value);
}

function subtractionLengths(range: RangeKey, lengths: OperandLengths | undefined, count: 2 | 3) {
  if (lengths?.mode === "different") {
    return getAdditionLengthCombinations(lengths.lengths, count)
      .map((pair) => [...pair].sort((a, b) => b - a));
  }
  const available = range === "off" ? [1, 2, 3, 4] : [String(range.split("-")[1]).length];
  return available.map((length) => Array<number>(count).fill(length));
}

function canBorrowAt(lengths: number[], minimumDigits: number) {
  return lengths[0] > minimumDigits && lengths[1] >= minimumDigits;
}

export function getAvailableSubtractionBorrowPlaces(range: RangeKey, lengths: OperandLengths | undefined, count: 2 | 3): AdditionCarryPlace[] {
  const combinations = subtractionLengths(range, lengths, count);
  const supported = additionCarryPlaceOptions.filter(({ minimumDigits }) =>
    combinations.some((pair) => canBorrowAt(pair, minimumDigits)),
  );
  return supported.length ? ["any", ...supported.map(({ value }) => value)] : [];
}

function subtractionPlan(settings: SubtractionSettings, range: RangeKey, size: OperandLengths | undefined, history: GeneratorHistory, adaptiveDigits?: number): Plan {
  const count = settings.mode === "mixed" ? 2 : settings.operands;
  const combinations = subtractionLengths(range, size, count)
    .filter((lengths) => adaptiveDigits === undefined || Math.max(...lengths) === adaptiveDigits);
  const target = settings.borrowPlace === "any" ? undefined
    : additionCarryPlaceOptions.find(({ value }) => value === settings.borrowPlace);
  const borrowing = settings.mode === "mixed" ? "any" : settings.borrow;
  const matching = borrowing === "yes"
    ? combinations.filter((lengths) => canBorrowAt(lengths, target?.minimumDigits ?? 1))
    : combinations;
  const key = choice(history, "subtraction-lengths", (matching.length ? matching : combinations).map((lengths) => lengths.join(",")));
  const lengths = key.split(",").map(Number);
  const missing = settings.mode === "mixed"
    ? choice(history, "subtraction-kind", ["difference", "missing"]) === "missing"
    : settings.taskKind === "missing";
  const actualBorrowing = matching.length ? borrowing : "no";
  const make = (terms: number[], missingIndex?: number): Problem | undefined => {
    const difference = subtractionDifference(terms);
    if (difference <= 0) return undefined;
    const places = actualBorrowing !== "any" ? subtractionBorrowPlaces(terms) : [];
    if (actualBorrowing === "no" && places.length) return undefined;
    if (actualBorrowing === "yes" && (!places.length || (target && !places.includes(target.value)))) return undefined;
    return {
      operation: "subtraction", left: terms[0], right: terms[1], terms,
      answer: missingIndex === undefined ? difference : terms[missingIndex],
      missingAddendIndex: missingIndex,
    };
  };
  return {
    key: `subtraction:format:${key}:${actualBorrowing}:${target?.value ?? "any"}:${missing ? "missing" : "difference"}`,
    operation: "subtraction", digits: lengths[0], answerMin: 1, answerMax: bounds(lengths[0]).max,
    finite: lengths.reduce((sum, length) => sum + length, 0) <= 4 ? () => {
      const problems: Problem[] = [];
      const visit = (terms: number[]) => {
        if (terms.length === lengths.length) {
          if (lengths.length === 3 && lengths[1] === lengths[2] && terms[1] > terms[2]) return;
          const problem = make(terms, missing ? integer(history, 0, terms.length - 1) : undefined);
          if (problem) problems.push(problem);
          return;
        }
        const { min, max } = bounds(lengths[terms.length]);
        for (let term = min; term <= max; term += 1) visit([...terms, term]);
      };
      visit([]);
      return problems;
    } : undefined,
    generate: () => {
      if (actualBorrowing !== "no") {
        return make(lengths.map((length) => variedNumber(history, length)), missing ? integer(history, 0, count - 1) : undefined);
      }
      // Build no-borrow exercises column by column so even three long operands are practical.
      const terms = lengths.map(() => 0);
      for (let column = lengths[0] - 1; column >= 0; column -= 1) {
        const place = 10 ** column;
        const rightLengths = lengths.slice(1);
        const options = rightLengths.some((length) => length > column)
          ? columns(rightLengths, column)
          : [rightLengths.map(() => 0)];
        const tuple = options[integer(history, 0, options.length - 1)];
        const sum = tuple.reduce((total, digit) => total + digit, 0);
        const min = Math.max(sum, column === lengths[0] - 1 ? 1 : 0);
        terms[0] += integer(history, min, 9) * place;
        tuple.forEach((digit, index) => { terms[index + 1] += digit * place; });
      }
      return make(terms, missing ? integer(history, 0, count - 1) : undefined);
    },
  };
}

function makePlan(settings: GeneratorSettings, history: GeneratorHistory, operation: Operation): Plan {
  const range = settings.ranges[operation];
  if (operation === "subtraction" && settings.subtraction) {
    return subtractionPlan(settings.subtraction, range, settings.operandLengths?.subtraction, history, settings.adaptiveDigits);
  }
  const digits = range === "off"
    ? Number(choice(history, `digits:${operation}`, ["1", "2", "3", "4"]))
    : range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : 4;
  const { min, max } = bounds(digits);
  if (operation === "addition") {
    const addition = settings.addition;
    const count = addition.mode === "mixed" ? 2 : addition.mode === "chain" ? 3 : addition.addends;
    const carry = addition.mode === "mixed" || addition.carry === "any"
      ? choice(history, "addition-carry", ["no", "yes"], false) === "yes" : addition.carry === "yes";
    const targetCarryPlace = addition.mode !== "mixed"
      && addition.carry === "yes"
      && carry
      && addition.carryPlace !== "any"
      ? addition.carryPlace
      : "any";
    if (targetCarryPlace !== "any"
      && !getAvailableAdditionCarryPlaces(range, addition).includes(targetCarryPlace)) {
      throw new Error(`Разряд «${targetCarryPlace}» недоступен для выбранных слагаемых`);
    }
    const missing = addition.mode === "mixed"
      ? choice(history, "addition-kind", ["sum", "missing"]) === "missing"
      : addition.mode === "custom" && addition.taskKind === "missing";
    let lengths = Array<number>(count).fill(digits);
    if (addition.digitLengthMode === "different") {
      const allowed = [...new Set(addition.digitLengths)].filter((value) => value >= 1 && value <= 4);
      if (allowed.length < 2) throw new Error("Выберите хотя бы две разрядности");
      let combinations = getAdditionLengthCombinations(allowed, count)
        .filter((lengths) => settings.adaptiveDigits === undefined || Math.max(...lengths) === settings.adaptiveDigits);
      if (targetCarryPlace !== "any") {
        const minimumDigits = Math.log10(getAdditionCarryPlaceValue(targetCarryPlace)!)+ 1;
        combinations = combinations.filter((candidate) =>
          candidate.filter((length) => length >= minimumDigits).length >= 2,
        );
      }
      if (!combinations.length) throw new Error("Для выбранного переноса нужны другие разрядности");
      const selected = choice(history, "addition-lengths", combinations.map((value) => value.join(",")));
      lengths = shuffle(history, selected.split(",").map(Number));
    } else if (range === "off" && targetCarryPlace !== "any") {
      const minimumDigits = Math.log10(getAdditionCarryPlaceValue(targetCarryPlace)!)+ 1;
      const availableDigits = [1, 2, 3, 4].filter((value) => value >= minimumDigits).map(String);
      const selectedDigits = Number(choice(history, `addition-digits:${targetCarryPlace}`, availableDigits));
      lengths = Array<number>(count).fill(selectedDigits);
    }
    const sortedLengths = [...lengths].sort();
    const hiddenDigits = missing
      ? Number(choice(history, `addition-hidden-length:${sortedLengths}`, [...new Set(sortedLengths)].map(String)))
      : undefined;
    const carryKey = carry
      ? targetCarryPlace === "any" ? "carry" : `carry:${targetCarryPlace}`
      : "no-carry";
    const key = `addition:${sortedLengths}:${carryKey}:${missing ? "missing" : "sum"}`;
    const minimum = lengths.reduce((sum, length) => sum + bounds(length).min, 0);
    const maximum = carry
      ? lengths.reduce((sum, length) => sum + bounds(length).max, 0)
      : bounds(Math.max(...lengths)).max;
    const generate = () => {
      const terms = carry
        ? lengths.map((length) => variedNumber(history, length))
        : noCarryTerms(history, lengths, missing);
      if (additionHasCarry(terms) !== carry) return undefined;
      const hiddenIndices = lengths.flatMap((length, index) => length === hiddenDigits ? [index] : []);
      return buildProblem(operation, terms,
        missing ? hiddenIndices[integer(history, 0, hiddenIndices.length - 1)] : undefined);
    };
    return {
      operation, digits: Math.max(...lengths), key, generate,
      carryPlace: targetCarryPlace,
      finite: Math.max(...lengths) <= 2 && (!carry || lengths.reduce((sum, n) => sum + n, 0) <= 4)
        ? () => enumerateAddition(lengths, carry, missing) : undefined,
      answerMin: carry ? Math.max(10, minimum) : minimum,
      answerMax: maximum,
      hiddenDigits,
    };
  }
  const lengthSettings = settings.operandLengths?.[operation];
  const selectedLengths = lengthSettings?.mode === "different" ? lengthSettings.lengths : [];
  const combinations = getAdditionLengthCombinations(selectedLengths, 2)
    .filter((lengths) => settings.adaptiveDigits === undefined || Math.max(...lengths) === settings.adaptiveDigits);
  if (operation === "multiplication") {
    const modes = [
      ...settings.multiplication.methods.map((method) => `method:${method}`),
      ...settings.multiplication.multipliers.map((value) => `fixed:${value}`),
      ...settings.multiplication.tables.map((value) => `table:${value}`),
    ];
    if (modes.length) {
      const mode = choice(history, "multiplication-mode", modes);
      let pairs: number[][];
      let modeKey = mode;
      let operandDigits = digits;
      if (mode === "method:two-digit-by-11") {
        pairs = Array.from({ length: 90 }, (_, i) => [i + 10, 11]);
      } else if (mode === "method:two-digit-ending-in-1") {
        pairs = Array.from({ length: 9 }, (_, i) => i * 10 + 11)
          .flatMap((left, i, all) => all.slice(i).map((right) => [left, right]));
      } else if (mode.startsWith("table:")) {
        pairs = Array.from({ length: 8 }, (_, i) => [i + 2, Number(mode.split(":")[1])]);
      } else {
        const right = Number(mode.split(":")[1]);
        const fixedLengths = [...new Set(selectedLengths)].filter((length) =>
          settings.adaptiveDigits === undefined || length === settings.adaptiveDigits,
        );
        if (fixedLengths.length && (settings.adaptiveDigits !== undefined || combinations.length)) {
          operandDigits = Number(choice(history, "fixed-multiplier-lengths", fixedLengths.map(String)));
        }
        const leftBounds = bounds(operandDigits);
        pairs = Array.from({ length: leftBounds.max - leftBounds.min + 1 }, (_, i) => [leftBounds.min + i, right]);
        modeKey = `${mode}:${operandDigits}`;
      }
      const finite = () => pairs.map((pair) => buildProblem(operation, pair));
      return {
        operation, digits: settings.adaptiveDigits ?? operandDigits, key: `multiplication:${modeKey}`, finite,
        generate: () => buildProblem(operation, pairs[integer(history, 0, pairs.length - 1)]),
        answerMin: Math.min(...pairs.map(([left, right]) => left * right)),
        answerMax: Math.max(...pairs.map(([left, right]) => left * right)),
        fixedRight: !mode.endsWith("two-digit-ending-in-1"),
        allowRepeatedDigits: mode.endsWith("two-digit-ending-in-1"),
        allowEqualOperands: mode.startsWith("table:"),
      };
    }
  }
  if (combinations.length) {
    const [shortLength, longLength] = choice(history, `${operation}-operand-lengths`, combinations.map((pair) => pair.join(",")))
      .split(",").map(Number);
    const short = bounds(shortLength);
    const long = bounds(longLength);
    const base = { operation, digits: longLength, key: `${operation}:mixed:${shortLength},${longLength}` };
    if (operation === "division") {
      const minDivisor = Math.max(2, short.min);
      return {
        ...base,
        answerMin: Math.max(2, Math.ceil(long.min / short.max)),
        answerMax: Math.floor(long.max / minDivisor),
        finite: () => {
          const problems: Problem[] = [];
          for (let divisor = minDivisor; divisor <= short.max; divisor += 1) {
            for (let quotient = Math.max(2, Math.ceil(long.min / divisor)); quotient <= Math.floor(long.max / divisor); quotient += 1) {
              problems.push(buildProblem(operation, [divisor * quotient, divisor]));
            }
          }
          return problems;
        },
      };
    }

    const multiply = operation === "multiplication";
    return {
      ...base,
      answerMin: multiply ? long.min * Math.max(2, short.min) : long.min - short.max,
      answerMax: multiply ? long.max * short.max : long.max - short.min,
      finite: shortLength + longLength <= 4 ? () => {
        const problems: Problem[] = [];
        for (let left = long.min; left <= long.max; left += 1) {
          for (let right = short.min; right <= short.max; right += 1) {
            problems.push(buildProblem(operation, [left, right]));
          }
        }
        return problems;
      } : undefined,
      generate: () => buildProblem(operation, [variedNumber(history, longLength), variedNumber(history, shortLength)]),
    };
  }
  const key = `${operation}:${digits}`;
  if (operation === "division") {
    const quotientMax = Math.floor(max / min);
    return {
      operation, digits, key,
      answerMin: 2,
      answerMax: quotientMax,
      finite: () => {
        const problems: Problem[] = [];
        for (let quotient = 2; quotient <= quotientMax; quotient += 1) {
          for (let divisor = Math.max(2, min); divisor <= Math.floor(max / quotient); divisor += 1) {
            problems.push(buildProblem(operation, [divisor * quotient, divisor]));
          }
        }
        return problems;
      },
    };
  }
  const generate = () => {
    let left = variedNumber(history, digits);
    let right = variedNumber(history, digits);
    if (operation === "subtraction" && left < right) [left, right] = [right, left];
    return buildProblem(operation, [left, right]);
  };
  const finite = digits <= 2 ? () => {
    const result: Problem[] = [];
    for (let left = min; left <= max; left += 1) {
      for (let right = min; right <= max; right += 1) {
        if (operation === "subtraction" && left <= right) continue;
        if (operation === "multiplication" && left > right) continue;
        result.push(buildProblem(operation, [left, right]));
      }
    }
    return result;
  } : undefined;
  return {
    operation, digits, key, finite, generate,
    answerMin: operation === "multiplication" ? min * min : 1,
    answerMax: operation === "multiplication" ? max * max : max - min,
  };
}

function answerBand(answer: number, plan: Plan) {
  return Math.max(0, Math.min(7, Math.floor(8 * (answer - plan.answerMin) / (plan.answerMax - plan.answerMin + 1))));
}

function pick(history: GeneratorHistory, plan: Plan, pool: Pool, candidates: Problem[]) {
  if (!candidates.length) throw new Error(`Нет допустимых примеров: ${plan.key}`);
  const notSeen = candidates.filter((problem) => !history.seenKeys.has(exerciseKey(problem)));
  if (notSeen.length) candidates = notSeen;
  const recentKeys = new Set(history.recentKeys);
  const notRecentlyShown = candidates.filter((problem) => !recentKeys.has(exerciseKey(problem)));
  let available = notRecentlyShown.length ? notRecentlyShown : candidates;
  const operationAnswers = history.operationAnswers.get(plan.operation) ?? [];
  const lastAnswer = operationAnswers.at(-1);
  const recentResults = plan.operation === "addition" ? history.recentAdditionTotals : operationAnswers;
  const differentResult = available.filter((problem) => displayedResult(problem) !== recentResults.at(-1));
  const differentBoth = differentResult.filter((problem) => problem.answer !== lastAnswer);
  if (differentBoth.length) available = differentBoth;
  else if (differentResult.length) available = differentResult;
  else {
    const differentAnswer = available.filter((problem) => problem.answer !== lastAnswer);
    if (differentAnswer.length) available = differentAnswer;
  }
  if (pool.remaining) {
    const frequencies = new Map<number, number>();
    for (const problem of candidates) {
      const result = displayedResult(problem);
      frequencies.set(result, (frequencies.get(result) ?? 0) + 1);
    }
    const urgent = available.filter((problem) =>
      (frequencies.get(displayedResult(problem)) ?? 0) >= Math.ceil(candidates.length / 2),
    );
    if (urgent.length) available = urgent;
  }
  // Quality floor precedes balancing. A rare answer never justifies a trivial exercise.
  const qualities = available.map(operandQuality);
  const bestQuality = Math.min(...qualities);
  available = available.filter((_, index) => qualities[index] <= bestQuality + 4);
  const lastResults = recentResults.slice(-5);
  const freshResults = available.filter((problem) => !lastResults.includes(displayedResult(problem)));
  if (freshResults.length) available = freshResults;
  if (plan.operation === "addition" && available[0]?.missingAddendIndex !== undefined) {
    // Some totals have far more operand combinations. Balance visible unit digits
    // before operand freshness/band selection, or ...9 can dominate despite varied blanks.
    const usages = available.map((problem) =>
      pool.digitCounts.get(`total:0:${displayedResult(problem) % 10}`) ?? 0);
    const minimumUsage = Math.min(...usages);
    available = available.filter((_, index) => usages[index] <= minimumUsage + 1);
  }
  const operationPrefix = `${plan.operation}:`;
  const recentOperands = new Set(history.recentKeys.slice(-12)
    .filter((key) => key.startsWith(operationPrefix))
    .slice(-5)
    .flatMap((key) => key.slice(operationPrefix.length).split(",").map(Number)));
  const freshOperands = available.filter((problem) => operands(problem).every((value, index) =>
    (plan.fixedRight && index === 1) || !recentOperands.has(value),
  ));
  if (freshOperands.length) available = freshOperands;
  const lastAnswers = operationAnswers.slice(-5);
  const freshAnswers = available.filter((problem) => !lastAnswers.includes(problem.answer));
  if (freshAnswers.length) available = freshAnswers;
  const bands = [...new Set(available.map((problem) => answerBand(displayedResult(problem), plan)))];
  const previousBand = pool.recentBands.at(-1);
  const preferred = bands.filter((band) =>
    !pool.recentBands.slice(-2).includes(band)
    && (previousBand === undefined || Math.abs(previousBand - band) >= 2)
    && !(previousBand !== undefined && ((previousBand <= 1 && band >= 6) || (previousBand >= 6 && band <= 1))),
  );
  const usable = preferred.length ? preferred : bands.filter((band) => band !== previousBand);
  if (usable.length) {
    const leastCount = Math.min(...usable.map((band) => pool.bandCounts[band]));
    const leastUsed = usable.filter((band) => pool.bandCounts[band] === leastCount);
    const selectedBand = leastUsed[integer(history, 0, leastUsed.length - 1)];
    available = available.filter((problem) => answerBand(displayedResult(problem), plan) === selectedBand);
  }
  // Prefer operands whose leading digits differ from recent exercises of the same operation.
  const recentPrefixes = new Set([...recentOperands].filter((term) => term >= 100 && Number.isInteger(term))
    .map((term) => String(term).slice(0, -1)));
  const score = (problem: Problem) => {
    let value = (pool.answerCounts.get(problem.answer) ?? 0) * 4;
    if (problem.operation === "addition") {
      const total = displayedResult(problem);
      value += (pool.totalCounts.get(total) ?? 0) * 6;
      [...String(total)].reverse().forEach((digit, place) => {
        value += (pool.digitCounts.get(`total:${place}:${digit}`) ?? 0) * 2;
      });
    }
    operands(problem).forEach((term, index) => {
      if (plan.fixedRight && index === 1) return;
      if (recentOperands.has(term)) value += 8;
      if (term >= 100 && recentPrefixes.has(String(term).slice(0, -1))) value += 12;
      [...String(Math.abs(term))].reverse().forEach((digit, place) => {
        value += (pool.digitCounts.get(`${place}:${digit}`) ?? 0) * 0.4;
      });
    });
    return value;
  };
  // Weighted randomness among the best few avoids deterministic low/high walks.
  const ranked = available.map((problem) => ({ problem, score: score(problem) }));
  ranked.sort((a, b) => a.score - b.score);
  const shortlist = ranked.slice(0, Math.min(8, ranked.length))
    .filter(({ score }) => score <= ranked[0].score + 7);
  return shortlist[integer(history, 0, shortlist.length - 1)].problem;
}

export function rememberGeneratedProblem(problem: Problem, history: GeneratorHistory, band?: number) {
  upgradeHistory(history);
  const key = exerciseKey(problem);
  history.seenKeys.add(key);
  if (history.seenKeys.size > MAX_SEEN) history.seenKeys.delete(history.seenKeys.values().next().value!);
  history.recentKeys.push(key);
  if (history.recentKeys.length > 512) history.recentKeys.shift();
  const answers = history.operationAnswers.get(problem.operation) ?? [];
  answers.push(problem.answer);
  history.operationAnswers.set(problem.operation, answers.slice(-8));
  if (problem.operation === "addition") {
    history.recentAdditionTotals.push(displayedResult(problem));
    history.recentAdditionTotals = history.recentAdditionTotals.slice(-8);
  }
  if (!problem.poolKey) return;
  const pool = getPool(history, problem.poolKey);
  pool.seen.add(key);
  // Large domains use bounded session memory; finite domains retain their complete cycle.
  if (pool.seen.size > MAX_SEEN) pool.seen.delete(pool.seen.values().next().value!);
  pool.answerCounts.set(problem.answer, (pool.answerCounts.get(problem.answer) ?? 0) + 1);
  if (pool.answerCounts.size > MAX_SEEN) pool.answerCounts.delete(pool.answerCounts.keys().next().value!);
  if (problem.operation === "addition") {
    const total = displayedResult(problem);
    pool.totalCounts.set(total, (pool.totalCounts.get(total) ?? 0) + 1);
    if (pool.totalCounts.size > MAX_SEEN) pool.totalCounts.delete(pool.totalCounts.keys().next().value!);
    [...String(total)].reverse().forEach((digit, place) => {
      const key = `total:${place}:${digit}`;
      pool.digitCounts.set(key, (pool.digitCounts.get(key) ?? 0) + 1);
    });
  }
  pool.recentAnswers.push(problem.answer);
  if (pool.recentAnswers.length > 8) pool.recentAnswers.shift();
  const values = operands(problem);
  pool.recentOperands.push(...values);
  pool.recentOperands = pool.recentOperands.slice(-12);
  for (const value of values) {
    [...String(Math.abs(value))].reverse().forEach((digit, place) => {
      const digitKey = `${place}:${digit}`;
      pool.digitCounts.set(digitKey, (pool.digitCounts.get(digitKey) ?? 0) + 1);
    });
  }
  if (band !== undefined) {
    pool.bandCounts[band] += 1;
    pool.recentBands.push(band);
    pool.recentBands = pool.recentBands.slice(-2);
  }
}

// Two copies per operation allow repeats while keeping totals within two.
// Plan at most eight positions, including the boundary with the previous batch.
export function mixedOperation(history: GeneratorHistory, enabled: Operation[]): Operation {
  if (!enabled.length) throw new Error("No enabled operations");
  if (enabled.length === 1) return enabled[0];
  const pending = history.pendingOperations?.shift();
  if (pending && enabled.includes(pending)) return pending;

  const n = enabled.length;
  const recent = history.recentKeys.slice(-6 * n).map(key => key.split(":")[0]);
  const run = n === 2 ? 3 : 2;
  const batch: Operation[] = [];
  const remaining = new Map(enabled.map(op => [op, 2]));
  function fill(): boolean {
    if (batch.length === 2 * n) return true;
    const past = [...recent, ...batch];
    const due = enabled.find(op => past.length >= 2 * n && !past.slice(-2 * n).includes(op));
    const candidates = enabled.filter(op => remaining.get(op)! > 0 && (!due || due === op)
      && !(past.length >= run && past.slice(-run).every(item => item === op)));
    const alternating = n === 2 && past.length >= 5 &&
      past.slice(-4).every((item, i) => item !== past[past.length - 5 + i]);
    const ranked = candidates.map(op => {
      const age = past.length - past.lastIndexOf(op);
      const frequency = past.slice(-6 * n).filter(item => item === op).length;
      const weight = (1 + Math.min(age, 2 * n) / n) / (1 + frequency);
      return { op, score: (alternating && op === past.at(-1) ? 2 : 0) + history.random() * weight };
    }).sort((a, b) => b.score - a.score);
    for (const { op } of ranked) {
      batch.push(op);
      remaining.set(op, remaining.get(op)! - 1);
      if (fill()) return true;
      remaining.set(op, remaining.get(op)! + 1);
      batch.pop();
    }
    return false;
  }
  // Old sessions or newly enabled operations can already exceed a gap.
  if (!fill()) {
    recent.length = 0;
    fill();
  }
  history.pendingOperations = batch.slice(1);
  return batch[0];
}

export function nextProblem(
  settings: GeneratorSettings, history: GeneratorHistory,
  adapt?: (operation: Operation) => GeneratorSettings | undefined,
): Problem {
  upgradeHistory(history);
  const enabled = operations.filter((operation) => settings.enabled[operation]);
  const operation = mixedOperation(history, enabled);
  settings = adapt?.(operation) ?? settings;
  const plan = makePlan(settings, history, operation);
  const pool = getPool(history, plan.key);
  const prepare = (problems: Problem[]) => problems
    .filter((problem) => eligible(problem, plan))
    .map((problem) => ({ ...problem, fixedRight: plan.fixedRight }));
  let candidates: Problem[];
  if (plan.finite) {
    if (!pool.remaining?.length) {
      pool.remaining = prepare(plan.finite()).filter((problem) => !pool.seen.has(exerciseKey(problem)));
      if (!pool.remaining.length) {
        pool.seen.clear();
        pool.remaining = prepare(plan.finite());
      }
      pool.remaining = shuffle(history, pool.remaining);
    }
    // Division pools can be large. Their initial shuffle keeps each window representative.
    candidates = (plan.operation === "division" || plan.key.includes(":mixed:")) && pool.remaining.length > CANDIDATES * 2
      ? pool.remaining.slice(0, CANDIDATES * 2)
      : pool.remaining;
  } else {
    const unique = new Map<string, Problem>();
    // Bounded work, no recursion or unbounded rejection loops.
    for (let attempt = 0; attempt < CANDIDATES * (plan.key.startsWith("subtraction:format:") ? 16 : 5) && unique.size < CANDIDATES; attempt += 1) {
      const problem = plan.generate();
      if (!problem || problem.answer <= 0 || !eligible(problem, plan)) continue;
      problem.fixedRight = plan.fixedRight;
      const key = exerciseKey(problem);
      if (pool.seen.has(key) || history.seenKeys.has(key)) continue;
      unique.set(key, problem);
    }
    candidates = [...unique.values()];
  }
  if (plan.finite && plan.operation === "addition" && candidates[0]?.missingAddendIndex !== undefined) {
    candidates = candidates.map((problem) => {
      const indices = problem.terms!.flatMap((term, index) =>
        String(term).length === plan.hiddenDigits ? [index] : []);
      return buildProblem("addition", problem.terms!, indices[integer(history, 0, indices.length - 1)]);
    });
  }
  const selected = settings.tableLeft && plan.key.startsWith("multiplication:table:")
    ? { ...buildProblem("multiplication", [settings.tableLeft, settings.multiplication.tables[0]]), fixedRight: true }
    : pick(history, plan, pool, candidates);
  if (pool.remaining) {
    const selectedKey = exerciseKey(selected);
    const index = pool.remaining.findIndex((problem) => exerciseKey(problem) === selectedKey);
    if (index >= 0) pool.remaining.splice(index, 1);
  }
  let result: Problem = { ...selected, poolKey: plan.key, digitLength: plan.digits };
  if (result.operation === "addition" && result.terms) {
    const order = shuffle(history, result.terms.map((_, index) => index));
    const terms = order.map((index) => result.terms![index]);
    result = buildProblem("addition", terms,
      result.missingAddendIndex === undefined ? undefined : order.indexOf(result.missingAddendIndex));
    result.poolKey = plan.key;
    result.digitLength = plan.digits;
  }
  if (result.operation === "multiplication" || result.operation === "division") {
    const task = settings.productTasks?.[result.operation] ?? "result";
    const format = task === "mixed"
      ? choice(history, `${result.operation}-task`, ["result", "missing-left", "missing-right"])
      : task === "missing" ? choice(history, `${result.operation}-missing-side`, ["missing-left", "missing-right"]) : task;
    if (format !== "result") {
      const index = format === "missing-left" ? 0 : 1;
      result = { ...result, missingAddendIndex: index, answer: index === 0 ? result.left : result.right };
    }
  }
  rememberGeneratedProblem(result, history, answerBand(displayedResult(result), plan));
  return result;
}

export function snapshotGenerator(history: GeneratorHistory): StoredGeneratorHistory {
  upgradeHistory(history);
  return {
    version: 1,
    pendingOperations: history.pendingOperations?.slice(),
    recentKeys: history.recentKeys.slice(),
    seenKeys: [...history.seenKeys],
    recentAdditionTotals: [...history.recentAdditionTotals],
    operationAnswers: [...history.operationAnswers].map(([operation, values]) => [operation, [...values]]),
    pools: [...history.pools].map(([key, pool]) => ({
      key, seen: [...pool.seen], recentAnswers: [...pool.recentAnswers],
      recentOperands: [...pool.recentOperands], recentBands: [...pool.recentBands],
      bandCounts: [...pool.bandCounts], digitCounts: [...pool.digitCounts],
      answerCounts: [...pool.answerCounts],
      totalCounts: [...(pool.totalCounts ?? [])],
    })),
  };
}

export function restoreGenerator(snapshot: unknown): GeneratorHistory {
  const history = createGeneratorHistory();
  if (!snapshot || typeof snapshot !== "object") return history;
  const candidate = snapshot as Partial<StoredGeneratorHistory>;
  if (candidate.version !== 1 || !Array.isArray(candidate.pools)) return history;
  // Saved browser storage is untrusted and must not prevent starting practice.
  try {
    for (const saved of candidate.pools.slice(0, 100)) {
      if (typeof saved.key !== "string" || !Array.isArray(saved.seen)) continue;
      const pool = getPool(history, saved.key);
      pool.seen = new Set(saved.seen.filter((key) => typeof key === "string").slice(-MAX_SEEN));
      const numbers = (values: unknown, max: number) => Array.isArray(values)
        ? values.filter((value): value is number => typeof value === "number" && Number.isFinite(value)).slice(-max)
        : [];
      pool.recentAnswers = numbers(saved.recentAnswers, 8);
      pool.recentOperands = numbers(saved.recentOperands, 12);
      pool.recentBands = numbers(saved.recentBands, 2).filter((value) => value >= 0 && value <= 7);
      if (Array.isArray(saved.bandCounts) && saved.bandCounts.length === 8
        && saved.bandCounts.every((n) => Number.isFinite(n) && n >= 0)) pool.bandCounts = saved.bandCounts;
      pool.digitCounts = new Map(saved.digitCounts.filter(([key, value]) =>
        typeof key === "string" && Number.isFinite(value)));
      pool.answerCounts = new Map(saved.answerCounts.filter(([key, value]) =>
        Number.isFinite(key) && Number.isFinite(value)));
      if (Array.isArray(saved.totalCounts)) {
        pool.totalCounts = new Map(saved.totalCounts.filter(([key, value]) =>
          Number.isFinite(key) && Number.isFinite(value)));
      } else if (saved.key.startsWith("addition:") && saved.key.endsWith(":missing")) {
        pool.bandCounts = Array(8).fill(0);
        pool.recentBands = [];
      }
    }
    if (Array.isArray(candidate.pendingOperations) && candidate.pendingOperations.length <= 7 &&
        candidate.pendingOperations.every(op => operations.includes(op))) {
      history.pendingOperations = candidate.pendingOperations.slice();
    }
    history.recentKeys = Array.isArray(candidate.recentKeys)
      ? candidate.recentKeys.filter((key) => typeof key === "string").slice(-512) : [];
    history.seenKeys = new Set(Array.isArray(candidate.seenKeys)
      ? candidate.seenKeys.filter((key) => typeof key === "string").slice(-MAX_SEEN)
      : [...history.pools.values()].flatMap((pool) => [...pool.seen]).slice(-MAX_SEEN));
    history.recentAdditionTotals = Array.isArray(candidate.recentAdditionTotals)
      ? candidate.recentAdditionTotals.filter(Number.isFinite).slice(-8) : totalsFromKeys(history.recentKeys);
    if (Array.isArray(candidate.operationAnswers)) {
      for (const [operation, values] of candidate.operationAnswers) {
        if (operations.includes(operation) && Array.isArray(values)) {
          history.operationAnswers.set(operation, values.filter(Number.isFinite).slice(-8));
        }
      }
    }
  } catch {
    return createGeneratorHistory();
  }
  return history;
}
