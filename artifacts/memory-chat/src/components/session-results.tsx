import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Check, ChevronDown, Clock3, ListChecks, RotateCcw, X } from "lucide-react";
import type { Operation, Problem } from "../lib/arithmetic-generator";

export type ExerciseResult = {
  problem: Problem;
  answer: string | null;
  correct: boolean;
  milliseconds: number;
};

type SessionResultsProps = {
  results: ExerciseResult[];
  operationNames: Record<Operation, string>;
  getExpression: (problem: Problem) => string;
  formatNumber: (value: number) => string;
  formatClock: (seconds: number) => string;
  onRestart: () => void;
  onFinish: () => void;
};

function formatAnswerDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  if (!seconds) return `${(milliseconds / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} сек`;
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} мин ${seconds % 60} сек` : `${seconds} сек`;
}

function ResultRow({ result, getExpression, formatNumber }: {
  result: ExerciseResult;
  getExpression: SessionResultsProps["getExpression"];
  formatNumber: SessionResultsProps["formatNumber"];
}) {
  const [revealed, setRevealed] = useState(false);
  const { problem, correct } = result;
  const submittedAnswer = result.answer?.replace(".", ",") ?? "?";
  const expectedAnswer = formatNumber(problem.answer);
  const expression = problem.missingAddendIndex === undefined
    ? `${getExpression(problem)} = ?`
    : getExpression(problem);
  const answer = correct ? submittedAnswer : (
    <button
      type="button"
      className="session-result-answer"
      aria-pressed={revealed}
      aria-label={revealed
        ? `Правильный ответ: ${expectedAnswer}. Вернуть исходный ответ`
        : `${result.answer === null ? "Пропуск" : `Ваш ответ: ${submittedAnswer}`}. Показать правильный ответ для примера ${expression}`}
      title={revealed ? "Вернуть ваш ответ" : "Показать правильный ответ"}
      onClick={() => setRevealed(!revealed)}
    >
      {revealed ? expectedAnswer : submittedAnswer}
      <ChevronDown size={12} strokeWidth={2.5} aria-hidden="true" />
    </button>
  );
  const [before, after] = expression.split("?");
  return (
    <tr>
      <td className="session-result-expression">{before}{answer}{after}</td>
      <td className={correct ? "session-result-correct" : "session-result-incorrect"}>
        <span className="session-result-status">
          {correct && <Check size={12} aria-hidden="true" />}
          {correct ? "Верно" : "Неверно"}
        </span>
      </td>
      <td className="session-result-duration">{formatAnswerDuration(result.milliseconds)}</td>
    </tr>
  );
}

export function SessionResults({
  results, operationNames, getExpression, formatNumber, formatClock, onRestart, onFinish,
}: SessionResultsProps) {
  const categories = [...new Set(results.map(({ problem }) => problem.operation))];
  const [category, setCategory] = useState(categories[0]);
  const categoriesRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0 });

  useLayoutEffect(() => {
    const group = categoriesRef.current;
    const selected = group?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!group || !selected) return;

    const updateIndicator = () => setIndicator({
      left: selected.offsetLeft,
      top: selected.offsetTop + selected.offsetHeight,
      width: selected.offsetWidth,
    });

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(group);
    for (const button of group.querySelectorAll("button")) observer.observe(button);
    return () => observer.disconnect();
  }, [category]);

  const categoryResults = results.filter(({ problem }) => problem.operation === category);
  const correctCount = results.filter((result) => result.correct).length;
  const accuracy = results.length ? Math.round(correctCount * 100 / results.length) : 0;
  const elapsedSeconds = Math.floor(results.reduce((sum, result) => sum + result.milliseconds, 0) / 1000);

  return (
    <section className="session-complete-page" data-testid="panel-session-complete" aria-labelledby="session-complete-title">
      <div className="session-complete-card">
        <header className="session-result-header">
          <h1 id="session-complete-title">Серия завершена</h1>
          <div className="session-result-accuracy">
            <div className="session-result-ring" style={{ "--accuracy": `${accuracy}%` } as CSSProperties}>
              <strong>{accuracy}%</strong>
            </div>
            <span>Точность</span>
          </div>
        </header>
        <div className="session-result-categories" ref={categoriesRef} role="group" aria-label="Категории результатов">
          {categories.map((operation) => (
            <button type="button" key={operation} aria-pressed={category === operation} onClick={() => setCategory(operation)}>
              {operationNames[operation]}
            </button>
          ))}
          <span className="tab-indicator" aria-hidden="true"
            style={{ top: indicator.top - 3, width: indicator.width, transform: `translateX(${indicator.left}px)` }} />
        </div>
        <div className="session-result-table-wrap">
          <table className="session-result-table" aria-label={operationNames[category]}>
            <thead>
              <tr><th scope="col">Примеры</th><th scope="col">Ответы</th><th scope="col">Время на ответ</th></tr>
            </thead>
            <tbody>
              {categoryResults.map((result, index) => (
                <ResultRow key={`${category}-${index}`} result={result} getExpression={getExpression} formatNumber={formatNumber} />
              ))}
            </tbody>
          </table>
        </div>
        {categoryResults.some((result) => !result.correct) && (
          <p className="session-result-hint">Нажмите на ошибочный ответ или «?», чтобы увидеть верный.</p>
        )}
        <section className="session-result-summary" aria-labelledby="session-result-summary-title">
          <h2 id="session-result-summary-title">Сводка</h2>
          <div className="session-complete-results">
            <div>
              <span><Clock3 size={15} aria-hidden="true" /> Общее время</span>
              <strong data-testid="session-result-time">{formatClock(elapsedSeconds)}</strong>
            </div>
            <div className="session-stat-correct">
              <span><Check size={15} aria-hidden="true" /> Верно</span>
              <strong data-testid="session-result-correct">{correctCount}</strong>
            </div>
            <div className="session-stat-incorrect">
              <span><X size={15} aria-hidden="true" /> Неверно</span>
              <strong data-testid="session-result-incorrect">{results.length - correctCount}</strong>
            </div>
            <div>
              <span><ListChecks size={15} aria-hidden="true" /> Примеров</span>
              <strong>{results.length}</strong>
            </div>
          </div>
        </section>
        <div className="session-complete-actions">
          <button className="primary-button" type="button" onClick={onRestart} data-testid="button-session-restart">
            <RotateCcw size={16} aria-hidden="true" /> Повторить серию
          </button>
          <button className="secondary-button" type="button" onClick={onFinish} data-testid="button-session-finish">
            Завершить
          </button>
        </div>
      </div>
    </section>
  );
}
