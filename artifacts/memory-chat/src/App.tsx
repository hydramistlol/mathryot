import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Clock3,
  Pause,
  Play,
  Settings,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { Link, Route, Switch } from "wouter";
import HomePage from "./pages/home";
import MathCategoriesPage from "./pages/math-categories";
import NotFound from "./pages/not-found";
import PracticeHelpDialog from "./components/practice-help-dialog";
import FittedEquation from "./components/fitted-equation";
import "./settings-redesign.css";
import "./practice-session.css";

/**
 * Основные типы тренировки: действия, настройки, задания и обратная связь.
 * Нужны, чтобы связать конфигурацию, генератор примеров и интерфейс едиными типами.
 */
type Operation = "addition" | "subtraction" | "multiplication" | "division";
type RangeKey = "1-9" | "10-99" | "100-999" | "1000-9999" | "off";
type MultiplicationMethodId = "two-digit-by-11" | "two-digit-ending-in-1";
type MultiplicationSettings = { methods: MultiplicationMethodId[]; multipliers: number[]; tables: number[] };
type AdditionPracticeMode = "mixed" | "custom";
type AdditionCarryMode = "any" | "no" | "yes";
type AdditionTaskKind = "sum" | "missing";
type AdditionDigitLengthMode = "same" | "different";
type AdditionSettings = {
  mode: AdditionPracticeMode;
  carry: AdditionCarryMode;
  taskKind: AdditionTaskKind;
  addends: 2 | 3;
  digitLengthMode: AdditionDigitLengthMode;
  digitLengths: number[];
};
type AnswerTimes = Record<Operation, number | null>;
type SettingsState = {
  enabled: Record<Operation, boolean>;
  ranges: Record<Operation, RangeKey>;
  answerTimes: AnswerTimes;
  multiplication: MultiplicationSettings;
  addition: AdditionSettings;
};
type SaveSection = "mode" | "numbers" | "timer";
type SaveStatus = "saved" | "error";
type SaveStatusBySection = Partial<Record<SaveSection, SaveStatus>>;
type Problem = {
  left: number;
  right: number;
  operation: Operation;
  answer: number;
  terms?: number[];
  missingAddendIndex?: number;
  poolKey?: string;
  finitePool?: boolean;
  operationOrderKey?: string;
  digitRangeKey?: RangeKey;
  digitLength?: number;
  digitScheduleKey?: string;
  additionAnswerScheduleKey?: string;
  additionResultBand?: number;
};
type AnswerFeedback = "correct" | "incorrect" | "skipped" | null;

/** Снимок сессии в sessionStorage, позволяющий продолжить тренировку после обновления вкладки. */
type StoredPracticeSession = {
  version: 1;
  started: true;
  paused: boolean;
  resumeAfterSettings?: boolean;
  problem: Problem;
  answer: string;
  elapsed: number;
  remaining: number;
  correct: number;
  incorrect: number;
};

// Ключ отделяет текущую сессию от других данных в sessionStorage.
const practiceSessionStorageKey = "masikov-active-practice";
const settingsPanelQueryKey = "panel";

/** Восстанавливает открытое состояние панели настроек после перезагрузки страницы. */
function hasSettingsPanelQuery() {
  return new URLSearchParams(window.location.search).get(settingsPanelQueryKey) === "settings";
}

/** Обновляет адрес панели без добавления лишней записи в историю браузера. */
function syncSettingsPanelQuery(open: boolean) {
  const url = new URL(window.location.href);
  if (open) {
    url.searchParams.set(settingsPanelQueryKey, "settings");
  } else {
    url.searchParams.delete(settingsPanelQueryKey);
  }
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Проверяет обязательные числовые поля сохранённого примера.
 * Принимает неизвестное значение; возвращает type guard для Problem.
 */
function isStoredProblem(value: unknown): value is Problem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Problem>;
  return (
    operations.includes(candidate.operation as Operation) &&
    Number.isFinite(candidate.left) &&
    Number.isFinite(candidate.right) &&
    Number.isFinite(candidate.answer)
  );
}

/**
 * Восстанавливает текущую тренировку из вкладки браузера.
 * Проверяет версию и все поля; возвращает корректную сессию либо null,
 * а повреждённую запись удаляет, чтобы она не ломала повторный вход.
 */
function readStoredPracticeSession(): StoredPracticeSession | null {
  try {
    const raw = sessionStorage.getItem(practiceSessionStorageKey);
    if (!raw) return null;
    const candidate = JSON.parse(raw) as Partial<StoredPracticeSession>;
    if (
      candidate.version !== 1 ||
      candidate.started !== true ||
      typeof candidate.paused !== "boolean" ||
      (candidate.resumeAfterSettings !== undefined && typeof candidate.resumeAfterSettings !== "boolean") ||
      !isStoredProblem(candidate.problem) ||
      typeof candidate.answer !== "string" ||
      !Number.isFinite(candidate.elapsed) ||
      candidate.elapsed! < 0 ||
      !Number.isFinite(candidate.remaining) ||
      candidate.remaining! < 0 ||
      !Number.isFinite(candidate.correct) ||
      candidate.correct! < 0 ||
      !Number.isFinite(candidate.incorrect) ||
      candidate.incorrect! < 0
    ) {
      sessionStorage.removeItem(practiceSessionStorageKey);
      return null;
    }
    return candidate as StoredPracticeSession;
  } catch {
    try {
      sessionStorage.removeItem(practiceSessionStorageKey);
    } catch {
      // Браузер может запретить хранилище в ограниченном режиме.
    }
    return null;
  }
}

/**
 * Удаляет сохранённую тренировку после её завершения или размонтирования экрана.
 * Аргументы не нужны; при недоступном sessionStorage безопасно ничего не делает.
 */
function clearStoredPracticeSession() {
  try {
    sessionStorage.removeItem(practiceSessionStorageKey);
  } catch {
    // Браузер может запретить хранилище в ограниченном режиме.
  }
}

/**
 * Удаляет из ответа недопустимые символы и оставляет один десятичный разделитель.
 * Принимает введённую строку; возвращает очищенное значение для поля ответа.
 */
function sanitizeAnswerInput(value: string) {
  const sanitized = value.replace(/[^0-9.,]/g, "");
  const separatorIndex = sanitized.search(/[.,]/);
  if (separatorIndex === -1) return sanitized;
  return `${sanitized.slice(0, separatorIndex + 1)}${sanitized.slice(separatorIndex + 1).replace(/[.,]/g, "")}`;
}

/** Диапазон конкретной разрядности, доступной генератору для выбранной настройки. */
type DigitBucket = { digits: number; min: number; max: number; scheduleKey?: string };
type AdditionCandidate = {
  terms: number[];
  missingAddendIndex?: number;
  answer: number;
  total: number;
};

/** Хранит историю генерации, чтобы реже повторять примеры и чередовать варианты. */
type ProblemHistory = {
  operationOrderBags: Map<string, Operation[]>;
  lastOperation: Operation | null;
  recentKeys: string[];
  recentKeySet: Set<string>;
  ordinaryPairBags: Map<string, Array<[number, number]>>;
  multiplicationOperandBags: Map<string, number[]>;
  fixedMultiplierOperandBags: Map<string, Map<number, number[]>>;
  multiplicationPairBags: Map<string, Array<[number, number]>>;
  digitLengthBags: Map<string, DigitBucket[]>;
  lastDigitLengths: Map<RangeKey, number>;
  recentPoolKeys: Map<string, string | null>;
  additionVariantBags: Map<string, Array<{ taskKind: AdditionTaskKind; carry: Exclude<AdditionCarryMode, "any"> }>>;
  lastAdditionVariants: Map<string, string>;
  additionAnswerCounts: Map<string, Map<number, number>>;
  lastAdditionAnswers: Map<string, number>;
  additionResultCounts: Map<string, Map<number, number>>;
  lastAdditionResults: Map<string, number>;
  additionLeadingDigitCounts: Map<string, Map<number, number>>;
  additionLastDigitCounts: Map<string, Map<number, number>>;
  additionAnswerLeadingDigitCounts: Map<string, Map<number, number>>;
  additionAnswerLastDigitCounts: Map<string, Map<number, number>>;
  additionResultBandCounts: Map<string, Map<number, number>>;
  recentAdditionResultBands: Map<string, number[]>;
  additionOperandCounts: Map<string, Map<number, number>>;
  additionTensDigitCounts: Map<string, Map<number, number>>;
  additionOnesDigitCounts: Map<string, Map<number, number>>;
  recentAdditionOperands: Map<string, number[]>;
};

// Названия, символы и варианты настроек, используемые генератором и экраном.
const operationNames: Record<Operation, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
const operations: Operation[] = ["addition", "subtraction", "multiplication", "division"];
const operationSymbols: Record<Operation, string> = {
  addition: "+",
  subtraction: "−",
  multiplication: "×",
  division: "÷",
};
const tabs: { id: Operation; label: string }[] = [
  { id: "addition", label: "Сложение" },
  { id: "subtraction", label: "Вычитание" },
  { id: "multiplication", label: "Умножение" },
  { id: "division", label: "Деление" },
];
const rangeOptions: { id: RangeKey; label: string; description: string; display: string; min: number; max: number }[] = [
  { id: "1-9", label: "Однозначные числа", description: "От 1 до 9", display: "1 – 9", min: 1, max: 9 },
  { id: "10-99", label: "Двузначные числа", description: "От 10 до 99", display: "10 – 99", min: 10, max: 99 },
  { id: "100-999", label: "Трёхзначные числа", description: "От 100 до 999", display: "100 – 999", min: 100, max: 999 },
  { id: "1000-9999", label: "Четырёхзначные числа", description: "От 1 000 до 9 999", display: "1 000 – 9 999", min: 1000, max: 9999 },
  { id: "off", label: "Все разрядности", description: "Разные разрядности чередуются", display: "1 – 9 999", min: 1, max: 9999 },
];
const rangeMenuOptions = [rangeOptions[4], ...rangeOptions.slice(0, 4)];
const multiplicationMethodOptions: {
  id: MultiplicationMethodId;
  label: string;
  description: string;
}[] = [
  { id: "two-digit-by-11", label: "Двузначное число × 11", description: "Например, 24 × 11" },
  { id: "two-digit-ending-in-1", label: "Оба числа оканчиваются на 1", description: "Например, 21 × 31" },
];
const validMultiplicationMethods = new Set<MultiplicationMethodId>(
  multiplicationMethodOptions.map((option) => option.id),
);
const fixedMultiplierOptions = [0.2, 0.25, 0.5, 2, 3, 4, 5, 6, 7, 8, 9, 50, 75, 99].map((value) => ({
  value,
  label: String(value).replace(".", ","),
  testId: String(value).replace(".", "-"),
}));
const validFixedMultipliers = new Set(fixedMultiplierOptions.map((option) => option.value));
const multiplicationTableOptions = [2, 3, 4, 5, 6, 7, 8, 9];
const validTableMultipliers = new Set(multiplicationTableOptions);
const answerTimeOptions: { value: number | null; label: string }[] = [
  { value: null, label: "Отключить" },
  ...[10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((value) => ({ value, label: `${value} сек` })),
];
const touchAnswerKeypadMediaQuery = "(pointer: coarse), (any-pointer: coarse)";
const compactTouchLandscapeMediaQuery = "(orientation: landscape) and (max-height: 500px)";
const mobileAnswerKeypadKeys = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5" },
  { value: "6", label: "6" },
  { value: "7", label: "7" },
  { value: "8", label: "8" },
  { value: "9", label: "9" },
  { value: "decimal", label: "," },
  { value: "0", label: "0" },
  { value: "backspace", label: "⌫", ariaLabel: "Удалить последнюю цифру" },
];
const validAnswerTimes = new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  answerTimes: { addition: 30, subtraction: 30, multiplication: 30, division: 30 },
  multiplication: { methods: [], multipliers: [], tables: [] },
  addition: {
    mode: "custom",
    carry: "any",
    taskKind: "sum",
    addends: 2,
    digitLengthMode: "same",
    digitLengths: [1, 2, 3, 4],
  },
};

/**
 * Проверяет сохранённое ограничение времени.
 * Принимает неизвестное значение и резервный вариант; возвращает допустимое число секунд или null.
 */
function normalizeAnswerTime(value: unknown, fallback: number | null): number | null {
  if (value === null) return null;
  return typeof value === "number" && validAnswerTimes.has(value) ? value : fallback;
}

/**
 * Загружает и нормализует настройки тренировки из localStorage.
 * Поддерживает старый формат таймера и подставляет значения по умолчанию для повреждённых полей.
 */
function readSettings(): SettingsState {
  try {
    const stored = localStorage.getItem("masikov-settings");
    if (!stored) return initialSettings;
    const parsed = JSON.parse(stored) as Partial<SettingsState> & {
      answerTime?: unknown;
      answerTimes?: Partial<Record<Operation, unknown>>;
      addition?: Partial<AdditionSettings>;
    };
    const savedMultiplication = parsed.multiplication ?? initialSettings.multiplication;
    const savedAddition: Partial<AdditionSettings> = parsed.addition ?? {};
    const savedAdditionMode = (parsed.addition as { mode?: string } | undefined)?.mode;
    const wasSimplePreset = savedAdditionMode === "simple";
    const savedDigitLengths = Array.isArray(savedAddition.digitLengths)
      ? [...new Set(savedAddition.digitLengths.filter(
          (digits): digits is number => Number.isInteger(digits) && digits >= 1 && digits <= 4,
        ))]
      : initialSettings.addition.digitLengths;
    const legacyAnswerTime = normalizeAnswerTime(parsed.answerTime, 30);
    return {
      enabled: { ...initialSettings.enabled, ...parsed.enabled },
      ranges: { ...initialSettings.ranges, ...parsed.ranges },
      answerTimes: Object.fromEntries(
        operations.map((operation) => [
          operation,
          normalizeAnswerTime(parsed.answerTimes?.[operation], legacyAnswerTime),
        ]),
      ) as AnswerTimes,
      multiplication: {
        methods: Array.isArray(savedMultiplication.methods)
          ? savedMultiplication.methods.filter((method): method is MultiplicationMethodId => validMultiplicationMethods.has(method))
          : [],
        multipliers: Array.isArray(savedMultiplication.multipliers)
          ? savedMultiplication.multipliers.filter((value): value is number => typeof value === "number" && validFixedMultipliers.has(value))
          : [],
        tables: Array.isArray(savedMultiplication.tables)
          ? savedMultiplication.tables.filter((value): value is number => typeof value === "number" && validTableMultipliers.has(value))
          : [],
      },
      addition: {
        // Переводит удалённый пресет в эквивалентные ручные настройки без смены поведения.
        mode: savedAdditionMode === "custom" || wasSimplePreset ? "custom" : "mixed",
        carry: savedAddition.carry === "no" || savedAddition.carry === "yes" ? savedAddition.carry : "any",
        taskKind: wasSimplePreset
          ? "sum"
          : savedAddition.taskKind === "missing" ? "missing" : "sum",
        addends: wasSimplePreset ? 2 : savedAddition.addends === 3 ? 3 : 2,
        digitLengthMode: savedAddition.digitLengthMode === "different" ? "different" : "same",
        digitLengths: savedDigitLengths.length >= 2
          ? savedDigitLengths
          : initialSettings.addition.digitLengths,
      },
    };
  } catch {
    return initialSettings;
  }
}

/**
 * Возвращает случайное целое число в заданном включительном диапазоне.
 * Принимает минимальную и максимальную границы; возвращает целое значение между ними.
 */
function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Создаёт пустую историю для планирования следующих заданий.
 * Аргументы не нужны; возвращает карты и наборы без предыдущих примеров.
 */
function createProblemHistory(): ProblemHistory {
  return {
    operationOrderBags: new Map(),
    lastOperation: null,
    recentKeys: [],
    recentKeySet: new Set(),
    ordinaryPairBags: new Map(),
    multiplicationOperandBags: new Map(),
    fixedMultiplierOperandBags: new Map(),
    multiplicationPairBags: new Map(),
    digitLengthBags: new Map(),
    lastDigitLengths: new Map(),
    recentPoolKeys: new Map(),
    additionVariantBags: new Map(),
    lastAdditionVariants: new Map(),
    additionAnswerCounts: new Map(),
    lastAdditionAnswers: new Map(),
    additionResultCounts: new Map(),
    lastAdditionResults: new Map(),
    additionLeadingDigitCounts: new Map(),
    additionLastDigitCounts: new Map(),
    additionAnswerLeadingDigitCounts: new Map(),
    additionAnswerLastDigitCounts: new Map(),
    additionResultBandCounts: new Map(),
    recentAdditionResultBands: new Map(),
    additionOperandCounts: new Map(),
    additionTensDigitCounts: new Map(),
    additionOnesDigitCounts: new Map(),
    recentAdditionOperands: new Map(),
  };
}

/**
 * Перемешивает копию списка алгоритмом Фишера — Йетса.
 * Принимает массив элементов; возвращает перемешанную копию без изменения исходного массива.
 */
function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

/**
 * Берёт следующий элемент из перемешанного набора без повторов до его исчерпания.
 * Принимает карту наборов, ключ и функцию наполнения; возвращает один элемент.
 */
function takeFromBag<T>(bags: Map<string, T[]>, key: string, createItems: () => T[]): T {
  let bag = bags.get(key);
  if (!bag || bag.length === 0) {
    bag = shuffled(createItems());
    bags.set(key, bag);
  }
  return bag.pop()!;
}

/**
 * Выбирает действие и чередует его с предыдущим, если вариантов несколько.
 * Принимает доступные действия и историю; возвращает действие с ключом расписания.
 */
function takeOperation(
  available: Operation[],
  history?: ProblemHistory,
): { operation: Operation; operationOrderKey?: string } {
  if (available.length === 1) return { operation: available[0] };
  if (!history) return { operation: available[randomInt(0, available.length - 1)] };

  const operationOrderKey = available.join(",");
  let bag = history.operationOrderBags.get(operationOrderKey);
  if (!bag || bag.length === 0) {
    bag = shuffled(available);
    history.operationOrderBags.set(operationOrderKey, bag);
  }

  const lastIndex = bag.length - 1;
  if (bag.length > 1 && bag[lastIndex] === history.lastOperation) {
    const alternativeIndex = bag.findIndex((operation) => operation !== history.lastOperation);
    if (alternativeIndex >= 0) {
      [bag[lastIndex], bag[alternativeIndex]] = [bag[alternativeIndex], bag[lastIndex]];
    }
  }
  return { operation: bag.pop()!, operationOrderKey };
}

/**
 * Разбивает числовой диапазон на доступные разрядности.
 * Принимает диапазон настройки; возвращает непустые корзины разрядов с их границами.
 */
function getDigitBuckets(range: (typeof rangeOptions)[number]): DigitBucket[] {
  return [1, 2, 3, 4]
    .map((digits) => ({
      digits,
      min: Math.max(range.min, digits === 1 ? 1 : 10 ** (digits - 1)),
      max: Math.min(range.max, 10 ** digits - 1),
    }))
    .filter((bucket) => bucket.min <= bucket.max);
}

/**
 * Выбирает разрядность без повторов, пока не пройдены доступные варианты.
 * Принимает диапазон, историю и необязательный список корзин; возвращает выбранную корзину.
 */
function takeDigitBucket(
  range: (typeof rangeOptions)[number],
  history: ProblemHistory | undefined,
  availableBuckets = getDigitBuckets(range),
): DigitBucket {
  if (availableBuckets.length === 1) return availableBuckets[0];
  if (!history) return availableBuckets[randomInt(0, availableBuckets.length - 1)];

  const scheduleKey = `${range.id}:${availableBuckets.map((bucket) => bucket.digits).join(",")}`;
  let bag = history.digitLengthBags.get(scheduleKey);
  if (!bag || bag.length === 0) {
    bag = shuffled(availableBuckets);
    history.digitLengthBags.set(scheduleKey, bag);
  }

  const previousLength = history.lastDigitLengths.get(range.id);
  const lastIndex = bag.length - 1;
  if (previousLength !== undefined && bag[lastIndex]?.digits === previousLength) {
    const alternativeIndex = bag.findIndex((bucket) => bucket.digits !== previousLength);
    if (alternativeIndex >= 0) {
      [bag[lastIndex], bag[alternativeIndex]] = [bag[alternativeIndex], bag[lastIndex]];
    }
  }
  return { ...bag.pop()!, scheduleKey };
}

/**
 * Выбирает тип примера на сложение и наличие переноса.
 * Принимает настройки и необязательную историю; возвращает вариант задания.
 */
function takeAdditionVariant(
  settings: AdditionSettings,
  history?: ProblemHistory,
): { taskKind: AdditionTaskKind; carry: Exclude<AdditionCarryMode, "any"> } {
  const taskKinds: AdditionTaskKind[] = settings.mode === "mixed" ? ["sum", "missing"] : [settings.taskKind];
  const carryModes: Array<Exclude<AdditionCarryMode, "any">> =
    settings.mode === "mixed" || settings.carry === "any"
      ? ["no", "yes"]
      : [settings.carry];
  const choices = taskKinds.flatMap((taskKind) => carryModes.map((carry) => ({ taskKind, carry })));
  if (!history) return choices[randomInt(0, choices.length - 1)];

  const bagKey = `${settings.mode}:${taskKinds.join(",")}:${carryModes.join(",")}`;
  let bag = history.additionVariantBags.get(bagKey);
  if (!bag || bag.length === 0) {
    bag = shuffled(choices);
    const previous = history.lastAdditionVariants.get(bagKey);
    const lastIndex = bag.length - 1;
    const previousTaskKind = previous?.split(":")[0];
    const shouldAvoidPrevious = settings.mode === "mixed"
      ? bag[lastIndex]?.taskKind === previousTaskKind
      : previous !== undefined && `${bag[lastIndex]?.taskKind}:${bag[lastIndex]?.carry}` === previous;
    if (bag.length > 1 && shouldAvoidPrevious) {
      const alternativeIndex = bag.findIndex((choice) =>
        settings.mode === "mixed"
          ? choice.taskKind !== previousTaskKind
          : `${choice.taskKind}:${choice.carry}` !== previous,
      );
      if (alternativeIndex >= 0) [bag[lastIndex], bag[alternativeIndex]] = [bag[alternativeIndex], bag[lastIndex]];
    }
    history.additionVariantBags.set(bagKey, bag);
  }
  const selected = bag.pop()!;
  history.lastAdditionVariants.set(bagKey, `${selected.taskKind}:${selected.carry}`);
  return selected;
}

/**
 * Создаёт слагаемые заданной разрядности с переносом или без него.
 * Принимает разрядность каждого слагаемого и режим переноса; возвращает числа.
 */
function createAdditionOperands(digitLengths: number[], carryMode: "no" | "yes") {
  const digitsByTerm = digitLengths.map((digitLength) =>
    Array.from({ length: digitLength }, (_, position) =>
      position === digitLength - 1 ? randomInt(1, 9) : randomInt(0, 9),
    ),
  );

  if (carryMode === "no") {
    const maximumLength = Math.max(...digitLengths);
    for (let position = 0; position < maximumLength; position += 1) {
      const termIndexes = digitLengths
        .map((digitLength, index) => (digitLength > position ? index : -1))
        .filter((index) => index >= 0);
      const minimumDigits = termIndexes.map((index) =>
        position === digitLengths[index] - 1 ? 1 : 0,
      );
      let remainingTotal = randomInt(minimumDigits.reduce((sum, digit) => sum + digit, 0), 9);
      for (let offset = 0; offset < termIndexes.length; offset += 1) {
        const minimumRemaining = minimumDigits
          .slice(offset + 1)
          .reduce((sum, digit) => sum + digit, 0);
        const digit = offset === termIndexes.length - 1
          ? remainingTotal
          : randomInt(minimumDigits[offset], Math.min(9, remainingTotal - minimumRemaining));
        digitsByTerm[termIndexes[offset]][position] = digit;
        remainingTotal -= digit;
      }
    }
  }

  const terms = digitsByTerm.map((digits) =>
    Number([...digits].reverse().join("")),
  );
  if (carryMode === "yes" && !additionHasCarry(terms)) {
    digitsByTerm[0][0] = 9;
    digitsByTerm[1][0] = 1;
    return digitsByTerm.map((digits) => Number([...digits].reverse().join("")));
  }
  return terms;
}

/**
 * Проверяет, возникает ли перенос при сложении чисел по разрядам.
 * Принимает слагаемые; возвращает true, если хотя бы в одном разряде сумма достигает 10.
 */
function additionHasCarry(terms: number[]) {
  const maximumDigits = Math.max(...terms.map((term) => String(term).length));
  let carry = 0;
  for (let position = 0; position < maximumDigits; position += 1) {
    const columnTotal = carry + terms.reduce(
      (sum, term) => sum + Math.floor(term / 10 ** position) % 10,
      0,
    );
    if (columnTotal >= 10) return true;
    carry = Math.floor(columnTotal / 10);
  }
  return false;
}

/** Выбирает для каждого слагаемого разрядность так, чтобы в примере были разные длины. */
function chooseMixedDigitLengths(allowedLengths: number[], count: number) {
  const available = allowedLengths.length >= 2 ? allowedLengths : [1, 2, 3, 4];
  const selected = shuffled(available).slice(0, Math.min(count, available.length));
  while (selected.length < count) {
    selected.push(available[randomInt(0, available.length - 1)]);
  }
  if (count > 1 && selected.every((digits) => digits === selected[0])) {
    selected[1] = available.find((digits) => digits !== selected[0])!;
  }
  return selected;
}

function getOrderedMixedDigitLengths(allowedLengths: number[]) {
  const selected = [3, 2, 4, 1].filter((digits) => allowedLengths.includes(digits));
  return selected.length >= 2 ? selected : [3, 2, 4, 1];
}

/** Выбирает стабильные разрядности для образца; одинаковые настройки дают один пример. */
function getStaticMixedDigitLengths(allowedLengths: number[], count: number) {
  const available = getOrderedMixedDigitLengths(allowedLengths);
  return Array.from({ length: count }, (_, index) => available[index % available.length]);
}

const mixedDigitSampleNumbers: Record<number, number[]> = {
  1: [7, 5, 2],
  2: [24, 31, 12],
  3: [437, 258, 124],
  4: [2741, 4162, 1324],
};

/** Создаёт неизменный образец с разными разрядностями и выбранным переносом. */
function createStaticAdditionOperands(digitLengths: number[], carryMode: "no" | "yes") {
  const digitsByTerm = digitLengths.map((digitLength, termIndex) =>
    Array.from({ length: digitLength }, (_, position) =>
      position === digitLength - 1 ? 1 + (termIndex % 3) : 0,
    ),
  );

  if (carryMode === "yes") {
    digitsByTerm.forEach((digits, termIndex) => {
      digits[0] = termIndex === 0 ? 9 : 1;
      for (let position = 1; position < digits.length - 1; position += 1) {
        digits[position] = 2 + ((termIndex + position) % 5);
      }
    });
  } else {
    const maximumLength = Math.max(...digitLengths);
    for (let position = 0; position < maximumLength; position += 1) {
      const termIndexes = digitLengths
        .map((digitLength, index) => (digitLength > position ? index : -1))
        .filter((index) => index >= 0);
      const minimumDigits = termIndexes.map((index) =>
        position === digitLengths[index] - 1 ? 1 : 0,
      );
      let remainingExtra = 9 - minimumDigits.reduce((sum, digit) => sum + digit, 0);
      termIndexes.forEach((termIndex, offset) => {
        const minimumDigit = minimumDigits[offset];
        const extra = Math.min((termIndex + position + 2) % 4, remainingExtra);
        digitsByTerm[termIndex][position] = minimumDigit + extra;
        remainingExtra -= extra;
      });
    }
  }

  return digitsByTerm.map((digits) => Number([...digits].reverse().join("")));
}

/**
 * Формирует задание на сложение по активным настройкам.
 * Принимает диапазон, настройки и необязательную историю; возвращает Problem с суммой
 * либо с индексом пропущенного слагаемого.
 */
function makeAdditionProblem(
  range: (typeof rangeOptions)[number],
  settings: AdditionSettings,
  history?: ProblemHistory,
): Problem {
  const variant = takeAdditionVariant(settings, history);
  const addendCount = settings.mode === "mixed" ? 2 : settings.addends;
  const mixedDigitLengths = settings.digitLengthMode === "different";
  const bucket = mixedDigitLengths ? undefined : takeDigitBucket(range, history);
  const digitLengths = mixedDigitLengths
    ? chooseMixedDigitLengths(settings.digitLengths, addendCount)
    : Array.from({ length: addendCount }, () => bucket!.digits);
  const answerScheduleKey = `addition-answer:${range.id}:${addendCount}:${[...digitLengths]
    .sort((left, right) => left - right)
    .join("-")}`;
  const answerCounts = history?.additionAnswerCounts.get(answerScheduleKey);
  const previousAnswer = history?.lastAdditionAnswers.get(answerScheduleKey);
  const resultCounts = history?.additionResultCounts.get(answerScheduleKey);
  const previousResult = history?.lastAdditionResults.get(answerScheduleKey);
  const isStratifiedRange = range.id === "10-99";
  const totalMinimum = digitLengths.reduce((sum, digits) => sum + 10 ** (digits - 1), 0);
  const totalMaximum = digitLengths.reduce((sum, digits) => sum + 10 ** digits - 1, 0);
  let bandMinimum = totalMinimum;
  let bandMaximum = totalMaximum;
  if (!mixedDigitLengths && bucket?.digits === 2 && addendCount === 2 && settings.mode === "custom") {
    if (settings.carry === "no") bandMaximum = 99;
    if (settings.carry === "yes") bandMinimum = 30;
  }
  const resultBandFor = (total: number) => Math.min(
    7,
    Math.max(0, Math.floor(((total - bandMinimum) / (bandMaximum - bandMinimum + 1)) * 8)),
  );
  const candidatesByOutcome = new Map<string, AdditionCandidate[]>();
  const batches = history ? 3 : 1;

  for (let batch = 0; batch < batches; batch += 1) {
    const candidatesInBatch = history ? 128 : 1;
    for (let index = 0; index < candidatesInBatch; index += 1) {
      const terms = createAdditionOperands(digitLengths, variant.carry);
      const missingAddendIndex = variant.taskKind === "missing"
        ? randomInt(0, terms.length - 1)
        : undefined;
      const total = terms.reduce((sum, term) => sum + term, 0);
      const answer = missingAddendIndex === undefined
        ? total
        : terms[missingAddendIndex];
      const outcomeKey = `${total}:${answer}`;
      const sameOutcomeCandidates = candidatesByOutcome.get(outcomeKey) ?? [];
      sameOutcomeCandidates.push({ terms, missingAddendIndex, answer, total });
      candidatesByOutcome.set(outcomeKey, sameOutcomeCandidates);
    }

    if (!history || (!isStratifiedRange && [...candidatesByOutcome.values()]
      .some((candidates) => !resultCounts?.has(candidates[0].total)))) {
      break;
    }
  }

  let availableOutcomes = [...candidatesByOutcome.values()].map((candidates) => candidates[0]);
  const unseenResults = availableOutcomes.filter((candidate) => !resultCounts?.has(candidate.total));
  if (unseenResults.length > 0) {
    availableOutcomes = unseenResults;
  } else if (resultCounts && resultCounts.size > 0) {
    const leastUsedCount = Math.min(...availableOutcomes.map((candidate) => resultCounts.get(candidate.total) ?? 0));
    availableOutcomes = availableOutcomes.filter((candidate) =>
      (resultCounts.get(candidate.total) ?? 0) === leastUsedCount,
    );
  }

  const unseenAnswers = availableOutcomes.filter((candidate) => !answerCounts?.has(candidate.answer));
  if (unseenAnswers.length > 0) {
    availableOutcomes = unseenAnswers;
  } else if (answerCounts && answerCounts.size > 0) {
    const leastUsedCount = Math.min(...availableOutcomes.map((candidate) => answerCounts.get(candidate.answer) ?? 0));
    availableOutcomes = availableOutcomes.filter((candidate) =>
      (answerCounts.get(candidate.answer) ?? 0) === leastUsedCount,
    );
  }

  let selectedResultBand: number | undefined;
  if (isStratifiedRange && availableOutcomes.length > 0) {
    const bandCounts = history?.additionResultBandCounts.get(answerScheduleKey);
    const recentBands = history?.recentAdditionResultBands.get(answerScheduleKey) ?? [];
    const previousBand = recentBands.at(-1);
    const recentBandSet = new Set(recentBands.slice(-2));
    const candidateBands = [...new Set(availableOutcomes.map((candidate) => resultBandFor(candidate.total)))];
    const preferredBands = candidateBands.filter((band) => {
      if (recentBandSet.has(band)) return false;
      if (previousBand !== undefined && Math.abs(band - previousBand) <= 1) return false;
      if (
        previousBand !== undefined &&
        ((previousBand <= 1 && band >= 6) || (previousBand >= 6 && band <= 1))
      ) return false;
      return true;
    });
    const fallbackBands = candidateBands.filter((band) => {
      if (band === previousBand) return false;
      if (previousBand !== undefined && Math.abs(band - previousBand) <= 1) return false;
      if (
        previousBand !== undefined &&
        ((previousBand <= 1 && band >= 6) || (previousBand >= 6 && band <= 1))
      ) return false;
      return true;
    });
    const finalFallbackBands = candidateBands.filter((band) => band !== previousBand);
    const usableBands = preferredBands.length > 0
      ? preferredBands
      : fallbackBands.length > 0
        ? fallbackBands
        : finalFallbackBands.length > 0
          ? finalFallbackBands
          : candidateBands;
    const leastUsedBandCount = Math.min(...usableBands.map((band) => bandCounts?.get(band) ?? 0));
    const leastUsedBands = usableBands.filter((band) => (bandCounts?.get(band) ?? 0) === leastUsedBandCount);
    selectedResultBand = leastUsedBands[randomInt(0, leastUsedBands.length - 1)];
    availableOutcomes = availableOutcomes.filter((candidate) => resultBandFor(candidate.total) === selectedResultBand);
  } else if (range.id !== "10-99") {
    // Остальные разрядности пока сохраняют прежний широкий выбор по расстоянию.
    if (previousAnswer !== undefined && availableOutcomes.length > 1) {
      const farthestDistance = Math.max(...availableOutcomes.map((candidate) => Math.abs(candidate.answer - previousAnswer)));
      availableOutcomes = availableOutcomes.filter((candidate) =>
        Math.abs(candidate.answer - previousAnswer) === farthestDistance,
      );
    }

    if (previousResult !== undefined && availableOutcomes.length > 1) {
      const farthestDistance = Math.max(...availableOutcomes.map((candidate) => Math.abs(candidate.total - previousResult)));
      availableOutcomes = availableOutcomes.filter((candidate) =>
        Math.abs(candidate.total - previousResult) === farthestDistance,
      );
    }
  }

  const recentOperandSet = new Set(
    isStratifiedRange ? history?.recentAdditionOperands.get(answerScheduleKey) ?? [] : [],
  );
  if (isStratifiedRange && history) {
    const freshOutcomes = availableOutcomes.filter((candidate) => {
      const candidates = candidatesByOutcome.get(`${candidate.total}:${candidate.answer}`) ?? [candidate];
      return candidates.some((option) => option.terms.every((term) => !recentOperandSet.has(term)));
    });
    if (freshOutcomes.length > 0) availableOutcomes = freshOutcomes;
  }

  const leadingDigitCounts = history?.additionLeadingDigitCounts.get(answerScheduleKey);
  const lastDigitCounts = history?.additionLastDigitCounts.get(answerScheduleKey);
  const answerLeadingDigitCounts = history?.additionAnswerLeadingDigitCounts.get(answerScheduleKey);
  const answerLastDigitCounts = history?.additionAnswerLastDigitCounts.get(answerScheduleKey);
  if (leadingDigitCounts || lastDigitCounts || answerLeadingDigitCounts || answerLastDigitCounts) {
    const digitUseCount = (candidate: AdditionCandidate) => {
      const resultDigits = String(candidate.total);
      const answerDigits = String(candidate.answer);
      const resultFirstDigit = Number(resultDigits[0]);
      const resultLastDigit = Number(resultDigits.at(-1));
      const answerFirstDigit = Number(answerDigits[0]);
      const answerLastDigit = Number(answerDigits.at(-1));
      return (leadingDigitCounts?.get(resultFirstDigit) ?? 0)
        + (lastDigitCounts?.get(resultLastDigit) ?? 0)
        + (answerLeadingDigitCounts?.get(answerFirstDigit) ?? 0)
        + (answerLastDigitCounts?.get(answerLastDigit) ?? 0);
    };
    const leastUsedDigitCount = Math.min(...availableOutcomes.map(digitUseCount));
    availableOutcomes = availableOutcomes.filter((candidate) => digitUseCount(candidate) === leastUsedDigitCount);
  }

  const operandCounts = isStratifiedRange ? history?.additionOperandCounts.get(answerScheduleKey) : undefined;
  const tensDigitCounts = isStratifiedRange ? history?.additionTensDigitCounts.get(answerScheduleKey) : undefined;
  const onesDigitCounts = isStratifiedRange ? history?.additionOnesDigitCounts.get(answerScheduleKey) : undefined;
  const operandVarietyScore = (candidate: AdditionCandidate) => candidate.terms.reduce((score, term) => {
    const absoluteTerm = Math.abs(term);
    const tensDigit = Math.floor(absoluteTerm / 10) % 10;
    const onesDigit = absoluteTerm % 10;
    return score
      + (operandCounts?.get(term) ?? 0) * 4
      + (recentOperandSet.has(term) ? 8 : 0)
      + (tensDigitCounts?.get(tensDigit) ?? 0)
      + (onesDigitCounts?.get(onesDigit) ?? 0);
  }, 0);
  if (isStratifiedRange && availableOutcomes.length > 0) {
    const outcomeVarietyScore = (candidate: AdditionCandidate) => {
      const candidates = candidatesByOutcome.get(`${candidate.total}:${candidate.answer}`) ?? [candidate];
      return Math.min(...candidates.map(operandVarietyScore));
    };
    const leastUsedOperands = Math.min(...availableOutcomes.map(outcomeVarietyScore));
    availableOutcomes = availableOutcomes.filter((candidate) => outcomeVarietyScore(candidate) === leastUsedOperands);
  }

  const selectedOutcome = availableOutcomes[randomInt(0, availableOutcomes.length - 1)];
  const answer = selectedOutcome.answer;
  let selectedCandidates = candidatesByOutcome.get(`${selectedOutcome.total}:${selectedOutcome.answer}`)!;
  if (isStratifiedRange && history) {
    const freshCandidates = selectedCandidates.filter((candidate) =>
      candidate.terms.every((term) => !recentOperandSet.has(term)),
    );
    if (freshCandidates.length > 0) selectedCandidates = freshCandidates;
    const leastUsedOperands = Math.min(...selectedCandidates.map(operandVarietyScore));
    selectedCandidates = selectedCandidates.filter((candidate) => operandVarietyScore(candidate) === leastUsedOperands);
  }
  const selectedCandidate = selectedCandidates[randomInt(0, selectedCandidates.length - 1)];
  const { terms, missingAddendIndex } = selectedCandidate;

  return {
    left: terms[0],
    right: terms[1],
    operation: "addition",
    answer,
    terms,
    missingAddendIndex,
    poolKey: `addition:${range.id}:${variant.taskKind}:${variant.carry}:${addendCount}:${digitLengths.join("-")}`,
    additionAnswerScheduleKey: answerScheduleKey,
    ...(!mixedDigitLengths && bucket ? {
      digitRangeKey: range.id,
      digitLength: bucket.digits,
      digitScheduleKey: bucket.scheduleKey,
    } : {}),
    ...(selectedResultBand !== undefined ? { additionResultBand: selectedResultBand } : {}),
  };
}

/**
 * Выбирает операнд для фиксированного множителя без повторов в текущем пуле.
 * Принимает диапазон, ключ пула и историю; возвращает число, разрядность и ключ расписания.
 */
function takeFixedMultiplierOperand(
  range: (typeof rangeOptions)[number],
  poolKey: string,
  history: ProblemHistory,
): { value: number; digitLength: number; digitScheduleKey?: string } {
  const buckets = getDigitBuckets(range);
  let digitPools = history.fixedMultiplierOperandBags.get(poolKey);
  const poolIsExhausted = !digitPools || [...digitPools.values()].every((values) => values.length === 0);
  if (poolIsExhausted) {
    digitPools = new Map(
      buckets.map((bucket) => [
        bucket.digits,
        shuffled(Array.from({ length: bucket.max - bucket.min + 1 }, (_, index) => bucket.min + index)),
      ]),
    );
    history.fixedMultiplierOperandBags.set(poolKey, digitPools);
  }

  const availableBuckets = buckets.filter((bucket) => (digitPools?.get(bucket.digits)?.length ?? 0) > 0);
  const bucket = takeDigitBucket(range, history, availableBuckets);
  return {
    value: digitPools!.get(bucket.digits)!.pop()!,
    digitLength: bucket.digits,
    digitScheduleKey: bucket.scheduleKey,
  };
}

/**
 * Создаёт пример на умножение с выбранным приёмом, множителем или таблицей.
 * Принимает диапазон, настройки умножения и необязательную историю; возвращает Problem.
 */
function makeMultiplicationProblem(
  range: (typeof rangeOptions)[number],
  multiplication: MultiplicationSettings,
  history?: ProblemHistory,
): Problem {
  const choices: (
    | { kind: "method"; id: MultiplicationMethodId }
    | { kind: "multiplier"; value: number }
    | { kind: "table" }
  )[] = [
    ...multiplication.methods.map((id) => ({ kind: "method" as const, id })),
    ...multiplication.multipliers.map((value) => ({ kind: "multiplier" as const, value })),
    ...(multiplication.tables.length > 0 ? [{ kind: "table" as const }] : []),
  ];

  if (choices.length === 0) {
    const bucket = takeDigitBucket(range, history);
    const left = randomInt(bucket.min, bucket.max);
    const right = randomInt(bucket.min, bucket.max);
    return {
      left,
      right,
      operation: "multiplication",
      answer: left * right,
      digitRangeKey: range.id,
      digitLength: bucket.digits,
    };
  }

  const choice = choices[randomInt(0, choices.length - 1)];
  let left: number;
  let right: number;

  if (choice.kind === "method") {
    if (choice.id === "two-digit-by-11") {
      const poolKey = "method:two-digit-by-11";
      left = history
        ? takeFromBag(history.multiplicationOperandBags, poolKey, () =>
            Array.from({ length: 90 }, (_, index) => index + 10),
          )
        : randomInt(10, 99);
      right = 11;
      const answer = Math.round((left * right + Number.EPSILON) * 100) / 100;
      return { left, right, operation: "multiplication", answer, poolKey, finitePool: true };
    } else {
      const poolKey = "method:two-digit-ending-in-1";
      const [first, second] = history
        ? takeFromBag(history.multiplicationPairBags, poolKey, () => {
            const values = Array.from({ length: 9 }, (_, index) => (index + 1) * 10 + 1);
            return values.flatMap((firstValue) => values.map((secondValue) => [firstValue, secondValue] as [number, number]));
          })
        : [randomInt(2, 9) * 10 + 1, randomInt(2, 9) * 10 + 1];
      left = first;
      right = second;
      const answer = Math.round((left * right + Number.EPSILON) * 100) / 100;
      return { left, right, operation: "multiplication", answer, poolKey, finitePool: true };
    }
  } else if (choice.kind === "multiplier") {
    const poolKey = `multiplier:${choice.value}:${range.id}`;
    const selected = history
      ? takeFixedMultiplierOperand(range, poolKey, history)
      : (() => {
          const bucket = takeDigitBucket(range, history);
          return {
            value: randomInt(bucket.min, bucket.max),
            digitLength: bucket.digits,
            digitScheduleKey: bucket.scheduleKey,
          };
        })();
    left = selected.value;
    right = choice.value;
    const answer = Math.round((left * right + Number.EPSILON) * 100) / 100;
    return {
      left,
      right,
      operation: "multiplication",
      answer,
      poolKey,
      finitePool: true,
      digitRangeKey: range.id,
      digitLength: selected.digitLength,
      digitScheduleKey: selected.digitScheduleKey,
    };
  } else {
    const tableKey = [...multiplication.tables].sort((a, b) => a - b).join(",");
    const poolKey = `tables:${tableKey}`;
    const [tableLeft, tableRight] = history
      ? takeFromBag(history.multiplicationPairBags, poolKey, () =>
          multiplication.tables.flatMap((table) =>
            Array.from({ length: 8 }, (_, index) => [index + 2, table] as [number, number]),
          ),
        )
      : [randomInt(2, 9), multiplication.tables[randomInt(0, multiplication.tables.length - 1)]];
    left = tableLeft;
    right = tableRight;
    const answer = Math.round((left * right + Number.EPSILON) * 100) / 100;
    return { left, right, operation: "multiplication", answer, poolKey, finitePool: true };
  }

  const answer = Math.round((left * right + Number.EPSILON) * 100) / 100;
  return { left, right, operation: "multiplication", answer, poolKey: `random-multiplication:${range.id}`, finitePool: false };
}

/** Форматирует число для русскоязычного примера; дробную точку заменяет запятой. */
function formatMathNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value).replace(".", ",");
}

/** Возвращает слагаемые примера или обычную пару чисел, если специального списка нет. */
function getProblemOperands(problem: Problem) {
  return problem.terms ?? [problem.left, problem.right];
}

/**
 * Собирает математическое выражение без поля ответа.
 * Принимает Problem; возвращает строку с операторами и знаком вопроса для пропущенного слагаемого.
 */
function getProblemExpression(problem: Problem) {
  if (problem.operation !== "addition") {
    return `${formatMathNumber(problem.left)} ${operationSymbols[problem.operation]} ${formatMathNumber(problem.right)}`;
  }
  const terms = getProblemOperands(problem);
  if (problem.missingAddendIndex !== undefined) {
    const visibleTerms = terms.map((term, index) =>
      index === problem.missingAddendIndex ? "?" : formatMathNumber(term),
    );
    const total = terms.reduce((sum, term) => sum + term, 0);
    return `${visibleTerms.join(" + ")} = ${formatMathNumber(total)}`;
  }
  return terms.map(formatMathNumber).join(" + ");
}

/**
 * Показывает уравнение сложения и размещает поле ответа в нужной позиции.
 * Принимает задание и необязательное поле ввода; возвращает разметку выражения.
 */
function AdditionEquation({
  problem,
  answerField,
}: {
  problem: Problem;
  answerField?: ReactNode;
}) {
  const terms = getProblemOperands(problem);
  const total = terms.reduce((sum, term) => sum + term, 0);
  const missingIndex = problem.missingAddendIndex;
  const answerSlot = <span className="addition-answer-slot" aria-hidden="true">?</span>;

  return (
    <>
      {terms.map((term, index) => (
        <span className="addition-equation-term" key={`${term}-${index}`}>
          {index === missingIndex
            ? answerField ?? answerSlot
            : <span>{formatMathNumber(term)}</span>}
          {index < terms.length - 1 && <span className="addition-equation-operator" aria-hidden="true">+</span>}
        </span>
      ))}
      <span className="addition-equation-part">
        <span className="addition-equation-operator" aria-hidden="true">=</span>
        {missingIndex === undefined
          ? answerField ?? answerSlot
          : <span>{formatMathNumber(total)}</span>}
      </span>
    </>
  );
}

/**
 * Создаёт обычный пример выбранного арифметического действия.
 * Принимает действие, диапазон и необязательную историю; возвращает корректный Problem.
 */
function makeOrdinaryProblem(
  operation: Operation,
  range: (typeof rangeOptions)[number],
  history?: ProblemHistory,
): Problem {
  const rangeSize = range.max - range.min + 1;
  if (history && rangeSize <= 100) {
    const [left, right] = takeFromBag(history.ordinaryPairBags, `ordinary:${operation}:${range.id}`, () => {
      if (operation === "division") {
        const pairs: Array<[number, number]> = [];
        for (let divisor = range.min; divisor <= range.max; divisor += 1) {
          const quotientMax = Math.floor(range.max / divisor);
          for (let quotient = 2; quotient <= quotientMax; quotient += 1) {
            pairs.push([divisor * quotient, divisor]);
          }
        }
        return pairs;
      }
      const pairs: Array<[number, number]> = [];
      for (let first = range.min; first <= range.max; first += 1) {
        for (let second = range.min; second <= range.max; second += 1) {
          if (operation !== "subtraction" || first >= second) pairs.push([first, second]);
        }
      }
      return pairs;
    });
    return {
      left,
      right,
      operation,
      answer: operation === "addition" ? left + right : operation === "subtraction" ? left - right : operation === "division" ? left / right : left * right,
      poolKey: `ordinary:${operation}:${range.id}`,
      finitePool: true,
    };
  }

  const bucket = takeDigitBucket(range, history);
  let left = randomInt(bucket.min, bucket.max);
  let right = randomInt(bucket.min, bucket.max);
  if (operation === "subtraction") {
    if (right > left) [left, right] = [right, left];
    return {
      left,
      right,
      operation,
      answer: left - right,
      poolKey: `random:${operation}:${range.id}`,
      finitePool: false,
      digitRangeKey: range.id,
      digitLength: bucket.digits,
      digitScheduleKey: bucket.scheduleKey,
    };
  }
  if (operation === "division") {
    const maxDivisor = Math.floor(bucket.max / 2);
    right = randomInt(bucket.min, maxDivisor);
    const quotient = randomInt(2, Math.floor(bucket.max / right));
    left = right * quotient;
    return {
      left,
      right,
      operation,
      answer: quotient,
      poolKey: `random:${operation}:${range.id}`,
      finitePool: false,
      digitRangeKey: range.id,
      digitLength: bucket.digits,
      digitScheduleKey: bucket.scheduleKey,
    };
  }
  return {
    left,
    right,
    operation,
    answer: operation === "addition" ? left + right : left * right,
    poolKey: `random:${operation}:${range.id}`,
    finitePool: false,
    digitRangeKey: range.id,
    digitLength: bucket.digits,
    digitScheduleKey: bucket.scheduleKey,
  };
}

/**
 * Выбирает действие и делегирует создание примера нужному генератору.
 * Принимает настройки и необязательную историю; возвращает новый Problem
 * либо выбрасывает ошибку, если все режимы выключены.
 */
function makeProblem(settings: SettingsState, history?: ProblemHistory): Problem {
  const available = operations.filter((operation) => settings.enabled[operation]);
  if (available.length === 0) {
    throw new Error("Включите хотя бы один режим, чтобы создать пример");
  }
  const scheduledOperation = takeOperation(available, history);
  const operation = scheduledOperation.operation;
  const rangeKey = settings.ranges[operation];
  const range = rangeOptions.find((item) => item.id === rangeKey) ?? rangeOptions[0];
  let problem: Problem;
  if (operation === "multiplication") {
    const hasCustomModes = settings.multiplication.methods.length > 0 ||
      settings.multiplication.multipliers.length > 0 ||
      settings.multiplication.tables.length > 0;
    problem = hasCustomModes
      ? makeMultiplicationProblem(range, settings.multiplication, history)
      : makeOrdinaryProblem(operation, range, history);
  } else if (operation === "addition") {
    problem = makeAdditionProblem(range, settings.addition, history);
  } else {
    problem = makeOrdinaryProblem(operation, range, history);
  }
  return { ...problem, operationOrderKey: scheduledOperation.operationOrderKey };
}

/**
 * Возвращает неизменный образец сложения для выбранных настроек.
 * Принимает диапазон и режим; возвращает пример для предпросмотра без случайной генерации.
 */
function createStaticAdditionPreview(rangeKey: RangeKey, settings: AdditionSettings): Problem {
  const samplesByRange: Record<RangeKey, {
    noCarry: Record<2 | 3, number[]>;
    carry: Record<2 | 3, number[]>;
  }> = {
    "1-9": {
      noCarry: { 2: [3, 2], 3: [3, 2, 1] },
      carry: { 2: [7, 8], 3: [7, 8, 6] },
    },
    "10-99": {
      noCarry: { 2: [32, 23], 3: [32, 23, 14] },
      carry: { 2: [37, 28], 3: [37, 28, 16] },
    },
    "100-999": {
      noCarry: { 2: [323, 233], 3: [323, 233, 141] },
      carry: { 2: [378, 187], 3: [378, 187, 116] },
    },
    "1000-9999": {
      noCarry: { 2: [3332, 2323], 3: [3332, 2223, 1414] },
      carry: { 2: [3778, 1877], 3: [3332, 2323, 1414] },
    },
    off: {
      noCarry: { 2: [32, 23], 3: [32, 23, 14] },
      carry: { 2: [37, 28], 3: [37, 28, 16] },
    },
  };
  const taskKind = settings.mode === "mixed" ? "missing" : settings.taskKind;
  const addendCount = settings.mode === "mixed" ? 2 : settings.addends;
  const carryKey = settings.mode === "mixed" || settings.carry !== "yes" ? "noCarry" : "carry";
  const terms = settings.digitLengthMode === "different"
    ? createStaticAdditionOperands(
        getStaticMixedDigitLengths(settings.digitLengths, addendCount),
        carryKey === "carry" ? "yes" : "no",
      )
    : samplesByRange[rangeKey][carryKey][addendCount];
  const total = terms.reduce((sum, term) => sum + term, 0);
  const missingAddendIndex = taskKind === "missing" ? 1 : undefined;

  return {
    left: terms[0],
    right: terms[1],
    operation: "addition",
    answer: missingAddendIndex === undefined ? total : terms[missingAddendIndex],
    terms,
    missingAddendIndex,
  };
}

/**
 * Строит предсказуемый образец для стартового экрана по активному режиму.
 * Принимает настройки и открытую вкладку; возвращает фиксированный пример, не влияющий на задания тренировки.
 */
function createStaticPreviewProblem(settings: SettingsState, preferredOperation: Operation): Problem {
  const operation = settings.enabled[preferredOperation]
    ? preferredOperation
    : operations.find((candidate) => settings.enabled[candidate]) ?? "addition";
  const range = rangeOptions.find((option) => option.id === settings.ranges[operation]) ?? rangeOptions[0];

  if (operation === "addition") {
    return createStaticAdditionPreview(range.id, settings.addition);
  }

  const samplesByRange: Record<RangeKey, {
    subtraction: [number, number];
    multiplication: [number, number];
    division: [number, number];
  }> = {
    "1-9": { subtraction: [8, 3], multiplication: [6, 7], division: [8, 2] },
    "10-99": { subtraction: [64, 27], multiplication: [24, 13], division: [84, 7] },
    "100-999": { subtraction: [684, 257], multiplication: [124, 13], division: [672, 8] },
    "1000-9999": { subtraction: [6841, 2759], multiplication: [1124, 13], division: [6720, 8] },
    off: { subtraction: [64, 27], multiplication: [24, 13], division: [84, 7] },
  };
  let [left, right] = samplesByRange[range.id][operation];

  if (operation === "multiplication") {
    const selectedMethod = settings.multiplication.methods[0];
    if (selectedMethod === "two-digit-by-11") {
      [left, right] = [24, 11];
    } else if (selectedMethod === "two-digit-ending-in-1") {
      [left, right] = [21, 31];
    } else if (settings.multiplication.multipliers.length > 0) {
      right = settings.multiplication.multipliers[0];
    } else if (settings.multiplication.tables.length > 0) {
      left = 7;
      right = settings.multiplication.tables[0];
    }
  }

  return {
    left,
    right,
    operation,
    answer: operation === "subtraction"
      ? left - right
      : operation === "division"
        ? left / right
        : left * right,
  };
}

/** Создаёт ключ примера для поиска повторов; принимает Problem и возвращает строковый ключ. */
function problemKey(problem: Problem) {
  const terms = problem.terms?.join(",") ?? `${problem.left},${problem.right}`;
  return `${problem.operation}:${terms}:${problem.missingAddendIndex ?? "sum"}`;
}

/**
 * Запоминает пример и обновляет короткую историю последних заданий.
 * Принимает пример и изменяемую историю; результатом является обновлённая история.
 */
function rememberProblem(problem: Problem, history: ProblemHistory) {
  const key = problemKey(problem);
  history.lastOperation = problem.operation;
  if (problem.operation === "addition" && problem.additionAnswerScheduleKey) {
    const answerCounts = history.additionAnswerCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    answerCounts.set(problem.answer, (answerCounts.get(problem.answer) ?? 0) + 1);
    history.additionAnswerCounts.set(problem.additionAnswerScheduleKey, answerCounts);
    history.lastAdditionAnswers.set(problem.additionAnswerScheduleKey, problem.answer);
    const result = getProblemOperands(problem).reduce((sum, term) => sum + term, 0);
    const resultCounts = history.additionResultCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    resultCounts.set(result, (resultCounts.get(result) ?? 0) + 1);
    history.additionResultCounts.set(problem.additionAnswerScheduleKey, resultCounts);
    history.lastAdditionResults.set(problem.additionAnswerScheduleKey, result);
    const resultDigits = String(result);
    const firstDigit = Number(resultDigits[0]);
    const lastDigit = Number(resultDigits.at(-1));
    const leadingDigitCounts = history.additionLeadingDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    leadingDigitCounts.set(firstDigit, (leadingDigitCounts.get(firstDigit) ?? 0) + 1);
    history.additionLeadingDigitCounts.set(problem.additionAnswerScheduleKey, leadingDigitCounts);
    const lastDigitCounts = history.additionLastDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    lastDigitCounts.set(lastDigit, (lastDigitCounts.get(lastDigit) ?? 0) + 1);
    history.additionLastDigitCounts.set(problem.additionAnswerScheduleKey, lastDigitCounts);
    const answerDigits = String(problem.answer);
    const answerFirstDigit = Number(answerDigits[0]);
    const answerLastDigit = Number(answerDigits.at(-1));
    const answerLeadingDigitCounts = history.additionAnswerLeadingDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    answerLeadingDigitCounts.set(answerFirstDigit, (answerLeadingDigitCounts.get(answerFirstDigit) ?? 0) + 1);
    history.additionAnswerLeadingDigitCounts.set(problem.additionAnswerScheduleKey, answerLeadingDigitCounts);
    const answerLastDigitCounts = history.additionAnswerLastDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
    answerLastDigitCounts.set(answerLastDigit, (answerLastDigitCounts.get(answerLastDigit) ?? 0) + 1);
    history.additionAnswerLastDigitCounts.set(problem.additionAnswerScheduleKey, answerLastDigitCounts);
    if (problem.additionResultBand !== undefined) {
      const bandCounts = history.additionResultBandCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
      bandCounts.set(problem.additionResultBand, (bandCounts.get(problem.additionResultBand) ?? 0) + 1);
      history.additionResultBandCounts.set(problem.additionAnswerScheduleKey, bandCounts);
      const recentBands = history.recentAdditionResultBands.get(problem.additionAnswerScheduleKey) ?? [];
      recentBands.push(problem.additionResultBand);
      if (recentBands.length > 2) recentBands.shift();
      history.recentAdditionResultBands.set(problem.additionAnswerScheduleKey, recentBands);
    }
    if (problem.additionAnswerScheduleKey.startsWith("addition-answer:10-99:")) {
      const operands = getProblemOperands(problem);
      const operandCounts = history.additionOperandCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
      const tensDigitCounts = history.additionTensDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
      const onesDigitCounts = history.additionOnesDigitCounts.get(problem.additionAnswerScheduleKey) ?? new Map<number, number>();
      for (const term of operands) {
        const absoluteTerm = Math.abs(term);
        const tensDigit = Math.floor(absoluteTerm / 10) % 10;
        const onesDigit = absoluteTerm % 10;
        operandCounts.set(term, (operandCounts.get(term) ?? 0) + 1);
        tensDigitCounts.set(tensDigit, (tensDigitCounts.get(tensDigit) ?? 0) + 1);
        onesDigitCounts.set(onesDigit, (onesDigitCounts.get(onesDigit) ?? 0) + 1);
      }
      history.additionOperandCounts.set(problem.additionAnswerScheduleKey, operandCounts);
      history.additionTensDigitCounts.set(problem.additionAnswerScheduleKey, tensDigitCounts);
      history.additionOnesDigitCounts.set(problem.additionAnswerScheduleKey, onesDigitCounts);
      const recentOperands = history.recentAdditionOperands.get(problem.additionAnswerScheduleKey) ?? [];
      recentOperands.push(...operands);
      if (recentOperands.length > 8) recentOperands.splice(0, recentOperands.length - 8);
      history.recentAdditionOperands.set(problem.additionAnswerScheduleKey, recentOperands);
    }
  }
  history.recentKeys.push(key);
  history.recentKeySet.add(key);
  history.recentPoolKeys.set(key, problem.poolKey ?? null);
  if (problem.digitRangeKey && problem.digitLength !== undefined) {
    history.lastDigitLengths.set(problem.digitRangeKey, problem.digitLength);
  }
  if (history.recentKeys.length > 20) {
    const oldest = history.recentKeys.shift();
    if (oldest && !history.recentKeys.includes(oldest)) {
      history.recentKeySet.delete(oldest);
      history.recentPoolKeys.delete(oldest);
    }
  }
}

/** Возвращает выбранное действие в пул, если кандидат был отклонён как повтор. */
function restoreOperation(problem: Problem, history: ProblemHistory) {
  if (!problem.operationOrderKey) return;
  const bag = history.operationOrderBags.get(problem.operationOrderKey);
  if (bag) bag.push(problem.operation);
}

/** Возвращает корзину разрядности в пул после отклонения повторного задания. */
function restoreDigitBucket(problem: Problem, history: ProblemHistory) {
  if (!problem.digitScheduleKey || !problem.digitRangeKey || problem.digitLength === undefined) return;
  const range = rangeOptions.find((option) => option.id === problem.digitRangeKey);
  const bucket = range && getDigitBuckets(range).find((item) => item.digits === problem.digitLength);
  const bag = history.digitLengthBags.get(problem.digitScheduleKey);
  if (bucket && bag) bag.push(bucket);
}

/**
 * Генерирует следующий пример и пытается избежать недавних повторов.
 * Принимает текущие настройки и историю; возвращает новый запомненный Problem.
 */
function makeNextProblem(settings: SettingsState, history: ProblemHistory) {
  let candidate = makeProblem(settings, history);
  for (let attempt = 0; attempt < 24 && history.recentKeySet.has(problemKey(candidate)); attempt += 1) {
    const key = problemKey(candidate);
    if (candidate.finitePool && history.recentPoolKeys.get(key) === (candidate.poolKey ?? null)) break;
    restoreOperation(candidate, history);
    restoreDigitBucket(candidate, history);
    candidate = makeProblem(settings, history);
  }
  rememberProblem(candidate, history);
  return candidate;
}

/** Сериализует только настройки, влияющие на генерацию; возвращает ключ для сравнения снимков. */
function problemSettingsKey(settings: SettingsState) {
  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  return JSON.stringify({
    enabledOperations,
    ranges: enabledOperations.map((operation) => [operation, settings.ranges[operation]]),
    addition: settings.enabled.addition ? settings.addition : null,
    multiplication: settings.enabled.multiplication ? settings.multiplication : null,
  });
}

/** Преобразует число секунд в формат М:СС; принимает длительность и возвращает строку таймера. */
function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Показывает короткий статус сохранения выбранного раздела настроек. */
/**
 * Показывает краткий статус сохранения раздела настроек.
 * Принимает раздел и необязательный результат; возвращает текст статуса либо ничего.
 */
function SaveNotice({ section, status }: { section: SaveSection; status?: SaveStatus }) {
  if (!status) return null;
  return (
    <span className={`save-state ${status}`} role="status" aria-live="polite" data-testid={`status-saved-${section}`}>
      {status === "saved" ? "Сохранено" : "Не сохранено"}
    </span>
  );
}

/**
 * Управляет настройками и ходом арифметической тренировки.
 * Принимает данные через браузерное хранилище и действия пользователя;
 * возвращает экран подготовки, настроек или решения примеров.
 */
function ArithmeticPage() {
  // Состояние экрана, пользовательских настроек, примеров и результатов занятия.
  const [restoredPracticeSession] = useState(readStoredPracticeSession);
  const shouldRestoreSettingsOpen = hasSettingsPanelQuery();
  const [settings, setSettings] = useState<SettingsState>(readSettings);
  const settingsRef = useRef(settings);
  const [saveStatuses, setSaveStatuses] = useState<SaveStatusBySection>({});
  const [settingsOpen, setSettingsOpen] = useState(shouldRestoreSettingsOpen);
  const [practiceHelpOpen, setPracticeHelpOpen] = useState(false);
  const resumeAfterPracticeHelpRef = useRef(false);
  const [selectedTab, setSelectedTab] = useState<Operation>("addition");
  const additionPreviewAddendCount = settings.addition.mode === "mixed" ? 2 : settings.addition.addends;
  const additionPreviewProblem = useMemo(
    () => createStaticAdditionPreview(
      settings.ranges.addition,
      { ...settings.addition, digitLengthMode: "same" },
    ),
    [
      additionPreviewAddendCount,
      settings.addition.addends,
      settings.addition.carry,
      settings.addition.mode,
      settings.addition.taskKind,
      settings.ranges.addition,
    ],
  );
  const previewProblem = useMemo(
    () => createStaticPreviewProblem(settings, selectedTab),
    [selectedTab, settings],
  );
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });
  const [openRange, setOpenRange] = useState(false);
  const [menuDirection, setMenuDirection] = useState<"up" | "down">("down");
  const [rangeMenuMaxHeight, setRangeMenuMaxHeight] = useState(rangeMenuOptions.length * 58);
  const [numberRangeHighlighted, setNumberRangeHighlighted] = useState(false);
  const [openTimer, setOpenTimer] = useState(false);
  const [timerMenuDirection, setTimerMenuDirection] = useState<"up" | "down">("down");
  const [timerMenuMaxHeight, setTimerMenuMaxHeight] = useState(320);
  const [started, setStarted] = useState(() => restoredPracticeSession?.started ?? false);
  const [paused, setPaused] = useState(() => restoredPracticeSession?.paused ?? false);
  const [elapsed, setElapsed] = useState(() => restoredPracticeSession?.elapsed ?? 0);
  const [remaining, setRemaining] = useState(() => restoredPracticeSession?.remaining ?? 30);
  const remainingRef = useRef(restoredPracticeSession?.remaining ?? 30);
  const [hasTouchKeypad, setHasTouchKeypad] = useState(() =>
    window.matchMedia(touchAnswerKeypadMediaQuery).matches,
  );
  const [isCompactTouchLandscape, setIsCompactTouchLandscape] = useState(() =>
    window.matchMedia(compactTouchLandscapeMediaQuery).matches,
  );
  const [correct, setCorrect] = useState(() => restoredPracticeSession?.correct ?? 0);
  const [incorrect, setIncorrect] = useState(() => restoredPracticeSession?.incorrect ?? 0);
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback>(null);
  const problemHistoryRef = useRef<ProblemHistory>(createProblemHistory());
  const restoredProblemSeededRef = useRef(false);
  if (restoredPracticeSession && !restoredProblemSeededRef.current) {
    rememberProblem(restoredPracticeSession.problem, problemHistoryRef.current);
    restoredProblemSeededRef.current = true;
  }
  const [problem, setProblem] = useState<Problem>(() => restoredPracticeSession?.problem ?? makeProblem(initialSettings));
  const [answer, setAnswer] = useState(() => restoredPracticeSession?.answer ?? "");
  const resumeAfterSettingsRef = useRef(
    shouldRestoreSettingsOpen ? restoredPracticeSession?.resumeAfterSettings ?? false : false,
  );
  const problemSettingsAtOpenRef = useRef<string | null>(null);
  const answerTimesAtOpenRef = useRef<AnswerTimes | null>(null);

  // Ссылки нужны для доступа к элементам интерфейса и таймерам между рендерами.
  const tabsRef = useRef<HTMLDivElement>(null);
  const rangeButtonRef = useRef<HTMLButtonElement>(null);
  const numberRangeCaptionRef = useRef<HTMLDivElement>(null);
  const additionDigitLengthControlRef = useRef<HTMLDivElement>(null);
  const additionDigitModeContentRef = useRef<HTMLDivElement>(null);
  const additionExampleCardRef = useRef<HTMLDivElement>(null);
  const pendingDigitLengthScrollRef = useRef<{ top: number; contentHeight: number } | null>(null);
  const pendingAdditionModeScrollRef = useRef<{
    scrollY: number;
    maxScroll: number;
    isAtBottom: boolean;
    smoothOnDesktop: boolean;
    exampleTop: number | null;
  } | null>(null);
  const additionModeScrollCleanupRef = useRef<(() => void) | null>(null);
  const digitLengthTransitionCleanupRef = useRef<(() => void) | null>(null);
  const rangeControlRef = useRef<HTMLDivElement>(null);
  const rangeMenuRef = useRef<HTMLDivElement>(null);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const timerControlRef = useRef<HTMLDivElement>(null);
  const timerMenuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const enterKeyHeldRef = useRef(false);
  const hasUserFocusedAnswerRef = useRef(false);
  const wasCompactTouchLandscapeRef = useRef(false);
  const landscapeRestoreScrollRef = useRef<number | null>(null);
  const practiceExerciseRef = useRef<HTMLElement>(null);
  const answerAdvanceTimerRef = useRef<number | undefined>(undefined);
  const saveStatusTimersRef = useRef<Partial<Record<SaveSection, number>>>({});
  const numberRangeHighlightTimerRef = useRef<number | undefined>(undefined);
  const numberRangeHighlightStartTimerRef = useRef<number | undefined>(undefined);
  const numberRangeScrollCleanupRef = useRef<(() => void) | null>(null);

  // Синхронизирует актуальные настройки для отложенных обработчиков.
  useLayoutEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Сохраняет положение переключателя разрядности после изменения высоты страницы.
  useLayoutEffect(() => {
    const pendingPosition = pendingDigitLengthScrollRef.current;
    if (!pendingPosition) return;
    pendingDigitLengthScrollRef.current = null;

    const control = additionDigitLengthControlRef.current;
    const content = additionDigitModeContentRef.current;
    if (!control || !content) return;

    const nextHeight = content.getBoundingClientRect().height;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const touchOptimizedViewport = window.matchMedia("(max-width: 680px), (pointer: coarse)").matches;
    const shouldAnimate =
      !reduceMotion &&
      !touchOptimizedViewport &&
      Math.abs(nextHeight - pendingPosition.contentHeight) > 1;

    if (shouldAnimate) {
      content.style.transition = "none";
      content.style.overflow = "hidden";
      content.style.height = `${pendingPosition.contentHeight}px`;
      void content.offsetHeight;
    }

    const currentTop = control.getBoundingClientRect().top;
    const scrollAdjustment = currentTop - pendingPosition.top;
    if (Math.abs(scrollAdjustment) > 1) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const targetScroll = Math.max(0, Math.min(maxScroll, window.scrollY + scrollAdjustment));
      window.scrollTo({ top: targetScroll, behavior: "auto" });
    }

    if (shouldAnimate) {
      let timeoutId: number | undefined;
      let frameId: number | undefined;
      const cleanup = () => {
        if (frameId !== undefined) window.cancelAnimationFrame(frameId);
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        content.removeEventListener("transitionend", finish);
      };
      const finish = () => {
        cleanup();
        content.style.height = "";
        content.style.overflow = "";
        content.style.transition = "";
        if (digitLengthTransitionCleanupRef.current === cleanup) {
          digitLengthTransitionCleanupRef.current = null;
        }

        const finalRect = control.getBoundingClientRect();
        if (finalRect.top < 0 || finalRect.bottom > window.innerHeight) {
          control.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
          });
        }
      };
      content.addEventListener("transitionend", finish);
      digitLengthTransitionCleanupRef.current = cleanup;
      frameId = window.requestAnimationFrame(() => {
        content.style.transition = "height 220ms ease";
        content.style.height = `${nextHeight}px`;
      });
      timeoutId = window.setTimeout(finish, 300);
    } else {
      const adjustedRect = control.getBoundingClientRect();
      if (adjustedRect.top < 0 || adjustedRect.bottom > window.innerHeight) {
        control.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "nearest",
        });
      }
    }
  }, [settings.addition.digitLengthMode]);

  // При сворачивании настроек состава сохраняет положение прокрутки и плавно доходит до нового конца страницы.
  useLayoutEffect(() => {
    const pending = pendingAdditionModeScrollRef.current;
    pendingAdditionModeScrollRef.current = null;
    if (!pending) return undefined;

    const exampleCard = additionExampleCardRef.current;
    const currentExampleTop = exampleCard?.getBoundingClientRect().top;
    const collapsedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const lostScrollRange = Math.max(0, pending.maxScroll - collapsedMaxScroll);

    if (pending.smoothOnDesktop && pending.isAtBottom && lostScrollRange > 1) {
      const spacer = document.createElement("div");
      spacer.setAttribute("aria-hidden", "true");
      spacer.style.cssText = `display:block;height:${lostScrollRange}px;visibility:hidden;pointer-events:none;`;
      document.body.appendChild(spacer);

      const targetScroll = Math.min(
        collapsedMaxScroll,
        Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
      );
      window.scrollTo({ top: Math.min(pending.scrollY, document.documentElement.scrollHeight), behavior: "auto" });

      let frameId: number | undefined;
      let timeoutId: number | undefined;
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        if (frameId !== undefined) window.cancelAnimationFrame(frameId);
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        window.removeEventListener("scrollend", finish);
        window.removeEventListener("wheel", cancel);
        window.removeEventListener("pointerdown", cancel);
        window.removeEventListener("keydown", cancel);
        spacer.remove();
        if (additionModeScrollCleanupRef.current === cleanup) {
          additionModeScrollCleanupRef.current = null;
        }
      };
      const finish = () => {
        if (Math.abs(window.scrollY - targetScroll) > 2) return;
        cleanup();
      };
      const cancel = () => cleanup();

      additionModeScrollCleanupRef.current?.();
      additionModeScrollCleanupRef.current = cleanup;
      window.addEventListener("scrollend", finish);
      window.addEventListener("wheel", cancel, { passive: true });
      window.addEventListener("pointerdown", cancel, { passive: true });
      window.addEventListener("keydown", cancel);
      frameId = window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetScroll, behavior: "smooth" });
        timeoutId = window.setTimeout(() => {
          if (Math.abs(window.scrollY - targetScroll) > 2) {
            window.scrollTo({ top: targetScroll, behavior: "auto" });
          }
          cleanup();
        }, 1200);
      });
      return cleanup;
    }

    if (pending.exampleTop === null || currentExampleTop === undefined) return undefined;
    const scrollAdjustment = currentExampleTop - pending.exampleTop;
    if (Math.abs(scrollAdjustment) <= 1) return undefined;

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const targetScroll = Math.max(0, Math.min(maxScroll, window.scrollY + scrollAdjustment));
    window.scrollTo({ top: targetScroll, behavior: "auto" });
    return undefined;
  }, [settings.addition.mode]);

  // Определяет сенсорный экран и компактную альбомную ориентацию для клавиатуры ответа.
  useEffect(() => {
    const touchMedia = window.matchMedia(touchAnswerKeypadMediaQuery);
    const landscapeMedia = window.matchMedia(compactTouchLandscapeMediaQuery);
    const updateKeypadLayout = () => {
      setHasTouchKeypad(touchMedia.matches);
      setIsCompactTouchLandscape(landscapeMedia.matches);
    };
    updateKeypadLayout();
    touchMedia.addEventListener("change", updateKeypadLayout);
    landscapeMedia.addEventListener("change", updateKeypadLayout);
    return () => {
      touchMedia.removeEventListener("change", updateKeypadLayout);
      landscapeMedia.removeEventListener("change", updateKeypadLayout);
    };
  }, []);

  // При повороте сенсорного устройства удерживает поле ответа в видимой области.
  useEffect(() => {
    if (!started || !hasTouchKeypad) {
      wasCompactTouchLandscapeRef.current = false;
      landscapeRestoreScrollRef.current = null;
      return;
    }

    if (isCompactTouchLandscape) {
      if (!wasCompactTouchLandscapeRef.current) {
        landscapeRestoreScrollRef.current = window.scrollY;
      }
      wasCompactTouchLandscapeRef.current = true;
      if (settingsOpen) return;

      const frame = window.requestAnimationFrame(() => {
        inputRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (wasCompactTouchLandscapeRef.current) {
      wasCompactTouchLandscapeRef.current = false;
      const restoreScroll = landscapeRestoreScrollRef.current;
      landscapeRestoreScrollRef.current = null;
      if (restoreScroll !== null) window.scrollTo({ top: restoreScroll, behavior: "auto" });
    }
    return undefined;
  }, [started, hasTouchKeypad, isCompactTouchLandscape, settingsOpen]);

  // Сохраняет прогресс текущей тренировки, чтобы восстановить его после обновления страницы.
  useEffect(() => {
    if (!started) {
      clearStoredPracticeSession();
      return;
    }
    if (answerFeedback === "correct") return;

    const snapshot: StoredPracticeSession = {
      version: 1,
      started: true,
      paused,
      resumeAfterSettings: settingsOpen && resumeAfterSettingsRef.current,
      problem,
      answer,
      elapsed,
      remaining,
      correct,
      incorrect,
    };
    try {
      sessionStorage.setItem(practiceSessionStorageKey, JSON.stringify(snapshot));
    } catch {
      // Тренировка продолжает работать, даже если браузер запретил хранилище.
    }
  }, [started, paused, settingsOpen, problem, answer, elapsed, remaining, correct, incorrect, answerFeedback]);

  // Очищает снимок сессии при окончательном уходе со страницы тренировки.
  useEffect(() => () => clearStoredPracticeSession(), []);

  // Убирает временную подсветку ошибочного или пропущенного ответа через две секунды.
  useEffect(() => {
    if (answerFeedback !== "incorrect" && answerFeedback !== "skipped") return;
    const timer = window.setTimeout(() => setAnswerFeedback(null), 2000);
    return () => window.clearTimeout(timer);
  }, [answerFeedback, problem]);

  // Возвращает фокус в поле ответа только тогда, когда это уместно для текущего устройства.
  useLayoutEffect(() => {
    if (!started || paused || settingsOpen || answerFeedback === "correct") return;
    const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    if (isTouchDevice && !hasUserFocusedAnswerRef.current) return;
    inputRef.current?.focus();
  }, [started, paused, settingsOpen, problem, answerFeedback]);

  // Выравнивает индикатор активной вкладки после изменения ширины вкладок или окна.
  useLayoutEffect(() => {
    const tabsElement = tabsRef.current;
    if (!settingsOpen || !tabsElement) return;

    const updateIndicator = () => {
      const selectedButton = tabsElement.querySelector<HTMLButtonElement>(".tab.selected");
      if (!selectedButton) return;
      setTabIndicator({ left: selectedButton.offsetLeft, width: selectedButton.offsetWidth });
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(tabsElement);
    const selectedButton = tabsElement.querySelector<HTMLButtonElement>(".tab.selected");
    if (selectedButton) observer.observe(selectedButton);
    window.addEventListener("resize", updateIndicator);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [selectedTab, settingsOpen]);

  // Удаляет отложенные таймеры при размонтировании, чтобы не обновлять закрытый экран.
  useEffect(() => () => {
    digitLengthTransitionCleanupRef.current?.();
    digitLengthTransitionCleanupRef.current = null;
    Object.values(saveStatusTimersRef.current).forEach((timer) => {
      if (timer !== undefined) window.clearTimeout(timer);
    });
    if (numberRangeHighlightTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightTimerRef.current);
    if (numberRangeHighlightStartTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightStartTimerRef.current);
    numberRangeScrollCleanupRef.current?.();
    numberRangeScrollCleanupRef.current = null;
    if (answerAdvanceTimerRef.current !== undefined) window.clearTimeout(answerAdvanceTimerRef.current);
  }, []);

  // Переключает паузу пробелом, не перехватывая ввод в полях и действия элементов управления.
  useEffect(() => {
    if (!started || settingsOpen || practiceHelpOpen) return;

    const togglePauseWithSpace = (event: KeyboardEvent) => {
      if (
        (event.code !== "Space" && event.key !== " ") ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement) {
        const isAnswerInput = target.matches('[data-testid="input-answer"]');
        const isInteractiveControl = target.closest("button, a, select, textarea, [role='button'], [role='link']") || target.isContentEditable;
        if (isInteractiveControl || (target instanceof HTMLInputElement && !isAnswerInput)) return;
      }

      event.preventDefault();
      if (paused) {
        setPaused(false);
      } else {
        setPaused(true);
      }
    };

    window.addEventListener("keydown", togglePauseWithSpace);
    return () => window.removeEventListener("keydown", togglePauseWithSpace);
  }, [started, settingsOpen, practiceHelpOpen, paused]);

  // Сбрасывает защёлку Enter даже если поле ответа потеряло фокус во время пропуска.
  useEffect(() => {
    const releaseEnter = (event: KeyboardEvent) => {
      if (event.key === "Enter") enterKeyHeldRef.current = false;
    };
    const releaseAllKeys = () => {
      enterKeyHeldRef.current = false;
    };
    window.addEventListener("keyup", releaseEnter);
    window.addEventListener("blur", releaseAllKeys);
    return () => {
      window.removeEventListener("keyup", releaseEnter);
      window.removeEventListener("blur", releaseAllKeys);
    };
  }, []);

  // Закрывает выпадающие меню по клику вне них или нажатию Escape.
  useEffect(() => {
    if (!openTimer && !openRange) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (openTimer && timerControlRef.current && !timerControlRef.current.contains(event.target as Node)) {
        setOpenTimer(false);
      }
      if (openRange && rangeControlRef.current && !rangeControlRef.current.contains(event.target as Node)) {
        setOpenRange(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenTimer(false);
        setOpenRange(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openRange, openTimer]);

  // Прокручивает список времени к выбранному значению при открытии меню.
  useEffect(() => {
    const menu = timerMenuRef.current;
    if (!openTimer || !menu) return;
    const selectedIndex = answerTimeOptions.findIndex((option) => option.value === settings.answerTimes[selectedTab]);
    const rowHeight = 40;
    if (timerMenuDirection === "up") {
      const reversedIndex = answerTimeOptions.length - 1 - Math.max(0, selectedIndex);
      menu.scrollTop = Math.max(0, reversedIndex * rowHeight - (menu.clientHeight - rowHeight));
    } else {
      menu.scrollTop = Math.max(0, selectedIndex * rowHeight);
    }
  }, [openTimer, selectedTab, settings.answerTimes, timerMenuDirection]);

  // Считает общее время занятия, пока оно активно и не поставлено на паузу.
  useEffect(() => {
    if (!started || paused || settingsOpen) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, paused, settingsOpen]);

  // Считает время на текущий ответ и автоматически отмечает истечение лимита как ошибку.
  useEffect(() => {
    if (!started || paused || settingsOpen || answerFeedback === "correct") return;
    const answerTime = settings.answerTimes[problem.operation];
    if (answerTime === null) return;
    const timer = window.setInterval(() => {
      const nextRemaining = remainingRef.current - 1;
      if (nextRemaining <= 0) {
        setIncorrect((count) => count + 1);
        setAnswerFeedback("incorrect");
        const nextProblem = makeNextProblem(settings, problemHistoryRef.current);
        setProblem(nextProblem);
        setAnswer("");
        setAnswerTimeRemaining(settings.answerTimes[nextProblem.operation] ?? 30);
      } else {
        setAnswerTimeRemaining(nextRemaining);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, paused, settingsOpen, settings, problem, answerFeedback]);

  // Вычисляет подписи, прогресс и признаки, зависящие от текущих настроек и примера.
  const currentRange = settings.ranges[selectedTab];
  const currentRangeLabel = rangeOptions.find((option) => option.id === currentRange)?.display ?? "1–9";
  const currentAnswerTime = settings.answerTimes[problem.operation];
  const answerDuration = currentAnswerTime ?? 30;
  const progress = currentAnswerTime === null ? 1 : Math.max(0, Math.min(1, remaining / answerDuration));
  const enabledOperationCount = operations.filter((operation) => settings.enabled[operation]).length;
  const hasEnabledOperation = enabledOperationCount > 0;
  const isLastEnabledOperation = (operation: Operation) =>
    settings.enabled[operation] && enabledOperationCount === 1;
  const hasCustomMultiplicationModes =
    settings.multiplication.methods.length > 0 ||
    settings.multiplication.multipliers.length > 0 ||
    settings.multiplication.tables.length > 0;
  const hasFixedMultipliers = settings.multiplication.multipliers.length > 0;
  const hasTableOrMethodSelection = settings.multiplication.methods.length > 0 || settings.multiplication.tables.length > 0;
  const multiplicationRangeHint = hasFixedMultipliers
    ? hasTableOrMethodSelection
      ? "Диапазон действует только на ×N"
      : "Диапазон только для числа слева"
    : hasTableOrMethodSelection
      ? "Таблицы и приёмы используют свои числа"
      : "Диапазон обоих чисел";
  const allMultiplicationTablesSelected = multiplicationTableOptions.every((value) =>
    settings.multiplication.tables.includes(value),
  );
  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  const enabledAnswerTimes = enabledOperations.map((operation) => settings.answerTimes[operation]);
  const hasDifferentAnswerTimes = enabledAnswerTimes.some((time) => time !== enabledAnswerTimes[0]);
  const launchAnswerTime = !hasEnabledOperation
    ? "—"
    : hasDifferentAnswerTimes
      ? "По режиму"
      : enabledAnswerTimes[0] === null
        ? "Без лимита"
        : `${enabledAnswerTimes[0]} сек`;
  const launchAnswerTimeHint = !hasEnabledOperation
    ? "Включите режим"
    : hasDifferentAnswerTimes
      ? "Отдельно для каждого режима"
      : enabledAnswerTimes[0] === null
        ? "Без ограничения"
        : "На один пример";
  const previewExpression = getProblemExpression(previewProblem);
  const problemExpression = getProblemExpression(problem);
  const hasLongEquation = problemExpression.length > 10 || String(Math.abs(problem.answer)).length > 4;

  // При открытии списка чисел показывает выбранную строку.
  useEffect(() => {
    const menu = rangeMenuRef.current;
    if (!openRange || !menu) return;
    const selectedIndex = rangeMenuOptions.findIndex((option) => option.id === currentRange);
    const rowHeight = 58;
    menu.scrollTop = Math.max(0, selectedIndex * rowHeight);
  }, [currentRange, menuDirection, openRange]);

  /** Открывает настройки с паузой или применяет изменения и возвращает к занятию. */
  function toggleSettings() {
    cancelNumberRangeScrollWait();
    if (numberRangeHighlightTimerRef.current !== undefined) {
      window.clearTimeout(numberRangeHighlightTimerRef.current);
      numberRangeHighlightTimerRef.current = undefined;
    }
    setNumberRangeHighlighted(false);
    if (!settingsOpen) {
      resumeAfterSettingsRef.current = started && !paused;
      problemSettingsAtOpenRef.current = problemSettingsKey(settings);
      answerTimesAtOpenRef.current = { ...settings.answerTimes };
      if (started && !paused) setPaused(true);
      syncSettingsPanelQuery(true);
      setSettingsOpen(true);
    } else {
      const practiceSettingsChanged = problemSettingsAtOpenRef.current !== problemSettingsKey(settings);
      const currentProblemTimerChanged =
        answerTimesAtOpenRef.current?.[problem.operation] !== settings.answerTimes[problem.operation];
      if (started && practiceSettingsChanged && hasEnabledOperation) {
        const nextProblem = makeNextProblem(settings, problemHistoryRef.current);
        setProblem(nextProblem);
        setAnswer("");
        setAnswerTimeRemaining(settings.answerTimes[nextProblem.operation] ?? 30);
      } else if (started && currentProblemTimerChanged) {
        setAnswerTimeRemaining(settings.answerTimes[problem.operation] ?? 30);
      }
      problemSettingsAtOpenRef.current = null;
      answerTimesAtOpenRef.current = null;
      syncSettingsPanelQuery(false);
      setSettingsOpen(false);
      if (resumeAfterSettingsRef.current) setPaused(false);
      resumeAfterSettingsRef.current = false;
    }
    setOpenRange(false);
    setOpenTimer(false);
  }

  /** Открывает подсказку на паузе и при закрытии восстанавливает прежнее состояние занятия. */
  function setPracticeHelpDialogOpen(open: boolean) {
    if (open === practiceHelpOpen) return;
    if (open) {
      resumeAfterPracticeHelpRef.current = started && !paused;
      if (resumeAfterPracticeHelpRef.current) setPaused(true);
      setPracticeHelpOpen(true);
      return;
    }

    setPracticeHelpOpen(false);
    if (resumeAfterPracticeHelpRef.current) setPaused(false);
    resumeAfterPracticeHelpRef.current = false;
  }

  /** Обновляет остаток времени синхронно в состоянии и ссылке таймера. */
  function setAnswerTimeRemaining(seconds: number) {
    remainingRef.current = seconds;
    setRemaining(seconds);
  }

  /** Останавливает и удаляет отложенное сообщение о сохранении раздела настроек. */
  function clearSaveStatusTimer(section: SaveSection) {
    const timer = saveStatusTimersRef.current[section];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete saveStatusTimersRef.current[section];
    }
  }

  /** Показывает краткое подтверждение сохранения и скрывает его через две секунды. */
  function setSavedStatus(section: SaveSection) {
    clearSaveStatusTimer(section);
    setSaveStatuses((current) => {
      const next = { ...current, [section]: "saved" as const };
      for (const sectionName of ["mode", "numbers", "timer"] as const) {
        if (next[sectionName] === "error") delete next[sectionName];
      }
      return next;
    });
    saveStatusTimersRef.current[section] = window.setTimeout(() => {
      setSaveStatuses((current) => {
        if (current[section] !== "saved") return current;
        const next = { ...current };
        delete next[section];
        return next;
      });
      delete saveStatusTimersRef.current[section];
    }, 2000);
  }

  /**
   * Сохраняет настройки в состоянии и localStorage.
   * Принимает обновлённый объект и раздел; показывает статус успеха или ошибки сохранения.
   */
  function updateSettings(next: SettingsState, section: SaveSection) {
    setSettings(next);
    try {
      localStorage.setItem("masikov-settings", JSON.stringify(next));
      setSavedStatus(section);
    } catch {
      clearSaveStatusTimer(section);
      setSaveStatuses((current) => ({ ...current, [section]: "error" }));
    }
  }

  /** Переключает арифметическое действие, не позволяя выключить последнее активное. */
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    updateSettings({ ...settings, enabled }, "mode");
  }

  /** Объединяет новые параметры сложения с текущими и сохраняет их как настройки режима. */
  function updateAdditionSettings(addition: Partial<AdditionSettings>, section: SaveSection = "mode") {
    updateSettings({ ...settings, addition: { ...settings.addition, ...addition } }, section);
  }

  /** Переключает тип примеров и при необходимости готовит плавный переход на компьютере. */
  function setAdditionPracticeMode(mode: AdditionSettings["mode"]) {
    if (settings.addition.mode === mode) return;

    const isCollapsingCustomSettings = settings.addition.mode === "custom" && mode === "mixed";
    additionModeScrollCleanupRef.current?.();
    additionModeScrollCleanupRef.current = null;

    const exampleCard = isCollapsingCustomSettings ? additionExampleCardRef.current : null;
    const exampleRect = exampleCard?.getBoundingClientRect();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const scrollY = window.scrollY;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const smoothOnDesktop =
      isCollapsingCustomSettings &&
      !reduceMotion &&
      window.innerWidth > 820 &&
      !window.matchMedia("(pointer: coarse)").matches;

    pendingAdditionModeScrollRef.current = {
      scrollY,
      maxScroll,
      isAtBottom: isCollapsingCustomSettings && maxScroll - scrollY <= 2,
      smoothOnDesktop,
      exampleTop:
        exampleRect && exampleRect.bottom > 0 && exampleRect.top < window.innerHeight
          ? exampleRect.top
          : null,
    };

    updateAdditionSettings({ mode });
  }

  /** Меняет режим разрядности, сохраняя положение его переключателя на экране. */
  function setAdditionDigitLengthMode(mode: AdditionDigitLengthMode) {
    if (settings.addition.digitLengthMode === mode) return;
    const content = additionDigitModeContentRef.current;
    if (content && digitLengthTransitionCleanupRef.current) {
      const currentHeight = content.getBoundingClientRect().height;
      digitLengthTransitionCleanupRef.current();
      digitLengthTransitionCleanupRef.current = null;
      content.style.transition = "none";
      content.style.height = `${currentHeight}px`;
      content.style.overflow = "hidden";
      void content.offsetHeight;
    }

    const control = additionDigitLengthControlRef.current;
    const contentHeight = content?.getBoundingClientRect().height ?? 0;
    pendingDigitLengthScrollRef.current = control
      ? { top: control.getBoundingClientRect().top, contentHeight }
      : null;
    setOpenRange(false);
    updateAdditionSettings({ digitLengthMode: mode }, "numbers");
  }

  /** Добавляет или убирает допустимую разрядность, сохраняя минимум две для смешанного примера. */
  function toggleAdditionDigitLength(digits: number) {
    const selected = settings.addition.digitLengths.includes(digits);
    if (selected && settings.addition.digitLengths.length <= 2) return;
    const digitLengths = selected
      ? settings.addition.digitLengths.filter((value) => value !== digits)
      : [...settings.addition.digitLengths, digits].sort((left, right) => left - right);
    updateAdditionSettings({ digitLengths }, "numbers");
  }

  /** Добавляет или убирает специальный приём умножения в настройках. */
  function toggleMultiplicationMethod(method: MultiplicationMethodId) {
    const selected = settings.multiplication.methods.includes(method);
    const methods = selected
      ? settings.multiplication.methods.filter((item) => item !== method)
      : [...settings.multiplication.methods, method];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, methods } }, "mode");
  }

  /** Добавляет или убирает множитель из набора специальных примеров. */
  function toggleFixedMultiplier(multiplier: number) {
    const selected = settings.multiplication.multipliers.includes(multiplier);
    const multipliers = selected
      ? settings.multiplication.multipliers.filter((item) => item !== multiplier)
      : [...settings.multiplication.multipliers, multiplier];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, multipliers } }, "mode");
  }

  /** Включает или выключает отдельную таблицу умножения. */
  function toggleMultiplicationTable(multiplier: number) {
    const selected = settings.multiplication.tables.includes(multiplier);
    const tables = selected
      ? settings.multiplication.tables.filter((item) => item !== multiplier)
      : [...settings.multiplication.tables, multiplier];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, tables } }, "mode");
  }

  /** Выбирает все таблицы умножения либо снимает выбор со всех сразу. */
  function toggleAllMultiplicationTables() {
    const tables = allMultiplicationTablesSelected ? [] : [...multiplicationTableOptions];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, tables } }, "mode");
  }

  /** Рассчитывает направление и доступную высоту меню диапазонов у границы окна. */
  function showRangeMenu() {
    if (rangeButtonRef.current) {
      const rect = rangeButtonRef.current.getBoundingClientRect();
      const headerHeight = 52;
      const optionsHeight = rangeMenuOptions.length * 58;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < headerHeight + optionsHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setMenuDirection(openUp ? "up" : "down");
      setRangeMenuMaxHeight(Math.max(120, Math.min(optionsHeight, availableSpace - headerHeight - 8)));
    }
    setOpenTimer(false);
    setOpenRange(true);
  }

  /** Переключает список диапазонов и закрывает его повторным нажатием. */
  function openRangeMenu() {
    if (openRange) {
      setOpenRange(false);
      return;
    }
    showRangeMenu();
  }

  /** Останавливает ожидание завершения прокрутки и снимает её обработчики. */
  function cancelNumberRangeScrollWait() {
    if (numberRangeHighlightStartTimerRef.current !== undefined) {
      window.clearTimeout(numberRangeHighlightStartTimerRef.current);
      numberRangeHighlightStartTimerRef.current = undefined;
    }
    numberRangeScrollCleanupRef.current?.();
    numberRangeScrollCleanupRef.current = null;
  }

  /** Показывает подсветку после остановки прокрутки и переносит фокус без нового скролла. */
  function showNumberRangeHighlight() {
    cancelNumberRangeScrollWait();
    rangeButtonRef.current?.focus({ preventScroll: true });
    setNumberRangeHighlighted(true);
    numberRangeHighlightTimerRef.current = window.setTimeout(() => {
      setNumberRangeHighlighted(false);
      numberRangeHighlightTimerRef.current = undefined;
    }, 1600);
  }

  /** Прокручивает к диапазону и ждёт scrollend либо короткую паузу прокрутки перед подсветкой. */
  function navigateToNumberSettings() {
    cancelNumberRangeScrollWait();
    if (numberRangeHighlightTimerRef.current !== undefined) {
      window.clearTimeout(numberRangeHighlightTimerRef.current);
      numberRangeHighlightTimerRef.current = undefined;
    }
    setNumberRangeHighlighted(false);

    const caption = numberRangeCaptionRef.current;
    if (!caption) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      caption.scrollIntoView({ behavior: "auto", block: "center" });
      showNumberRangeHighlight();
      return;
    }

    let scrollObserved = false;
    const finishOnScrollEnd = () => showNumberRangeHighlight();
    const finishAfterScrollPause = () => {
      scrollObserved = true;
      if (numberRangeHighlightStartTimerRef.current !== undefined) {
        window.clearTimeout(numberRangeHighlightStartTimerRef.current);
      }
      numberRangeHighlightStartTimerRef.current = window.setTimeout(showNumberRangeHighlight, 180);
    };
    const removeScrollListeners = () => {
      document.removeEventListener("scrollend", finishOnScrollEnd);
      window.removeEventListener("scroll", finishAfterScrollPause);
    };

    document.addEventListener("scrollend", finishOnScrollEnd, { once: true });
    window.addEventListener("scroll", finishAfterScrollPause, { passive: true });
    numberRangeScrollCleanupRef.current = removeScrollListeners;
    numberRangeHighlightStartTimerRef.current = window.setTimeout(() => {
      if (!scrollObserved) showNumberRangeHighlight();
    }, 300);
    caption.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /** Открывает или закрывает список времени ответа с учётом свободного места на экране. */
  function openTimerMenu() {
    if (!openTimer && timerButtonRef.current) {
      const rect = timerButtonRef.current.getBoundingClientRect();
      const menuHeaderHeight = 52;
      const optionsHeight = 320;
      const menuHeight = menuHeaderHeight + optionsHeight;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setTimerMenuDirection(openUp ? "up" : "down");
      setTimerMenuMaxHeight(Math.max(120, Math.min(optionsHeight, availableSpace - menuHeaderHeight - 8)));
    }
    setOpenRange(false);
    setOpenTimer((open) => !open);
  }

  /** Сохраняет выбранный диапазон чисел и закрывает список вариантов. */
  function selectRange(range: RangeKey) {
    updateSettings({ ...settings, ranges: { ...settings.ranges, [selectedTab]: range } }, "numbers");
    setOpenRange(false);
  }

  /** Сохраняет лимит времени для выбранного арифметического действия. */
  function selectAnswerTime(value: number | null) {
    updateSettings(
      { ...settings, answerTimes: { ...settings.answerTimes, [selectedTab]: value } },
      "timer",
    );
    setOpenTimer(false);
  }

  /** Начинает занятие или снимает паузу, если сессия уже создана. */
  function startSession() {
    if (started) {
      setPaused(false);
      return;
    }
    if (!hasEnabledOperation) return;
    problemHistoryRef.current = createProblemHistory();
    const firstProblem = makeNextProblem(settings, problemHistoryRef.current);
    setProblem(firstProblem);
    setCorrect(0);
    setIncorrect(0);
    setAnswerFeedback(null);
    setElapsed(0);
    setAnswerTimeRemaining(settings.answerTimes[firstProblem.operation] ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
  }

  /** Генерирует следующий пример по последним настройкам и обновляет таймер ответа. */
  function advanceToNextProblem() {
    const currentSettings = settingsRef.current;
    const nextProblem = makeNextProblem(currentSettings, problemHistoryRef.current);
    setProblem(nextProblem);
    setAnswer("");
    setAnswerTimeRemaining(currentSettings.answerTimes[nextProblem.operation] ?? 30);
  }

  /** Засчитывает верный ответ и с небольшой задержкой показывает следующий пример. */
  function scheduleCorrectAnswer() {
    if (answerAdvanceTimerRef.current !== undefined || !started || paused) return;
    setCorrect((value) => value + 1);
    setAnswerFeedback("correct");
    answerAdvanceTimerRef.current = window.setTimeout(() => {
      answerAdvanceTimerRef.current = undefined;
      setAnswerFeedback(null);
      advanceToNextProblem();
    }, 260);
  }

  /** Очищает ввод и автоматически принимает верный ответ после нормализации символов. */
  function updateAnswer(rawAnswer: string) {
    const nextAnswer = sanitizeAnswerInput(rawAnswer);
    setAnswer(nextAnswer);
    if (answerFeedback) setAnswerFeedback(null);
    if (
      rawAnswer === nextAnswer &&
      nextAnswer.trim() &&
      Number(nextAnswer.trim().replace(",", ".")) === problem.answer
    ) {
      scheduleCorrectAnswer();
    }
  }

  /** Обрабатывает нажатия виртуальной цифровой клавиатуры на сенсорных устройствах. */
  function pressMobileAnswerKey(key: string) {
    if (paused || answerFeedback === "correct") return;
    inputRef.current?.focus({ preventScroll: true });
    if (key === "backspace") {
      updateAnswer(answer.slice(0, -1));
      return;
    }
    if (key === "decimal") {
      if (/[.,]/.test(answer)) return;
      updateAnswer(answer ? `${answer},` : "0,");
      return;
    }
    updateAnswer(`${answer}${key}`);
  }

  /** Отправляет форму для пропуска примера с мобильной клавиатуры. */
  function skipFromMobileKeypad() {
    if (paused || answerFeedback === "correct") return;
    inputRef.current?.form?.requestSubmit();
  }

  /** Проверяет ответ по Enter/кнопке отправки и выбирает верный или ошибочный путь. */
  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || paused || answerAdvanceTimerRef.current !== undefined) return;
    const trimmedAnswer = answer.trim();
    const isCorrect = trimmedAnswer !== "" && Number(trimmedAnswer.replace(",", ".")) === problem.answer;
    if (isCorrect) {
      scheduleCorrectAnswer();
      return;
    }
    setIncorrect((value) => value + 1);
    setAnswerFeedback(trimmedAnswer ? "incorrect" : "skipped");
    advanceToNextProblem();
  }

  // Поле ответа используется и в обычном выражении, и на месте пропущенного слагаемого.
  const answerInput = (
    <input
      ref={inputRef}
      className={`quiet-answer ${answerFeedback ? `feedback-${answerFeedback}` : ""}`}
      type="text"
      inputMode={hasTouchKeypad ? "none" : "decimal"}
      onFocus={() => {
        hasUserFocusedAnswerRef.current = true;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        if (event.repeat || enterKeyHeldRef.current) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        enterKeyHeldRef.current = true;
      }}
      value={answer}
      onPaste={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
      onChange={(event) => updateAnswer(event.target.value)}
      placeholder="?"
      aria-label={problem.missingAddendIndex === undefined
        ? `Ответ для примера ${problemExpression}`
        : `Пропущенное число в примере ${problemExpression}`}
      aria-describedby="answer-behavior-hint"
      autoComplete="off"
      disabled={paused || answerFeedback === "correct"}
      data-testid="input-answer"
    />
  );

  // Разметка меняется между настройками, активной тренировкой и экраном подготовки.
  return (
    <main className={`memory-page masikov-refined focus-experience ${started ? "is-practicing" : ""}`}>
      <header className="topbar">
        <Link className="brand" href="/" aria-label="На главную" data-testid="text-brand">Masikov</Link>
        <nav className="nav-links" aria-label="Главное меню">
          <Link className="nav-item active" href="/math" data-testid="text-nav-math">Математика</Link>
          <span className="nav-item" data-testid="text-nav-help">Справка</span>
          <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
        </nav>
        <span className="login-label" data-testid="text-login">Войти</span>
      </header>

      {settingsOpen ? (
        /* Настройки выбранных операций, диапазонов чисел и времени ответа. */
        <section className="settings-stage" id="panel-settings" data-testid="panel-settings">
          <div className="tabs" ref={tabsRef} role="tablist" aria-label="Операции">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selectedTab === tab.id}
                className={`tab ${selectedTab === tab.id ? "selected" : ""}`}
                onClick={() => {
                  cancelNumberRangeScrollWait();
                  setSelectedTab(tab.id);
                  setOpenRange(false);
                  setOpenTimer(false);
                }}
                data-testid={`tab-${tab.id}`}
              >
                {tab.label}
              </button>
            ))}
            <span
              className="tab-indicator"
              aria-hidden="true"
              style={{ width: tabIndicator.width, transform: `translateX(${tabIndicator.left}px)` }}
            />
          </div>
          <div className="setting-band">
            <div className="setting-band-copy">
              <span>Режим тренировки</span>
            </div>
            <SaveNotice section="mode" status={saveStatuses.mode} />
          </div>
          <div className="setting-row">
            <span>{settings.enabled[selectedTab] ? "Режим включён" : "Режим выключен"}</span>
            <button className={`switch ${settings.enabled[selectedTab] ? "on" : ""}`} role="switch" aria-checked={settings.enabled[selectedTab]} aria-label={`${settings.enabled[selectedTab] ? "Выключить" : "Включить"} режим: ${operationNames[selectedTab]}`} title={isLastEnabledOperation(selectedTab) ? "Должен остаться хотя бы один включённый режим" : undefined} disabled={isLastEnabledOperation(selectedTab)} data-testid={`switch-${selectedTab}`} onClick={() => toggleOperation(selectedTab)} />
          </div>
          {selectedTab === "multiplication" && (
            <div className="multiplication-practice" data-testid="multiplication-practice">
              <section className="practice-section" aria-labelledby="practice-methods-title">
                <div className="practice-section-heading">
                  <div>
                    <h2 className="practice-section-title" id="practice-methods-title">Приёмы умножения</h2>
                    <p className="practice-section-note">
                      {hasCustomMultiplicationModes
                        ? "Выбранные варианты будут чередоваться"
                        : "Пока используются обычные примеры"}
                    </p>
                  </div>
                </div>
                <div className="practice-group-label">Особые случаи</div>
                <div className="practice-special-grid">
                  {multiplicationMethodOptions.map((option) => (
                    <label className="practice-card" key={option.id} data-testid={`practice-card-${option.id}`}>
                      <input
                        type="checkbox"
                        checked={settings.multiplication.methods.includes(option.id)}
                        onChange={() => toggleMultiplicationMethod(option.id)}
                        data-testid={`practice-method-${option.id}`}
                      />
                      <span className="practice-card-copy">
                        <span className="practice-card-title">{option.label}</span>
                        <span className="practice-card-note">{option.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="practice-group-label">Умножение на фиксированное число</div>
                <p className="practice-group-note">
                  Разрядность числа слева выберите в{" "}
                  <button
                    className="practice-settings-link"
                    type="button"
                    aria-label="Перейти к настройке чисел"
                    onClick={navigateToNumberSettings}
                    data-testid="link-multiplication-number-settings"
                  >
                    Настройке чисел
                  </button>
                  ; множитель справа фиксирован.
                </p>
                <div className="practice-chip-grid">
                  {fixedMultiplierOptions.map((option) => {
                    const selected = settings.multiplication.multipliers.includes(option.value);
                    return (
                      <button
                        className="practice-chip"
                        type="button"
                        key={option.value}
                        aria-pressed={selected}
                        onClick={() => toggleFixedMultiplier(option.value)}
                        data-testid={`practice-multiplier-${option.testId}`}
                      >
                        × {option.label}
                      </button>
                    );
                  })}
                </div>
              </section>
              <section className="practice-section" aria-labelledby="multiplication-table-title">
                <div className="practice-section-heading practice-table-heading">
                  <div>
                    <h2 className="practice-section-title" id="multiplication-table-title">Таблица умножения</h2>
                    <p className="practice-section-note">Например, ×2 — от 2 × 2 до 9 × 2</p>
                  </div>
                  <button
                    className="practice-select-all"
                    type="button"
                    aria-pressed={allMultiplicationTablesSelected}
                    aria-label={allMultiplicationTablesSelected ? "Снять выбор со всех таблиц" : "Выбрать все таблицы"}
                    onClick={toggleAllMultiplicationTables}
                    data-testid="practice-tables-all"
                  >
                    Все
                  </button>
                </div>
                <div className="practice-table-grid">
                  {multiplicationTableOptions.map((multiplier) => {
                    const selected = settings.multiplication.tables.includes(multiplier);
                    return (
                      <button
                        className="practice-chip"
                        type="button"
                        key={multiplier}
                        aria-pressed={selected}
                        aria-label={`Таблица умножения на ${multiplier}`}
                        onClick={() => toggleMultiplicationTable(multiplier)}
                        data-testid={`practice-table-${multiplier}`}
                      >
                        × {multiplier}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
          {selectedTab === "addition" && (
            <section className="addition-practice-settings" aria-labelledby="addition-practice-title" data-testid="addition-practice-settings">
              <div className="addition-practice-heading">
                <div>
                  <h2 className="addition-practice-title" id="addition-practice-title">Формат примеров</h2>
                  <p className="addition-practice-subtitle">Смешанный режим или настройка состава примеров.</p>
                </div>
              </div>
              <div className="addition-mode-options" role="radiogroup" aria-label="Тип примеров">
                <label className="addition-mode-option" data-active={settings.addition.mode === "mixed"}>
                  <input
                    type="radio"
                    name="addition-practice-mode"
                    value="mixed"
                    checked={settings.addition.mode === "mixed"}
                    onChange={() => setAdditionPracticeMode("mixed")}
                    data-testid="radio-addition-mixed"
                  />
                  <span className="addition-mode-radio" aria-hidden="true" />
                  <span className="addition-mode-copy">
                    <strong>Смешанные примеры</strong>
                    <small>Суммы и пропущенное число; с переносом и без</small>
                  </span>
                </label>
                <label className="addition-mode-option" data-active={settings.addition.mode === "custom"}>
                  <input
                    type="radio"
                    name="addition-practice-mode"
                    value="custom"
                    checked={settings.addition.mode === "custom"}
                    onChange={() => setAdditionPracticeMode("custom")}
                    data-testid="radio-addition-custom"
                  />
                  <span className="addition-mode-radio" aria-hidden="true" />
                  <span className="addition-mode-copy">
                    <strong>Настроить примеры</strong>
                    <small>Выберите, что именно тренировать</small>
                  </span>
                </label>
              </div>
              {settings.addition.mode === "custom" && (
                <div className="addition-custom-settings" data-testid="addition-custom-settings">
                  <div className="addition-control">
                    <span className="addition-control-label">Перенос через разряд</span>
                    <div className="addition-control-options" role="group" aria-label="Перенос через разряд">
                      {([
                        ["any", "Любые"],
                        ["no", "Без переноса"],
                        ["yes", "С переносом"],
                      ] as const).map(([value, label]) => (
                        <button
                          className="addition-option-button"
                          type="button"
                          key={value}
                          aria-pressed={settings.addition.carry === value}
                          onClick={() => updateAdditionSettings({ carry: value })}
                          data-testid={`addition-carry-${value}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="addition-control-hint">
                      {settings.addition.carry === "any"
                        ? "Могут встретиться примеры с переносом и без."
                        : settings.addition.carry === "no"
                          ? "В каждом разряде сумма цифр меньше 10."
                          : "В одном из разрядов сумма цифр будет 10 или больше."}
                    </p>
                  </div>
                  {settings.addition.mode === "custom" && (
                    <>
                      <div className="addition-control">
                        <span className="addition-control-label">Что найти</span>
                        <div className="addition-control-options addition-task-options" role="group" aria-label="Что найти в примере">
                          <button
                            className="addition-option-button"
                            type="button"
                            aria-pressed={settings.addition.taskKind === "sum"}
                            onClick={() => updateAdditionSettings({ taskKind: "sum" })}
                            data-testid="addition-task-sum"
                          >
                            Сумму
                          </button>
                          <button
                            className="addition-option-button"
                            type="button"
                            aria-pressed={settings.addition.taskKind === "missing"}
                            onClick={() => updateAdditionSettings({ taskKind: "missing" })}
                            data-testid="addition-task-missing"
                          >
                            Пропущенное число
                          </button>
                        </div>
                      </div>
                      <div className="addition-control">
                        <span className="addition-control-label">Сколько чисел складывать</span>
                        <div className="addition-control-options" role="group" aria-label="Количество слагаемых">
                          {([2, 3] as const).map((count) => (
                            <button
                              className="addition-option-button"
                              type="button"
                              key={count}
                              aria-pressed={settings.addition.addends === count}
                              onClick={() => updateAdditionSettings({ addends: count })}
                              data-testid={`addition-addends-${count}`}
                            >
                              {count} слагаемых
                            </button>
                          ))}
                        </div>
                        <p className="addition-control-hint">Настройка действует и для суммы, и для пропуска.</p>
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="addition-example-card" ref={additionExampleCardRef} data-testid="addition-example-card">
                <div className="addition-example-heading">
                  <span>Образец задания</span>
                  {settings.ranges.addition === "off" && (
                    <small data-testid="addition-example-range-label">Все разрядности</small>
                  )}
                </div>
                <FittedEquation>
                <div
                  className="addition-example-equation"
                  aria-label={`Пример: ${getProblemExpression(additionPreviewProblem)}`}
                  data-testid="addition-example-preview"
                >
                  <AdditionEquation problem={additionPreviewProblem} />
                </div>
                </FittedEquation>
              </div>
            </section>
          )}
          <div
            ref={numberRangeCaptionRef}
            className={`section-caption number-range-caption ${numberRangeHighlighted ? "is-highlighted" : ""}`}
          >
            <div className="section-caption-copy">
        <span className="number-range-title">Числа для примеров</span>
              <span className="section-caption-note">
                {selectedTab === "multiplication"
                  ? multiplicationRangeHint
            : "Выберите диапазон"}
              </span>
            </div>
            <SaveNotice section="numbers" status={saveStatuses.numbers} />
          </div>
          {selectedTab === "addition" && (
            <div className="addition-digit-length-control" ref={additionDigitLengthControlRef}>
              <span className="addition-control-label">Разрядность в примере</span>
              <div className="addition-control-options" role="group" aria-label="Разрядность в примере">
                <button
                  className="addition-option-button"
                  type="button"
                  aria-pressed={settings.addition.digitLengthMode === "same"}
                  onClick={() => setAdditionDigitLengthMode("same")}
                  data-testid="addition-digit-length-same"
                >
                  Одинаковая
                </button>
                <button
                  className="addition-option-button"
                  type="button"
                  aria-pressed={settings.addition.digitLengthMode === "different"}
                  onClick={() => setAdditionDigitLengthMode("different")}
                  data-testid="addition-digit-length-different"
                >
                  Разная
                </button>
              </div>
            </div>
          )}
          <div className="addition-digit-mode-content" ref={additionDigitModeContentRef}>
          <div className={`setting-row ${selectedTab === "addition" && settings.addition.digitLengthMode === "different" ? "addition-mixed-digit-row" : ""}`}>
            <div className="range-setting-copy">
              <span>{operationNames[selectedTab]}</span>
              {selectedTab === "subtraction" && (
                <span className="range-setting-note">Из большего числа вычитается меньшее</span>
              )}
            </div>
            {selectedTab === "addition" && settings.addition.digitLengthMode === "different" ? (
              <div className="addition-control-options addition-digit-length-options" role="group" aria-label="Доступные разрядности">
                {[1, 2, 3, 4].map((digits) => {
                  const selected = settings.addition.digitLengths.includes(digits);
                  return (
                    <button
                      className="addition-digit-card"
                      type="button"
                      key={digits}
                      aria-pressed={selected}
                      disabled={selected && settings.addition.digitLengths.length <= 2}
                      onClick={() => toggleAdditionDigitLength(digits)}
                      data-testid={`addition-digit-length-${digits}`}
                      aria-label={`${digits} ${digits === 1 ? "разряд" : "разряда"}`}
                    >
                      <span className="addition-digit-check" aria-hidden="true">
                        {selected && <Check size={11} />}
                      </span>
                      <strong>{formatMathNumber(mixedDigitSampleNumbers[digits][0])}</strong>
                      <small>{digits} {digits === 1 ? "разряд" : "разряда"}</small>
                    </button>
                  );
                })}
              </div>
            ) : (
            <div className={`range-control ${openRange ? "menu-open" : ""}`} ref={rangeControlRef}>
              <button
                ref={rangeButtonRef}
                className={`select-trigger ${openRange ? `open ${menuDirection}` : ""}`}
                type="button"
                aria-label="Диапазон чисел"
                aria-expanded={openRange}
                aria-haspopup="listbox"
                onClick={openRangeMenu}
                data-testid="button-range-menu"
              >
                <span>{currentRangeLabel}</span>
                {openRange ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
              {openRange && (
                <div className={`select-menu ${menuDirection}`} data-testid="menu-ranges">
                  <div className="select-menu-header">
                    <span>Выберите диапазон чисел</span>
                    <button
                      className="select-menu-close"
                      type="button"
                      aria-label="Закрыть выбор диапазона"
                      onClick={() => setOpenRange(false)}
                      data-testid="button-close-range-menu"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div
                    ref={rangeMenuRef}
                    className="select-options-list"
                    style={{ maxHeight: rangeMenuMaxHeight }}
                    role="listbox"
                    aria-label="Диапазон чисел"
                    data-testid="list-ranges"
                  >
                    {rangeMenuOptions.map((option) => (
                      <button
                        className="select-option range-option"
                        key={option.id}
                        type="button"
                        role="option"
                        aria-selected={currentRange === option.id}
                        onClick={() => selectRange(option.id)}
                        data-testid={`option-range-${option.id}`}
                      >
                        <span className="range-option-copy">
                          <span className="range-option-title">{option.label}</span>
                          <span className="range-option-description">{option.description}</span>
                        </span>
                        {currentRange === option.id && <Check size={17} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
          </div>
          <div className="section-caption answer-time-caption">
            <div className="section-caption-copy">
              <span>Время на ответ</span>
              <span className="section-caption-note">У каждого режима свой таймер.</span>
            </div>
            <SaveNotice section="timer" status={saveStatuses.timer} />
          </div>
          <div className="timer-row">
            <div className="timer-copy">
              <span className="timer-title">Таймер</span>
            </div>
            <div className={`settings-timer ${openTimer ? "menu-open" : ""}`} ref={timerControlRef}>
              <button
                ref={timerButtonRef}
                className={`select-trigger ${openTimer ? `open ${timerMenuDirection}` : ""}`}
                type="button"
                aria-label={`Время ответа: ${operationNames[selectedTab]}`}
                aria-expanded={openTimer}
                aria-haspopup="listbox"
                onClick={openTimerMenu}
                data-testid="button-answer-timer"
              >
                <span>
                  {settings.answerTimes[selectedTab] === null
                    ? "Отключить"
                    : `${settings.answerTimes[selectedTab]} сек`}
                </span>
                {openTimer ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
              {openTimer && (
                <div
                  className={`select-menu ${timerMenuDirection}`}
                  data-testid="menu-answer-times"
                >
                  <div className="select-menu-header">
                    <span>Выбрать время</span>
                    <button
                      className="select-menu-close"
                      type="button"
                      aria-label="Закрыть выбор времени"
                      onClick={() => setOpenTimer(false)}
                      data-testid="button-close-timer-menu"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div
                    ref={timerMenuRef}
                    className="select-options-list"
                    style={{ maxHeight: timerMenuMaxHeight }}
                    role="listbox"
                    aria-label="Время ответа"
                    data-testid="list-answer-times"
                  >
                    {(timerMenuDirection === "up" ? [...answerTimeOptions].reverse() : answerTimeOptions).map((option) => (
                      <button
                        className="select-option"
                        key={option.value ?? "off"}
                        type="button"
                        role="option"
                        aria-selected={settings.answerTimes[selectedTab] === option.value}
                        onClick={() => selectAnswerTime(option.value)}
                        data-testid={`option-answer-time-${selectedTab}-${option.value ?? "off"}`}
                      >
                        <span>{option.label}</span>
                        {settings.answerTimes[selectedTab] === option.value && <Check size={17} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="close-row">
            <button className="primary-button close-button" onClick={toggleSettings} data-testid="button-close-settings">Закрыть</button>
          </div>
        </section>
      ) : started ? (
        /* Активная сессия: текущий пример, ввод ответа, счёт и пауза. */
        <section className="active-practice-page quiet-practice" data-testid="panel-exercise" aria-label="Решение примеров">
          <div className="quiet-shell">
            <div className="quiet-heading">
              <div>
                <h1>Тренировка</h1>
              </div>
              <div
                className="quiet-task"
                aria-label={`Задание ${correct + incorrect + (answerFeedback === "correct" ? 0 : 1)}`}
              >
                <span>Задание</span>
                <strong>{String(correct + incorrect + (answerFeedback === "correct" ? 0 : 1)).padStart(2, "0")}</strong>
              </div>
            </div>

            <div className="quiet-main">
              <div className="quiet-context">
                <div className="quiet-status-group">
                  <span className={`quiet-live ${paused ? "is-paused" : ""}`} role="status">
                    <i aria-hidden="true" /> {paused ? "Пауза" : "Идёт занятие"}
                  </span>
                  <span
                    className="quiet-correct-answer"
                    aria-label={`Ответ примера: ${formatMathNumber(problem.answer)}`}
                    data-testid="text-correct-answer"
                  >
                    Ответ: {formatMathNumber(problem.answer)}
                  </span>
                </div>
                <div className="quiet-tools">
                  <button
                    className="quiet-tool"
                    type="button"
                    aria-label="Настройки"
                    onClick={() => {
                      setPracticeHelpDialogOpen(false);
                      toggleSettings();
                    }}
                    data-testid="button-settings"
                  >
                    <Settings size={17} aria-hidden="true" /> <span>Настройки</span>
                  </button>
                  <div className="quiet-tool-wrap">
                    <button
                      className={`quiet-tool ${practiceHelpOpen ? "is-open" : ""}`}
                      type="button"
                      aria-label="Подсказка по ответу"
                      aria-expanded={practiceHelpOpen}
                      aria-controls="active-practice-help"
                      onClick={() => setPracticeHelpDialogOpen(true)}
                      data-testid="button-practice-help"
                    >
                      <CircleHelp size={17} aria-hidden="true" /> <span data-testid="text-hint">Подсказка</span>
                    </button>
                    <PracticeHelpDialog
                      open={practiceHelpOpen}
                      onOpenChange={setPracticeHelpDialogOpen}
                      operation={problem.operation}
                      left={problem.left}
                      right={problem.right}
                      answer={problem.answer}
                      terms={problem.terms}
                      missingAddendIndex={problem.missingAddendIndex}
                    />
                  </div>
                </div>
              </div>

              <section
                ref={practiceExerciseRef}
                className={`quiet-exercise ${paused ? "is-paused" : ""}`}
                aria-label="Текущий пример"
                tabIndex={-1}
              >
                {currentAnswerTime !== null && (
                  <div className="quiet-countdown" data-testid="answer-countdown" aria-label="Оставшееся время на ответ">
                    <div className="quiet-countdown-copy">
                      <span>На этот пример</span>
                      <strong data-testid="text-answer-time-left">{remaining}<small>с</small></strong>
                    </div>
                    <div
                      className="quiet-countdown-track"
                      role="progressbar"
                      aria-label="Оставшееся время на ответ"
                      aria-valuemin={0}
                      aria-valuemax={answerDuration}
                      aria-valuenow={remaining}
                    >
                      <span style={{ transform: `scaleX(${progress})` }} data-testid="progress-answer-time" />
                    </div>
                  </div>
                )}

                <form className="quiet-answer-form" onSubmit={submitAnswer}>
                  <FittedEquation>
                  <div
                    className={`quiet-equation ${hasLongEquation ? "is-long" : ""} ${problem.operation === "addition" ? "is-addition-equation" : ""}`}
                    aria-label={problem.operation === "addition" ? `Пример ${problemExpression}` : undefined}
                    data-testid={problem.operation === "addition" ? "text-problem" : undefined}
                  >
                    {problem.operation === "addition" ? (
                      <AdditionEquation problem={problem} answerField={answerInput} />
                    ) : (
                      <>
                        <span className="quiet-expression" data-testid="text-problem">{problemExpression}</span>
                        <span className="quiet-equals" aria-hidden="true">=</span>
                        {answerInput}
                      </>
                    )}
                  </div>
                  </FittedEquation>
                  <p
                    className={`quiet-feedback ${answerFeedback ? `is-${answerFeedback}` : ""}`}
                    id="answer-behavior-hint"
                    role="status"
                    aria-live="polite"
                  >
                    {answerFeedback
                      ? answerFeedback === "correct"
                        ? "Верно"
                        : answerFeedback === "skipped" ? "Пример пропущен" : "Неверно — следующий пример"
                      : paused
                        ? "Занятие на паузе"
                        : <>
                            <span className="quiet-feedback-main">Верно — следующий пример появится сразу</span>
                            <span className="quiet-feedback-separator" aria-hidden="true">·</span>
                            {hasTouchKeypad
                              ? <span className="quiet-feedback-action">«Пропустить» — ошибка</span>
                              : <>
                                  <kbd>Enter</kbd>
                                  <span className="quiet-feedback-action">— пропустить</span>
                                </>}
                          </>}
                  </p>
                </form>
                {hasTouchKeypad && (
                  <div className="quiet-mobile-keypad" role="group" aria-label="Цифровая клавиатура" data-testid="mobile-answer-keypad">
                    <div className="quiet-mobile-keypad-grid">
                      {mobileAnswerKeypadKeys.map((key) => (
                        <button
                          key={key.value}
                          className={`quiet-mobile-key ${key.value === "backspace" ? "is-edit" : ""}`}
                          type="button"
                          aria-label={key.ariaLabel ?? key.label}
                          disabled={paused || answerFeedback === "correct"}
                          onPointerDown={(event) => event.preventDefault()}
                          onClick={() => pressMobileAnswerKey(key.value)}
                          data-testid={`keypad-key-${key.value}`}
                        >
                          {key.label}
                        </button>
                      ))}
                    </div>
                    <button
                      className="quiet-mobile-keypad-skip"
                      type="button"
                      aria-label="Пропустить пример и засчитать ошибку"
                      disabled={paused || answerFeedback === "correct"}
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={skipFromMobileKeypad}
                      data-testid="keypad-skip"
                    >
                      <span>Пропустить</span>
                      <small>засчитать как ошибку</small>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}
                {paused && <div className="quiet-pause-veil" aria-hidden="true">На паузе</div>}
              </section>

              <section className="quiet-dock" aria-label="Ход занятия">
                <div className="quiet-dock-session">
                  <span className="quiet-dock-label">Время занятия</span>
                  <div className="quiet-elapsed">
                    <strong data-testid="text-session-time">{formatClock(elapsed)}</strong>
                    <button
                      className="quiet-pause-button"
                      type="button"
                      onClick={() => {
                        if (paused) startSession();
                        else setPaused(true);
                      }}
                      aria-label={paused ? "Продолжить занятие" : "Приостановить занятие"}
                      aria-keyshortcuts="Space"
                      aria-pressed={!paused}
                      disabled={!hasEnabledOperation}
                      data-testid="button-session-toggle"
                    >
                      {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
                    </button>
                  </div>
                </div>
                <div className="quiet-dock-rule" aria-hidden="true" />
                <div className="quiet-score" aria-label="Результаты">
                  <div className="quiet-score-item">
                    <span className="quiet-score-dot is-correct" aria-hidden="true" />
                    <span>Верно</span>
                    <strong key={`correct-${correct}`} data-testid="text-correct-count">{correct}</strong>
                  </div>
                  <div className="quiet-score-item">
                    <span className="quiet-score-dot is-incorrect" aria-hidden="true" />
                    <span>Неверно</span>
                    <strong key={`incorrect-${incorrect}`} data-testid="text-incorrect-count">{incorrect}</strong>
                  </div>
                </div>
                <div className="quiet-dock-note">
                  <kbd>Пробел</kbd>
                  <span> — {paused ? "продолжить" : "пауза"}</span>
                </div>
              </section>
            </div>
          </div>
        </section>
      ) : (
        /* Экран подготовки показывает образец задания и сводку параметров перед стартом. */
        <section className="focus-content" data-testid="panel-start" aria-label="Подготовка к занятию">
          <div className="focus-heading">
            <div>
              <h1>Арифметика</h1>
            </div>
            <div className="focus-heading-actions">
              <span className="focus-mode-count" role="status">
                <Check size={14} aria-hidden="true" />
                Включено режимов: {enabledOperationCount}
              </span>
              <button
                className="focus-mode-count focus-settings-button"
                type="button"
                onClick={toggleSettings}
                aria-label="Настройки"
                aria-expanded={settingsOpen}
                data-testid="button-settings"
              >
                <Settings size={14} aria-hidden="true" />
                <span>Настройки</span>
              </button>
            </div>
          </div>

          <div className="focus-board is-ready">
            <section className="focus-board-main" aria-label="Пример для разминки">
              <div className="warmup-heading">
                <span className="warmup-icon" aria-hidden="true"><Sparkles size={18} /></span>
                <div className="warmup-heading-copy">
                  <span className="board-operation">Пример для разминки</span>
                  <span className="warmup-description">Посмотрите формат тренировки</span>
                </div>
                <span className="board-preview-tag">Образец</span>
              </div>
              <div className="preview-equation-card">
                <FittedEquation>
                <div
                  className={`preview-equation ${previewExpression.length > 10 ? "long-expression" : ""} ${previewProblem.operation === "addition" ? "is-addition-equation" : ""}`}
                  aria-label={`Пример: ${previewExpression}${previewProblem.operation === "addition" && previewProblem.missingAddendIndex === undefined ? " = ?" : ""}`}
                >
                  {previewProblem.operation === "addition" ? (
                    <AdditionEquation problem={previewProblem} />
                  ) : (
                    <>
                      <span>{formatMathNumber(previewProblem.left)} <i>{operationSymbols[previewProblem.operation]}</i> {formatMathNumber(previewProblem.right)}</span>
                      <span className="equation-equals" aria-hidden="true">=</span>
                      <span className="preview-answer-slot" aria-hidden="true">?</span>
                    </>
                  )}
                </div>
                </FittedEquation>
                <div className="preview-flow" aria-hidden="true">
                  <span className="preview-flow-node">выражение</span>
                  <span className="preview-flow-line" />
                  <span className="preview-flow-node preview-flow-result">ответ</span>
                </div>
              </div>
              <div className="preview-caption">
                <span className="preview-caption-mark" aria-hidden="true" />
                После старта появится новый вариант
              </div>
            </section>

            <aside className="focus-board-aside aside-ready">
              <div className="aside-label">ПЕРЕД СТАРТОМ</div>
              <ol className="ready-timeline" aria-label="Параметры занятия">
                <li className="ready-step">
                  <span className="ready-step-index">01</span>
                  <span className="ready-step-icon" aria-hidden="true"><Clock3 size={16} /></span>
                  <span className="ready-step-copy">
                    <span>Секундомер</span>
                    <strong>{formatClock(elapsed)}</strong>
                    <small>После начала занятия</small>
                  </span>
                </li>
                <li className="ready-step">
                  <span className="ready-step-index">02</span>
                  <span className="ready-step-icon" aria-hidden="true"><Timer size={16} /></span>
                  <span className="ready-step-copy">
                    <span>Время на ответ</span>
                    <strong>{launchAnswerTime}</strong>
                    <small>{launchAnswerTimeHint}</small>
                  </span>
                </li>
                <li className="ready-step ready-step-modes">
                  <span className="ready-step-index">03</span>
                  <span className="ready-step-icon" aria-hidden="true"><Calculator size={16} /></span>
                  <span className="ready-step-copy">
                    <span>Режимы тренировки</span>
                    <strong>{enabledOperationCount} {enabledOperationCount === 1 ? "режим" : "режима"}</strong>
                    <small>Примеры из выбранных режимов</small>
                    <span className="ready-operations" aria-label={`Включённые режимы: ${enabledOperations.map((operation) => operationNames[operation]).join(", ")}`}>
                      {enabledOperations.map((operation) => (
                        <span key={operation} title={operationNames[operation]}>{operationSymbols[operation]}</span>
                      ))}
                    </span>
                  </span>
                </li>
              </ol>
              <button className="focus-start-button" type="button" onClick={startSession} disabled={!hasEnabledOperation} data-testid="button-start">
                <span>Начать занятие</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
              {!hasEnabledOperation && <span className="ready-footnote">Сначала включите режим в настройках</span>}
            </aside>
          </div>
        </section>
      )}
    </main>
  );
}

/**
 * Сопоставляет URL с главной страницей, каталогом категорий и тренировкой.
 * Аргументы не нужны; возвращает экран для совпавшего маршрута или страницу 404.
 */
function App() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/math" component={MathCategoriesPage} />
      <Route path="/math/arithmetic" component={ArithmeticPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
