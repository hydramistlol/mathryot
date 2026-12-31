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
import { getAdditionChainStep } from "./lib/addition-chain";
import { createStaticAdditionPreview } from "./lib/addition-preview";
import {
  additionCarryPlaceOptions,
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
  Operation, Problem, RangeKey, StoredGeneratorHistory,
} from "./lib/arithmetic-generator";
import "./settings-redesign.css";
import "./addition-settings-refined.css";
import "./practice-session.css";

/**
 * Основные типы тренировки: действия, настройки, задания и обратная связь.
 * Нужны, чтобы связать конфигурацию, генератор примеров и интерфейс едиными типами.
 */
type AdditionPracticeMode = AdditionSettings["mode"];
type AdditionCarryMode = "any" | "no" | "yes";
type AdditionTaskKind = "sum" | "missing";
type AdditionDigitLengthMode = "same" | "different";
type SessionLength = 10 | 20 | 50 | null;
type AnswerTimes = Record<Operation, number | null>;
type SettingsState = {
  enabled: Record<Operation, boolean>;
  ranges: Record<Operation, RangeKey>;
  answerTimes: AnswerTimes;
  sessionLength: SessionLength;
  multiplication: MultiplicationSettings;
  addition: AdditionSettings;
};
type SaveSection = "mode" | "numbers" | "timer" | "session";
type SaveStatus = "saved" | "error";
type SaveStatusBySection = Partial<Record<SaveSection, SaveStatus>>;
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
  generatorHistory?: StoredGeneratorHistory;
  sessionTarget?: SessionLength;
  chainStep?: 0 | 1;
  chainHadError?: boolean;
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
      candidate.incorrect! < 0 ||
      (candidate.sessionTarget !== undefined &&
        candidate.sessionTarget !== null &&
        ![10, 20, 50].includes(candidate.sessionTarget)) ||
      (candidate.chainStep !== undefined && candidate.chainStep !== 0 && candidate.chainStep !== 1) ||
      (candidate.chainHadError !== undefined && typeof candidate.chainHadError !== "boolean")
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
const validSessionLengths = new Set([10, 20, 50]);

function normalizeSessionLength(value: unknown): SessionLength {
  return value === null || (typeof value === "number" && validSessionLengths.has(value))
    ? value as SessionLength
    : null;
}

const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  answerTimes: { addition: 30, subtraction: 30, multiplication: 30, division: 30 },
  sessionLength: null,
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
      sessionLength: normalizeSessionLength(parsed.sessionLength),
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
        mode: savedAdditionMode === "chain"
          ? "chain"
          : savedAdditionMode === "custom" || wasSimplePreset ? "custom" : "mixed",
        carry: savedAddition.carry === "no" || savedAddition.carry === "yes" ? savedAddition.carry : "any",
        carryPlace: isAdditionCarryPlace(savedAddition.carryPlace) ? savedAddition.carryPlace : "any",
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

const mixedDigitSampleNumbers: Record<number, number[]> = {
  1: [7, 5, 2],
  2: [24, 31, 12],
  3: [437, 258, 124],
  4: [2741, 4162, 1324],
};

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
  const [additionCarryPlaceNotice, setAdditionCarryPlaceNotice] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(shouldRestoreSettingsOpen);
  const [practiceHelpOpen, setPracticeHelpOpen] = useState(false);
  const resumeAfterPracticeHelpRef = useRef(false);
  const [selectedTab, setSelectedTab] = useState<Operation>("addition");
  const additionPreviewAddendCount = settings.addition.mode === "mixed"
    ? 2
    : settings.addition.mode === "chain" ? 3 : settings.addition.addends;
  const additionPreviewProblem = useMemo(
    () => createStaticAdditionPreview(settings.ranges.addition, settings.addition),
    [
      additionPreviewAddendCount,
      settings.addition.addends,
      settings.addition.carry,
      settings.addition.carryPlace,
      settings.addition.digitLengthMode,
      settings.addition.digitLengths,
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
  const [sessionComplete, setSessionComplete] = useState(false);
  const [sessionTarget, setSessionTarget] = useState<SessionLength>(
    () => restoredPracticeSession?.sessionTarget ?? null,
  );
  const [chainStep, setChainStep] = useState<0 | 1>(() => restoredPracticeSession?.chainStep ?? 0);
  const [chainHadError, setChainHadError] = useState(() => restoredPracticeSession?.chainHadError ?? false);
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
      generatorHistory: generatorHistorySnapshot,
      sessionTarget,
      chainStep,
      chainHadError,
    };
    try {
      sessionStorage.setItem(practiceSessionStorageKey, JSON.stringify(snapshot));
    } catch {
      // Тренировка продолжает работать, даже если браузер запретил хранилище.
    }
  }, [
    started, paused, settingsOpen, problem, answer, elapsed, remaining, correct, incorrect,
    answerFeedback, sessionTarget, chainStep, chainHadError,
  ]);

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
  }, [started, paused, settingsOpen, settings, problem, answerFeedback, chainStep]);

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
    if (
      settings.addition.mode === "chain" &&
      problem.operation === "addition" &&
      problem.terms?.length === 3 &&
      (answerFeedback === "incorrect" || answerFeedback === "skipped")
    ) return;
    const answerTime = settings.answerTimes[problem.operation];
    if (answerTime === null) return;
    const timer = window.setInterval(() => {
      const nextRemaining = remainingRef.current - 1;
      if (nextRemaining <= 0) {
        if (
          settings.addition.mode === "chain" &&
          problem.operation === "addition" &&
          problem.terms?.length === 3
        ) {
          handleChainFailure("incorrect");
        } else {
          setAnswerFeedback("incorrect");
          completeCurrentProblem(false);
        }
      } else {
        setAnswerTimeRemaining(nextRemaining);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, paused, settingsOpen, settings, problem, answerFeedback]);

  // Вычисляет подписи, прогресс и признаки, зависящие от текущих настроек и примера.
  const currentRange = settings.ranges[selectedTab];
  const currentRangeLabel = rangeOptions.find((option) => option.id === currentRange)?.display ?? "1–9";
  const isAdditionChain = started &&
    !settingsOpen &&
    problem.operation === "addition" &&
    settings.addition.mode === "chain" &&
    problem.terms?.length === 3;
  const activeProblem = isAdditionChain ? getAdditionChainStep(problem, chainStep) : problem;
  const activeProblemExpression = getProblemExpression(activeProblem);
  const chainFeedbackLocked = isAdditionChain &&
    (answerFeedback === "incorrect" || answerFeedback === "skipped");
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
  const additionPreviewDisplayedProblem = settings.addition.mode === "chain"
    ? getAdditionChainStep(additionPreviewProblem, 0)
    : additionPreviewProblem;
  const hasLongEquation = activeProblemExpression.length > 10 || String(Math.abs(activeProblem.answer)).length > 4;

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
        const nextProblem = makeNextExercise(settings, problemHistoryRef.current!);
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
      for (const sectionName of ["mode", "numbers", "timer", "session"] as const) {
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

  /** Сохраняет цель занятия для следующих запусков, не меняя лимит текущей серии. */
  function setSessionLength(sessionLength: SessionLength) {
    updateSettings({ ...settings, sessionLength }, "session");
  }

  /** Переключает арифметическое действие, не позволяя выключить последнее активное. */
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    updateSettings({ ...settings, enabled }, "mode");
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
      `Перенос из разряда «${label}» недоступен для новых настроек. Выбран вариант «Любой разряд».`,
    );
    return { ...addition, carryPlace: "any" as const };
  }

  /** Объединяет новые параметры сложения с текущими и сохраняет их как настройки режима. */
  function updateAdditionSettings(addition: Partial<AdditionSettings>, section: SaveSection = "mode") {
    const nextAddition = reconcileAdditionCarryPlace(
      { ...settings.addition, ...addition },
      settings.ranges.addition,
    );
    updateSettings({ ...settings, addition: nextAddition }, section);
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
    const nextAddition = selectedTab === "addition"
      ? reconcileAdditionCarryPlace(settings.addition, range)
      : settings.addition;
    updateSettings({
      ...settings,
      ranges: { ...settings.ranges, [selectedTab]: range },
      addition: nextAddition,
    }, "numbers");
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
    problemHistoryRef.current = createGeneratorHistory();
    const firstProblem = makeNextExercise(settings, problemHistoryRef.current);
    setProblem(firstProblem);
    setCorrect(0);
    setIncorrect(0);
    setAnswerFeedback(null);
    setElapsed(0);
    setSessionTarget(settings.sessionLength);
    setSessionComplete(false);
    setChainStep(0);
    setChainHadError(false);
    setAnswerTimeRemaining(settings.answerTimes[firstProblem.operation] ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
  }

  /** Генерирует следующий пример по последним настройкам и обновляет таймер ответа. */
  function advanceToNextProblem() {
    const currentSettings = settingsRef.current;
    const nextProblem = makeNextExercise(currentSettings, problemHistoryRef.current!);
    setProblem(nextProblem);
    setAnswer("");
    setChainStep(0);
    setChainHadError(false);
    setAnswerTimeRemaining(currentSettings.answerTimes[nextProblem.operation] ?? 30);
  }

  /** Засчитывает одно завершённое задание или завершает ограниченную серию. */
  function completeCurrentProblem(isCorrect: boolean) {
    if (isCorrect) setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);

    const completedCount = correct + incorrect + 1;
    if (sessionTarget !== null && completedCount >= sessionTarget) {
      setAnswerFeedback(null);
      setAnswer("");
      setStarted(false);
      setPaused(false);
      setSessionComplete(true);
      setChainStep(0);
      setChainHadError(false);
      return;
    }
    advanceToNextProblem();
  }

  /** Переходит ко второму шагу цепочки или завершает всю цепочку как одно задание. */
  function advanceAdditionChain(isCorrect: boolean) {
    if (chainStep === 0) {
      if (!isCorrect) setChainHadError(true);
      setChainStep(1);
      setAnswer("");
      setAnswerFeedback(null);
      setAnswerTimeRemaining(settingsRef.current.answerTimes.addition ?? 30);
      return;
    }

    const chainIsCorrect = isCorrect && !chainHadError;
    setChainStep(0);
    setChainHadError(false);
    setAnswerFeedback(null);
    completeCurrentProblem(chainIsCorrect);
  }

  /** Показывает неверный промежуточный результат, затем продолжает цепочку. */
  function handleChainFailure(feedback: "incorrect" | "skipped") {
    if (answerAdvanceTimerRef.current !== undefined || !started || paused) return;
    setChainHadError(true);
    setAnswerFeedback(feedback);
    answerAdvanceTimerRef.current = window.setTimeout(() => {
      answerAdvanceTimerRef.current = undefined;
      advanceAdditionChain(false);
    }, 900);
  }

  /** Принимает ответ и затем меняет шаг либо показывает следующее задание. */
  function scheduleCorrectAnswer() {
    if (answerAdvanceTimerRef.current !== undefined || !started || paused) return;
    setAnswerFeedback("correct");
    answerAdvanceTimerRef.current = window.setTimeout(() => {
      answerAdvanceTimerRef.current = undefined;
      if (isAdditionChain) {
        advanceAdditionChain(true);
      } else {
        setAnswerFeedback(null);
        completeCurrentProblem(true);
      }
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
      Number(nextAnswer.trim().replace(",", ".")) === activeProblem.answer
    ) {
      scheduleCorrectAnswer();
    }
  }

  /** Обрабатывает нажатия виртуальной цифровой клавиатуры на сенсорных устройствах. */
  function pressMobileAnswerKey(key: string) {
    if (paused || answerFeedback === "correct" || chainFeedbackLocked) return;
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
    if (paused || answerFeedback === "correct" || chainFeedbackLocked) return;
    inputRef.current?.form?.requestSubmit();
  }

  /** Проверяет ответ по Enter/кнопке отправки и выбирает верный или ошибочный путь. */
  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!started || paused || answerAdvanceTimerRef.current !== undefined) return;
    const trimmedAnswer = answer.trim();
    const isCorrect = trimmedAnswer !== "" && Number(trimmedAnswer.replace(",", ".")) === activeProblem.answer;
    if (isCorrect) {
      scheduleCorrectAnswer();
      return;
    }
    if (isAdditionChain) {
      handleChainFailure(trimmedAnswer ? "incorrect" : "skipped");
      return;
    }
    setAnswerFeedback(trimmedAnswer ? "incorrect" : "skipped");
    completeCurrentProblem(false);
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
      aria-label={activeProblem.missingAddendIndex === undefined
        ? `Ответ для примера ${activeProblemExpression}`
        : `Пропущенное число в примере ${activeProblemExpression}`}
      aria-describedby="answer-behavior-hint"
      autoComplete="off"
      disabled={paused || answerFeedback === "correct" || chainFeedbackLocked}
      data-testid="input-answer"
    />
  );

  // Разметка меняется между настройками, активной тренировкой и экраном подготовки.
  return (
    <main className={`memory-page masikov-refined focus-experience ${settingsOpen && selectedTab === "addition" ? "masikov-addition-refined" : ""} ${started ? "is-practicing" : ""}`}>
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
                  <p className="addition-practice-subtitle">Выберите формат примеров и их сложность.</p>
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
                    <small>Два числа: сумма или пропуск, с переносом и без.</small>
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
                    <small>Выберите задание, длину и перенос.</small>
                  </span>
                </label>
                <label className="addition-mode-option" data-active={settings.addition.mode === "chain"}>
                  <input
                    type="radio"
                    name="addition-practice-mode"
                    value="chain"
                    checked={settings.addition.mode === "chain"}
                    onChange={() => setAdditionPracticeMode("chain")}
                    data-testid="radio-addition-chain"
                  />
                  <span className="addition-mode-radio" aria-hidden="true" />
                  <span className="addition-mode-copy">
                    <strong>Цепочка</strong>
                    <small>Сначала сложите два числа, затем прибавьте третье.</small>
                  </span>
                </label>
              </div>
              {settings.addition.mode === "custom" && (
                <div className="addition-custom-settings" data-testid="addition-custom-settings">
                  <div className="addition-settings-group">
                    <h3 className="addition-settings-group-title">Что будет в примере</h3>
                    <div className="addition-settings-content-grid">
                      <div className="addition-control">
                        <span className="addition-control-label">Что нужно найти</span>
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
                        <p className="addition-control-hint">
                          {settings.addition.taskKind === "sum"
                            ? "Впишите результат сложения."
                            : "Найдите скрытое слагаемое."}
                        </p>
                      </div>
                      <div className="addition-control">
                          <span className="addition-control-label">Сколько чисел сложить</span>
                          <div className="addition-control-options" role="group" aria-label="Сколько чисел сложить">
                          {([2, 3] as const).map((count) => (
                            <button
                              className="addition-option-button"
                              type="button"
                              key={count}
                              aria-pressed={settings.addition.addends === count}
                              onClick={() => updateAdditionSettings({ addends: count })}
                              data-testid={`addition-addends-${count}`}
                            >
                              {count} числа
                            </button>
                          ))}
                        </div>
                          <p className="addition-control-hint">Сколько чисел будет в каждом примере.</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div className="addition-settings-group addition-number-settings">
                <div className="addition-number-heading">
                    <h3 className="addition-settings-group-title">Размер чисел</h3>
                  <SaveNotice section="numbers" status={saveStatuses.numbers} />
                </div>
                    <p className="addition-control-hint">Задайте длину или диапазон чисел.</p>
                    <div className="addition-digit-length-control" ref={additionDigitLengthControlRef}>
                      <span className="addition-control-label">Длина чисел</span>
                      <div className="addition-control-options" role="group" aria-label="Длина чисел в примере">
                        <button
                          className="addition-option-button"
                          type="button"
                          aria-pressed={settings.addition.digitLengthMode === "same"}
                          onClick={() => setAdditionDigitLengthMode("same")}
                          data-testid="addition-digit-length-same"
                        >
                          Одинаковая длина
                        </button>
                        <button
                          className="addition-option-button"
                          type="button"
                          aria-pressed={settings.addition.digitLengthMode === "different"}
                          onClick={() => setAdditionDigitLengthMode("different")}
                          data-testid="addition-digit-length-different"
                        >
                          Разная длина
                        </button>
                      </div>
                    </div>
                    <div className="addition-digit-mode-content" ref={additionDigitModeContentRef}>
                      {settings.addition.digitLengthMode === "different" ? (
                        <>
                          <div className="addition-control-options addition-digit-length-options" role="group" aria-label="Допустимые длины чисел">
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
                          <p className="addition-control-hint">Выберите длины для всей тренировки.</p>
                        </>
                      ) : (
                        <div className="setting-row">
                          <div className="range-setting-copy">
                            <span>Диапазон чисел</span>
                          </div>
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
                        </div>
                      )}
                    </div>
              </div>
              {settings.addition.mode !== "mixed" && (
                <div className="addition-custom-settings addition-carry-settings">
                  <div className="addition-settings-group">
                    <h3 className="addition-settings-group-title">Перенос между разрядами</h3>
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
                    {settings.addition.carry === "yes" && (
                      <div className="addition-control addition-carry-place-control">
                        <span className="addition-control-label">Где должен быть перенос</span>
                        <div className="addition-control-options" role="group" aria-label="Разряд переноса">
                          {getAvailableAdditionCarryPlaces(settings.ranges.addition, settings.addition).map((value) => {
                            const label = value === "any"
                              ? "Любой разряд"
                              : additionCarryPlaceOptions.find((option) => option.value === value)!.label;
                            return (
                              <button
                                className="addition-option-button"
                                type="button"
                                key={value}
                                aria-pressed={settings.addition.carryPlace === value}
                                onClick={() => updateAdditionSettings({ carryPlace: value })}
                                data-testid={`addition-carry-place-${value}`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="addition-control-hint">
                          {settings.addition.carryPlace === "any"
                            ? "Перенос будет хотя бы в одном разряде."
                          : `Перенос из разряда «${additionCarryPlaceOptions.find((option) => option.value === settings.addition.carryPlace)!.label.toLowerCase()}». Возможен и в других.`}
                        </p>
                        {additionCarryPlaceNotice && (
                          <p
                            className="addition-carry-place-notice"
                            role="status"
                            aria-live="polite"
                            data-testid="addition-carry-place-notice"
                          >
                            {additionCarryPlaceNotice}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="addition-control-hint">
                      {settings.addition.carry === "any"
                        ? "В тренировке будут примеры с переносом и без."
                        : settings.addition.carry === "no"
                          ? "Сумма цифр в каждом разряде меньше 10."
                          : "Хотя бы в одном разряде сумма цифр — 10 или больше."}
                    </p>
                  </div>
                </div>
              )}
              <div className="addition-example-card" ref={additionExampleCardRef} data-testid="addition-example-card">
                <div className="addition-example-heading">
                  <span>Образец задания</span>
                  <div className="addition-example-meta">
                    <small data-testid="addition-example-note">
                      {settings.addition.mode === "chain"
                        ? "Шаг 1 из 2"
                        : settings.addition.mode === "mixed"
                        ? "Вариант смешанного режима"
                        : "По выбранным настройкам"}
                    </small>
                    {settings.addition.digitLengthMode === "same" && settings.ranges.addition === "off" && (
                      <small data-testid="addition-example-range-label">Все разрядности</small>
                    )}
                  </div>
                </div>
                <FittedEquation>
                <div
                  key={getProblemExpression(additionPreviewDisplayedProblem)}
                  className="addition-example-equation addition-example-equation-updated"
                  aria-label={`Пример: ${getProblemExpression(additionPreviewDisplayedProblem)}`}
                  data-testid="addition-example-preview"
                >
                  <AdditionEquation problem={additionPreviewDisplayedProblem} />
                </div>
                </FittedEquation>
                {(settings.addition.digitLengthMode === "different" || settings.ranges.addition === "off") && (
                  <div className="addition-example-length-note" data-testid="addition-example-length-note">
                    <p>
                      {settings.addition.digitLengthMode === "different"
                        ? "Длины выбраны для всей тренировки; образец показывает один вариант."
                        : "«Все разрядности» чередуют числа от 1 до 9 999."}
                    </p>
                    <details className="addition-length-details">
                      <summary data-testid="button-explain-digit-lengths">Как устроен выбор</summary>
                      <span>
                        {settings.addition.digitLengthMode === "different"
                          ? `${additionPreviewAddendCount} слагаемых — до ${additionPreviewAddendCount} разных длин в примере.`
                          : "В одном примере все слагаемые одной длины."}
                      </span>
                    </details>
                  </div>
                )}
              </div>
            </section>
          )}
          {selectedTab !== "addition" && (
          <>
          <div
            ref={numberRangeCaptionRef}
            className={`section-caption number-range-caption ${numberRangeHighlighted ? "is-highlighted" : ""}`}
          >
            <div className="section-caption-copy">
        <span className="number-range-title">Числа для примеров</span>
              <span className="section-caption-note">
                {selectedTab === "multiplication"
                  ? multiplicationRangeHint
                  : "Выберите диапазон чисел"}
              </span>
            </div>
            <SaveNotice section="numbers" status={saveStatuses.numbers} />
          </div>
          <div className="addition-digit-mode-content" ref={additionDigitModeContentRef}>
          <div className="setting-row">
            <div className="range-setting-copy">
              <span>{operationNames[selectedTab]}</span>
              {selectedTab === "subtraction" && (
                <span className="range-setting-note">Из большего числа вычитается меньшее</span>
              )}
            </div>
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
          </div>
          </div>
          </>
          )}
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
          <section className="session-series-settings" aria-labelledby="session-series-title" data-testid="session-series-settings">
            <div className="session-series-heading">
              <div>
                <h3 id="session-series-title">Серия</h3>
                <p>Учитываются все включённые действия.</p>
              </div>
              <span className="session-series-save-slot">
                <SaveNotice section="session" status={saveStatuses.session} />
              </span>
            </div>
            <div className="session-series-options" role="group" aria-label="Количество примеров в серии">
              {([
                [null, "Без лимита"],
                [10, "10 примеров"],
                [20, "20 примеров"],
                [50, "50 примеров"],
              ] as const).map(([length, label]) => (
                <button
                  className="addition-option-button"
                  type="button"
                  key={length ?? "unlimited"}
                  aria-pressed={settings.sessionLength === length}
                  onClick={() => setSessionLength(length)}
                  data-testid={`session-length-${length ?? "unlimited"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {started && <p className="session-series-hint">Изменения применятся в следующем занятии.</p>}
          </section>
          <div className="close-row">
            <button className="primary-button close-button" onClick={toggleSettings} data-testid="button-close-settings">Закрыть</button>
          </div>
        </section>
      ) : sessionComplete ? (
        <section className="session-complete-page" data-testid="panel-session-complete" aria-labelledby="session-complete-title">
          <div className="session-complete-card">
            <span className="session-complete-eyebrow">Серия завершена</span>
            <h1 id="session-complete-title">{sessionTarget} примеров</h1>
            <div className="session-complete-results" aria-label="Итог серии">
              <div>
                <span>Верно</span>
                <strong data-testid="session-result-correct">{correct}</strong>
              </div>
              <div>
                <span>Ошибок</span>
                <strong data-testid="session-result-incorrect">{incorrect}</strong>
              </div>
              <div>
                <span>Время</span>
                <strong data-testid="session-result-time">{formatClock(elapsed)}</strong>
              </div>
            </div>
            <div className="session-complete-actions">
              <button className="primary-button" type="button" onClick={startSession} data-testid="button-session-restart">
                Повторить серию
              </button>
              <button className="secondary-button" type="button" onClick={toggleSettings} data-testid="button-session-settings">
                Настройки
              </button>
            </div>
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
                aria-label={`Задание ${correct + incorrect + 1}${sessionTarget === null ? "" : ` из ${sessionTarget}`}`}
              >
                <span>Задание</span>
                <strong>
                  {String(correct + incorrect + 1).padStart(2, "0")}
                  {sessionTarget !== null && <small> / {sessionTarget}</small>}
                </strong>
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
                    aria-label={`Ответ примера: ${formatMathNumber(activeProblem.answer)}`}
                    data-testid="text-correct-answer"
                  >
                    Ответ: {formatMathNumber(activeProblem.answer)}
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
                      operation={activeProblem.operation}
                      left={activeProblem.left}
                      right={activeProblem.right}
                      answer={activeProblem.answer}
                      terms={activeProblem.terms}
                      missingAddendIndex={activeProblem.missingAddendIndex}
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
                  {isAdditionChain && (
                    <div className="quiet-chain-step" data-testid="text-chain-step">
                      Шаг {chainStep + 1} из 2
                    </div>
                  )}
                  <FittedEquation>
                  <div
                    className={`quiet-equation ${hasLongEquation ? "is-long" : ""} ${activeProblem.operation === "addition" ? "is-addition-equation" : ""}`}
                    aria-label={activeProblem.operation === "addition" ? `Пример ${activeProblemExpression}` : undefined}
                    data-testid={problem.operation === "addition" ? "text-problem" : undefined}
                  >
                    {activeProblem.operation === "addition" ? (
                      <AdditionEquation problem={activeProblem} answerField={answerInput} />
                    ) : (
                      <>
                        <span className="quiet-expression" data-testid="text-problem">{activeProblemExpression}</span>
                        <span className="quiet-equals" aria-hidden="true">=</span>
                        {answerInput}
                      </>
                    )}
                  </div>
                  </FittedEquation>
                  {(answerFeedback === "correct" || answerFeedback === "incorrect" || (isAdditionChain && answerFeedback === "skipped") || paused) && (
                    <p
                      className={`quiet-feedback ${answerFeedback ? `is-${answerFeedback}` : ""}`}
                      id="answer-behavior-hint"
                      role="status"
                      aria-live="polite"
                    >
                      {answerFeedback === "correct"
                        ? "Верно"
                        : isAdditionChain && (answerFeedback === "incorrect" || answerFeedback === "skipped")
                          ? `Промежуточный итог: ${formatMathNumber(activeProblem.answer)}`
                          : answerFeedback === "incorrect" ? "Неверно — следующий пример" : "Занятие на паузе"}
                    </p>
                  )}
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
                          disabled={paused || answerFeedback === "correct" || chainFeedbackLocked}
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
                      disabled={paused || answerFeedback === "correct" || chainFeedbackLocked}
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
