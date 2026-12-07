import type { AdditionSettings, Problem, RangeKey } from "./arithmetic-generator.ts";

function hashSeed(value: string) {
  let seed = 2166136261;
  for (const character of value) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  }
  return seed >>> 0 || 1;
}

function seededRandom(seed: number) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

const numberCache = new Map<number, number[]>();
function numbersWithDistinctDigits(length: number) {
  let values = numberCache.get(length);
  if (values) return values;
  values = [];
  const visit = (position: number, value: number, used: Set<number>) => {
    if (position === length) {
      values!.push(value);
      return;
    }
    for (let digit = position === 0 ? 1 : 0; digit <= 9; digit += 1) {
      if (used.has(digit)) continue;
      const nextUsed = new Set(used);
      nextUsed.add(digit);
      visit(position + 1, value * 10 + digit, nextUsed);
    }
  };
  visit(0, 0, new Set());
  numberCache.set(length, values);
  return values;
}

function hasCarry(terms: number[]) {
  for (let place = 1; place <= Math.max(...terms); place *= 10) {
    if (terms.reduce((sum, term) => sum + Math.floor(term / place) % 10, 0) >= 10) return true;
  }
  return false;
}

function quality(terms: number[]) {
  let score = 0;
  for (const term of terms) {
    const text = String(term);
    score += [...text].filter((digit) => digit === "0").length * 2;
    if (/^[1-9]0+$/.test(text)) score += 8;
  }
  for (let place = 1; place <= Math.max(...terms); place *= 10) {
    const active = terms.filter((term) => term >= place);
    const digits = active.map((term) => Math.floor(term / place) % 10);
    score += (digits.length - new Set(digits).size) * 5;
    if (digits.length > 1 && digits.every((digit) => digit === digits[0])) score += 20;
  }
  return score;
}

function createOperands(lengths: number[], carry: boolean, seed: number) {
  const random = seededRandom(seed);
  const candidates = lengths.map(numbersWithDistinctDigits);
  let best: number[] | undefined;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 8192; attempt += 1) {
    const terms = candidates.map((values) => values[Math.floor(random() * values.length)]);
    if (new Set(terms).size !== terms.length || hasCarry(terms) !== carry) continue;
    const score = quality(terms);
    if (score < bestScore) {
      best = terms;
      bestScore = score;
    }
    if (score === 0) break;
  }
  if (best) return best;

  // Keep the preview deterministic and truthful even for a constrained edge case.
  const fallback = lengths.map((length) => numbersWithDistinctDigits(length)[0]);
  if (hasCarry(fallback) === carry && new Set(fallback).size === fallback.length) return fallback;
  throw new Error(`Не удалось составить образец сложения: ${lengths.join(",")} разряда`);
}

function mixedLengths(allowed: number[], count: number) {
  const ordered = [3, 2, 4, 1].filter((length) => allowed.includes(length));
  const available = ordered.length >= 2 ? ordered : [3, 2, 4, 1];
  return Array.from({ length: count }, (_, index) => available[index % available.length]);
}

function stableHiddenIndex(lengths: number[], seed: number) {
  const eligible = lengths.flatMap((length, index) => length > 0 ? [index] : []);
  return eligible[seed % eligible.length];
}

/** Returns a repeatable, constraint-valid example for the selected addition settings. */
export function createStaticAdditionPreview(range: RangeKey, settings: AdditionSettings): Problem {
  const mixedMode = settings.mode === "mixed";
  const count = mixedMode ? 2 : settings.addends;
  const carry = !mixedMode && settings.carry === "yes";
  let lengths: number[];
  if (settings.digitLengthMode === "different") {
    const selected = [...new Set(settings.digitLengths)].filter((length) => length >= 1 && length <= 4);
    if (selected.length < 2) throw new Error("Выберите хотя бы две разрядности");
    lengths = mixedLengths(selected, count);
  } else {
    const rangeDigits = range === "off" ? 2
      : range === "1-9" ? 1
        : range === "10-99" ? 2
          : range === "100-999" ? 3 : 4;
    lengths = Array(count).fill(rangeDigits);
  }

  const key = [
    range,
    settings.mode,
    mixedMode ? "missing" : settings.taskKind,
    carry ? "carry" : "no-carry",
    count,
    lengths.join(","),
  ].join(":");
  const seed = hashSeed(key);
  const terms = createOperands(lengths, carry, seed);
  const total = terms.reduce((sum, term) => sum + term, 0);
  const missingAddendIndex = mixedMode || settings.taskKind === "missing"
    ? stableHiddenIndex(lengths, seed >>> 1)
    : undefined;

  return {
    left: terms[0],
    right: terms[1],
    operation: "addition",
    answer: missingAddendIndex === undefined ? total : terms[missingAddendIndex],
    terms,
    missingAddendIndex,
  };
}
