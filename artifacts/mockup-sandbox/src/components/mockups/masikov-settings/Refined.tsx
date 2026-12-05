import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Pause, Play, Settings, X } from "lucide-react";
import "./_group.css";
import "./Refined.css";

type Operation = "addition" | "subtraction" | "multiplication" | "division";
type RangeKey = "1-9" | "10-99" | "100-999" | "1000-9999" | "off";
type MultiplicationMethodId = "two-digit-by-11" | "two-digit-ending-in-1";
type MultiplicationSettings = { methods: MultiplicationMethodId[]; multipliers: number[]; tables: number[] };
type AnswerTimes = Record<Operation, number | null>;
type SettingsState = {
  enabled: Record<Operation, boolean>;
  ranges: Record<Operation, RangeKey>;
  answerTimes: AnswerTimes;
  multiplication: MultiplicationSettings;
};
type SaveSection = "mode" | "numbers" | "timer";
type SaveStatus = "saved" | "error";
type SaveStatusBySection = Partial<Record<SaveSection, SaveStatus>>;
type Problem = {
  left: number;
  right: number;
  operation: Operation;
  answer: number;
  poolKey?: string;
  finitePool?: boolean;
  operationOrderKey?: string;
  digitRangeKey?: RangeKey;
  digitLength?: number;
  digitScheduleKey?: string;
};
type AnswerFeedback = "correct" | "incorrect" | null;
type DigitBucket = { digits: number; min: number; max: number; scheduleKey?: string };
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
};

const operationNames: Record<Operation, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
const operations: Operation[] = ["addition", "subtraction", "multiplication", "division"];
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
const validAnswerTimes = new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  answerTimes: { addition: 30, subtraction: 30, multiplication: 30, division: 30 },
  multiplication: { methods: [], multipliers: [], tables: [] },
};

function normalizeAnswerTime(value: unknown, fallback: number | null): number | null {
  if (value === null) return null;
  return typeof value === "number" && validAnswerTimes.has(value) ? value : fallback;
}

function readSettings(): SettingsState {
  try {
    const stored = localStorage.getItem("masikov-settings");
    if (!stored) return initialSettings;
    const parsed = JSON.parse(stored) as Partial<SettingsState> & {
      answerTime?: unknown;
      answerTimes?: Partial<Record<Operation, unknown>>;
    };
    const savedMultiplication = parsed.multiplication ?? initialSettings.multiplication;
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
    };
  } catch {
    return initialSettings;
  }
}
function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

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
  };
}

function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function takeFromBag<T>(bags: Map<string, T[]>, key: string, createItems: () => T[]): T {
  let bag = bags.get(key);
  if (!bag || bag.length === 0) {
    bag = shuffled(createItems());
    bags.set(key, bag);
  }
  return bag.pop()!;
}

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

function getDigitBuckets(range: (typeof rangeOptions)[number]): DigitBucket[] {
  return [1, 2, 3, 4]
    .map((digits) => ({
      digits,
      min: Math.max(range.min, digits === 1 ? 1 : 10 ** (digits - 1)),
      max: Math.min(range.max, 10 ** digits - 1),
    }))
    .filter((bucket) => bucket.min <= bucket.max);
}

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

function formatMathNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value).replace(".", ",");
}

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
          for (let quotient = 1; quotient <= quotientMax; quotient += 1) {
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
    right = randomInt(bucket.min, bucket.max);
    const quotient = randomInt(1, Math.max(1, Math.floor(bucket.max / right)));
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
  } else {
    problem = makeOrdinaryProblem(operation, range, history);
  }
  return { ...problem, operationOrderKey: scheduledOperation.operationOrderKey };
}

function problemKey(problem: Problem) {
  return `${problem.operation}:${problem.left}:${problem.right}`;
}

function rememberProblem(problem: Problem, history: ProblemHistory) {
  const key = problemKey(problem);
  history.lastOperation = problem.operation;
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

function restoreOperation(problem: Problem, history: ProblemHistory) {
  if (!problem.operationOrderKey) return;
  const bag = history.operationOrderBags.get(problem.operationOrderKey);
  if (bag) bag.push(problem.operation);
}

function restoreDigitBucket(problem: Problem, history: ProblemHistory) {
  if (!problem.digitScheduleKey || !problem.digitRangeKey || problem.digitLength === undefined) return;
  const range = rangeOptions.find((option) => option.id === problem.digitRangeKey);
  const bucket = range && getDigitBuckets(range).find((item) => item.digits === problem.digitLength);
  const bag = history.digitLengthBags.get(problem.digitScheduleKey);
  if (bucket && bag) bag.push(bucket);
}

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

function problemSettingsKey(settings: SettingsState) {
  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  return JSON.stringify({
    enabledOperations,
    ranges: enabledOperations.map((operation) => [operation, settings.ranges[operation]]),
    multiplication: settings.enabled.multiplication ? settings.multiplication : null,
  });
}
function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function SaveNotice({ section, status }: { section: SaveSection; status?: SaveStatus }) {
  if (!status) return null;
  return (
    <span className={`save-state ${status}`} role="status" aria-live="polite" data-testid={`status-saved-${section}`}>
      {status === "saved" ? "Сохранено" : "Не сохранено"}
    </span>
  );
}

function App() {
  const [settings, setSettings] = useState<SettingsState>(readSettings);
  const [saveStatuses, setSaveStatuses] = useState<SaveStatusBySection>({});
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [selectedTab, setSelectedTab] = useState<Operation>("addition");
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });
  const [openRange, setOpenRange] = useState(false);
  const [menuDirection, setMenuDirection] = useState<"up" | "down">("down");
  const [rangeMenuMaxHeight, setRangeMenuMaxHeight] = useState(rangeMenuOptions.length * 58);
  const [numberRangeHighlighted, setNumberRangeHighlighted] = useState(false);
  const [openTimer, setOpenTimer] = useState(false);
  const [timerMenuDirection, setTimerMenuDirection] = useState<"up" | "down">("down");
  const [timerMenuMaxHeight, setTimerMenuMaxHeight] = useState(320);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [remaining, setRemaining] = useState(30);
  const remainingRef = useRef(30);
  const [correct, setCorrect] = useState(0);
  const [incorrect, setIncorrect] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback>(null);
  const [answerFeedbackSequence, setAnswerFeedbackSequence] = useState(0);
  const problemHistoryRef = useRef<ProblemHistory>(createProblemHistory());
  const [problem, setProblem] = useState<Problem>(() => makeProblem(initialSettings));
  const [answer, setAnswer] = useState("");
  const resumeAfterSettingsRef = useRef(false);
  const problemSettingsAtOpenRef = useRef<string | null>(null);
  const answerTimesAtOpenRef = useRef<AnswerTimes | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const rangeButtonRef = useRef<HTMLButtonElement>(null);
  const numberRangeCaptionRef = useRef<HTMLDivElement>(null);
  const rangeControlRef = useRef<HTMLDivElement>(null);
  const rangeMenuRef = useRef<HTMLDivElement>(null);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const timerControlRef = useRef<HTMLDivElement>(null);
  const timerMenuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const saveStatusTimersRef = useRef<Partial<Record<SaveSection, number>>>({});
  const numberRangeHighlightTimerRef = useRef<number | undefined>(undefined);
  const numberRangeHighlightStartTimerRef = useRef<number | undefined>(undefined);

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

  useEffect(() => () => {
    Object.values(saveStatusTimersRef.current).forEach((timer) => {
      if (timer !== undefined) window.clearTimeout(timer);
    });
    if (numberRangeHighlightTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightTimerRef.current);
    if (numberRangeHighlightStartTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightStartTimerRef.current);
  }, []);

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

  useEffect(() => {
    if (!started || paused || settingsOpen) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
      const answerTime = settings.answerTimes[problem.operation];
      if (answerTime !== null) {
        const nextRemaining = remainingRef.current - 1;
        if (nextRemaining <= 0) {
          setIncorrect((count) => count + 1);
          setAnswerFeedback("incorrect");
          setAnswerFeedbackSequence((sequence) => sequence + 1);
          const nextProblem = makeNextProblem(settings, problemHistoryRef.current);
          setProblem(nextProblem);
          setAnswer("");
          setAnswerTimeRemaining(settings.answerTimes[nextProblem.operation] ?? 30);
        } else {
          setAnswerTimeRemaining(nextRemaining);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, paused, settingsOpen, settings, problem]);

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

  useEffect(() => {
    const menu = rangeMenuRef.current;
    if (!openRange || !menu) return;
    const selectedIndex = rangeMenuOptions.findIndex((option) => option.id === currentRange);
    const rowHeight = 58;
    menu.scrollTop = Math.max(0, selectedIndex * rowHeight);
  }, [currentRange, menuDirection, openRange]);

  function toggleSettings() {
    if (numberRangeHighlightStartTimerRef.current !== undefined) {
      window.clearTimeout(numberRangeHighlightStartTimerRef.current);
      numberRangeHighlightStartTimerRef.current = undefined;
    }
    if (!settingsOpen) {
      resumeAfterSettingsRef.current = started && !paused;
      problemSettingsAtOpenRef.current = problemSettingsKey(settings);
      answerTimesAtOpenRef.current = { ...settings.answerTimes };
      if (started && !paused) setPaused(true);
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
      setSettingsOpen(false);
      if (resumeAfterSettingsRef.current) setPaused(false);
      resumeAfterSettingsRef.current = false;
    }
    setOpenRange(false);
    setOpenTimer(false);
  }
  function setAnswerTimeRemaining(seconds: number) {
    remainingRef.current = seconds;
    setRemaining(seconds);
  }
  function clearSaveStatusTimer(section: SaveSection) {
    const timer = saveStatusTimersRef.current[section];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete saveStatusTimersRef.current[section];
    }
  }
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
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    updateSettings({ ...settings, enabled }, "mode");
  }
  function toggleMultiplicationMethod(method: MultiplicationMethodId) {
    const selected = settings.multiplication.methods.includes(method);
    const methods = selected
      ? settings.multiplication.methods.filter((item) => item !== method)
      : [...settings.multiplication.methods, method];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, methods } }, "mode");
  }
  function toggleFixedMultiplier(multiplier: number) {
    const selected = settings.multiplication.multipliers.includes(multiplier);
    const multipliers = selected
      ? settings.multiplication.multipliers.filter((item) => item !== multiplier)
      : [...settings.multiplication.multipliers, multiplier];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, multipliers } }, "mode");
  }
  function toggleMultiplicationTable(multiplier: number) {
    const selected = settings.multiplication.tables.includes(multiplier);
    const tables = selected
      ? settings.multiplication.tables.filter((item) => item !== multiplier)
      : [...settings.multiplication.tables, multiplier];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, tables } }, "mode");
  }
  function toggleAllMultiplicationTables() {
    const tables = allMultiplicationTablesSelected ? [] : [...multiplicationTableOptions];
    updateSettings({ ...settings, multiplication: { ...settings.multiplication, tables } }, "mode");
  }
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
  function openRangeMenu() {
    if (openRange) {
      setOpenRange(false);
      return;
    }
    showRangeMenu();
  }
  function navigateToNumberSettings() {
    if (numberRangeHighlightTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightTimerRef.current);
    if (numberRangeHighlightStartTimerRef.current !== undefined) window.clearTimeout(numberRangeHighlightStartTimerRef.current);

    setNumberRangeHighlighted(false);

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    numberRangeCaptionRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
    numberRangeHighlightStartTimerRef.current = window.setTimeout(() => {
      rangeButtonRef.current?.focus({ preventScroll: true });
      numberRangeHighlightStartTimerRef.current = undefined;
      setNumberRangeHighlighted(true);
      numberRangeHighlightTimerRef.current = window.setTimeout(() => {
        setNumberRangeHighlighted(false);
        numberRangeHighlightTimerRef.current = undefined;
      }, 1600);
    }, reduceMotion ? 0 : 400);
  }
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
  function selectRange(range: RangeKey) {
    updateSettings({ ...settings, ranges: { ...settings.ranges, [selectedTab]: range } }, "numbers");
    setOpenRange(false);
  }
  function selectAnswerTime(value: number | null) {
    updateSettings(
      { ...settings, answerTimes: { ...settings.answerTimes, [selectedTab]: value } },
      "timer",
    );
    setOpenTimer(false);
  }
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
    setAnswerFeedbackSequence((sequence) => sequence + 1);
    setElapsed(0);
    setAnswerTimeRemaining(settings.answerTimes[firstProblem.operation] ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }
  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || !started || paused) return;
    const isCorrect = Number(answer.trim().replace(",", ".")) === problem.answer;
    if (isCorrect) setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);
    setAnswerFeedback(isCorrect ? "correct" : "incorrect");
    setAnswerFeedbackSequence((sequence) => sequence + 1);
    const nextProblem = makeNextProblem(settings, problemHistoryRef.current);
    setProblem(nextProblem);
    setAnswer("");
    setAnswerTimeRemaining(settings.answerTimes[nextProblem.operation] ?? 30);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  return (
    <main className="memory-page masikov-refined">
      <header className="topbar">
        <a className="brand" href="/" aria-label="На главную" data-testid="text-brand">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active" data-testid="text-nav-math">Математика</span>
          <span className="nav-item" data-testid="text-nav-help">Справка</span>
          <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
        </nav>
        <span className="login-label" data-testid="text-login">Войти</span>
      </header>
      <section className="control-strip" aria-label="Управление тренировкой">
        <button className="icon-button" onClick={toggleSettings} aria-label="Настройки" data-testid="button-settings">
          <Settings size={19} strokeWidth={2.5} />
        </button>
        <div className="session-clock" data-testid="text-session-time">
          <span>{formatClock(elapsed)}</span>
          <button className="play-toggle" disabled={!hasEnabledOperation} aria-label={paused || !started ? "Запустить" : "Пауза"} data-testid="button-session-toggle" onClick={() => {
            if (!started || paused) startSession();
            else setPaused(true);
          }}>
            {started && !paused ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
        </div>
        <span className="hint-label" data-testid="text-hint">Подсказка</span>
      </section>

      {settingsOpen ? (
        <section className="settings-stage" data-testid="panel-settings">
          <div className="tabs" ref={tabsRef} role="tablist" aria-label="Операции">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selectedTab === tab.id}
                className={`tab ${selectedTab === tab.id ? "selected" : ""}`}
                onClick={() => {
                  if (numberRangeHighlightStartTimerRef.current !== undefined) {
                    window.clearTimeout(numberRangeHighlightStartTimerRef.current);
                    numberRangeHighlightStartTimerRef.current = undefined;
                  }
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
          <div
            ref={numberRangeCaptionRef}
            className={`section-caption number-range-caption ${numberRangeHighlighted ? "is-highlighted" : ""}`}
          >
            <div className="section-caption-copy">
              <span className="number-range-title">Настройка чисел</span>
              <span className="section-caption-note">
                {selectedTab === "multiplication"
                  ? multiplicationRangeHint
                  : "Выберите диапазон чисел для примеров"}
              </span>
            </div>
            <SaveNotice section="numbers" status={saveStatuses.numbers} />
          </div>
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
          <div className="section-caption">
            <span>Время на ответ</span>
            <SaveNotice section="timer" status={saveStatuses.timer} />
          </div>
          <div className="timer-row">
            <div className="timer-copy">
              Таймер
              <div className="timer-note">
                У каждой вкладки своё время. При выключенном таймере в этой категории отсчёта нет; в другой применяется её настройка.
              </div>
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
        <section className="center-stage exercise" data-testid="panel-exercise">
          <div className="scoreline" data-testid="text-score">
            <span>Верно: <span key={`correct-${answerFeedbackSequence}`} className={`score-count ${answerFeedback === "correct" ? "score-count-correct" : ""}`} data-testid="text-correct-count">{correct}</span></span>
            <span>Неверно: <span key={`incorrect-${answerFeedbackSequence}`} className={`score-count ${answerFeedback === "incorrect" ? "score-count-incorrect" : ""}`} data-testid="text-incorrect-count">{incorrect}</span></span>
          </div>
          <div className="problem" data-testid="text-problem">
            {formatMathNumber(problem.left)} {problem.operation === "addition" ? "+" : problem.operation === "subtraction" ? "−" : problem.operation === "multiplication" ? "×" : "÷"} {formatMathNumber(problem.right)}
          </div>
          <form className="answer-form" onSubmit={submitAnswer}>
            <input ref={inputRef} className="answer-input" type="text" inputMode="decimal" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="=?" aria-label="Ваш ответ" disabled={paused} autoComplete="off" data-testid="input-answer" />
          </form>
          {currentAnswerTime !== null && (
            <div className="answer-countdown" data-testid="answer-countdown">
              <span className="answer-countdown-label" data-testid="text-answer-time-left">
                Осталось {remaining} сек
              </span>
              <div className="countdown-track" aria-hidden="true">
                <div className="countdown-fill" style={{ transform: `scaleX(${progress})` }} data-testid="progress-answer-time" />
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="center-stage start-stage">
          <button className="primary-button" onClick={startSession} disabled={!hasEnabledOperation} data-testid="button-start">Начать</button>
          {!hasEnabledOperation && <p className="start-hint" role="status">Включите хотя бы один режим в настройках</p>}
        </section>
      )}
    </main>
  );
}

export function Refined() {
  return <App />;
}
