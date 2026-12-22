import type { AdditionSettings, Problem, RangeKey } from "./arithmetic-generator.ts";
import {
  getAdditionCarryPlaceValue,
  getAdditionLengthCombinations,
  getAvailableAdditionCarryPlaces,
} from "./arithmetic-generator.ts";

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
  let carryIn = 0;
  for (let place = 1; place <= Math.max(...terms); place *= 10) {
    const columnTotal = terms.reduce(
      (sum, term) => sum + Math.floor(term / place) % 10,
      carryIn,
    );
    carryIn = Math.floor(columnTotal / 10);
    if (carryIn > 0) return true;
  }
  return false;
}

function hasCarryAtPlace(terms: number[], targetPlace: AdditionSettings["carryPlace"]) {
  if (targetPlace === "any") return hasCarry(terms);
  let carryIn = 0;
  for (let place = 1; place <= Math.max(...terms); place *= 10) {
    const columnTotal = terms.reduce(
      (sum, term) => sum + Math.floor(term / place) % 10,
      carryIn,
    );
    carryIn = Math.floor(columnTotal / 10);
    if (place === getAdditionCarryPlaceValue(targetPlace)) return carryIn > 0;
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

/** Finds a valid preview constructively when random sampling misses a sparse set of sums. */
function constructOperands(
  lengths: number[],
  carry: boolean,
  seed: number,
  carryPlace: AdditionSettings["carryPlace"],
) {
  const random = seededRandom(seed ^ 0x9e3779b9);
  const terms = Array(lengths.length).fill(0);
  const usedDigits = lengths.map(() => new Set<number>());
  const targetPlace = carryPlace === "any" ? null : getAdditionCarryPlaceValue(carryPlace);
  const maxLength = Math.max(...lengths);
  let visitedNodes = 0;

  const visitColumn = (
    column: number,
    carryIn: number,
    hasCarry: boolean,
    targetReached: boolean,
  ): number[] | undefined => {
    if (column === maxLength) {
      if (
        hasCarry !== carry ||
        (targetPlace !== null && !targetReached) ||
        new Set(terms).size !== terms.length
      ) return undefined;
      return [...terms];
    }

    const active = lengths.flatMap((length, index) => length > column ? [index] : []);
    const digits = Array(active.length).fill(0);

    const assignDigit = (activeIndex: number, columnSum: number): number[] | undefined => {
      visitedNodes += 1;
      if (visitedNodes > 100_000) return undefined;

      if (activeIndex === active.length) {
        const columnTotal = columnSum + carryIn;
        const carryOut = Math.floor(columnTotal / 10);
        const targetCarry = targetPlace === 10 ** column;
        if (!carry && carryOut > 0) return undefined;
        if (targetCarry && carryOut === 0) return undefined;

        for (let index = 0; index < active.length; index += 1) {
          terms[active[index]] += digits[index] * 10 ** column;
        }
        const result = visitColumn(
          column + 1,
          carryOut,
          hasCarry || carryOut > 0,
          targetReached || (targetCarry && carryOut > 0),
        );
        if (result) return result;
        for (let index = 0; index < active.length; index += 1) {
          terms[active[index]] -= digits[index] * 10 ** column;
        }
        return undefined;
      }

      const termIndex = active[activeIndex];
      const isLeadingDigit = column === lengths[termIndex] - 1;
      const choices = Array.from({ length: 10 }, (_, digit) => digit)
        .filter((digit) => (!isLeadingDigit || digit > 0) && !usedDigits[termIndex].has(digit));
      for (let index = choices.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [choices[index], choices[swapIndex]] = [choices[swapIndex], choices[index]];
      }

      for (const digit of choices) {
        usedDigits[termIndex].add(digit);
        digits[activeIndex] = digit;
        const result = assignDigit(activeIndex + 1, columnSum + digit);
        usedDigits[termIndex].delete(digit);
        if (result) return result;
        if (visitedNodes > 100_000) return undefined;
      }
      return undefined;
    };

    return assignDigit(0, 0);
  };

  return visitColumn(0, 0, false, false);
}

function createOperands(
  lengths: number[],
  carry: boolean,
  seed: number,
  carryPlace: AdditionSettings["carryPlace"],
) {
  const random = seededRandom(seed);
  const candidates = lengths.map(numbersWithDistinctDigits);
  let best: number[] | undefined;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 8192; attempt += 1) {
    const terms = candidates.map((values) => values[Math.floor(random() * values.length)]);
    if (new Set(terms).size !== terms.length || hasCarry(terms) !== carry) continue;
    if (carry && carryPlace !== "any" && !hasCarryAtPlace(terms, carryPlace)) continue;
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
  if (hasCarry(fallback) === carry
    && new Set(fallback).size === fallback.length
    && (!carry || carryPlace === "any" || hasCarryAtPlace(fallback, carryPlace))) return fallback;
  const constructed = constructOperands(lengths, carry, seed, carryPlace);
  if (constructed) return constructed;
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
export function createStaticAdditionPreview(range: RangeKey, settings: AdditionSettings, adaptiveDigits?: number): Problem {
  const mixedMode = settings.mode === "mixed";
  const chainMode = settings.mode === "chain";
  const count = mixedMode ? 2 : chainMode ? 3 : settings.addends;
  const carry = !mixedMode && settings.carry === "yes";
  const carryPlace = carry ? settings.carryPlace : "any";
  if (carryPlace !== "any" && !getAvailableAdditionCarryPlaces(range, settings).includes(carryPlace)) {
    throw new Error(`Разряд «${carryPlace}» недоступен для выбранных слагаемых`);
  }
  const seed = hashSeed([
    range,
    settings.mode,
    mixedMode ? "missing" : chainMode ? "chain" : settings.taskKind,
    carry ? carryPlace : "no-carry",
    count,
    settings.digitLengthMode,
    [...settings.digitLengths].sort((left, right) => left - right).join(","),
  ].join(":"));
  let lengths: number[];
  if (settings.digitLengthMode === "different") {
    const selected = [...new Set(settings.digitLengths)].filter((length) => length >= 1 && length <= 4);
    if (selected.length < 2) throw new Error("Выберите хотя бы две разрядности");
    if (mixedMode && adaptiveDigits === undefined) {
      lengths = mixedLengths(selected, count);
    } else {
      let combinations = getAdditionLengthCombinations(selected, count)
        .filter(group => adaptiveDigits === undefined || Math.max(...group) === adaptiveDigits);
      if (carryPlace !== "any") {
        const minimumDigits = Math.log10(getAdditionCarryPlaceValue(carryPlace)!) + 1;
        combinations = combinations.filter((candidate) =>
          candidate.filter((length) => length >= minimumDigits).length >= 2,
        );
      }
      if (!combinations.length) throw new Error("Для выбранного переноса нужны другие разрядности");
      lengths = combinations[seed % combinations.length];
    }
  } else {
    const minimumDigits = carryPlace === "any"
      ? 1
      : Math.log10(getAdditionCarryPlaceValue(carryPlace)!) + 1;
    const rangeDigits = range === "off" ? Math.max(2, minimumDigits)
      : range === "1-9" ? 1
        : range === "10-99" ? 2
          : range === "100-999" ? 3 : 4;
    lengths = Array(count).fill(rangeDigits);
  }

  const terms = createOperands(lengths, carry, seed, carryPlace);
  const total = terms.reduce((sum, term) => sum + term, 0);
  const missingAddendIndex = mixedMode || (!chainMode && settings.taskKind === "missing")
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
