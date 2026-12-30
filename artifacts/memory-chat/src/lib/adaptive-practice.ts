import { scoped, saveState } from "../lib/account.ts";
import {
  getAdditionLengthCombinations, getAvailableAdditionCarryPlaces, getAvailableSubtractionBorrowPlaces,
  type AdditionSettings, type GeneratorSettings, type Operation, type ProductTask,
} from "./arithmetic-generator.ts";

export const adaptiveRanges = ["1-9", "10-99", "100-999", "1000-9999"] as const;
export type AdaptiveRange = typeof adaptiveRanges[number];
export type AdaptiveOptions = { enabled: boolean; start: AdaptiveRange; ceiling: AdaptiveRange; reset: number };
export const defaultAdaptiveOptions: AdaptiveOptions = { enabled: false, start: "1-9", ceiling: "100-999", reset: 0 };
type Level = { range: AdaptiveRange; label: string; settings: GeneratorSettings };
type Sample = { correct: boolean; ms: number; format: string; credited?: boolean };
export type AdaptiveProgress = {
  index: number;
  shown?: number;
  recent: Sample[];
  probes: Sample[];
  sinceProbe: number;
  pace: Record<string, number[]>;
};
export type AdaptiveProfiles = Record<string, AdaptiveProgress>;
export type AdaptiveExercise = { key: string; index: number; base: number; probe: boolean; review: boolean };
const storageKey = scoped("masikov-adaptive-progress");

export function readAdaptiveOptions(value?: Partial<AdaptiveOptions>): AdaptiveOptions {
  const start = value?.start && adaptiveRanges.includes(value.start) ? value.start : defaultAdaptiveOptions.start;
  const ceiling = value?.ceiling && adaptiveRanges.includes(value.ceiling) ? value.ceiling : defaultAdaptiveOptions.ceiling;
  const reset = value?.reset ?? 0;
  return { enabled: value?.enabled === true, start, ceiling: adaptiveRanges.indexOf(ceiling) < adaptiveRanges.indexOf(start) ? start : ceiling,
    reset: Number.isSafeInteger(reset) && reset >= 0 ? reset : 0 };
}

// Only these arrays represent unordered selections. Tuple positions carry meaning.
function selectionKey(name: string, value: unknown): unknown {
  if (value && typeof value === "object" && "mode" in value && value.mode === "mixed") {
    if ("digitLengthMode" in value) {
      const { digitLengthMode, digitLengths } = value as AdditionSettings;
      return { mode: "mixed", digitLengthMode, digitLengths: digitLengthMode === "different" ? digitLengths : undefined };
    }
    return { mode: "mixed" };
  }
  if (value && typeof value === "object" && "carry" in value && value.carry !== "yes") {
    value = { ...value, carryPlace: "any" };
  }
  if (value && typeof value === "object" && "borrow" in value && value.borrow !== "yes") {
    value = { ...value, borrowPlace: "any" };
  }
  if (value && typeof value === "object" && "digitLengthMode" in value && value.digitLengthMode === "same") {
    return { ...value, digitLengths: undefined };
  }
  if (value && typeof value === "object" && "mode" in value && value.mode === "same") return { mode: "same" };
  return Array.isArray(value) && ["methods", "multipliers", "tables", "lengths", "digitLengths"].includes(name)
    ? [...value].sort() : value;
}

export function generationKey(value: unknown) {
  return JSON.stringify(value, selectionKey);
}

export function normalizeAdaptiveKey(key: string) {
  const split = key.indexOf(":") + 1;
  try {
    return key.slice(0, split) + generationKey(JSON.parse(key.slice(split)));
  } catch {
    return key;
  }
}

export function readAdaptiveProfiles(fallback: AdaptiveProfiles = {}): AdaptiveProfiles {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    const profiles: AdaptiveProfiles = {};
    for (const [key, profile] of Object.entries(saved as AdaptiveProfiles).filter(([, value]) =>
      Number.isInteger(value?.index) && value.index >= 0 && value.index <= 12 &&
      (value.shown === undefined || (Number.isInteger(value.shown) && value.shown >= 0)) &&
      Array.isArray(value.recent) && value.recent.length <= 8 && value.recent.every(validSample) &&
      Array.isArray(value.probes) && value.probes.length <= 3 && value.probes.every(validSample) &&
      Number.isInteger(value.sinceProbe) && value.sinceProbe >= 0 &&
      value.pace && typeof value.pace === "object" && Object.values(value.pace).every(
        (times) => Array.isArray(times) && times.length <= 12 && times.every((ms) => Number.isFinite(ms) && ms > 0),
      ),
    )) {
      const id = normalizeAdaptiveKey(key);
      const old = profiles[id];
      // Keep the most advanced existing profile without combining unrelated samples.
      if (!old || profile.index > old.index || (profile.index === old.index &&
        profile.probes.length * 9 + profile.recent.length > old.probes.length * 9 + old.recent.length)) {
        // Freeze legacy marks once, using the baseline stored with their profile.
        for (const sample of [...profile.recent, ...profile.probes]) {
          sample.credited ??= comfortable(sample, profile.pace);
        }
        profiles[id] = profile;
      }
    }
    return profiles;
  } catch {
    return fallback;
  }
}

function validSample(sample: Sample) {
  return sample && typeof sample.correct === "boolean" && Number.isFinite(sample.ms) &&
    sample.ms >= 0 && typeof sample.format === "string" &&
    (sample.credited === undefined || typeof sample.credited === "boolean");
}

export function storeAdaptiveProfiles(profiles: AdaptiveProfiles) {
  try {
    saveState("adaptive", profiles);
    return true;
  } catch {
    return false;
  }
}

export function fixedFactorsUnavailable(settings: GeneratorSettings, options: AdaptiveOptions) {
  const size = settings.operandLengths?.multiplication;
  const { methods, tables, multipliers } = settings.multiplication;
  return options.enabled && !!(methods.length || tables.length) && multipliers.length > 0 &&
    size?.mode === "different" && !size.lengths.some(d =>
      d >= adaptiveRanges.indexOf(options.start) + 1 && d <= adaptiveRanges.indexOf(options.ceiling) + 1);
}

export function adaptivePlan(settings: GeneratorSettings, operation: Operation, options: AdaptiveOptions) {
  if (!options.enabled) return null;
  // Tables and special methods use their own memory, independent of digit limits.
  if (operation === "multiplication") {
    const { methods, tables, multipliers } = settings.multiplication;
    if (methods.length || tables.length) {
      if (!multipliers.length || fixedFactorsUnavailable(settings, options)) {
        const range = methods.length ? "10-99" : "1-9";
        return { key: "multiplication:memory", levels: [{ range, label: "",
          settings: { ...settings, multiplication: { methods, tables, multipliers: [] }, ranges: { ...settings.ranges, multiplication: range } } }] as Level[] };
      }
      settings = { ...settings, multiplication: { methods: [], tables: [], multipliers } };
    }
  }
  const formats = operation === "addition" ? settings.addition
    : operation === "subtraction" ? [settings.subtraction, settings.operandLengths?.subtraction]
    : [settings.productTasks?.[operation], settings.operandLengths?.[operation], operation === "multiplication" ? settings.multiplication : null];
  const key = `${operation}:${generationKey([options, formats])}`;
  const levels: Level[] = [];
  for (const range of adaptiveRanges.slice(adaptiveRanges.indexOf(options.start), adaptiveRanges.indexOf(options.ceiling) + 1)) {
    const digits = adaptiveRanges.indexOf(range) + 1;
    const ranged: GeneratorSettings = { ...settings, ranges: { ...settings.ranges, [operation]: range }, adaptiveDigits: digits };
    const addLevel = (label: string, config: GeneratorSettings) => levels.push({ range, label, settings: config });
    if (operation === "addition") {
      const original = settings.addition;
      const mixed = original.mode === "mixed";
      const addition = mixed ? { ...original, mode: "custom" as const, addends: 2 as const, taskKind: "sum" as const, carry: "any" as const, carryPlace: "any" as const } : original;
      const lengths = addition.digitLengths.filter((size) => size <= digits);
      const different = addition.digitLengthMode === "different";
      if (different && (lengths.length < 2 || !lengths.includes(digits))) continue;
      const adjusted = { ...addition, digitLengths: different ? lengths : addition.digitLengths };
      if (adjusted.carry === "yes" && !getAvailableAdditionCarryPlaces(range, adjusted).includes(adjusted.carryPlace)) continue;
      addLevel("", { ...ranged, addition: { ...adjusted, carry: adjusted.carry === "any" ? "no" : adjusted.carry } });
      if (adjusted.carry === "any") addLevel("чаще с переносом", { ...ranged, addition: { ...adjusted, carry: "yes", carryPlace: "any" } });
      if (mixed) addLevel("пропущенное число", { ...ranged, addition: { ...adjusted, taskKind: "missing" } });
    } else {
      const size = settings.operandLengths?.[operation];
      const lengths = size?.mode === "different" ? size.lengths.filter((length) => length <= digits) : [];
      const modes = operation === "multiplication" ? settings.multiplication : { methods: [], tables: [], multipliers: [] };
      const special = modes.methods.length + modes.tables.length + modes.multipliers.length > 0;
      const fixedLengths = size?.mode === "different" ? lengths : [digits];
      if (special) {
        const multiplication = {
          methods: [],
          tables: [],
          multipliers: fixedLengths.includes(digits) ? modes.multipliers : [],
        };
        if (multiplication.methods.length + multiplication.tables.length + multiplication.multipliers.length === 0) continue;
        ranged.multiplication = multiplication;
      } else if (size?.mode === "different") {
        if (lengths.length < 2 || !lengths.includes(digits)) continue;
        ranged.operandLengths = { ...settings.operandLengths, [operation]: { ...size, lengths } };
      }
      if (operation === "subtraction" && settings.subtraction) {
        const original = settings.subtraction;
        const mixed = original.mode === "mixed";
        const subtraction = mixed ? { ...original, mode: "custom" as const, operands: 2 as const, taskKind: "difference" as const, borrow: "any" as const, borrowPlace: "any" as const } : original;
        const borrowing = getAvailableSubtractionBorrowPlaces(range, ranged.operandLengths?.subtraction, subtraction.operands);
        const exactLengths = getAdditionLengthCombinations(lengths, subtraction.operands)
          .filter((pair) => Math.max(...pair) === digits);
        const minimumBorrowDigits = ["units", "tens", "hundreds", "thousands"].indexOf(subtraction.borrowPlace) + 1;
        if (subtraction.borrow === "yes" && exactLengths.length && !exactLengths.some((pair) =>
          digits > Math.max(1, minimumBorrowDigits) && [...pair].sort((a, b) => b - a)[1] >= Math.max(1, minimumBorrowDigits),
        )) continue;
        if (subtraction.borrow === "yes" && !borrowing.includes(subtraction.borrowPlace)) continue;
        addLevel("", { ...ranged, subtraction: { ...subtraction, borrow: subtraction.borrow === "any" ? "no" : subtraction.borrow } });
        if (subtraction.borrow === "any" && borrowing.length &&
          (!exactLengths.length || exactLengths.some((pair) => Math.max(...pair) > 1))) {
          addLevel("чаще с заимствованием", { ...ranged, subtraction: { ...subtraction, borrow: "yes", borrowPlace: "any" } });
        }
        if (mixed) addLevel("пропущенное число", { ...ranged, subtraction: { ...subtraction, taskKind: "missing" } });
      } else {
        const product = operation as "multiplication" | "division";
        const task = settings.productTasks?.[product] ?? "result";
        const withTask = (value: ProductTask) => ({ ...ranged, productTasks: { ...settings.productTasks, [product]: value } });
        addLevel("", task === "mixed" ? withTask("result") : ranged);
        if (task === "mixed") addLevel("пропущенное число", withTask("missing"));
      }
    }
  }
  return { key, levels };
}

// The window is chronological. Its credit meter is a count, not a timeline.
export function creditWindow(progress: AdaptiveProgress) {
  const count = progress.recent.filter(item => comfortable(item, progress.pace)).length;
  const ready = progress.recent.length === 8 && count >= 7;
  const label = count === 7 && !ready
    ? "Засчитано 7 из 8 · остался один пример до проверки"
    : `Засчитано ${count} из 8 · нужно 7`;
  return { count, ready, label };
}

export function chooseAdaptiveExercise(
  levels: Level[], key: string, progress: AdaptiveProgress | undefined, lockedIndex: number | undefined, first: boolean,
): AdaptiveExercise {
  const base = Math.min(lockedIndex ?? progress?.index ?? 0, levels.length - 1);
  const probe = !first && base < levels.length - 1 && progress !== undefined && base === progress.index &&
    creditWindow(progress).ready &&
    (progress.probes.length === 0 || progress.sinceProbe >= 2);
  const review = !first && !probe && base > 0 && Boolean(progress?.sinceProbe && progress.sinceProbe % 4 === 3);
  return { key, base, index: probe ? base + 1 : review ? base - 1 : base, probe, review };
}

export function comfortable(sample: Sample, pace: AdaptiveProgress["pace"]) {
  const times = pace[sample.format] ?? [];
  if (!sample.correct) return false;
  if (sample.credited !== undefined) return sample.credited;
  if (times.length < 4) return true;
  const sorted = [...times].sort((a, b) => a - b);
  return sample.ms <= sorted[Math.floor(sorted.length / 2)] * 1.6;
}

export function newAdaptiveProgress(index = 0): AdaptiveProgress {
  return { index, recent: [], probes: [], sinceProbe: 0, pace: {} };
}

export function recordAdaptiveAnswer(
  previous: AdaptiveProgress | undefined, exercise: AdaptiveExercise, sample: Sample, assisted = false,
): AdaptiveProgress {
  const progress = previous ?? newAdaptiveProgress(exercise.base);
  if (progress.index !== exercise.base) return progress;
  // A revealed probe must be replaced, even if the learner skips it.
  if (exercise.review) return { ...progress, sinceProbe: progress.sinceProbe + 1 };
  if (assisted && (sample.correct || exercise.probe)) return progress;
  // Judge once against earlier answers, before updating the baseline.
  sample = { ...sample, credited: comfortable(sample, progress.pace) };
  const times = progress.pace[sample.format] ?? [];
  const pace = sample.correct && sample.ms > 0
    ? { ...progress.pace, [sample.format]: [...times, sample.ms].slice(-12) } : progress.pace;
  if (exercise.probe) {
    const probes = [...progress.probes, sample];
    if (probes.length < 3) return { ...progress, probes, sinceProbe: 0, pace };
    const passed = probes.filter((item) => comfortable(item, progress.pace)).length >= 2;
    return { ...progress, index: passed ? exercise.index : progress.index, recent: [], probes: [], sinceProbe: 0, pace };
  }
  const recent = [...progress.recent, sample].slice(-8);
  const lastSix = recent.slice(-6);
  if (progress.index > 0 && lastSix.length === 6 && lastSix.filter((item) => !item.correct).length >= 3) {
    return { ...progress, index: progress.index - 1, recent: [], probes: [], sinceProbe: 0, pace };
  }
  return { ...progress, recent, sinceProbe: progress.sinceProbe + 1, pace };
}

export function adaptiveRangeLabel(range: AdaptiveRange) {
  return range.replace("-", "–");
}

// Continuous practice resumes a pending check even on the first task of a session.
export function continuousExercise(levels: Level[], key: string, progress: AdaptiveProgress): AdaptiveExercise {
  const exercise = chooseAdaptiveExercise(levels, key, progress, undefined, false);
  if (progress.probes.length && exercise.base < levels.length - 1) {
    return { ...exercise, index: exercise.base + 1, probe: true, review: false };
  }
  return exercise;
}

export function levelTitle(level: Level) {
  return [level.range.replace("-", " – "), level.label].filter(Boolean).join(" · ");
}

export function progressStatus(levels: Level[], progress: AdaptiveProgress) {
  if (progress.index === levels.length - 1) return "Максимальная ступень";
  const window = creditWindow(progress);
  return progress.probes.length || window.ready
    ? `Проверка ${progress.probes.length} из 3`
    : window.label;
}
