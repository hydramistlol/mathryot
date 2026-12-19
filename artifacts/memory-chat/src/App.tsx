import { FixedDifficulty, PauseStats, TrainingProgress, type ChangeNotice } from "./components/training-progress";
import { comfortable, continuousExercise, levelTitle, progressStatus } from "./lib/adaptive-practice";
import ThemeToggle from "./components/theme-toggle";
import { useTheme } from "./theme/useTheme";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Circle,
  CircleHelp,
  Clock3,
  Pause,
  Play,
  Settings,
  TriangleAlert,
  X,
} from "lucide-react";
import { Link, Route, Switch } from "wouter";
import HomePage from "./pages/home";
import MathProblemsPage from "./pages/math-problems";
import MathCategoriesPage from "./pages/math-categories";
import NotFound from "./pages/not-found";
import PracticeHelpDialog from "./components/practice-help-dialog";
import FittedEquation from "./components/fitted-equation";
import { SessionResults, type ExerciseResult } from "./components/session-results";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select";
import { createStaticAdditionPreview } from "./lib/addition-preview";
import {
  additionCarryPlaceOptions,
  additionCarryPlaces,
  displayedResult,
  getAvailableSubtractionBorrowPlaces,
  subtractionBorrowPlaces,
  createGeneratorHistory,
  getAvailableAdditionCarryPlaces,
  isAdditionCarryPlace,
  nextProblem as makeNextExercise,
  rememberGeneratedProblem,
  restoreGenerator,
  snapshotGenerator,
} from "./lib/arithmetic-generator";
import type {
  AdditionSettings, GeneratorHistory, MultiplicationMethodId, MultiplicationSettings,
  OperandLengths, OperandOperation, Operation, Problem, ProductOperation, ProductTask, RangeKey, StoredGeneratorHistory, SubtractionSettings,
} from "./lib/arithmetic-generator";
import {
  normalizeAdaptiveKey, adaptivePlan, adaptiveRanges, adaptiveRangeLabel, chooseAdaptiveExercise, defaultAdaptiveOptions,
  newAdaptiveProgress, readAdaptiveOptions, readAdaptiveProfiles, recordAdaptiveAnswer, storeAdaptiveProfiles,
  type AdaptiveExercise, type AdaptiveLocks, type AdaptiveOptions, type AdaptiveRange,
} from "./lib/adaptive-practice";
import "./settings-redesign.css";
import "./addition-settings-refined.css";
import "./practice-session.css";
import "./addition-workbench.css";

/**
 * Основные типы тренировки: действия, настройки, задания и обратная связь.
 * Нужны, чтобы связать конфигурацию, генератор примеров и интерфейс едиными типами.
 */
type SeriesLength = 10 | 20 | 30;
type SeriesStage = { operation: Operation; length: SeriesLength };
type AnswerTimes = Record<Operation, number | null>;
type SettingsState = {
  enabled: Record<Operation, boolean>;
  adaptive: Record<Operation, AdaptiveOptions>;
  ranges: Record<Operation, RangeKey>;
  operandLengths: Record<OperandOperation, OperandLengths>;
  answerTimes: AnswerTimes;
  seriesEnabled: boolean;
  seriesLengths: Record<Operation, SeriesLength>;
  multiplication: MultiplicationSettings;
  addition: AdditionSettings;
  subtraction: SubtractionSettings;
  productTasks: Record<ProductOperation, ProductTask>;
};
const settingsNoticeText = {
  saved: "Настройки сохранены",
  restarted: "Серия начата заново",
  resetApplied: "Прогресс сложности сброшен",
} as const;
type SettingsNotice = keyof typeof settingsNoticeText | "";


/** Снимок сессии в sessionStorage, позволяющий продолжить тренировку после обновления вкладки. */
type StoredPracticeSession = {
  version: 1;
  started: true;
  completed?: boolean;
  paused: boolean;
  resumeAfterSettings?: boolean;
  problem: Problem;
  answer: string;
  elapsed: number;
  remaining: number;
  correct: number;
  incorrect: number;
  generatorHistory?: StoredGeneratorHistory;
  seriesPlan?: SeriesStage[];
  seriesStartIndex?: number;
  results?: ExerciseResult[];
  problemMilliseconds?: number;
  adaptiveExercise?: AdaptiveExercise;
  adaptiveLocks?: AdaptiveLocks;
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
      (candidate.completed !== undefined && typeof candidate.completed !== "boolean") ||
      (candidate.completed && candidate.seriesPlan === undefined && !candidate.results) ||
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
      candidate.incorrect! < 0 ||
      (candidate.problemMilliseconds !== undefined &&
        (!Number.isFinite(candidate.problemMilliseconds) || candidate.problemMilliseconds < 0)) ||
      (candidate.results !== undefined && (
        !Array.isArray(candidate.results) ||
        candidate.results.length > candidate.correct! + candidate.incorrect! ||
        !candidate.results.every(isStoredResult)
      )) ||
      (candidate.seriesStartIndex !== undefined && (
        !Number.isInteger(candidate.seriesStartIndex) || candidate.seriesStartIndex < 0 ||
        candidate.seriesStartIndex > (candidate.results?.length ?? 0)
      )) ||
      (candidate.adaptiveExercise !== undefined && (
        !candidate.adaptiveExercise || typeof candidate.adaptiveExercise.key !== "string" ||
        !Number.isInteger(candidate.adaptiveExercise.index) || candidate.adaptiveExercise.index < 0 ||
        !Number.isInteger(candidate.adaptiveExercise.base) || candidate.adaptiveExercise.base < 0 ||
        typeof candidate.adaptiveExercise.probe !== "boolean" || typeof candidate.adaptiveExercise.review !== "boolean"
      )) ||
      (candidate.adaptiveLocks !== undefined && (
        !candidate.adaptiveLocks || typeof candidate.adaptiveLocks !== "object" ||
        Object.values(candidate.adaptiveLocks).some((lock) =>
          !lock || typeof lock.key !== "string" || !Number.isInteger(lock.index) || lock.index < 0
        )
      )) ||
      (candidate.seriesPlan !== undefined && !isStoredSeries(candidate))
    ) {
      sessionStorage.removeItem(practiceSessionStorageKey);
      return null;
    }
    if (candidate.adaptiveExercise) candidate.adaptiveExercise.key = normalizeAdaptiveKey(candidate.adaptiveExercise.key);
    for (const lock of Object.values(candidate.adaptiveLocks ?? {})) lock.key = normalizeAdaptiveKey(lock.key);
    for (const result of candidate.results ?? []) {
      if (typeof result.adaptive?.key === "string") result.adaptive.key = normalizeAdaptiveKey(result.adaptive.key);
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

function isStoredResult(result: ExerciseResult) {
  return result && isStoredProblem(result.problem) &&
    (result.answer === null || typeof result.answer === "string") &&
    typeof result.correct === "boolean" &&
    Number.isFinite(result.milliseconds) && result.milliseconds >= 0;
}

function isStoredSeries(session: Partial<StoredPracticeSession>) {
  const { seriesPlan, results, problem } = session;
  if (!Array.isArray(seriesPlan) || !Array.isArray(results) || !problem) return false;
  if (!seriesPlan.length || seriesPlan.length > operations.length) return false;
  const seen = new Set<Operation>();
  for (const stage of seriesPlan) {
    if (!stage || !operations.includes(stage.operation) || seen.has(stage.operation) ||
      !validSeriesLengths.has(stage.length)) return false;
    seen.add(stage.operation);
  }
  const progress = getSeriesProgress(seriesPlan, countResultsByOperation(results.slice(session.seriesStartIndex ?? 0)));
  return session.completed ? progress === null : progress?.stage.operation === problem.operation;
}

function countResultsByOperation(results: ExerciseResult[]): Record<Operation, number> {
  const counts = { addition: 0, subtraction: 0, multiplication: 0, division: 0 };
  for (const { problem } of results) counts[problem.operation]++;
  return counts;
}

function getSeriesProgress(plan: SeriesStage[], counts: Record<Operation, number>) {
  const [stage, next] = plan.filter(({ operation, length }) => counts[operation] < length);
  return stage ? { stage, completed: counts[stage.operation], next } : null;
}

function makeSeriesPlan(settings: SettingsState): SeriesStage[] {
  return settings.seriesEnabled
    ? operations.filter((operation) => settings.enabled[operation])
      .map((operation) => ({ operation, length: settings.seriesLengths[operation] }))
    : [];
}

function restrictToOperation(settings: SettingsState, operation: Operation) {
  return {
    ...settings,
    enabled: Object.fromEntries(operations.map((item) => [item, item === operation])) as SettingsState["enabled"],
  };
}

function readProblemMilliseconds(clock: { ms: number; since: number | null }) {
  return clock.ms + (clock.since === null ? 0 : performance.now() - clock.since);
}

/**
 * Удаляет сохранённую тренировку после выхода из тренировки.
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
  const sanitized = value.replace(/−/g, "-").replace(/[^0-9.,-]/g, "");
  const separatorIndex = sanitized.search(/[.,]/);
  if (separatorIndex === -1) return sanitized;
  return `${sanitized.slice(0, separatorIndex + 1)}${sanitized.slice(separatorIndex + 1).replace(/[.,]/g, "")}`;
}

// Максимум 8 цифр у произведения 9999 × 9999, плюс одна запасная.
const maxAnswerDigits = 9;
const completeAnswerPattern = /^-?(?:\d+|\d*[.,]\d+)$/;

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
const rangeOptions: { id: RangeKey; display: string }[] = [
  { id: "1-9", display: "1 – 9" },
  { id: "10-99", display: "10 – 99" },
  { id: "100-999", display: "100 – 999" },
  { id: "1000-9999", display: "1 000 – 9 999" },
  { id: "off", display: "Все разрядности" },
];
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
const validSeriesLengths = new Set<unknown>([10, 20, 30]);

function normalizeSeriesLength(value: unknown): SeriesLength {
  if (value === 50) return 30;
  return validSeriesLengths.has(value) ? value as SeriesLength : 10;
}

const defaultOperandLengths: OperandLengths = { mode: "same", lengths: [1, 2, 3, 4] };

function readProductTask(value: unknown): ProductTask {
  return value === "mixed" || value === "missing" || value === "missing-left" || value === "missing-right" ? value : "result";
}

function readOperandLengths(value: Partial<OperandLengths> | undefined): OperandLengths {
  const lengths = Array.isArray(value?.lengths)
    ? [...new Set(value.lengths.filter((length) => Number.isInteger(length) && length >= 1 && length <= 4))]
    : [];
  return {
    mode: value?.mode === "different" ? "different" : "same",
    lengths: lengths.length >= 2 ? lengths : defaultOperandLengths.lengths,
  };
}

const defaultSubtraction: SubtractionSettings = {
  mode: "custom", taskKind: "difference", operands: 2, borrow: "any", borrowPlace: "any",
};

function normalizeSubtraction(settings: SubtractionSettings, range: RangeKey, lengths: OperandLengths): SubtractionSettings {
  const available = getAvailableSubtractionBorrowPlaces(range, lengths, settings.operands);
  return {
    ...settings,
    borrow: settings.borrow === "yes" && !available.length ? "any" : settings.borrow,
    borrowPlace: available.includes(settings.borrowPlace) ? settings.borrowPlace : "any",
  };
}

const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  adaptive: { addition: defaultAdaptiveOptions, subtraction: defaultAdaptiveOptions,
    multiplication: defaultAdaptiveOptions, division: defaultAdaptiveOptions },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  subtraction: defaultSubtraction,
  productTasks: { multiplication: "result", division: "result" },
  operandLengths: { subtraction: defaultOperandLengths, multiplication: defaultOperandLengths, division: defaultOperandLengths },
  answerTimes: { addition: 30, subtraction: 30, multiplication: 30, division: 30 },
  seriesEnabled: false,
  seriesLengths: { addition: 10, subtraction: 10, multiplication: 10, division: 10 },
  multiplication: { methods: [], multipliers: [], tables: [] },
  addition: {
    mode: "custom",
    carry: "any",
    carryPlace: "any",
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
      sessionLength?: unknown;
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
      adaptive: { addition: readAdaptiveOptions(parsed.adaptive?.addition), subtraction: readAdaptiveOptions(parsed.adaptive?.subtraction),
        multiplication: readAdaptiveOptions(parsed.adaptive?.multiplication), division: readAdaptiveOptions(parsed.adaptive?.division) },
      ranges: { ...initialSettings.ranges, ...parsed.ranges },
      productTasks: {
        multiplication: readProductTask(parsed.productTasks?.multiplication),
        division: readProductTask(parsed.productTasks?.division),
      },
      operandLengths: {
        subtraction: readOperandLengths(parsed.operandLengths?.subtraction),
        multiplication: readOperandLengths(parsed.operandLengths?.multiplication),
        division: readOperandLengths(parsed.operandLengths?.division),
      },
      answerTimes: Object.fromEntries(
        operations.map((operation) => [
          operation,
          normalizeAnswerTime(parsed.answerTimes?.[operation], legacyAnswerTime),
        ]),
      ) as AnswerTimes,
      seriesEnabled: typeof parsed.seriesEnabled === "boolean"
        ? parsed.seriesEnabled
        : validSeriesLengths.has(parsed.sessionLength) || parsed.sessionLength === 50,
      seriesLengths: Object.fromEntries(operations.map((operation) => [
        operation, normalizeSeriesLength(parsed.seriesLengths?.[operation] ?? parsed.sessionLength),
      ])) as SettingsState["seriesLengths"],
      subtraction: normalizeSubtraction({
        mode: parsed.subtraction?.mode === "mixed" ? "mixed" : "custom",
        taskKind: parsed.subtraction?.taskKind === "missing" ? "missing" : "difference",
        operands: parsed.subtraction?.operands === 3 ? 3 : 2,
        borrow: parsed.subtraction?.borrow === "yes" || parsed.subtraction?.borrow === "no" ? parsed.subtraction.borrow : "any",
        borrowPlace: isAdditionCarryPlace(parsed.subtraction?.borrowPlace) ? parsed.subtraction.borrowPlace : "any",
      }, parsed.adaptive?.subtraction?.enabled ? readAdaptiveOptions(parsed.adaptive.subtraction).ceiling
        : parsed.ranges?.subtraction ?? initialSettings.ranges.subtraction, readOperandLengths(parsed.operandLengths?.subtraction)),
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
        mode: savedAdditionMode === "custom" || savedAdditionMode === "chain" || wasSimplePreset ? "custom" : "mixed",
        carry: savedAddition.carry === "no" || savedAddition.carry === "yes" ? savedAddition.carry : "any",
        carryPlace: isAdditionCarryPlace(savedAddition.carryPlace) ? savedAddition.carryPlace : "any",
        taskKind: wasSimplePreset || savedAdditionMode === "chain"
          ? "sum"
          : savedAddition.taskKind === "missing" ? "missing" : "sum",
        addends: wasSimplePreset ? 2 : savedAdditionMode === "chain" || savedAddition.addends === 3 ? 3 : 2,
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
  const terms = getProblemOperands(problem);
  const expression = terms.map((term, index) =>
    index === problem.missingAddendIndex ? "?" : formatMathNumber(term),
  ).join(` ${operationSymbols[problem.operation]} `);
  return problem.missingAddendIndex === undefined ? expression : `${expression} = ${formatMathNumber(displayedResult(problem))}`;
}

/**
 * Показывает уравнение сложения и размещает поле ответа в нужной позиции.
 * Принимает задание и необязательное поле ввода; возвращает разметку выражения.
 */
function OperandEquation({
  problem,
  answerField,
}: {
  problem: Problem;
  answerField?: ReactNode;
}) {
  const terms = getProblemOperands(problem);
  const total = displayedResult(problem);
  const missingIndex = problem.missingAddendIndex;
  const answerSlot = <span className="addition-answer-slot" aria-hidden="true">?</span>;

  return (
    <>
      {terms.map((term, index) => (
        <span className="addition-equation-term" key={`${term}-${index}`}>
          {index === missingIndex
            ? answerField ?? answerSlot
            : <span>{formatMathNumber(term)}</span>}
          {index < terms.length - 1 && <span className="addition-equation-operator" aria-hidden="true">{operationSymbols[problem.operation]}</span>}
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

function AdditionSettingsPreview({ range, addition }: { range: RangeKey; addition: AdditionSettings }) {
  const [variant, setVariant] = useState(false);
  const mixed = addition.mode === "mixed";
  const chooseCarry = !mixed && addition.carry === "any";
  const problem = useMemo(() => createStaticAdditionPreview(range, mixed
    ? { ...addition, mode: "custom", addends: 2, taskKind: variant ? "missing" : "sum", carry: variant ? "no" : "yes", carryPlace: "any" }
    : chooseCarry ? { ...addition, carry: variant ? "yes" : "no", carryPlace: "any" } : addition
  ), [range, addition, mixed, chooseCarry, variant]);
  const terms = getProblemOperands(problem);
  const lengths = terms.map((term) => String(term).length).sort((a, b) => a - b);
  const task = problem.missingAddendIndex === undefined ? "Найдите сумму" : "Найдите пропущенное слагаемое";
  const carry = additionCarryPlaces(terms);
  const targetCarry = !mixed && addition.carry === "yes"
    ? additionCarryPlaceOptions.find(({ value }) => value === addition.carryPlace)
    : undefined;
  const description = addition.digitLengthMode === "different"
    ? `Длины в этом примере: ${lengths.join(" · ")}`
    : `${lengths[0]} ${lengths[0] === 1 ? "цифра" : "цифры"} в каждом слагаемом`;

  return (
    <aside className="addition-live-preview" data-testid="addition-example-card" aria-labelledby="addition-preview-title">
      <div className="addition-preview-heading">
        <h2 id="addition-preview-title">Как выглядит задание</h2>
      </div>
      {(mixed || chooseCarry) && (
        <div className="addition-preview-variants addition-choice-row task-variant-tabs" role="group" aria-label="Вариант образца">
          <button type="button" aria-pressed={!variant} onClick={() => setVariant(false)}>
            {mixed ? "Найти сумму" : "Без переноса"}
          </button>
          <button type="button" aria-pressed={variant} onClick={() => setVariant(true)}>
            {mixed ? "Найти число" : "С переносом"}
          </button>
        </div>
      )}
      <AdditionPreviewEquation key={JSON.stringify(problem)} problem={problem} task={task} />
      <div className="addition-preview-meta">
        <span>{description}</span>
        <span>{targetCarry ? `Перенос · ${targetCarry.label.toLowerCase()}` : carry.length ? "С переносом" : "Без переноса"}</span>
      </div>
    </aside>
  );
}

function AdditionPreviewEquation({ problem, task }: { problem: Problem; task: string }) {
  const expression = getProblemExpression(problem);
  const prompt = problem.missingAddendIndex === undefined ? `${expression} = ?` : expression;
  return (
    <div className="addition-preview-example">
      <span className="addition-preview-task" data-testid="addition-example-note">{task}</span>
      <FittedEquation>
        <div className="addition-preview-equation" aria-label={prompt} data-testid="addition-example-preview">
          <OperandEquation problem={problem} />
        </div>
      </FittedEquation>
    </div>
  );
}

function PracticeFormatIcon({ selected }: { selected: boolean }) {
  return selected ? (
    <svg className="addition-format-icon" width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx={12} cy={12} r={11} fill="var(--ui-format-check-fill)" />
      <path d="m7.4 12 3 3 6.2-6.2" fill="none" stroke="var(--ui-text-on-accent)"
        strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <Circle className="addition-format-icon" size={16} strokeWidth={1.5} aria-hidden="true" />
  );
}

function SubtractionPreview({ settings }: { settings: SettingsState }) {
  const [variant, setVariant] = useState(false);
  const config = settings.subtraction;
  const mixed = config.mode === "mixed";
  const canChooseBorrow = !mixed && config.borrow === "any" &&
    getAvailableSubtractionBorrowPlaces(settings.ranges.subtraction, settings.operandLengths.subtraction, config.operands).length > 0;
  const problem = useMemo(() => createStaticPreviewProblem({
    ...settings,
    subtraction: {
      ...config, mode: "custom",
      operands: mixed ? 2 : config.operands,
      taskKind: mixed ? variant ? "missing" : "difference" : config.taskKind,
      borrow: canChooseBorrow ? variant ? "yes" : "no" : mixed ? "any" : config.borrow,
      borrowPlace: config.borrow === "yes" ? config.borrowPlace : "any",
    },
  }, "subtraction"), [settings, config, mixed, variant, canChooseBorrow]);

  return (
    <aside className="addition-live-preview" aria-label="Образец задания">
      <div className="addition-preview-heading">
        <h2>Как выглядит задание</h2>
      </div>
      {(mixed || canChooseBorrow) && (
        <div className="addition-preview-variants addition-choice-row task-variant-tabs" role="group" aria-label="Вариант образца">
          <button type="button" aria-pressed={!variant} onClick={() => setVariant(false)}>
            {mixed ? "Найти разность" : "Без заимствования"}
          </button>
          <button type="button" aria-pressed={variant} onClick={() => setVariant(true)}>
            {mixed ? "Найти число" : "С заимствованием"}
          </button>
        </div>
      )}
      <AdditionPreviewEquation key={JSON.stringify(problem)} problem={problem}
        task={problem.missingAddendIndex === undefined ? "Найдите разность" : "Найдите пропущенное число"} />
      <div className="addition-preview-meta">
        <span>{getProblemOperands(problem).length} числа</span>
        <span>{subtractionBorrowPlaces(getProblemOperands(problem)).length ? "С заимствованием" : "Без заимствования"}</span>
      </div>
    </aside>
  );
}

/**
 * Строит предсказуемый образец для выбранной категории.
 * Принимает настройки и открытую вкладку; возвращает фиксированный пример, не влияющий на задания тренировки.
 */
function createStaticPreviewProblem(settings: SettingsState, operation: OperandOperation): Problem {
  if (operation === "subtraction" || settings.operandLengths[operation].mode === "different" || settings.productTasks[operation] !== "result") {
    let seed = 41;
    const history = createGeneratorHistory(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    });
    return makeNextExercise(restrictToOperation(settings, operation), history);
  }
  const range = rangeOptions.find((option) => option.id === settings.ranges[operation]) ?? rangeOptions[0];

  const samplesByRange: Record<RangeKey, {
    multiplication: [number, number];
    division: [number, number];
  }> = {
    "1-9": { multiplication: [6, 7], division: [8, 2] },
    "10-99": { multiplication: [24, 13], division: [84, 21] },
    "100-999": { multiplication: [124, 316], division: [672, 168] },
    "1000-9999": { multiplication: [1246, 2357], division: [6720, 1680] },
    off: { multiplication: [24, 13], division: [84, 21] },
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
    answer: operation === "division" ? left / right : left * right,
  };
}

function formatRange(settings: SettingsState, operation: Operation) {
  return settings.adaptive[operation].enabled ? settings.adaptive[operation].ceiling : settings.ranges[operation];
}

/** Сериализует только настройки, влияющие на генерацию; возвращает ключ для сравнения снимков. */
function problemSettingsKey(settings: SettingsState) {
  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  return JSON.stringify({
    enabledOperations,
    adaptive: enabledOperations.map((operation) => settings.adaptive[operation]),
    ranges: enabledOperations.map((operation) => [operation, settings.ranges[operation]]),
    operandLengths: enabledOperations.filter((operation) => operation !== "addition")
      .map((operation) => [operation, settings.operandLengths[operation]]),
    addition: settings.enabled.addition ? settings.addition : null,
    subtraction: settings.enabled.subtraction ? settings.subtraction : null,
    productTasks: enabledOperations.filter((operation) => operation === "multiplication" || operation === "division")
      .map((operation) => [operation, settings.productTasks[operation]]),
    multiplication: settings.enabled.multiplication ? settings.multiplication : null,
  });
}

/** Преобразует число секунд в формат М:СС; принимает длительность и возвращает строку таймера. */
function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Управляет настройками и ходом арифметической тренировки.
 * Принимает данные через браузерное хранилище и действия пользователя;
 * возвращает экран подготовки, настроек или решения примеров.
 */
function observeChoiceIndicator(row: HTMLDivElement | null) {
  const selected = row?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
  if (!row || !selected) return;

  const label = selected.querySelector<HTMLElement>("[data-indicator-label]");
  const positionIndicator = () => {
    const labelBounds = label?.getBoundingClientRect();
    const left = labelBounds ? labelBounds.left - row.getBoundingClientRect().left : selected.offsetLeft;
    row.style.setProperty("--range-indicator-x", `${left}px`);
    row.style.setProperty("--range-indicator-y", `${selected.offsetTop}px`);
    row.style.setProperty("--range-indicator-width", `${labelBounds?.width ?? selected.offsetWidth}px`);
    row.style.setProperty("--range-indicator-height", `${selected.offsetHeight}px`);
  };

  positionIndicator();
  const observer = new ResizeObserver(positionIndicator);
  observer.observe(row);
  if (label) observer.observe(label);
  row.querySelectorAll("button").forEach((button) => observer.observe(button));
  return () => observer.disconnect();
}

function ArithmeticPage() {
  const { theme } = useTheme();
  const isDarkTheme = theme === "dark";
  // Состояние экрана, пользовательских настроек, примеров и результатов занятия.
  const [restoredPracticeSession] = useState(readStoredPracticeSession);
  const shouldRestoreSettingsOpen = !restoredPracticeSession?.completed && hasSettingsPanelQuery();
  const [savedSettings, setSavedSettings] = useState<SettingsState>(readSettings);
  const [draftSettings, setDraftSettings] = useState<SettingsState | null>(null);
  const settings = draftSettings ?? savedSettings;
  const settingsRef = useRef(savedSettings);
  const [storedAdaptiveProfiles] = useState(readAdaptiveProfiles);
  const adaptiveProfiles = useRef(storedAdaptiveProfiles);
  const adaptiveLocks = useRef<AdaptiveLocks>(restoredPracticeSession?.adaptiveLocks ?? {});
  const adaptiveExercise = useRef(restoredPracticeSession?.adaptiveExercise);
  const [changeNotice, setChangeNotice] = useState<ChangeNotice | null>(null);
  useEffect(() => {
    if (!changeNotice) return;
    const timeout = window.setTimeout(() => setChangeNotice(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [changeNotice]);
  const [difficultyNotice, setDifficultyNotice] = useState<{ operation: Operation; text: string } | null>(null);
  useEffect(() => {
    if (!difficultyNotice) return;
    const timeout = window.setTimeout(() => setDifficultyNotice(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [difficultyNotice]);
  const [settingsSaveError, setSettingsSaveError] = useState(false);
  const [confirmSeriesRestart, setConfirmSeriesRestart] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<SettingsNotice>("");
  const isResetNotice = settingsNotice === "resetApplied";
  useEffect(() => {
    if (!settingsNotice) return;
    const timeout = window.setTimeout(() => setSettingsNotice(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [settingsNotice]);
  const [additionCarryPlaceNotice, setAdditionCarryPlaceNotice] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(shouldRestoreSettingsOpen || !restoredPracticeSession);
  const [practiceHelpOpen, setPracticeHelpOpen] = useState(false);
  const resumeAfterPracticeHelpRef = useRef(false);
  const [selectedTab, setSelectedTab] = useState<Operation>("addition");
  const usesOperationWorkbench = selectedTab !== "addition";
  const [productPreviewTask, setProductPreviewTask] = useState<ProductTask>("result");
  const selectedAdaptive = settings.adaptive[selectedTab];
  const previewPlan = useMemo(() => adaptivePlan(settings, selectedTab, selectedAdaptive),
    [settings, selectedTab, selectedAdaptive]);
  const firstLevel = previewPlan?.levels[0];
  const previewSettings = useMemo(() => {
    if (!previewPlan) return settings;
    if (!firstLevel) return null;
    const level = firstLevel.settings;
    return {
      ...settings, ranges: level.ranges, adaptiveDigits: level.adaptiveDigits,
      multiplication: level.multiplication,
      operandLengths: { ...settings.operandLengths, ...level.operandLengths },
      addition: { ...settings.addition, digitLengths: level.addition.digitLengths },
    };
  }, [settings, firstLevel, previewPlan]);
  const previewProblem = useMemo(() => {
    if (!previewSettings || (selectedTab !== "multiplication" && selectedTab !== "division")) return null;
    if (previewSettings.productTasks[selectedTab] !== "mixed") return createStaticPreviewProblem(previewSettings, selectedTab);
    return createStaticPreviewProblem({
      ...previewSettings, productTasks: { ...previewSettings.productTasks, [selectedTab]: productPreviewTask },
    }, selectedTab);
  }, [selectedTab, previewSettings, productPreviewTask]);
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });
  const [highlightedSettingsId, setHighlightedSettingsId] = useState<string | null>(null);
  const [openTimer, setOpenTimer] = useState(false);
  const [timerMenuDirection, setTimerMenuDirection] = useState<"up" | "down">("down");
  const [timerMenuMaxHeight, setTimerMenuMaxHeight] = useState(320);
  const [started, setStarted] = useState(() => Boolean(restoredPracticeSession && !restoredPracticeSession.completed));
  const [paused, setPaused] = useState(() => restoredPracticeSession?.paused ?? false);
  const [sessionComplete, setSessionComplete] = useState(restoredPracticeSession?.completed ?? false);
  useEffect(() => {
    if (sessionComplete) window.scrollTo({ top: 0, behavior: "instant" });
  }, [sessionComplete]);
  const [seriesPlan, setSeriesPlan] = useState<SeriesStage[]>(() => restoredPracticeSession?.seriesPlan ?? []);
  const [results, setResults] = useState<ExerciseResult[]>(() => restoredPracticeSession?.results ?? []);
  const [seriesStartIndex, setSeriesStartIndex] = useState(restoredPracticeSession?.seriesStartIndex ?? 0);
  const seriesResults = useMemo(() => results.slice(seriesStartIndex), [results, seriesStartIndex]);
  const completedByOperation = useMemo(() => countResultsByOperation(seriesResults), [seriesResults]);
  const problemClock = useRef({ ms: restoredPracticeSession?.problemMilliseconds ?? 0, since: null as number | null });
  const [elapsed, setElapsed] = useState(() => Math.floor(restoredPracticeSession?.elapsed ?? 0));
  const [remaining, setRemaining] = useState(() => Math.ceil(restoredPracticeSession?.remaining ?? 30));
  const sessionClock = useRef({ ms: (restoredPracticeSession?.elapsed ?? 0) * 1000, since: null as number | null });
  const deadline = useRef(sessionClock.current.ms + (restoredPracticeSession?.remaining ?? 30) * 1000);
  const [hasTouchKeypad, setHasTouchKeypad] = useState(() =>
    window.matchMedia(touchAnswerKeypadMediaQuery).matches,
  );
  const [isCompactTouchLandscape, setIsCompactTouchLandscape] = useState(() =>
    window.matchMedia(compactTouchLandscapeMediaQuery).matches,
  );
  const [correct, setCorrect] = useState(() => restoredPracticeSession?.correct ?? 0);
  const [incorrect, setIncorrect] = useState(() => restoredPracticeSession?.incorrect ?? 0);
  const problemHistoryRef = useRef<GeneratorHistory | null>(null);
  if (!problemHistoryRef.current || !(problemHistoryRef.current.pools instanceof Map)) {
    problemHistoryRef.current = restoreGenerator(restoredPracticeSession?.generatorHistory);
  }
  const restoredProblemSeededRef = useRef(false);
  if (restoredPracticeSession && !restoredProblemSeededRef.current) {
    if (!restoredPracticeSession.generatorHistory) {
      rememberGeneratedProblem(restoredPracticeSession.problem, problemHistoryRef.current);
    }
    restoredProblemSeededRef.current = true;
  }
  const [problem, setProblem] = useState<Problem>(() =>
    restoredPracticeSession?.problem ?? makeNextExercise(initialSettings, createGeneratorHistory()));
  const generatorHistorySnapshot = useMemo(
    () => snapshotGenerator(problemHistoryRef.current!),
    [problem],
  );
  const [answer, setAnswer] = useState(() => restoredPracticeSession?.answer ?? "");
  const resumeAfterSettingsRef = useRef(
    shouldRestoreSettingsOpen ? restoredPracticeSession?.resumeAfterSettings ?? false : false,
  );

  // Ссылки нужны для доступа к элементам интерфейса и таймерам между рендерами.
  const tabsRef = useRef<HTMLDivElement>(null);
  const settingsActionsRef = useRef<HTMLDivElement>(null);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const timerControlRef = useRef<HTMLDivElement>(null);
  const timerMenuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const enterKeyHeldRef = useRef(false);
  const hasUserFocusedAnswerRef = useRef(false);
  const wasCompactTouchLandscapeRef = useRef(false);
  const landscapeRestoreScrollRef = useRef<number | null>(null);
  const practiceExerciseRef = useRef<HTMLElement>(null);
  const settingsHighlightTimerRef = useRef<number | undefined>(undefined);
  const settingsScrollObserverRef = useRef<IntersectionObserver | null>(null);

  // Синхронизирует актуальные настройки для отложенных обработчиков.
  useLayoutEffect(() => {
    settingsRef.current = savedSettings;
  }, [savedSettings]);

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

  useLayoutEffect(() => {
    if (!started || paused || settingsOpen) return;
    const clock = problemClock.current;
    clock.since = performance.now();
    return () => {
      clock.ms = readProblemMilliseconds(clock);
      clock.since = null;
    };
  }, [started, paused, settingsOpen, problem]);

  // Сохраняет прогресс текущей тренировки, чтобы восстановить его после обновления страницы.
  useEffect(() => {
    if (!started && !sessionComplete) {
      clearStoredPracticeSession();
      return;
    }

    const activeMs = readProblemMilliseconds(sessionClock.current);
    const snapshot: StoredPracticeSession = {
      version: 1,
      started: true,
      completed: sessionComplete,
      paused: paused && !resumeAfterPracticeHelpRef.current,
      resumeAfterSettings: settingsOpen && resumeAfterSettingsRef.current,
      problem,
      answer,
      elapsed: activeMs / 1000,
      remaining: Math.max(0, deadline.current - activeMs) / 1000,
      correct,
      incorrect,
      generatorHistory: generatorHistorySnapshot,
      seriesPlan: seriesPlan.length ? seriesPlan : undefined,
      results,
      seriesStartIndex,
      problemMilliseconds: readProblemMilliseconds(problemClock.current),
      adaptiveExercise: adaptiveExercise.current,
      adaptiveLocks: adaptiveLocks.current,
    };
    try {
      sessionStorage.setItem(practiceSessionStorageKey, JSON.stringify(snapshot));
    } catch {
      // Тренировка продолжает работать, даже если браузер запретил хранилище.
    }
  }, [
    started, sessionComplete, paused, settingsOpen, problem, answer, elapsed, remaining, correct, incorrect,
    seriesPlan, results, seriesStartIndex, generatorHistorySnapshot,
  ]);

  // Очищает снимок сессии при окончательном уходе со страницы тренировки.
  useEffect(() => () => clearStoredPracticeSession(), []);

  // Возвращает фокус в поле ответа только тогда, когда это уместно для текущего устройства.
  useLayoutEffect(() => {
    if (!started || paused || settingsOpen) return;
    const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    if (isTouchDevice && !hasUserFocusedAnswerRef.current) return;
    inputRef.current?.focus();
  }, [started, paused, settingsOpen, settings, problem]);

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
    if (settingsHighlightTimerRef.current !== undefined) window.clearTimeout(settingsHighlightTimerRef.current);
    settingsScrollObserverRef.current?.disconnect();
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

  // Клик вне меню закрывает его, а касание в начале свайпа — нет.
  useEffect(() => {
    if (!openTimer) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      const control = timerControlRef.current;
      if (control && event.target instanceof Node && !control.contains(event.target)) {
        setOpenTimer(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (timerControlRef.current?.contains(document.activeElement)) {
        timerButtonRef.current?.focus({ preventScroll: true });
      }
      setOpenTimer(false);
    };

    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openTimer]);

  // При открытии помещает выбранное время в видимую часть меню.
  useLayoutEffect(() => {
    const menu = timerMenuRef.current;
    const selected = menu?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!openTimer || !menu || !selected) return;
    menu.scrollTop = Math.max(0, selected.offsetTop - (menu.clientHeight - selected.offsetHeight) / 2);
    selected.focus({ preventScroll: true });
  }, [openTimer]);

  // Оба счётчика используют одно активное время, включая доли секунды между паузами.
  useLayoutEffect(() => {
    if (!started || paused || settingsOpen) return;
    const clock = sessionClock.current;
    clock.since = performance.now();
    const timed = settings.answerTimes[problem.operation] !== null;
    let timer: number;
    function tick() {
      const ms = readProblemMilliseconds(clock);
      setElapsed(Math.floor(ms / 1000));
      const left = deadline.current - ms;
      if (timed && left <= 0) {
        completeCurrentProblem(false, null, "timeout");
        return;
      }
      if (timed) setRemaining(Math.ceil(left / 1000));
      const nextSecond = 1000 - ms % 1000;
      const delay = timed ? Math.min(nextSecond, left % 1000 || 1000) : nextSecond;
      timer = window.setTimeout(tick, Math.ceil(delay));
    }
    timer = window.setTimeout(tick, 0);
    return () => {
      window.clearTimeout(timer);
      clock.ms = readProblemMilliseconds(clock);
      clock.since = null;
    };
  }, [started, paused, settingsOpen, settings, problem]);

  // Вычисляет подписи, прогресс и признаки, зависящие от текущих настроек и примера.
  const currentRange = settings.ranges[selectedTab];
  const currentOperandLengths = selectedTab === "addition" ? null : settings.operandLengths[selectedTab];
  const activeProblem = problem;
  const activeProblemExpression = getProblemExpression(problem);
  const seriesProgress = getSeriesProgress(seriesPlan, completedByOperation);
  const isSeries = seriesPlan.length > 0;
  const currentAnswerTime = settings.answerTimes[problem.operation];
  const answerDuration = currentAnswerTime ?? 30;
  const progress = currentAnswerTime === null ? 1 : Math.max(0, Math.min(1, remaining / answerDuration));
  const enabledOperationCount = operations.filter((operation) => settings.enabled[operation]).length;
  const hasEnabledOperation = enabledOperationCount > 0;
  const isLastEnabledOperation = (operation: Operation) =>
    settings.enabled[operation] && enabledOperationCount === 1;
  const multiplicationRangeHint = settings.multiplication.multipliers.length > 0
    || settings.multiplication.methods.length > 0 || settings.multiplication.tables.length > 0
    ? "Эта настройка задаёт длину первого множителя только в примерах с фиксированным множителем"
    : "Диапазон обоих чисел";
  const allMultiplicationTablesSelected = multiplicationTableOptions.every((value) =>
    settings.multiplication.tables.includes(value),
  );
  const hasLongEquation = activeProblemExpression.length > 10 || String(Math.abs(activeProblem.answer)).length > 4;

  function openSettings() {
    setSettingsNotice("");
    resumeAfterSettingsRef.current = started && !paused;
    if (started && !paused) setPaused(true);
    syncSettingsPanelQuery(true);
    setSettingsOpen(true);
  }

  function closeSettings(resume = true, keepOpen = false) {
    clearSettingsHighlight();
    setAdditionCarryPlaceNotice("");
    setDraftSettings(null);
    setSettingsSaveError(false);
    setConfirmSeriesRestart(false);

    setOpenTimer(false);
    syncSettingsPanelQuery(keepOpen);
    setSettingsOpen(keepOpen);
    if (resume && resumeAfterSettingsRef.current) setPaused(false);
    resumeAfterSettingsRef.current = false;
  }

  const unavailableAdaptiveOperation = operations.find((operation) =>
    settings.enabled[operation] && adaptivePlan(settings, operation, settings.adaptive[operation])?.levels.length === 0,
  );

  function persistSettings() {
    if (unavailableAdaptiveOperation) return false;
    try {
      localStorage.setItem("masikov-settings", JSON.stringify(settings));
    } catch {
      setSettingsSaveError(true);
      return false;
    }

    const resetOperations = operations.filter((operation) => settings.adaptive[operation].reset !== savedSettings.adaptive[operation].reset);
    if (resetOperations.length) {
      adaptiveProfiles.current = Object.fromEntries(Object.entries(adaptiveProfiles.current).filter(([key]) =>
        !resetOperations.some((operation) => key.startsWith(`${operation}:`)),
      ));
      storeAdaptiveProfiles(adaptiveProfiles.current);
    }
    setSavedSettings(settings);
    setSettingsNotice(resetOperations.length ? "resetApplied" : "saved");
    return true;
  }

  function saveSettings() {
    if (!persistSettings()) return;
    setPaused(false);
    if (!draftSettings) {
      closeSettings();
      return;
    }
    if (seriesPlan.length > 0 && !settings.seriesEnabled) {
      closeSettings(false);
      beginSession();
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    if (operations.some(op => settings.enabled[op] !== savedSettings.enabled[op])) {
      problemHistoryRef.current!.pendingOperations = undefined;
    }
    const nextPlan = makeSeriesPlan(settings);
    const enteringSeries = nextPlan.length > 0 && seriesPlan.length === 0;
    const nextStage = enteringSeries ? nextPlan[0] : getSeriesProgress(nextPlan, completedByOperation)?.stage;
    if (enteringSeries) lockAdaptiveLevels(settings, nextPlan);
    else if (!nextPlan.length) adaptiveLocks.current = {};
    if (enteringSeries) setSeriesStartIndex(results.length);
    setSeriesPlan(nextPlan);
    if (nextPlan.length && !nextStage) {
      endSeries();
      closeSettings(false);
      return;
    }

    const operation = problem.operation;
    const canKeepProblem = !enteringSeries && settings.enabled[operation] &&
      (!nextStage || nextStage.operation === operation) &&
      problemSettingsKey(restrictToOperation(settings, operation)) ===
        problemSettingsKey(restrictToOperation(savedSettings, operation));
    if (!canKeepProblem) {
      advanceToNextProblem(nextStage?.operation, settings, nextPlan.length > 0);
    } else if (settings.answerTimes[operation] !== savedSettings.answerTimes[operation]) {
      setAnswerTimeRemaining(settings.answerTimes[operation] ?? 30);
    }
    closeSettings();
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
    deadline.current = readProblemMilliseconds(sessionClock.current) + seconds * 1000;
    setRemaining(seconds);
  }

  /** Меняет режим и длину серии в черновике. */
  function setSeriesLength(length: SeriesLength | null) {
    setDraftSettings({
      ...settings,
      seriesEnabled: length !== null,
      seriesLengths: length === null
        ? settings.seriesLengths
        : { ...settings.seriesLengths, [selectedTab]: length },
    });
  }

  /** Переключает арифметическое действие, не позволяя выключить последнее активное. */
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    setDraftSettings({ ...settings, enabled });
  }

  /** Keeps a targeted carry only while the selected number lengths can still produce it. */
  function reconcileAdditionCarryPlace(addition: AdditionSettings, range: RangeKey) {
    if (addition.mode === "mixed" || addition.carry !== "yes" || addition.carryPlace === "any") {
      setAdditionCarryPlaceNotice("");
      return addition;
    }
    if (getAvailableAdditionCarryPlaces(range, addition).includes(addition.carryPlace)) {
      setAdditionCarryPlaceNotice("");
      return addition;
    }
    const label = additionCarryPlaceOptions.find((option) => option.value === addition.carryPlace)?.label;
    setAdditionCarryPlaceNotice(
      `С новыми настройками выбранный разряд переноса (${label?.toLowerCase()}) недоступен. Теперь перенос возможен из любого доступного разряда.`,
    );
    return { ...addition, carryPlace: "any" as const };
  }

  /** Объединяет новые параметры сложения с текущим черновиком. */
  function updateAdditionSettings(addition: Partial<AdditionSettings>) {
    const nextAddition = reconcileAdditionCarryPlace(
      { ...settings.addition, ...addition },
      formatRange(settings, "addition"),
    );
    setDraftSettings({ ...settings, addition: nextAddition });
  }

  /** Добавляет или убирает допустимую разрядность, сохраняя минимум две для смешанного примера. */
  function toggleAdditionDigitLength(digits: number) {
    const selected = settings.addition.digitLengths.includes(digits);
    if (selected && settings.addition.digitLengths.length <= 2) return;
    const digitLengths = selected
      ? settings.addition.digitLengths.filter((value) => value !== digits)
      : [...settings.addition.digitLengths, digits].sort((left, right) => left - right);
    updateAdditionSettings({ digitLengths });
  }

  /** Добавляет или убирает специальный приём умножения в настройках. */
  function toggleMultiplicationMethod(method: MultiplicationMethodId) {
    const selected = settings.multiplication.methods.includes(method);
    const methods = selected
      ? settings.multiplication.methods.filter((item) => item !== method)
      : [...settings.multiplication.methods, method];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, methods } });
  }

  /** Добавляет или убирает множитель из набора специальных примеров. */
  function toggleFixedMultiplier(multiplier: number) {
    const selected = settings.multiplication.multipliers.includes(multiplier);
    const multipliers = selected
      ? settings.multiplication.multipliers.filter((item) => item !== multiplier)
      : [...settings.multiplication.multipliers, multiplier];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, multipliers } });
  }

  /** Включает или выключает отдельную таблицу умножения. */
  function toggleMultiplicationTable(multiplier: number) {
    const selected = settings.multiplication.tables.includes(multiplier);
    const tables = selected
      ? settings.multiplication.tables.filter((item) => item !== multiplier)
      : [...settings.multiplication.tables, multiplier];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, tables } });
  }

  /** Выбирает все таблицы умножения либо снимает выбор со всех сразу. */
  function toggleAllMultiplicationTables() {
    const tables = allMultiplicationTablesSelected ? [] : [...multiplicationTableOptions];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, tables } });
  }

  function clearSettingsHighlight() {
    settingsScrollObserverRef.current?.disconnect();
    settingsScrollObserverRef.current = null;
    window.clearTimeout(settingsHighlightTimerRef.current);
    settingsHighlightTimerRef.current = undefined;
    setHighlightedSettingsId(null);
  }

  function navigateToSettingsCard(event: ReactMouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const card = document.getElementById(event.currentTarget.hash.slice(1));
    const heading = card?.querySelector("h2");
    if (!card || !heading) return;

    event.preventDefault();
    clearSettingsHighlight();

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || entry.intersectionRatio < 1) return;
      observer.disconnect();
      settingsScrollObserverRef.current = null;
      heading.focus({ preventScroll: true });
      setHighlightedSettingsId(card.id);
      settingsHighlightTimerRef.current = window.setTimeout(() => {
        setHighlightedSettingsId(null);
        settingsHighlightTimerRef.current = undefined;
      }, 1200);
    }, { threshold: 1 });

    settingsScrollObserverRef.current = observer;
    observer.observe(heading);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }

  /** Открывает или закрывает список времени ответа с учётом свободного места на экране. */
  function openTimerMenu() {
    if (!openTimer && timerButtonRef.current && !window.matchMedia("(max-width: 760px)").matches) {
      const rect = timerButtonRef.current.getBoundingClientRect();
      const menuHeaderHeight = 62;
      const numberOfRows = 1 + Math.ceil(answerTimeOptions.filter(({ value }) => value !== null).length / 3);
      const optionsHeight = numberOfRows * 44 + (numberOfRows - 1) * 4;
      const menuHeight = menuHeaderHeight + optionsHeight;
      const actionsTop = settingsActionsRef.current?.getBoundingClientRect().top ?? window.innerHeight;
      const spaceBelow = Math.min(window.innerHeight, actionsTop) - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setTimerMenuDirection(openUp ? "up" : "down");
      setTimerMenuMaxHeight(Math.max(44, Math.min(optionsHeight, availableSpace - menuHeaderHeight - 8)));
    }

    setOpenTimer((open) => !open);
  }

  function updateOperandLengths(operation: OperandOperation, choice: OperandLengths) {
    setDraftSettings({
      ...settings, operandLengths: { ...settings.operandLengths, [operation]: choice },
      subtraction: operation === "subtraction"
        ? normalizeSubtraction(settings.subtraction, formatRange(settings, "subtraction"), choice) : settings.subtraction,
    });
  }

  function selectRange(range: RangeKey) {
    const nextAddition = selectedTab === "addition"
      ? reconcileAdditionCarryPlace(settings.addition, range)
      : settings.addition;
    setDraftSettings({
      ...settings,
      ranges: { ...settings.ranges, [selectedTab]: range },
      addition: nextAddition,
      subtraction: selectedTab === "subtraction"
        ? normalizeSubtraction(settings.subtraction, range, settings.operandLengths.subtraction) : settings.subtraction,
    });

  }

  /** Обновляет лимит времени выбранного действия в черновике. */
  function selectAnswerTime(value: number | null) {
    setDraftSettings(
      { ...settings, answerTimes: { ...settings.answerTimes, [selectedTab]: value } },
    );
    setOpenTimer(false);
    timerButtonRef.current?.focus({ preventScroll: true });
  }

  /** Начинает занятие или снимает паузу, если сессия уже создана. */
  function startSession() {
    if (started) {
      setPaused(false);
      return;
    }
    beginSession();
  }

  function lockAdaptiveLevels(config: SettingsState, stages: SeriesStage[]) {
    const locks: AdaptiveLocks = {};
    for (const { operation } of stages) {
      const plan = adaptivePlan(config, operation, config.adaptive[operation]);
      if (!plan?.levels.length) continue;
      locks[operation] = { key: plan.key, index: adaptiveProfiles.current[plan.key]?.index ?? 0 };
    }
    adaptiveLocks.current = locks;
  }

  function generatePracticeProblem(config: SettingsState, series: boolean, first = false) {
    adaptiveExercise.current = undefined;
    return makeNextExercise(config, problemHistoryRef.current!, (operation) => {
      const plan = adaptivePlan(config, operation, config.adaptive[operation]);
      if (!plan?.levels.length) return undefined;
      let lock = series ? adaptiveLocks.current[operation] : undefined;
      if (series && lock?.key !== plan.key) {
        lock = { key: plan.key, index: adaptiveProfiles.current[plan.key]?.index ?? 0 };
        adaptiveLocks.current[operation] = lock;
      }
      const progress = adaptiveProfiles.current[plan.key] ?? newAdaptiveProgress();
      const exercise = isDarkTheme ? continuousExercise(plan.levels, plan.key, progress)
        : chooseAdaptiveExercise(plan.levels, plan.key, progress, lock?.index, first);
      if (progress.shown !== exercise.base) {
        if (progress.shown !== undefined) setDifficultyNotice({ operation,
          text: exercise.base > progress.shown ? "Сложность повышена" : "Сложность снижена" });
        adaptiveProfiles.current = { ...adaptiveProfiles.current, [plan.key]: { ...progress, shown: exercise.base } };
        storeAdaptiveProfiles(adaptiveProfiles.current);
      }
      adaptiveExercise.current = exercise;
      return plan.levels[exercise.index].settings;
    });
  }

  function beginSession() {
    if (!hasEnabledOperation || unavailableAdaptiveOperation) return;
    problemHistoryRef.current = createGeneratorHistory();
    const plan = makeSeriesPlan(settings);
    const firstSettings = plan[0] ? restrictToOperation(settings, plan[0].operation) : settings;
    setChangeNotice(null);
    setDifficultyNotice(null);
    lockAdaptiveLevels(settings, plan);
    const firstProblem = generatePracticeProblem(firstSettings, plan.length > 0, true);
    problemClock.current = { ms: 0, since: null };
    setSeriesPlan(plan);
    setResults([]);
    setSeriesStartIndex(0);
    setProblem(firstProblem);
    setCorrect(0);
    setIncorrect(0);
    sessionClock.current = { ms: 0, since: null };
    setElapsed(0);
    setSessionComplete(false);
    setAnswerTimeRemaining(settings.answerTimes[firstProblem.operation] ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
  }

  function startFromSettings() {
    if (!hasEnabledOperation || (draftSettings && !persistSettings())) return;
    closeSettings(false);
    startSession();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function restartSeriesFromSettings() {
    if (!settings.seriesEnabled || !hasEnabledOperation) return;
    if (draftSettings && !persistSettings()) return;
    closeSettings(false);
    beginSession();
    setSettingsNotice((notice) => notice === "resetApplied" ? notice : "restarted");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function finishSeries() {
    setSessionComplete(false);
    setSeriesPlan([]);
    setResults([]);
    setSeriesStartIndex(0);
    sessionClock.current = { ms: 0, since: null };
    setElapsed(0);
    openSettings();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /** Генерирует следующий пример по последним настройкам и обновляет таймер ответа. */
  function advanceToNextProblem(operation?: Operation, currentSettings = settingsRef.current, series = isSeries) {
    const nextProblem = generatePracticeProblem(
      operation ? restrictToOperation(currentSettings, operation) : currentSettings, series,
    );
    problemClock.current = { ms: 0, since: null };
    setProblem(nextProblem);
    setAnswer("");
    setAnswerTimeRemaining(currentSettings.answerTimes[nextProblem.operation] ?? 30);
  }

  function endSeries() {
    setAnswer("");
    setStarted(false);
    setPaused(false);
    setSessionComplete(true);
  }

  function completeCurrentProblem(isCorrect: boolean, submittedAnswer: string | null, unanswered?: ExerciseResult["unanswered"]) {
    if (settings.answerTimes[problem.operation] !== null && readProblemMilliseconds(sessionClock.current) >= deadline.current) {
      isCorrect = false;
      submittedAnswer = null;
      unanswered = "timeout";
    }
    const milliseconds = readProblemMilliseconds(problemClock.current);
    let adaptive: ExerciseResult["adaptive"];
    const exercise = adaptiveExercise.current;
    setChangeNotice(null);
    if (exercise?.key.startsWith(`${problem.operation}:`)) {
      const previous = adaptiveProfiles.current[exercise.key];
      const sample = {
        correct: isCorrect, ms: milliseconds,
        format: `${exercise.index}:${problem.poolKey ?? ""}:${problem.missingAddendIndex ?? "result"}`,
      };
      const current = recordAdaptiveAnswer(previous, exercise, sample);
      if (isDarkTheme && activeAdaptivePlan?.key === exercise.key && activeAdaptivePlan.levels[current.index]) {
        const { levels } = activeAdaptivePlan;
        adaptive = { key: exercise.key, before: exercise.base, after: current.index,
          from: levelTitle(levels[exercise.base]), to: levelTitle(levels[current.index]),
          status: progressStatus(levels, current) };
        if (previous && (current.index !== previous.index || (exercise.probe && previous.probes.length === 2))) {
          setChangeNotice({ key: exercise.key,
            kind: current.index > previous.index ? "up" : current.index < previous.index ? "down" : "stay",
            checks: exercise.probe ? [...previous.probes, sample].map(item => comfortable(item, previous.pace)) : [] });
        }
      }
      if (current !== previous) {
        adaptiveProfiles.current = { ...adaptiveProfiles.current, [exercise.key]: current };
        storeAdaptiveProfiles(adaptiveProfiles.current);
      }
    }
    if (isCorrect) setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);

    setResults([...results, { problem, answer: submittedAnswer, correct: isCorrect, milliseconds, unanswered, adaptive }]);
    if (seriesPlan.length) {
      const counts = { ...completedByOperation, [problem.operation]: completedByOperation[problem.operation] + 1 };
      const next = getSeriesProgress(seriesPlan, counts);
      if (!next) {
        endSeries();
        return;
      }
      advanceToNextProblem(next.stage.operation);
      return;
    }
    advanceToNextProblem();
  }

  function updateAnswer(rawAnswer: string) {
    const nextAnswer = sanitizeAnswerInput(rawAnswer);
    if (nextAnswer.replace(/[.,-]/g, "").length > maxAnswerDigits) return;
    setAnswer(nextAnswer);
  }

  /** Обрабатывает нажатия виртуальной цифровой клавиатуры на сенсорных устройствах. */
  function pressMobileAnswerKey(key: string) {
    if (paused) return;
    const input = inputRef.current;
    const start = input?.selectionStart ?? answer.length;
    const end = input?.selectionEnd ?? start;
    const left = key === "backspace" && start === end ? Math.max(0, start - 1) : start;
    const remaining = answer.slice(0, left) + answer.slice(end);
    if (key === "decimal" && /[.,]/.test(remaining)) return;
    const text = key === "backspace" ? "" : key === "decimal" ? (left === 0 ? "0," : ",") : key;
    const nextAnswer = remaining.slice(0, left) + text + remaining.slice(left);
    input?.focus({ preventScroll: true });
    updateAnswer(nextAnswer);
    window.requestAnimationFrame(() => {
      if (input === inputRef.current && input?.value === nextAnswer && !input.disabled) {
        input.setSelectionRange(left + text.length, left + text.length);
      }
    });
  }

  function skipProblem() {
    if (!started || paused || settingsOpen) return;
    completeCurrentProblem(false, null, "skip");
  }

  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || paused) return;
    const trimmedAnswer = answer.trim();
    if (!completeAnswerPattern.test(trimmedAnswer)) return;
    const isCorrect = Number(trimmedAnswer.replace(",", ".")) === problem.answer;
    completeCurrentProblem(isCorrect, trimmedAnswer);
  }

  const submitButton = (
    <button className="quiet-series-submit" type="submit" disabled={!completeAnswerPattern.test(answer) || paused}>
      Ответить
    </button>
  );

  const answerActions = (
    <div className="quiet-series-actions">
      <button
        className="quiet-series-skip"
        type="button"
        onClick={skipProblem}
        disabled={paused}
        data-testid={hasTouchKeypad ? "keypad-skip" : "series-skip"}
      >
        Пропустить <ArrowRight size={15} aria-hidden="true" />
      </button>
      {submitButton}
    </div>
  );

  const answerInput = (
    <span className="quiet-answer-field" style={{ "--practice-answer-length": Math.max(1, answer.length) } as CSSProperties}>
      <input
        ref={inputRef}
        className="quiet-answer"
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
        onChange={(event) => updateAnswer(event.currentTarget.value)}
        placeholder="?"
        aria-label="Ответ"
        autoComplete="off"
        disabled={paused}
        data-testid="input-answer"
      />
    </span>
  );

  const practiceEquation = (
    <div className={`quiet-equation ${hasLongEquation ? "is-long" : ""} ${(problem.operation === "addition" || problem.operation === "subtraction") ? "is-addition-equation" : ""}`}
      data-testid="text-problem">
      <OperandEquation problem={problem} answerField={answerInput} />
    </div>
  );

  const timerSettings = (
    <section className="addition-panel timer-settings-panel" aria-labelledby="timer-settings-title">
      <div className="timer-row arithmetic-setting-row">
        <div className="timer-copy">
          <h2 className="timer-title" id="timer-settings-title">Лимит на пример</h2>
          <p className="arithmetic-setting-description">
            {selectedTab === "multiplication" ? "Сколько времени даётся на ответ в каждом примере" : "Время на один ответ для выбранной категории."}
          </p>
        </div>
        <div className={`settings-timer ${openTimer ? "menu-open" : ""}`} ref={timerControlRef}>
          <button
            ref={timerButtonRef}
            className="timer-picker-trigger"
            type="button"
            aria-label={`Время ответа: ${operationNames[selectedTab]}, ${settings.answerTimes[selectedTab] === null ? "без таймера" : `${settings.answerTimes[selectedTab]} сек`}`}
            aria-expanded={openTimer}
            aria-haspopup="listbox"
            aria-controls={openTimer ? "timer-picker-list" : undefined}
            onClick={openTimerMenu}
            data-testid="button-answer-timer"
          >
            <Clock3 size={16} aria-hidden="true" />
            <span>{settings.answerTimes[selectedTab] === null ? "Без таймера" : `${settings.answerTimes[selectedTab]} сек`}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {openTimer && (
            <div className={`timer-picker-menu ${timerMenuDirection}`} data-testid="menu-answer-times">
              <div className="timer-picker-heading">
                <span>Время на пример</span>
                <button
                  type="button"
                  aria-label="Закрыть выбор времени"
                  onClick={() => {
                    setOpenTimer(false);
                    timerButtonRef.current?.focus({ preventScroll: true });
                  }}
                  data-testid="button-close-timer-menu"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div
                id="timer-picker-list"
                ref={timerMenuRef}
                className="timer-picker-options"
                style={{ "--timer-options-height": `${timerMenuMaxHeight}px` } as CSSProperties}
                role="listbox"
                aria-label="Время ответа"
                data-testid="list-answer-times"
              >
                {answerTimeOptions.map(({ value, label }) => (
                  <button
                    className={value === null ? "timer-picker-option timer-picker-off" : "timer-picker-option"}
                    key={value ?? "off"}
                    type="button"
                    role="option"
                    aria-selected={settings.answerTimes[selectedTab] === value}
                    onClick={() => selectAnswerTime(value)}
                    data-testid={`option-answer-time-${selectedTab}-${value ?? "off"}`}
                  >
                    <span>{value === null ? "Без таймера" : label}</span>
                    {settings.answerTimes[selectedTab] === value && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

    </section>
  );

  const seriesChoicesRef = useRef<HTMLDivElement>(null);
  const selectedSeriesLength = settings.seriesEnabled ? settings.seriesLengths[selectedTab] : null;
  useLayoutEffect(() => observeChoiceIndicator(seriesChoicesRef.current),
    [selectedSeriesLength, selectedTab, settingsOpen]);

  const draftPlan = makeSeriesPlan(settings);
  const savingEndsSeries = started && isSeries && draftPlan.length > 0 && !getSeriesProgress(draftPlan, completedByOperation);
  const keepsEarlierAnswers = started && isSeries && settings.seriesEnabled &&
    operations.some(op => completedByOperation[op] > (settings.enabled[op] ? settings.seriesLengths[op] : 0));
  const seriesSettings = (
    <>
      <section className="session-series-settings addition-panel" aria-labelledby="session-series-title" data-testid="session-series-settings">
        <div className="session-series-heading">
          <div>
            <h2 id="session-series-title">Серия</h2>
            <p>
              {selectedTab === "multiplication" ? "Сколько примеров на умножение будет в серии" : `${operationNames[selectedTab]} · длина серии для этой категории`}
            </p>
            <p className="session-series-hint arithmetic-setting-description">
              {started && isSeries && !settings.seriesEnabled
                ? "После сохранения тренировка без лимита начнётся с первого задания."
                : "Режим без лимита применяется ко всем категориям. В серии включённые категории идут по очереди."}
            </p>
          </div>
        </div>
        {(savingEndsSeries || keepsEarlierAnswers) && (
          <p role="status" className="addition-panel-hint">
            {savingEndsSeries ? "После сохранения серия завершится. Все выполненные задания останутся в результатах."
              : "В результатах останутся все выполненные задания, включая задания вне нового плана."}
          </p>
        )}
        <div ref={seriesChoicesRef} className="addition-choice-row session-series-options sliding-choice-row" role="group" aria-label="Количество примеров в серии">
          {([
            [null, "Без лимита"],
            [10, "10 примеров"],
            [20, "20 примеров"],
            [30, "30 примеров"],
          ] as const).map(([length, label]) => (
            <button
              type="button"
              key={length ?? "unlimited"}
              aria-pressed={selectedSeriesLength === length}
              onClick={() => setSeriesLength(length)}
              data-testid={`session-length-${length ?? "unlimited"}`}
            >
              <span data-indicator-label>{label}</span>
            </button>
          ))}
        </div>
        {settings.seriesEnabled && (
          <div className="session-series-plan">
            <h3>Порядок категорий</h3>
            <ol className="session-launch-modes" aria-label="Включённые категории серии">
              {makeSeriesPlan(settings).map(({ operation, length }) => (
                <li key={operation} data-testid={`series-category-${operation}`}>
                  <span>{operationNames[operation]}</span>
                  <span aria-hidden="true">·</span>
                  <strong>{length} примеров</strong>
                </li>
              ))}
            </ol>
            {started && seriesProgress && (
              <div className="session-series-resume">
                {isDarkTheme ? (
                  <div className="session-series-stage-copy">
                    <span>Текущий этап</span>
                    <strong>{operationNames[seriesProgress.stage.operation]} · {seriesProgress.completed} из {seriesProgress.stage.length} выполнено</strong>
                  </div>
                ) : (
                  <p className="addition-panel-hint">
                    Текущий этап: {operationNames[seriesProgress.stage.operation]} · {seriesProgress.completed} из {seriesProgress.stage.length} пройдено
                  </p>
                )}
                <div className="addition-choice-row">
                  <button type="button" onClick={() => setConfirmSeriesRestart((open) => !open)}
                    aria-expanded={confirmSeriesRestart} aria-controls={confirmSeriesRestart ? "series-restart-confirmation" : undefined}
                    data-testid="button-restart-active-series">
                    Начать серию заново
                  </button>
                </div>
                {confirmSeriesRestart && (
                  <div className="session-restart-confirmation" id="series-restart-confirmation">
                    <p className="addition-panel-hint" role="status">Прогресс текущей серии будет сброшен.</p>
                    <div className="addition-choice-row">
                      <button type="button" onClick={() => setConfirmSeriesRestart(false)}>Отменить перезапуск</button>
                      <button type="button" onClick={restartSeriesFromSettings} data-testid="button-confirm-series-restart">
                        Подтвердить перезапуск
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );


  const savedAdaptiveReset = savedSettings.adaptive[selectedTab].reset;
  const adaptiveResetPending = selectedAdaptive.reset !== savedAdaptiveReset;
  const hasAdaptiveProgress = Object.entries(adaptiveProfiles.current).some(([key, progress]) =>
    key.startsWith(`${selectedTab}:`) &&
    (progress.index > 0 || progress.recent.length > 0 || progress.probes.length > 0 ||
      Object.values(progress.pace).some((times) => times.length > 0)),
  );
  const canResetAdaptiveProgress = hasAdaptiveProgress && !adaptiveResetPending;
  function changeAdaptive(update: Partial<AdaptiveOptions>) {
    const next = { ...settings, adaptive: { ...settings.adaptive,
      [selectedTab]: readAdaptiveOptions({ ...selectedAdaptive, ...update }),
    } };
    if (selectedTab === "addition") {
      next.addition = reconcileAdditionCarryPlace(next.addition, formatRange(next, "addition"));
    } else if (selectedTab === "subtraction") {
      next.subtraction = normalizeSubtraction(next.subtraction, formatRange(next, "subtraction"), next.operandLengths.subtraction);
    }
    setDraftSettings(next);
  }

  const firstAdaptiveRange = firstLevel?.range;
  const adaptiveSettings = (
    <section
      id="adaptive-difficulty-settings"
      className={`addition-panel adaptive-settings${highlightedSettingsId === "adaptive-difficulty-settings" ? " is-highlighted" : ""}`}
      data-enabled={selectedAdaptive.enabled}
      aria-label="Адаптивная сложность"
    >
      <div className="adaptive-settings-heading">
        <h2 id="adaptive-settings-title" tabIndex={-1}>Адаптивная сложность</h2>
        <button type="button" className={selectedAdaptive.enabled ? "switch on" : "switch"}
          role="switch" aria-label="Адаптивная сложность" aria-checked={selectedAdaptive.enabled}
          onClick={() => changeAdaptive({ enabled: !selectedAdaptive.enabled })} />
      </div>
      {selectedAdaptive.enabled && (
        <>
          <div className="adaptive-settings-ranges">
            {([["start", "Стартовая ступень"], ["ceiling", "Верхняя граница"]] as const).map(([field, label]) => {
              const id = `adaptive-range-${field}`;
              const options = field === "start" ? adaptiveRanges
                : adaptiveRanges.slice(adaptiveRanges.indexOf(selectedAdaptive.start));
              return (
                <div className="adaptive-range-field" key={field}>
                  <label htmlFor={id}>{label}</label>
                  <Select value={selectedAdaptive[field]}
                    onValueChange={(range) => changeAdaptive({ [field]: range as AdaptiveRange })}>
                    <SelectTrigger id={id} className="adaptive-range-trigger">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="adaptive-range-menu arithmetic-settings-range-menu" align="start" collisionPadding={12} sideOffset={4}>
                      {options.map((range) => (
                        <SelectItem className="adaptive-range-option" key={range} value={range}>
                          {range.replace("-", " – ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>
          <p className="addition-panel-hint">Разрядность меняется в этих границах. Форматы и приёмы берутся из выбранных настроек.</p>
          {firstAdaptiveRange && firstAdaptiveRange !== selectedAdaptive.start && (
            <p className="addition-panel-hint">Первый доступный диапазон для выбранных форматов — {adaptiveRangeLabel(firstAdaptiveRange)}.</p>
          )}
          <div className="addition-choice-row">
            <button type="button" className="adaptive-reset-button" disabled={!canResetAdaptiveProgress}
              onClick={() => changeAdaptive({ reset: selectedAdaptive.reset + 1 })}>
              Сбросить прогресс сложности
            </button>
          </div>
        </>
      )}
    </section>
  );

  const activeAdaptivePlan = adaptivePlan(savedSettings, problem.operation, savedSettings.adaptive[problem.operation]);
  const activeAdaptive = adaptiveExercise.current;
  const activeLevel = activeAdaptive && activeAdaptivePlan?.key === activeAdaptive.key
    ? activeAdaptivePlan.levels[activeAdaptive.base] : undefined;
  const showDifficulty = isDarkTheme && operations.some(op =>
    savedSettings.enabled[op] && savedSettings.adaptive[op].enabled);
  const activeOptions = savedSettings.adaptive[problem.operation];
  const activeRanges = adaptiveRanges.slice(adaptiveRanges.indexOf(activeOptions.start), adaptiveRanges.indexOf(activeOptions.ceiling) + 1);
  const adaptiveRangeHint = (
    <p className="addition-panel-hint">
      Задайте диапазон в{" "}
      <a className="practice-settings-link" href="#adaptive-difficulty-settings" onClick={navigateToSettingsCard}>настройках адаптивной сложности</a>.
    </p>
  );
  const rangeChoicesRef = useRef<HTMLDivElement>(null);
  const carryChoicesRef = useRef<HTMLDivElement>(null);
  const carryPlacesRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => observeChoiceIndicator(rangeChoicesRef.current),
    [currentRange, currentOperandLengths?.mode, selectedAdaptive.enabled, selectedTab, settings.addition.digitLengthMode, settingsOpen]);
  useLayoutEffect(() => observeChoiceIndicator(carryChoicesRef.current),
    [selectedTab, settings.addition.mode, settings.addition.carry, settingsOpen]);
  useLayoutEffect(() => observeChoiceIndicator(carryPlacesRef.current),
    [currentRange, selectedTab, settings.addition, settingsOpen]);

  const rangeChoices = selectedAdaptive.enabled ? adaptiveRangeHint : (
    <div ref={rangeChoicesRef} className="addition-choice-row addition-range-options sliding-choice-row" role="group" aria-label="Диапазон чисел">
      {rangeOptions.map(({ id, display }) => (
        <button key={id} type="button" aria-pressed={currentRange === id}
          onClick={() => selectRange(id)} data-testid={`option-range-${id}`}>
          {display}
        </button>
      ))}
    </div>
  );

  const rangeSettings = selectedTab !== "addition" && currentOperandLengths && (
    <section
      id={selectedTab === "multiplication" ? "number-digit-settings" : undefined}
      className={`addition-panel addition-digits-panel operation-numbers${highlightedSettingsId === "number-digit-settings" ? " is-highlighted" : ""}`}
      aria-labelledby="operation-numbers-title"
    >
      <h2 id="operation-numbers-title" tabIndex={selectedTab === "multiplication" ? -1 : undefined}>Разрядность чисел</h2>
      <div className="addition-choice-row addition-choice-length" role="group" aria-label="Длина чисел в примере">
        {([["same", "Одинаковая длина"], ["different", "Разная длина"]] as const).map(([mode, label]) => (
          <button key={mode} type="button" aria-pressed={currentOperandLengths.mode === mode}
            onClick={() => updateOperandLengths(selectedTab, { ...currentOperandLengths, mode })}
            data-testid={`${selectedTab}-digit-length-${mode}`}>{label}</button>
        ))}
      </div>
      {currentOperandLengths.mode === "same" ? rangeChoices : (
        <>
          <div className="addition-number-tiles" role="group" aria-label="Допустимые разрядности">
            {rangeOptions.slice(0, 4).map(({ display }, index) => {
              const length = index + 1;
              const selected = currentOperandLengths.lengths.includes(length);
              return (
                <button key={length} type="button" aria-pressed={selected}
                  disabled={selected && currentOperandLengths.lengths.length <= 2}
                  onClick={() => updateOperandLengths(selectedTab, {
                    ...currentOperandLengths,
                    lengths: selected ? currentOperandLengths.lengths.filter((item) => item !== length)
                      : [...currentOperandLengths.lengths, length].sort((a, b) => a - b),
                  })}
                  data-testid={`${selectedTab}-digit-length-${length}`}
                  aria-label={`${length} ${length === 1 ? "разряд" : "разряда"}`}>
                  <strong>{length}</strong><small>{display}</small>
                </button>
              );
            })}
          </div>
          <p className="addition-panel-hint">Выберите минимум две разрядности.</p>
        </>
      )}
      {selectedTab === "multiplication" && <p className="addition-panel-hint">{multiplicationRangeHint}</p>}
      {selectedTab === "division" && <p className="addition-panel-hint">Деление без остатка.</p>}
    </section>
  );

  const subtraction = settings.subtraction;
  const borrowPlaces = getAvailableSubtractionBorrowPlaces(formatRange(settings, "subtraction"), settings.operandLengths.subtraction, subtraction.operands);
  function updateSubtraction(choice: Partial<SubtractionSettings>) {
    setDraftSettings({
      ...settings,
      subtraction: normalizeSubtraction({ ...subtraction, ...choice }, formatRange(settings, "subtraction"), settings.operandLengths.subtraction),
    });
  }

  const subtractionFormat = (
    <section className="addition-panel addition-format-panel" aria-labelledby="subtraction-format-title">
      <h2 id="subtraction-format-title">Формат примеров</h2>
      <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
        {([["mixed", "Смешанные", "Найдите разность или пропущенное число."],
          ["custom", "Свои настройки", "Выберите задание, число операндов и заимствование."]] as const).map(([mode, label, description]) => (
          <label key={mode} className="addition-format-option">
            <input type="radio" name="subtraction-format" checked={subtraction.mode === mode}
              onChange={() => updateSubtraction({ mode })} data-testid={`subtraction-format-${mode}`} />
            <PracticeFormatIcon selected={subtraction.mode === mode} />
            <span><strong>{label}</strong><small>{description}</small></span>
          </label>
        ))}
      </div>
      {subtraction.mode === "custom" && (
        <div className="addition-custom-fields">
          <div>
            <h3>Что найти</h3>
            <div className="addition-choice-row task-variant-tabs" role="group" aria-label="Что найти в примере">
              {([["difference", "Разность"], ["missing", "Пропущенное число"]] as const).map(([taskKind, label]) => (
                <button key={taskKind} type="button" aria-pressed={subtraction.taskKind === taskKind}
                  onClick={() => updateSubtraction({ taskKind })} data-testid={`subtraction-task-${taskKind}`}>{label}</button>
              ))}
            </div>
          </div>
          <div>
            <h3>Чисел в примере</h3>
            <div className="addition-choice-row arithmetic-operand-tabs" role="group" aria-label="Количество чисел">
              {([2, 3] as const).map((operands) => (
                <button key={operands} type="button" aria-pressed={subtraction.operands === operands}
                  onClick={() => updateSubtraction({ operands })} data-testid={`subtraction-operands-${operands}`}>{operands}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );

  const subtractionBorrow = subtraction.mode === "custom" && (
    <section className="addition-panel arithmetic-regrouping-panel" aria-labelledby="subtraction-borrow-title">
      <h2 id="subtraction-borrow-title">Заимствование между разрядами</h2>
      <div className="addition-choice-row addition-choice-cards" role="group" aria-label="Заимствование между разрядами">
        {([["any", "Любое"], ["no", "Без заимствования"], ["yes", "С заимствованием"]] as const).map(([borrow, label]) => (
          <button key={borrow} type="button" aria-pressed={subtraction.borrow === borrow}
            disabled={borrow === "yes" && !borrowPlaces.length}
            onClick={() => updateSubtraction({ borrow })} data-testid={`subtraction-borrow-${borrow}`}>{label}</button>
        ))}
      </div>
      {!borrowPlaces.length && <p className="addition-panel-hint">Для этих разрядностей заимствование недоступно.</p>}
      {subtraction.borrow === "yes" && (
        <>
          <h3>В каком разряде нужно занять</h3>
          <div className="addition-choice-row" role="group" aria-label="Разряд заимствования">
            {borrowPlaces.map((borrowPlace) => (
              <button key={borrowPlace} type="button" aria-pressed={subtraction.borrowPlace === borrowPlace}
                onClick={() => updateSubtraction({ borrowPlace })} data-testid={`subtraction-borrow-place-${borrowPlace}`}>
                {additionCarryPlaceOptions.find(({ value }) => value === borrowPlace)?.label ?? "В любом"}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );

  const multiplicationPanels = (
    <div className="multiplication-panels" data-testid="multiplication-practice">
      <section className="addition-panel" aria-labelledby="practice-methods-title">
        <div className="practice-section-heading">
          <div>
            <h2 id="practice-methods-title">Приёмы умножения</h2>
            <p className="addition-panel-hint">Выбранные приёмы и множители будут чередоваться</p>
          </div>
        </div>
        <h3 className="practice-group-label">Особые случаи</h3>
        <div className="addition-format-options multiplication-methods">
          {multiplicationMethodOptions.map((option) => (
            <label className="addition-format-option" key={option.id} data-testid={`practice-card-${option.id}`}>
              <input
                type="checkbox"
                checked={settings.multiplication.methods.includes(option.id)}
                onChange={() => toggleMultiplicationMethod(option.id)}
                data-testid={`practice-method-${option.id}`}
              />
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="multiplication-fixed-heading">
          <h3 className="practice-group-label">Фиксированные множители</h3>
          <p className="practice-group-note">
            Выберите, на какие числа умножать. Длину первого множителя задайте в{" "}
            <a className="practice-settings-link" href="#number-digit-settings"
              onClick={navigateToSettingsCard} data-testid="link-multiplication-number-settings">
              настройках разрядности
            </a>.
          </p>
        </div>
        <div className="addition-choice-row multiplication-options">
          {fixedMultiplierOptions.map((option) => {
            const selected = settings.multiplication.multipliers.includes(option.value);
            return (
              <button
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
      <section className="addition-panel" aria-labelledby="multiplication-table-title">
        <div className="multiplication-table-heading">
          <div>
            <h2 id="multiplication-table-title">Таблица умножения</h2>
          </div>
          <button
            className="multiplication-select-all"
            type="button"
            aria-pressed={allMultiplicationTablesSelected}
            aria-label={allMultiplicationTablesSelected ? "Снять выбор со всех таблиц" : "Выбрать все таблицы"}
            onClick={toggleAllMultiplicationTables}
            data-testid="practice-tables-all"
          >
            {allMultiplicationTablesSelected ? "Снять все" : "Выбрать все"}
          </button>
        </div>
        <p className="addition-panel-hint multiplication-table-note">Выберите, какие столбцы таблицы тренировать. Например, ×2 — это примеры от 2 × 2 до 9 × 2</p>
        <div className="addition-choice-row multiplication-options">
          {multiplicationTableOptions.map((multiplier) => {
            const selected = settings.multiplication.tables.includes(multiplier);
            return (
              <button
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
  );

  const productOperation = selectedTab === "multiplication" || selectedTab === "division" ? selectedTab : null;
  const productTask = productOperation ? settings.productTasks[productOperation] : "result";
  const productChoices = productOperation === "division"
    ? ([["result", "Частное"], ["missing-left", "Делимое"], ["missing-right", "Делитель"]] as const)
    : ([["result", "Произведение"], ["missing", "Пропущенный множитель"]] as const);
  function updateProductTask(operation: ProductOperation, task: ProductTask) {
    setDraftSettings({ ...settings, productTasks: { ...settings.productTasks, [operation]: task } });
  }

  const productFormat = productOperation && (
    <section className="addition-panel addition-format-panel" aria-labelledby="product-format-title">
      <h2 id="product-format-title">Формат примеров</h2>
      <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
        <label className="addition-format-option">
          <input type="radio" name="product-format" checked={productTask === "mixed"}
            onChange={() => updateProductTask(productOperation, "mixed")} />
          <PracticeFormatIcon selected={productTask === "mixed"} />
          <span>
            <strong>Смешанные</strong>
            <small>{productOperation === "multiplication" ? "В одних примерах нужно найти произведение, в других — пропущенный множитель" : "Найдите частное или пропущенное число."}</small>
          </span>
        </label>
        <label className="addition-format-option">
          <input type="radio" name="product-format" checked={productTask !== "mixed"}
            onChange={() => updateProductTask(productOperation, "result")} />
          <PracticeFormatIcon selected={productTask !== "mixed"} />
          <span>
            <strong>Свои настройки</strong>
            <small>{productOperation === "multiplication" ? "Выберите, что искать в каждом примере" : "Выберите, что нужно найти."}</small>
          </span>
        </label>
      </div>
      {productTask !== "mixed" && (
        <div className="product-task-settings">
          <h3>Что найти</h3>
          <div className="addition-choice-row task-variant-tabs" role="group" aria-label="Что найти в примере">
            {productChoices.map(([task, label]) => (
              <button key={task} type="button" aria-pressed={productTask === task}
                onClick={() => updateProductTask(productOperation, task)} data-testid={`product-task-${task}`}>{label}</button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
  const operationPreview = previewProblem && (
    <aside className="addition-live-preview" aria-label="Образец задания">
      <div className="addition-preview-heading"><h2>Как выглядит задание</h2></div>
      {productTask === "mixed" && (
        <div className="addition-preview-variants addition-choice-row task-variant-tabs" role="group" aria-label="Вариант образца">
          {productChoices.map(([task, label]) => (
            <button type="button" key={task} aria-pressed={productPreviewTask === task}
              onClick={() => setProductPreviewTask(task)}>{productOperation === "multiplication" && task === "missing" ? "Множитель" : label}</button>
          ))}
        </div>
      )}
      <AdditionPreviewEquation key={JSON.stringify(previewProblem)} problem={previewProblem}
        task={previewProblem.missingAddendIndex === undefined
          ? productOperation === "division" ? "Найдите частное" : "Найдите произведение"
          : productOperation === "division"
            ? previewProblem.missingAddendIndex === 0 ? "Найдите делимое" : "Найдите делитель"
            : "Найдите пропущенный множитель"} />
    </aside>
  );

  // Разметка меняется между настройками, активной тренировкой и итогами.
  return (
    <main className={`memory-page masikov-refined focus-experience ${settingsOpen ? "masikov-addition-refined" : ""} ${settingsOpen || started || sessionComplete ? "arithmetic-settings-page" : ""} ${started && !settingsOpen ? "is-practicing" : ""}`}>
      <header className="topbar">
        <Link className="brand" href="/" aria-label="На главную" data-testid="text-brand">Masikov</Link>
        <nav className="nav-links" aria-label="Главное меню">
          <Link className="nav-item active" href="/math" data-testid="text-nav-math">Математика</Link>
          <span className="nav-item" data-testid="text-nav-help">Справка</span>
          <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
        </nav>
        <div className="header-account">
          <ThemeToggle />
          <span className="login-label" data-testid="text-login">Войти</span>
        </div>
      </header>

      <div role="status" className="settings-save-status">
        {settingsNotice && (
          <span className={`settings-save-confirmation${isResetNotice ? " is-warning" : ""}`}>
            {isResetNotice ? <TriangleAlert size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
            {settingsNoticeText[settingsNotice]}
          </span>
        )}
      </div>

      {settingsOpen ? (
        /* Настройки выбранных операций, диапазонов чисел и времени ответа. */
        <section className="settings-stage arithmetic-settings-layout arithmetic-settings-themed" id="panel-settings" data-testid="panel-settings">
          <div className="tabs" ref={tabsRef} role="tablist" aria-label="Операции">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selectedTab === tab.id}
                className={`tab ${selectedTab === tab.id ? "selected" : ""}`}
                onClick={() => {
                  clearSettingsHighlight();
                  setSelectedTab(tab.id);
                  setProductPreviewTask("result");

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
          <div className="setting-row addition-enable-row">
            <span>{operationNames[selectedTab]} {settings.enabled[selectedTab] ? "включено" : "выключено"}</span>
            <button type="button" className={`switch ${settings.enabled[selectedTab] ? "on" : ""}`}
              role="switch" aria-checked={settings.enabled[selectedTab]}
              aria-label={`${settings.enabled[selectedTab] ? "Выключить" : "Включить"} режим: ${operationNames[selectedTab]}`}
              disabled={isLastEnabledOperation(selectedTab)} data-testid={`switch-${selectedTab}`} onClick={() => toggleOperation(selectedTab)} />
          </div>
          {selectedTab === "addition" && (
            <section className="addition-workbench" aria-label="Настройки сложения" data-testid="addition-practice-settings">
              <div className="addition-workbench-controls">
                <section className="addition-panel addition-format-panel" aria-labelledby="addition-practice-title">
                  <h2 id="addition-practice-title">Формат примеров</h2>
                  <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
                    {([
                      ["mixed", "Смешанные", "Два слагаемых. Найдите сумму или пропущенное число."],
                      ["custom", "Свои настройки", "Выберите задание, число слагаемых и перенос."],
                    ] as const).map(([mode, label, description]) => (
                      <label key={mode} className="addition-format-option">
                        <input
                          type="radio"
                          name="addition-practice-mode"
                          checked={settings.addition.mode === mode}
                          onChange={() => updateAdditionSettings({ mode })}
                          data-testid={`radio-addition-${mode}`}
                        />
                        <PracticeFormatIcon selected={settings.addition.mode === mode} />
                        <span><strong>{label}</strong><small>{description}</small></span>
                      </label>
                    ))}
                  </div>
                  {settings.addition.mode === "custom" && (
                    <div className="addition-custom-fields" data-testid="addition-custom-settings">
                      <div>
                        <h3>Что найти</h3>
                        <div className="addition-choice-row task-variant-tabs addition-task-tabs" role="group" aria-label="Что найти в примере">
                          {([["sum", "Сумму"], ["missing", "Пропущенное число"]] as const).map(([taskKind, label]) => (
                            <button key={taskKind} type="button" aria-pressed={settings.addition.taskKind === taskKind}
                              onClick={() => updateAdditionSettings({ taskKind })} data-testid={`addition-task-${taskKind}`}>{label}</button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3>Число слагаемых</h3>
                        <div className="addition-choice-row arithmetic-operand-tabs" role="group" aria-label="Число слагаемых">
                          {([2, 3] as const).map((addends) => (
                            <button key={addends} type="button" aria-pressed={settings.addition.addends === addends}
                              onClick={() => updateAdditionSettings({ addends })} data-testid={`addition-addends-${addends}`}>{addends}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {previewSettings && <AdditionSettingsPreview range={previewSettings.ranges.addition} addition={previewSettings.addition} />}
                <section className="addition-panel addition-digits-panel" aria-labelledby="addition-numbers-title">
                  <h2 id="addition-numbers-title">Разрядность чисел</h2>
                  <div className="addition-choice-row addition-choice-length" role="group" aria-label="Длина чисел в примере">
                    {([["same", "Одинаковая длина"], ["different", "Разная длина"]] as const).map(([digitLengthMode, label]) => (
                      <button key={digitLengthMode} type="button" aria-pressed={settings.addition.digitLengthMode === digitLengthMode}
                        onClick={() => updateAdditionSettings({ digitLengthMode })} data-testid={`addition-digit-length-${digitLengthMode}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {settings.addition.digitLengthMode === "different" ? (
                    <>
                      <div className="addition-number-tiles" role="group" aria-label="Допустимые разрядности">
                        {rangeOptions.slice(0, 4).map((option, index) => {
                          const digits = index + 1;
                          const selected = settings.addition.digitLengths.includes(digits);
                          return (
                            <button key={digits} type="button" aria-pressed={selected}
                              disabled={selected && settings.addition.digitLengths.length <= 2}
                              onClick={() => toggleAdditionDigitLength(digits)} data-testid={`addition-digit-length-${digits}`}
                              aria-label={`${digits} ${digits === 1 ? "разряд" : "разряда"}`}>
                              <strong>{digits}</strong><small>{option.display}</small>
                            </button>
                          );
                        })}
                      </div>
                      <p className="addition-panel-hint">
                        {settings.addition.mode === "custom" && settings.addition.addends === 3 && settings.addition.digitLengths.length === 2
                          ? "При трёх слагаемых и двух выбранных разрядностях одна длина повторится."
                          : "Выберите минимум две разрядности. Их сочетания будут меняться от задания к заданию."}
                      </p>
                    </>
                  ) : (
                    <>
                      {rangeChoices}
                      {!selectedAdaptive.enabled && currentRange === "off" && <p className="addition-panel-hint">Разрядность меняется между заданиями. Внутри одного примера длина слагаемых одинаковая.</p>}
                    </>
                  )}
                </section>

                {settings.addition.mode === "custom" && (
                  <section className="addition-panel arithmetic-regrouping-panel" aria-labelledby="addition-carry-title">
                    <h2 id="addition-carry-title">Перенос между разрядами</h2>
                    <div ref={carryChoicesRef} className="addition-choice-row addition-choice-cards sliding-choice-row" role="group" aria-label="Перенос между разрядами">
                      {([["any", "Любой"], ["no", "Без переноса"], ["yes", "С переносом"]] as const).map(([carry, label]) => (
                        <button key={carry} type="button" aria-pressed={settings.addition.carry === carry}
                          onClick={() => updateAdditionSettings({ carry })} data-testid={`addition-carry-${carry}`}>{label}</button>
                      ))}
                    </div>
                    {settings.addition.carry === "yes" && (
                      <>
                        <h3>Из какого разряда</h3>
                        <div ref={carryPlacesRef} className="addition-choice-row sliding-choice-row" role="group" aria-label="Разряд переноса">
                          {getAvailableAdditionCarryPlaces(formatRange(settings, "addition"), settings.addition).map((carryPlace) => (
                            <button key={carryPlace} type="button" aria-pressed={settings.addition.carryPlace === carryPlace}
                              onClick={() => updateAdditionSettings({ carryPlace })} data-testid={`addition-carry-place-${carryPlace}`}>
                              {additionCarryPlaceOptions.find((option) => option.value === carryPlace)?.label ?? "Из любого"}
                            </button>
                          ))}
                        </div>
                        {additionCarryPlaceNotice && <p className="addition-panel-hint" role="status">{additionCarryPlaceNotice}</p>}
                      </>
                    )}
                  </section>
                )}
                {timerSettings}
                {seriesSettings}
                {adaptiveSettings}
              </div>
            </section>
          )}
          {usesOperationWorkbench ? (
            <section className="addition-workbench operation-workbench" aria-label={`Настройки: ${operationNames[selectedTab]}`}>
              <div className="addition-workbench-controls">
                {selectedTab === "subtraction" ? subtractionFormat : productFormat}
                {selectedTab === "subtraction" && previewSettings ? <SubtractionPreview settings={previewSettings} /> : operationPreview}
                {selectedTab === "multiplication" && multiplicationPanels}
                {rangeSettings}
                {selectedTab === "subtraction" && subtractionBorrow}
                {timerSettings}
                {seriesSettings}
                {adaptiveSettings}
              </div>
            </section>
          ) : null}
          <div className={`close-row settings-actions${started ? "" : " settings-actions-start"}`} ref={settingsActionsRef}>
            {unavailableAdaptiveOperation && (
              <span className="settings-save-error" role="alert">
                {operationNames[unavailableAdaptiveOperation]}. Для выбранных форматов нет примеров в границах сложности.
              </span>
            )}
            {settingsSaveError && (
              <span className="settings-save-error" role="alert">Не удалось сохранить настройки. Попробуйте ещё раз.</span>
            )}
            <button type="button" className="settings-cancel-button" onClick={() => closeSettings(true, !started)} data-testid="button-cancel-settings">
              Отмена
            </button>
            {started ? (
              <button type="button" className="primary-button close-button arithmetic-primary-action" onClick={saveSettings}
                disabled={Boolean(unavailableAdaptiveOperation)} data-testid="button-save-settings">
                Сохранить и применить
              </button>
            ) : (
              <button type="button" className="primary-button close-button settings-start-button arithmetic-primary-action" onClick={startFromSettings}
                disabled={!hasEnabledOperation || Boolean(unavailableAdaptiveOperation)} data-testid="button-start">
                {draftSettings ? "Сохранить и начать" : "Начать тренировку"}
              </button>
            )}
          </div>
        </section>
      ) : sessionComplete ? (
        <SessionResults
          results={seriesResults}
          unlimitedTime={!isSeries ? elapsed : undefined}
          operationNames={operationNames}
          getExpression={getProblemExpression}
          formatNumber={formatMathNumber}
          formatClock={formatClock}
          onRestart={startSession}
          onFinish={finishSeries}
        />
      ) : started ? (
        /* Активная сессия: текущий пример, ввод ответа, счёт и пауза. */
        <section className="active-practice-page quiet-practice" data-testid="panel-exercise" aria-label="Решение примеров">
          <div className="quiet-shell">
            <div className={`quiet-heading${isSeries ? " quiet-heading-series" : ""}`}>
              <div>
                <h1>Тренировка</h1>
              </div>
              {isDarkTheme ? (
                seriesProgress ? (
                  <div className="quiet-series-progress" aria-label="Ход серии">
                    <div className="quiet-series-current">
                      <span className="quiet-series-category" key={seriesProgress.stage.operation}>
                        <span className="quiet-series-icon" aria-hidden="true">{operationSymbols[seriesProgress.stage.operation]}</span>
                        {operationNames[seriesProgress.stage.operation]}
                      </span>
                      <span>{seriesProgress.completed + 1} из {seriesProgress.stage.length}</span>
                    </div>
                    {seriesProgress.next && (
                      <div className="quiet-series-next">
                        <span className="quiet-series-category" key={seriesProgress.next.operation}>
                          <span className="quiet-series-icon" aria-hidden="true">{operationSymbols[seriesProgress.next.operation]}</span>
                          Далее: {operationNames[seriesProgress.next.operation].toLowerCase()}
                        </span>
                        <span>· {seriesProgress.next.length} примеров</span>
                      </div>
                    )}
                  </div>
                ) : <span className="quiet-task">Задание {correct + incorrect + 1}</span>
              ) : seriesProgress ? (
                <div className="quiet-series-progress" aria-label="Ход серии">
                  <div className="quiet-series-stage">
                    <span className="quiet-series-symbol" aria-hidden="true">{operationSymbols[seriesProgress.stage.operation]}</span>
                    <div className="quiet-series-stage-main">
                      <span className="quiet-series-stage-name">{operationNames[seriesProgress.stage.operation]}</span>
                      <progress
                        aria-label="Пройдено в текущей категории"
                        value={seriesProgress.completed}
                        max={seriesProgress.stage.length}
                      />
                    </div>
                    <strong className="quiet-series-count">
                      {String(seriesProgress.completed + 1).padStart(2, "0")}
                      <small> / {seriesProgress.stage.length}</small>
                    </strong>
                  </div>
                  {seriesProgress.next && (
                    <div className="quiet-series-stage quiet-series-stage-next">
                      <span className="quiet-series-symbol" aria-hidden="true">{operationSymbols[seriesProgress.next.operation]}</span>
                      <span className="quiet-series-stage-name">Далее · {operationNames[seriesProgress.next.operation]}</span>
                      <span className="quiet-series-next-count">{seriesProgress.next.length} примеров</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="quiet-task">
                  <span>Задание</span>
                  <strong>{String(correct + incorrect + 1).padStart(2, "0")}</strong>
                </div>
              )}
            </div>

            {showDifficulty && (activeAdaptivePlan?.levels.length ? (
              <TrainingProgress key={problem.operation} plan={activeAdaptivePlan}
                exercise={activeLevel ? activeAdaptive : undefined}
                progress={adaptiveProfiles.current[activeAdaptivePlan.key] ?? newAdaptiveProgress()}
                operation={operationNames[problem.operation]} notice={changeNotice} />
            ) : (
              <FixedDifficulty key={problem.operation} problem={problem} operation={operationNames[problem.operation]} />
            ))}
            {!isDarkTheme && activeLevel && (
              <div className="adaptive-practice-meter" data-testid="adaptive-practice-meter">
                <div className="adaptive-meter-heading">
                  <strong>Сложность · {adaptiveRangeLabel(activeLevel.range)}{activeLevel.label && ` · ${activeLevel.label}`}</strong>
                  <span role="status">{difficultyNotice?.operation === problem.operation ? difficultyNotice.text : ""}</span>
                </div>
                <div className="adaptive-meter-track" role="meter" aria-label="Текущая сложность"
                  aria-valuemin={1} aria-valuemax={activeRanges.length}
                  aria-valuenow={activeRanges.indexOf(activeLevel.range) + 1}
                  aria-valuetext={adaptiveRangeLabel(activeLevel.range)}>
                  <span
                    style={{ width: `${100 * (activeRanges.indexOf(activeLevel.range) + 1) / activeRanges.length}%` }} />
                </div>
                <div className="adaptive-meter-ranges" aria-hidden="true">
                  {activeRanges.map((range) => <span key={range} data-active={range === activeLevel.range}>{adaptiveRangeLabel(range)}</span>)}
                </div>
              </div>
            )}

            <div className="quiet-main">
              <div className="quiet-context">
                <button className="quiet-tool quiet-touch-pause" type="button" disabled={!hasEnabledOperation}
                  onClick={() => setPaused((value) => !value)} aria-keyshortcuts="Space" data-testid="button-session-toggle">
                  {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                  <span>{paused ? "Продолжить" : "Пауза"}</span>
                </button>
                {!isDarkTheme && (
                  <div className="quiet-status-group">
                    <span className={`quiet-live ${paused ? "is-paused" : ""}`} role="status">
                      <i aria-hidden="true" /> {paused ? "Пауза" : "Идёт занятие"}
                    </span>
                  </div>
                )}
                <div className="quiet-tools">
                  <button
                    className="quiet-tool"
                    type="button"
                    aria-label="Настройки"
                    onClick={() => {
                      setPracticeHelpDialogOpen(false);
                      openSettings();
                    }}
                    data-testid="button-settings"
                  >
                    <Settings size={17} aria-hidden="true" /> <span>Настройки</span>
                  </button>
                  {!isSeries && <div className="quiet-tool-wrap">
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
                      onCloseAutoFocus={(event) => {
                        if (!inputRef.current || paused || hasTouchKeypad) return;
                        event.preventDefault();
                        inputRef.current.focus({ preventScroll: true });
                      }}
                      onOpenChange={setPracticeHelpDialogOpen}
                      operation={activeProblem.operation}
                      left={activeProblem.left}
                      right={activeProblem.right}
                      answer={activeProblem.answer}
                      terms={activeProblem.terms}
                      missingAddendIndex={activeProblem.missingAddendIndex}
                    />
                  </div>}
                </div>
              </div>

              <section
                ref={practiceExerciseRef}
                className={`quiet-exercise${isSeries ? " quiet-exercise-series" : ""}${paused ? " is-paused" : ""}`}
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

                <form className="quiet-answer-form" onSubmit={submitAnswer} inert={isDarkTheme && paused}>
                  {isDarkTheme ? practiceEquation : <FittedEquation>{practiceEquation}</FittedEquation>}
                  {!hasTouchKeypad && answerActions}
                  {hasTouchKeypad && (
                    <div className="quiet-mobile-keypad" role="group" aria-label="Цифровая клавиатура" data-testid="mobile-answer-keypad">
                      <div className="quiet-mobile-keypad-grid">
                        {mobileAnswerKeypadKeys.map((key) => (
                          <button
                            key={key.value}
                            className={`quiet-mobile-key ${key.value === "backspace" ? "is-edit" : ""}`}
                            type="button"
                            aria-label={key.ariaLabel ?? key.label}
                            disabled={paused}
                            onPointerDown={(event) => event.preventDefault()}
                            onClick={() => pressMobileAnswerKey(key.value)}
                            data-testid={`keypad-key-${key.value}`}
                          >
                            {key.label}
                          </button>
                        ))}
                      </div>
                      {answerActions}
                    </div>
                  )}
                </form>
                {paused && (isDarkTheme ? (
                  <div className="quiet-pause-panel">
                    <h2>На паузе</h2>
                    {!isSeries && <PauseStats correct={correct} incorrect={incorrect} time={formatClock(elapsed)}
                      resume={() => setPaused(false)} finish={endSeries} />}
                  </div>
                ) : <div className="quiet-pause-veil" aria-hidden="true">На паузе</div>)}
              </section>

              <section className="quiet-dock" aria-label="Ход занятия">
                <div className="quiet-dock-session">
                  <span className="quiet-dock-label">Время занятия</span>
                  <div className="quiet-elapsed">
                    <strong data-testid="text-session-time">{formatClock(elapsed)}</strong>
                  </div>
                </div>
                {isDarkTheme && !isSeries && <div className="quiet-dock-session">
                  <span className="quiet-dock-label">Выполнено</span>
                  <div className="quiet-elapsed"><strong>{results.length}</strong></div>
                </div>}
                <div className="quiet-dock-note">
                  {!paused && <span className="quiet-enter-hint"><kbd>Enter</kbd> — ответ</span>}
                  {isDarkTheme && !isSeries ? (
                    <button className="training-space" type="button" onClick={() => setPaused(!paused)}>
                      <kbd>Пробел</kbd> — {paused ? "продолжить" : "пауза"}
                    </button>
                  ) : <><kbd>Пробел</kbd><span> — {paused ? "продолжить" : "пауза"}</span></>}
                </div>
              </section>
            </div>
          </div>
        </section>
      ) : null}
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
      <Route path="/math/tasks" component={MathProblemsPage} />
      <Route path="/math/arithmetic" component={ArithmeticPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
