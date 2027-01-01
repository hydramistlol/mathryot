import { completeAnswerPattern } from "../arithmetic/settings";
import { account } from "../lib/account";
import { performanceMetrics, percent, seconds } from "../lib/metrics";
import { usePhone } from "../components/phone";
import "../session-results.css";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Lightbulb, Settings, ChevronLeft, ChevronRight, ChevronDown, RotateCcw } from "lucide-react";

import type { Operation, Problem } from "../lib/arithmetic-generator";

export type ExerciseResult = {
  problem: Problem;
  answer: string | null;
  correct: boolean;
  assisted?: boolean;
  milliseconds: number;
  unanswered?: "skip" | "timeout";
  adaptive?: { key: string; before: number; after: number; from: string; to: string; status: string };
};

type SessionResultsProps = {
  elapsedSeconds: number;
  unlimited: boolean;
  planChanged: boolean;
  results: ExerciseResult[];
  operationNames: Record<Operation, string>;
  getExpression: (problem: Problem) => string;
  formatNumber: (value: number) => string;
  formatClock: (seconds: number) => string;
  onRestart: () => void;
  onFinish: () => void;
};

function formatAnswerDuration(milliseconds: number) {
  if (milliseconds < 60000) return seconds(milliseconds);
  const whole = Math.floor(milliseconds / 1000);
  return `${Math.floor(whole / 60)} мин ${whole % 60} сек`;
}

const sizes = [10, 20, 50];
const sizeKey = "masikov-result-page-size";
const filters = { all: "Все", assisted: "С подсказкой", wrong: "Неверные", skip: "Пропуски", timeout: "Время вышло", unknown: "Без ответа" };
type Filter = keyof typeof filters;
function outcome(result: ExerciseResult) {
  if (result.correct) return result.assisted ? "assisted" : "correct";
  if (result.answer !== null) return "wrong";
  return result.unanswered === "skip" || result.unanswered === "timeout" ? result.unanswered : "unknown";
}

const labels = { correct: "Верно", assisted: "С подсказкой", wrong: "Неверно", skip: "Пропуск", timeout: "Время вышло", unknown: "Без ответа" };

function readSize() {
  try {
    const size = Number(localStorage.getItem(sizeKey));
    if (sizes.includes(size)) return size;
  } catch { /* Use the default when storage is disabled. */ }
  return 10;
}

function pageLinks(page: number, last: number) {
  const links: number[] = [];
  for (let i = 1; i <= last; i++) {
    if (last <= 7 || i === 1 || i === last || Math.abs(i - page) <= 1 ||
        (page <= 2 && i <= 3) || (page >= last - 1 && i >= last - 2)) {
      if (i - (links.at(-1) ?? 0) > 1) links.push(0);
      links.push(i);
    }
  }
  return links;
}

function ResultRow({ result, getExpression, formatNumber, }: {
  result: ExerciseResult;
  getExpression: SessionResultsProps["getExpression"];
  formatNumber: SessionResultsProps["formatNumber"];
}) {
  const [revealed, setRevealed] = useState(false);
  const revealId = useId();
  const { problem, correct } = result;
  const submittedAnswer = result.answer?.replace(".", ",") ?? "?";
  const expectedAnswer = formatNumber(problem.answer);
  const expression = problem.missingAddendIndex === undefined
    ? `${getExpression(problem)} = ?`
    : getExpression(problem);
  const answer = correct ? submittedAnswer : (
    <button type="button" className="session-result-answer" aria-expanded={revealed}
      aria-controls={revealId}
      aria-label={revealed ? "Скрыть правильный ответ" : "Показать правильный ответ"}
      onClick={() => setRevealed((value) => !value)}>
      <span className="session-result-answer-chip">{submittedAnswer}<ChevronDown size={12} aria-hidden="true" /></span>
    </button>
  );
  const [before, after] = expression.split("?");
  return (
    <tr role="row">
      <td role="cell" headers="session-result-example-column" className="session-result-expression">
        <span>{before}{answer}{after}</span>
        {!correct && (
          <span id={revealId} className="session-result-revealed" hidden={!revealed}>
            Правильный ответ <strong>{expectedAnswer}</strong>
          </span>
        )}
      </td>
      <td role="cell" headers="session-result-status-column" className={correct && result.assisted ? "session-result-assisted" : correct ? "session-result-correct" : "session-result-incorrect"}>
        <span className="session-result-status">
          {correct && result.assisted && <Lightbulb size={14} aria-hidden="true" />}
          {labels[outcome(result)]}
        </span>
      </td>
      <td role="cell" headers="session-result-duration-column" className="session-result-duration">
        <span className="session-result-mobile-label" aria-hidden="true">Время ответа: </span>
        {formatAnswerDuration(result.milliseconds)}
      </td>
    </tr>
  );
}

// Self-checks deliberately do not call the training or statistics handlers.
function MistakeReview({ results, getExpression, formatNumber }: Pick<SessionResultsProps,"results"|"getExpression"|"formatNumber">) {
  const [index, setIndex] = useState(-1);
  const [answer, setAnswer] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const mistakes = results.filter(row => outcome(row) === "wrong");
  function move(next: number) {
    setIndex(next);
    setAnswer("");
    setMessage("");
    setDone(false);
  }
  useLayoutEffect(() => {
    if (index >= 0) (field.current ?? start.current)?.focus();
  }, [index]);
  if (!mistakes.length) return null;
  const item = mistakes[index];
  if (!item) return (
    <div className="mistake-review">
      {index >= 0 && <span role="status">Все ошибки разобраны.</span>}
      <button ref={start} type="button" onClick={() => move(0)}>
        {index < 0 ? "Работа над ошибками" : "Повторить разбор"} ({mistakes.length})
      </button>
    </div>
  );
  const { problem } = item;
  return (
    <form className="mistake-review" onSubmit={event => {
      event.preventDefault();
      if (done) return move(index + 1);
      const value = answer.trim();
      if (!completeAnswerPattern.test(value)) return setMessage("Введите число.");
      if (Number(value.replace(",", ".")) !== problem.answer) {
        field.current?.select();
        return setMessage("Попробуйте ещё раз.");
      }
      setMessage("Верно!");
      setDone(true);
    }}>
      <span>Разбор ошибок · {index + 1} из {mistakes.length}</span>
      <button type="button" onClick={() => move(-1)}>Закрыть</button>
      <strong>{getExpression(problem)}{problem.missingAddendIndex === undefined && " = ?"}</strong>
      <input ref={field} aria-label="Ответ при разборе" inputMode="decimal" autoComplete="off"
        value={answer} readOnly={done} maxLength={16}
        onChange={event => { setAnswer(event.target.value); setMessage(""); }} />
      <button type="submit">{!done ? "Проверить" : index + 1 === mistakes.length ? "Завершить" : "Далее"}</button>
      <span role="status">{message}</span>
      {!done && <button type="button" onClick={() => {
        setDone(true);
        setAnswer(formatNumber(problem.answer));
        setMessage("Ответ показан.");
      }}>Показать ответ</button>}
      <small>Повторные ответы не меняют статистику и сложность.</small>
    </form>
  );
}

export function SessionResults({
  elapsedSeconds, unlimited, planChanged, results, operationNames, getExpression, formatNumber, formatClock, onRestart, onFinish,
}: SessionResultsProps) {

  const phone = usePhone();
  const [expanded, setExpanded] = useState(false);

  const categories = [...new Set(results.map(({ problem }) => problem.operation))];
  const [category, setCategory] = useState(categories[0]);
  const [hasChangedCategory, setHasChangedCategory] = useState(false);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const previousIndicator = useRef<DOMRect | null>(null);

  useLayoutEffect(() => {
    const from = previousIndicator.current;
    previousIndicator.current = null;
    const indicator = indicatorRef.current;
    if (!from || !indicator || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const to = indicator.getBoundingClientRect();
    const keyframes = Math.abs(from.top - to.top) < 1
      ? [{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }];
    const animation = indicator.animate(keyframes, { duration: 160, easing: "ease-out" });
    return () => animation.cancel();
  }, [category]);

  function selectCategory(operation: Operation) {
    if (operation === category) return;
    previousIndicator.current = indicatorRef.current?.getBoundingClientRect() ?? null;
    setHasChangedCategory(true);
    setCategory(operation);
  }
  const categoryResults = results.filter(({ problem }) => problem.operation === category);
  const [filter, setFilter] = useState<Filter>("all");
  const [pageSize, setPageSize] = useState(readSize);
  const [pages, setPages] = useState<Record<string, number>>({});
  const table = useRef<HTMLDivElement>(null);
  const pageKey = `${category}-${filter}`;
  const filtered = filter === "all" ? categoryResults : categoryResults.filter(row => outcome(row) === filter);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages[pageKey] ?? 1, pageCount);
  const offset = (page - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);
  function goToPage(next: number) {
    if (page === next) return;
    setPages(previous => ({ ...previous, [pageKey]: next }));
    if (table.current && table.current.getBoundingClientRect().top < 0) {
      table.current.scrollIntoView({ block: "start", behavior:
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  function changeSize(size: number) {
    setPageSize(size);
    setPages({});
    try { localStorage.setItem(sizeKey, String(size)); } catch { /* Keep the in-memory preference. */ }
  }
  const counts = { correct: 0, assisted: 0, wrong: 0, skip: 0, timeout: 0, unknown: 0 };
  let soloAttempts = 0;
  let answerMs = 0;
  let solved = 0;
  for (const result of results) {
    counts[outcome(result)]++;
    if (result.answer === null) continue;
    solved++;
    if (!result.assisted) soloAttempts++;
    answerMs += Math.round(result.milliseconds);
  }
  const correctCount = counts.correct;
  const { accuracy, independence, average } = performanceMetrics(
    correctCount, soloAttempts, results.length, solved, answerMs,
  );
  const progress = new Map<string, NonNullable<ExerciseResult["adaptive"]> & { operation: Operation }>();
  for (const { adaptive, problem } of results) {
    if (!adaptive) continue;
    const first = progress.get(adaptive.key) ?? adaptive;
    progress.set(adaptive.key, { ...adaptive, operation: problem.operation, before: first.before, from: first.from });
  }

  const timeStatistic = (
    <div>
      <span>Общее время</span>
      <strong data-testid="session-result-time">{formatClock(elapsedSeconds)}</strong>
    </div>
  );
  const summary = (
    <section className="session-result-summary" aria-label={unlimited ? "Сводка тренировки" : "Сводка серии"}>

      <div className="session-complete-results">
        <div><span>Точность</span><strong data-testid="result-accuracy">{percent(accuracy)}</strong></div>
        <div><span>Самостоятельность</span><strong data-testid="result-independence">{percent(independence)}</strong></div>
        <div><span>Решено</span><strong>{solved} из {results.length}</strong></div>
        <div><span>Среднее время ответа</span><strong data-testid="result-average">{seconds(average)}</strong></div>
        <div className="session-stat-correct">
          <span>Верно без подсказки</span>
          <strong data-testid="session-result-correct">{correctCount}</strong>
        </div>
        {counts.assisted > 0 && <div>
          <span>Верно с подсказкой</span>
          <strong>{counts.assisted}</strong>
        </div>}
        <div className="session-stat-incorrect">
          <span>Неверно</span>
          <strong data-testid="session-result-incorrect">{counts.wrong}</strong>
        </div>
        {(["skip", "timeout", "unknown"] as const).map(kind => counts[kind] > 0 && (
          <div key={kind}><span>{filters[kind]}</span><strong>{counts[kind]}</strong></div>
        ))}
        {timeStatistic}
      </div>
    </section>
  );
  const hint = visible.some((result) => !result.correct) && (
    <p className="session-result-hint">Нажмите на ответ или знак вопроса, чтобы увидеть правильный ответ.</p>
  );

  return (
    <section className="session-complete-page" data-testid="panel-session-complete" aria-labelledby="session-complete-title">
      <div className="session-complete-card">
        <header className="session-result-header">
          <h1 id="session-complete-title">{unlimited ? "Тренировка завершена" : "Серия завершена"}</h1>
        </header>
        {summary}
        <p className="result-explanation">
          Точность учитывает только ответы без подсказок. Самостоятельность показывает, какую долю всех заданий вы решили верно без помощи.
        </p>
        {!account && <p className="guest-result-note">
          <button type="button" onClick={() => window.dispatchEvent(new Event("open-account"))}>Войдите в аккаунт</button>
          {" "}для сохранения следующих тренировок. Эти итоги доступны до выхода из разбора.
        </p>}
        {progress.size > 0 && <section className="training-summary">
          {phone ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            Прогресс сложности {expanded ? "−" : "+"}
          </button> : <h2 className="session-result-review-title">Прогресс сложности</h2>}
          {(!phone || expanded) && [...progress.values()].map(({key, operation, before, after, from, to, status}) =>
            <div key={key}><strong>{operationNames[operation]}</strong>
              <span>{before !== after && from + " → "}{to}</span>
              <span>{after > before ? "↑ Повышение · " : after < before ? "↓ Снижение · " : ""}{status}</span>
            </div>)}
        </section>}
        <MistakeReview results={results} getExpression={getExpression} formatNumber={formatNumber} />
        {!results.length ? <p>Нет завершённых примеров.</p> : <>
        <h2 className="session-result-review-title">Разбор примеров</h2>
        {categories.length === 1 ? (
          <p className="session-result-category-label">{operationNames[category]}</p>
        ) : (
          <div className="session-result-categories" role="group" aria-label="Категории результатов">
            {categories.map((operation) => (
              <button type="button" key={operation} aria-pressed={category === operation} onClick={() => selectCategory(operation)}>
                {operationNames[operation]}
                {category === operation && <span ref={indicatorRef} className="session-result-category-indicator" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
        <div className="result-controls">
          <div className="result-filters" role="group" aria-label="Фильтр результатов">
            {(Object.keys(filters) as Filter[]).map(id => {
              const count = id === "all" ? categoryResults.length : categoryResults.filter(row => outcome(row) === id).length;
              if (!count && id !== filter && (phone || id === "unknown" || (id === "assisted" && !counts.assisted))) return null;
              return <button key={id} type="button" aria-pressed={filter === id} disabled={!count && id !== filter}
                onClick={() => setFilter(id)}>{filters[id]} ({count})</button>;
            })}
          </div>
          {categoryResults.length > 10 && <div className="result-filters" role="group" aria-label="Примеров на странице">
            На странице
            {sizes.map(size => <button key={size} type="button" aria-pressed={pageSize === size}
              onClick={() => changeSize(size)}>{size}</button>)}
          </div>}
        </div>
        {hint}
        {!visible.length ? <p role="status">В этой категории нет заданий с выбранным результатом.</p> : <>
        <div ref={table} className="session-result-table-wrap">
          <table className="session-result-table" role="table" aria-label={operationNames[category]}>
            <colgroup><col /><col /><col /></colgroup>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader" id="session-result-example-column">Пример</th>
                <th scope="col" role="columnheader" id="session-result-status-column">Результат</th>
                <th scope="col" role="columnheader" id="session-result-duration-column">Время ответа</th>
              </tr>
            </thead>
            <tbody key={`${pageKey}-${page}-${pageSize}`} role="rowgroup" className={hasChangedCategory ? "session-result-rows-enter" : undefined}>
              {visible.map((result, index) => (
                <ResultRow key={`${category}-${index}`} result={result} getExpression={getExpression} formatNumber={formatNumber} />
              ))}
            </tbody>
          </table>
        </div>
        {pageCount > 1 && <nav className="result-pagination" aria-label="Страницы результатов">
          <span aria-live="polite">{offset + 1}–{offset + visible.length} из {filtered.length}</span>
          <div>
            <button type="button" disabled={page === 1} aria-label="Предыдущая страница" onClick={() => goToPage(page - 1)}>
              <ChevronLeft size={16} aria-hidden="true"/>
            </button>
            {pageLinks(page, pageCount).map((number, i) => number ?
              <button type="button" key={number} aria-label={`Страница ${number}`}
                aria-current={page === number ? "page" : undefined} onClick={() => goToPage(number)}>{number}</button>
              : <span aria-hidden="true" key={`gap-${i}`}>…</span>)}
            <button type="button" disabled={page === pageCount} aria-label="Следующая страница" onClick={() => goToPage(page + 1)}>
              <ChevronRight size={16} aria-hidden="true"/>
            </button>
          </div>
        </nav>}
        </>}
        </>}

        <div className="session-complete-actions" data-unlimited={unlimited}>
          <button className="secondary-button arithmetic-primary-action" type="button" onClick={onRestart} data-testid="button-session-restart">
            <RotateCcw size={16} aria-hidden="true" /> {unlimited ? "Новая тренировка" : planChanged ? "Начать новую серию" : "Повторить серию"}
          </button>
          <button className="secondary-button" type="button" onClick={onFinish} data-testid="button-session-finish">
            <Settings size={16} aria-hidden="true" /> Настройки
          </button>
        </div>
      </div>
    </section>
  );
}
