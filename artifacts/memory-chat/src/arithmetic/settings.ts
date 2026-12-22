import {
  adaptiveRanges,
  defaultAdaptiveOptions,
  generationKey,
  readAdaptiveOptions,
  type AdaptiveOptions,
} from "../lib/adaptive-practice.ts";
import {
  getAvailableAdditionCarryPlaces,
  getAvailableSubtractionBorrowPlaces,
  isAdditionCarryPlace,
  type AdditionSettings,
  type MultiplicationSettings,
  type MultiplicationMethodId,
  type OperandLengths,
  type Operation,
  type ProductTask,
  type ProductOperation,
  type RangeKey,
  type OperandOperation,
  type SubtractionSettings,
} from "../lib/arithmetic-generator.ts";
import type { ExerciseResult } from "../components/session-results";

/**
 * Основные типы тренировки: действия, настройки, задания и обратная связь.
 * Нужны, чтобы связать конфигурацию, генератор примеров и интерфейс едиными типами.
 */
export type SeriesLength = 10 | 20 | 30;
export type SeriesStage = { operation: Operation; length: SeriesLength };
export type AnswerTimes = Record<Operation, number | null>;
export type SettingsState = {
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
export const settingsNoticeText = {
  saved: "Настройки сохранены",
  restarted: "Серия начата заново",
  resetApplied: "Прогресс сложности сброшен",
} as const;
export type SettingsNotice = keyof typeof settingsNoticeText | "";

export function countResultsByOperation(results: ExerciseResult[]): Record<Operation, number> {
  const counts = { addition: 0, subtraction: 0, multiplication: 0, division: 0 };
  for (const { problem } of results) counts[problem.operation]++;
  return counts;
}

export function getSeriesProgress(plan: SeriesStage[], counts: Record<Operation, number>) {
  const [stage, next] = plan.filter(({ operation, length }) => counts[operation] < length);
  return stage ? { stage, completed: counts[stage.operation], next } : null;
}

export function makeSeriesPlan(settings: SettingsState): SeriesStage[] {
  return settings.seriesEnabled
    ? operations
        .filter((operation) => settings.enabled[operation])
        .map((operation) => ({ operation, length: settings.seriesLengths[operation] }))
    : [];
}

export function restrictToOperation(settings: SettingsState, operation: Operation) {
  return {
    ...settings,
    enabled: Object.fromEntries(operations.map((item) => [item, item === operation])) as SettingsState["enabled"],
  };
}
// Максимум 8 цифр у произведения 9999 × 9999, плюс одна запасная.
export const maxAnswerDigits = 9;
export const completeAnswerPattern = /^-?(?:\d+|\d*[.,]\d+)$/;

// Названия, символы и варианты настроек, используемые генератором и экраном.
export const operationNames: Record<Operation, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
export const operations: Operation[] = ["addition", "subtraction", "multiplication", "division"];
export const operationSymbols: Record<Operation, string> = {
  addition: "+",
  subtraction: "−",
  multiplication: "×",
  division: "÷",
};
export const tabs: { id: Operation; label: string }[] = [
  { id: "addition", label: "Сложение" },
  { id: "subtraction", label: "Вычитание" },
  { id: "multiplication", label: "Умножение" },
  { id: "division", label: "Деление" },
];
export const rangeOptions: { id: RangeKey; display: string }[] = [
  { id: "1-9", display: "1 – 9" },
  { id: "10-99", display: "10 – 99" },
  { id: "100-999", display: "100 – 999" },
  { id: "1000-9999", display: "1 000 – 9 999" },
  { id: "off", display: "Все разрядности" },
];
export const multiplicationMethodOptions: {
  id: MultiplicationMethodId;
  label: string;
  description: string;
}[] = [
  { id: "two-digit-by-11", label: "Двузначное число × 11", description: "Например, 24 × 11" },
  { id: "two-digit-ending-in-1", label: "Оба числа оканчиваются на 1", description: "Например, 21 × 31" },
];
export const validMultiplicationMethods = new Set<MultiplicationMethodId>(
  multiplicationMethodOptions.map((option) => option.id),
);
export const fixedMultiplierOptions = [0.2, 0.25, 0.5, 2, 3, 4, 5, 6, 7, 8, 9, 50, 75, 99].map((value) => ({
  value,
  label: String(value).replace(".", ","),
  testId: String(value).replace(".", "-"),
}));
export const validFixedMultipliers = new Set(fixedMultiplierOptions.map((option) => option.value));
export const multiplicationTableOptions = [2, 3, 4, 5, 6, 7, 8, 9];
export const validTableMultipliers = new Set(multiplicationTableOptions);
export const answerTimeOptions: { value: number | null; label: string }[] = [
  { value: null, label: "Отключить" },
  ...[10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((value) => ({ value, label: `${value} сек` })),
];
// После смены способа ввода браузер может перестать сообщать coarse на сенсорном экране.
export const touchAnswerKeypadMediaQuery = "(pointer: coarse), (any-pointer: coarse)" +
  (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 ? ", (max-width: 1024px)" : "");
export const mobileAnswerKeypadKeys = [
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
export const validAnswerTimes = new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
export const validSeriesLengths = new Set<unknown>([10, 20, 30]);

export function normalizeSeriesLength(value: unknown): SeriesLength {
  if (value === 50) return 30;
  return validSeriesLengths.has(value) ? (value as SeriesLength) : 10;
}

export const defaultOperandLengths: OperandLengths = { mode: "same", lengths: [1, 2, 3, 4] };

export function readProductTask(value: unknown): ProductTask {
  return value === "mixed" || value === "missing" || value === "missing-left" || value === "missing-right"
    ? value
    : "result";
}

export function readOperandLengths(value: Partial<OperandLengths> | undefined): OperandLengths {
  const lengths = Array.isArray(value?.lengths)
    ? [...new Set(value.lengths.filter((length) => Number.isInteger(length) && length >= 1 && length <= 4))]
    : [];
  return {
    mode: value?.mode === "different" ? "different" : "same",
    lengths: lengths.length >= 2 ? lengths : defaultOperandLengths.lengths,
  };
}

export const defaultSubtraction: SubtractionSettings = {
  mode: "custom",
  taskKind: "difference",
  operands: 2,
  borrow: "any",
  borrowPlace: "any",
};

// Limit only the choices used for validation. Keep all selected lengths in the draft.
function permittedLengths(lengths: number[], adaptive: AdaptiveOptions) {
  if (!adaptive.enabled) return lengths;
  const max = adaptiveRanges.indexOf(adaptive.ceiling) + 1;
  return lengths.filter((length) => length <= max);
}

export function needsSecondLength(settings: SettingsState, operation: Operation) {
  if (operation === "multiplication" && settings.multiplication.multipliers.length) return false;
  const choice = operation === "addition"
    ? { mode: settings.addition.digitLengthMode, lengths: settings.addition.digitLengths }
    : settings.operandLengths[operation];
  return choice.mode === "different" && permittedLengths(choice.lengths, settings.adaptive[operation]).length < 2;
}

export function additionPlaces(settings: SettingsState, addition = settings.addition) {
  return getAvailableAdditionCarryPlaces(formatRange(settings, "addition"), {
    ...addition,
    digitLengths: permittedLengths(addition.digitLengths, settings.adaptive.addition),
  });
}

export function subtractionLengths(choice: OperandLengths, adaptive: AdaptiveOptions) {
  return { ...choice, lengths: permittedLengths(choice.lengths, adaptive) };
}

export function normalizeSubtraction(
  settings: SubtractionSettings,
  range: RangeKey,
  lengths: OperandLengths,
): SubtractionSettings {
  const available = getAvailableSubtractionBorrowPlaces(range, lengths, settings.operands);
  return {
    ...settings,
    borrow: settings.borrow === "yes" && !available.length ? "any" : settings.borrow,
    borrowPlace: available.includes(settings.borrowPlace) ? settings.borrowPlace : "any",
  };
}

export const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  adaptive: {
    addition: defaultAdaptiveOptions,
    subtraction: defaultAdaptiveOptions,
    multiplication: defaultAdaptiveOptions,
    division: defaultAdaptiveOptions,
  },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  subtraction: defaultSubtraction,
  productTasks: { multiplication: "result", division: "result" },
  operandLengths: {
    subtraction: defaultOperandLengths,
    multiplication: defaultOperandLengths,
    division: defaultOperandLengths,
  },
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
export function normalizeAnswerTime(value: unknown, fallback: number | null): number | null {
  if (value === null) return null;
  return typeof value === "number" && validAnswerTimes.has(value) ? value : fallback;
}

/**
 * Загружает и нормализует настройки тренировки из localStorage.
 * Поддерживает старый формат таймера и подставляет значения по умолчанию для повреждённых полей.
 */
export function readSettings(snapshot?: SettingsState): SettingsState {
  try {
    const stored = snapshot ? JSON.stringify(snapshot) : localStorage.getItem("masikov-settings");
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
      ? [
          ...new Set(
            savedAddition.digitLengths.filter(
              (digits): digits is number => Number.isInteger(digits) && digits >= 1 && digits <= 4,
            ),
          ),
        ]
      : initialSettings.addition.digitLengths;
    const legacyAnswerTime = normalizeAnswerTime(parsed.answerTime, 30);
    const restored: SettingsState = {
      enabled: { ...initialSettings.enabled, ...parsed.enabled },
      adaptive: {
        addition: readAdaptiveOptions(parsed.adaptive?.addition),
        subtraction: readAdaptiveOptions(parsed.adaptive?.subtraction),
        multiplication: readAdaptiveOptions(parsed.adaptive?.multiplication),
        division: readAdaptiveOptions(parsed.adaptive?.division),
      },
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
      seriesEnabled:
        typeof parsed.seriesEnabled === "boolean"
          ? parsed.seriesEnabled
          : validSeriesLengths.has(parsed.sessionLength) || parsed.sessionLength === 50,
      seriesLengths: Object.fromEntries(
        operations.map((operation) => [
          operation,
          normalizeSeriesLength(parsed.seriesLengths?.[operation] ?? parsed.sessionLength),
        ]),
      ) as SettingsState["seriesLengths"],
      subtraction: normalizeSubtraction(
        {
          mode: parsed.subtraction?.mode === "mixed" ? "mixed" : "custom",
          taskKind: parsed.subtraction?.taskKind === "missing" ? "missing" : "difference",
          operands: parsed.subtraction?.operands === 3 ? 3 : 2,
          borrow:
            parsed.subtraction?.borrow === "yes" || parsed.subtraction?.borrow === "no"
              ? parsed.subtraction.borrow
              : "any",
          borrowPlace: isAdditionCarryPlace(parsed.subtraction?.borrowPlace)
            ? parsed.subtraction.borrowPlace
            : "any",
        },
        parsed.adaptive?.subtraction?.enabled
          ? readAdaptiveOptions(parsed.adaptive.subtraction).ceiling
          : (parsed.ranges?.subtraction ?? initialSettings.ranges.subtraction),
        subtractionLengths(readOperandLengths(parsed.operandLengths?.subtraction), readAdaptiveOptions(parsed.adaptive?.subtraction)),
      ),
      multiplication: {
        methods: Array.isArray(savedMultiplication.methods)
          ? savedMultiplication.methods.filter((method): method is MultiplicationMethodId =>
              validMultiplicationMethods.has(method),
            )
          : [],
        multipliers: Array.isArray(savedMultiplication.multipliers)
          ? savedMultiplication.multipliers.filter(
              (value): value is number => typeof value === "number" && validFixedMultipliers.has(value),
            )
          : [],
        tables: Array.isArray(savedMultiplication.tables)
          ? savedMultiplication.tables.filter(
              (value): value is number => typeof value === "number" && validTableMultipliers.has(value),
            )
          : [],
      },
      addition: {
        // Переводит удалённый пресет в эквивалентные ручные настройки без смены поведения.
        mode:
          savedAdditionMode === "custom" || savedAdditionMode === "chain" || wasSimplePreset ? "custom" : "mixed",
        carry: savedAddition.carry === "no" || savedAddition.carry === "yes" ? savedAddition.carry : "any",
        carryPlace: isAdditionCarryPlace(savedAddition.carryPlace) ? savedAddition.carryPlace : "any",
        taskKind:
          wasSimplePreset || savedAdditionMode === "chain"
            ? "sum"
            : savedAddition.taskKind === "missing"
              ? "missing"
              : "sum",
        addends: wasSimplePreset ? 2 : savedAdditionMode === "chain" || savedAddition.addends === 3 ? 3 : 2,
        digitLengthMode: savedAddition.digitLengthMode === "different" ? "different" : "same",
        digitLengths: savedDigitLengths.length >= 2 ? savedDigitLengths : initialSettings.addition.digitLengths,
      },
    };
    const { addition } = restored;
    if (addition.mode === "custom" && addition.carry === "yes" && !additionPlaces(restored).includes(addition.carryPlace)) {
      addition.carryPlace = "any";
    }
    return restored;
  } catch {
    return initialSettings;
  }
}

export function formatRange(settings: SettingsState, operation: Operation) {
  return settings.adaptive[operation].enabled ? settings.adaptive[operation].ceiling : settings.ranges[operation];
}

/** Сериализует только настройки, влияющие на генерацию; возвращает ключ для сравнения снимков. */
export function problemSettingsKey(settings: SettingsState) {
  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  return generationKey({
    enabledOperations,
    adaptive: enabledOperations.map((operation) => settings.adaptive[operation]),
    ranges: enabledOperations.map((operation) => [operation, settings.ranges[operation]]),
    operandLengths: enabledOperations
      .filter((operation) => operation !== "addition")
      .map((operation) => [operation, settings.operandLengths[operation]]),
    addition: settings.enabled.addition ? settings.addition : null,
    subtraction: settings.enabled.subtraction ? settings.subtraction : null,
    productTasks: enabledOperations
      .filter((operation) => operation === "multiplication" || operation === "division")
      .map((operation) => [operation, settings.productTasks[operation]]),
    multiplication: settings.enabled.multiplication ? settings.multiplication : null,
  });
}

/** Преобразует число секунд в формат М:СС; принимает длительность и возвращает строку таймера. */
export function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function observeChoiceIndicator(row: HTMLDivElement | null) {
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
