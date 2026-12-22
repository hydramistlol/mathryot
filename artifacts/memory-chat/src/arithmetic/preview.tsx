import { useMemo, useState, type ReactNode } from "react";
import { Circle } from "lucide-react";
import FittedEquation from "../components/fitted-equation";
import { createStaticAdditionPreview } from "../lib/addition-preview";
import { operationSymbols, rangeOptions, restrictToOperation, type SettingsState } from "./settings";
import {
  additionCarryPlaceOptions,
  additionCarryPlaces,
  displayedResult,
  getAvailableSubtractionBorrowPlaces,
  subtractionBorrowPlaces,
  createGeneratorHistory,
  nextProblem as makeNextExercise,
  type Problem,
  type OperandOperation,
  type RangeKey,
  type AdditionSettings,
} from "../lib/arithmetic-generator";

/** Форматирует число для русскоязычного примера; дробную точку заменяет запятой. */
export function formatMathNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value).replace(".", ",");
}

/** Возвращает слагаемые примера или обычную пару чисел, если специального списка нет. */
export function getProblemOperands(problem: Problem) {
  return problem.terms ?? [problem.left, problem.right];
}

/**
 * Собирает математическое выражение без поля ответа.
 * Принимает Problem; возвращает строку с операторами и знаком вопроса для пропущенного слагаемого.
 */
export function getProblemExpression(problem: Problem) {
  const terms = getProblemOperands(problem);
  const expression = terms
    .map((term, index) => (index === problem.missingAddendIndex ? "?" : formatMathNumber(term)))
    .join(` ${operationSymbols[problem.operation]} `);
  return problem.missingAddendIndex === undefined
    ? expression
    : `${expression} = ${formatMathNumber(displayedResult(problem))}`;
}

/**
 * Показывает уравнение сложения и размещает поле ответа в нужной позиции.
 * Принимает задание и необязательное поле ввода; возвращает разметку выражения.
 */
export function OperandEquation({ problem, answerField }: { problem: Problem; answerField?: ReactNode }) {
  const terms = getProblemOperands(problem);
  const total = displayedResult(problem);
  const missingIndex = problem.missingAddendIndex;
  const answerSlot = (
    <span className="addition-answer-slot" aria-hidden="true">
      ?
    </span>
  );

  return (
    <>
      {terms.map((term, index) => (
        <span className="addition-equation-term" key={`${term}-${index}`}>
          {index === missingIndex ? (answerField ?? answerSlot) : <span>{formatMathNumber(term)}</span>}
          {index < terms.length - 1 && (
            <span className="addition-equation-operator" aria-hidden="true">
              {operationSymbols[problem.operation]}
            </span>
          )}
        </span>
      ))}
      <span className="addition-equation-part">
        <span className="addition-equation-operator" aria-hidden="true">
          =
        </span>
        {missingIndex === undefined ? (answerField ?? answerSlot) : <span>{formatMathNumber(total)}</span>}
      </span>
    </>
  );
}

export function AdditionSettingsPreview({ range, addition, adaptiveDigits }: { range: RangeKey; addition: AdditionSettings; adaptiveDigits?: number }) {
  const [variant, setVariant] = useState(false);
  const mixed = addition.mode === "mixed";
  const chooseCarry = !mixed && addition.carry === "any";
  const problem = useMemo(
    () =>
      createStaticAdditionPreview(
        range,
        mixed
          ? {
              ...addition,
              mode: "custom",
              addends: 2,
              taskKind: variant ? "missing" : "sum",
              carry: variant ? "no" : "yes",
              carryPlace: "any",
            }
          : chooseCarry
            ? { ...addition, carry: variant ? "yes" : "no", carryPlace: "any" }
            : addition,
        adaptiveDigits,
      ),
    [range, addition, mixed, chooseCarry, variant, adaptiveDigits],
  );
  const terms = getProblemOperands(problem);
  const lengths = terms.map((term) => String(term).length).sort((a, b) => a - b);
  const task = problem.missingAddendIndex === undefined ? "Найдите сумму" : "Найдите пропущенное слагаемое";
  const carry = additionCarryPlaces(terms);
  const targetCarry =
    !mixed && addition.carry === "yes"
      ? additionCarryPlaceOptions.find(({ value }) => value === addition.carryPlace)
      : undefined;
  const description =
    addition.digitLengthMode === "different"
      ? `Длины в этом примере: ${lengths.join(" · ")}`
      : `${lengths[0]} ${lengths[0] === 1 ? "цифра" : "цифры"} в каждом слагаемом`;

  return (
    <aside
      className="addition-live-preview"
      data-testid="addition-example-card"
      aria-labelledby="addition-preview-title"
    >
      <div className="addition-preview-heading">
        <h2 id="addition-preview-title">Как выглядит задание</h2>
      </div>
      {(mixed || chooseCarry) && (
        <div
          className="addition-preview-variants addition-choice-row task-variant-tabs"
          role="group"
          aria-label="Вариант образца"
        >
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
        <span>
          {targetCarry
            ? `Перенос · ${targetCarry.label.toLowerCase()}`
            : carry.length
              ? "С переносом"
              : "Без переноса"}
        </span>
      </div>
    </aside>
  );
}

export function AdditionPreviewEquation({ problem, task }: { problem: Problem; task: string }) {
  const expression = getProblemExpression(problem);
  const prompt = problem.missingAddendIndex === undefined ? `${expression} = ?` : expression;
  return (
    <div className="addition-preview-example">
      <span className="addition-preview-task" data-testid="addition-example-note">
        {task}
      </span>
      <FittedEquation>
        <div className="addition-preview-equation" aria-label={prompt} data-testid="addition-example-preview">
          <OperandEquation problem={problem} />
        </div>
      </FittedEquation>
    </div>
  );
}

export function PracticeFormatIcon({ selected }: { selected: boolean }) {
  return selected ? (
    <svg className="addition-format-icon" width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx={12} cy={12} r={11} fill="var(--ui-format-check-fill)" />
      <path
        d="m7.4 12 3 3 6.2-6.2"
        fill="none"
        stroke="var(--ui-text-on-accent)"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <Circle className="addition-format-icon" size={16} strokeWidth={1.5} aria-hidden="true" />
  );
}

export function SubtractionPreview({ settings }: { settings: SettingsState }) {
  const [variant, setVariant] = useState(false);
  const config = settings.subtraction;
  const mixed = config.mode === "mixed";
  const canChooseBorrow =
    !mixed &&
    config.borrow === "any" &&
    getAvailableSubtractionBorrowPlaces(
      settings.ranges.subtraction,
      settings.operandLengths.subtraction,
      config.operands,
    ).length > 0;
  const problem = useMemo(
    () =>
      createStaticPreviewProblem(
        {
          ...settings,
          subtraction: {
            ...config,
            mode: "custom",
            operands: mixed ? 2 : config.operands,
            taskKind: mixed ? (variant ? "missing" : "difference") : config.taskKind,
            borrow: canChooseBorrow ? (variant ? "yes" : "no") : mixed ? "any" : config.borrow,
            borrowPlace: config.borrow === "yes" ? config.borrowPlace : "any",
          },
        },
        "subtraction",
      ),
    [settings, config, mixed, variant, canChooseBorrow],
  );

  return (
    <aside className="addition-live-preview" aria-label="Образец задания">
      <div className="addition-preview-heading">
        <h2>Как выглядит задание</h2>
      </div>
      {(mixed || canChooseBorrow) && (
        <div
          className="addition-preview-variants addition-choice-row task-variant-tabs"
          role="group"
          aria-label="Вариант образца"
        >
          <button type="button" aria-pressed={!variant} onClick={() => setVariant(false)}>
            {mixed ? "Найти разность" : "Без заимствования"}
          </button>
          <button type="button" aria-pressed={variant} onClick={() => setVariant(true)}>
            {mixed ? "Найти число" : "С заимствованием"}
          </button>
        </div>
      )}
      <AdditionPreviewEquation
        key={JSON.stringify(problem)}
        problem={problem}
        task={problem.missingAddendIndex === undefined ? "Найдите разность" : "Найдите пропущенное число"}
      />
      <div className="addition-preview-meta">
        <span>{getProblemOperands(problem).length} числа</span>
        <span>
          {subtractionBorrowPlaces(getProblemOperands(problem)).length ? "С заимствованием" : "Без заимствования"}
        </span>
      </div>
    </aside>
  );
}

/**
 * Строит предсказуемый образец для выбранной категории.
 * Принимает настройки и открытую вкладку; возвращает фиксированный пример, не влияющий на задания тренировки.
 */
export function createStaticPreviewProblem(settings: SettingsState, operation: OperandOperation): Problem {
  if (
    operation === "subtraction" ||
    settings.operandLengths[operation].mode === "different" ||
    settings.productTasks[operation] !== "result"
  ) {
    let seed = 41;
    const history = createGeneratorHistory(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    });
    return makeNextExercise(restrictToOperation(settings, operation), history);
  }
  const range = rangeOptions.find((option) => option.id === settings.ranges[operation]) ?? rangeOptions[0];

  const samplesByRange: Record<
    RangeKey,
    {
      multiplication: [number, number];
      division: [number, number];
    }
  > = {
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
