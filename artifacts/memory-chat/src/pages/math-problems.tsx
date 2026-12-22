import { Sheet, usePhone } from "../components/phone";
import ThemeToggle from "../components/theme-toggle";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown } from "lucide-react";
import { Link } from "wouter";
import { difficultyLabels, mathProblems, type Difficulty } from "../lib/math-problems";
import "./math-problems.css";

const difficulties = Object.keys(difficultyLabels) as Difficulty[];

const progressKey = "masikov-math-problems-v1";

function restoreProblems() {
  const empty = { difficulty: "easy" as Difficulty, position: 0, solved: {} as Record<string, boolean>, answer: "" };
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) ?? "null");
    if (!data || !difficulties.includes(data.difficulty)) return empty;
    const difficulty: Difficulty = data.difficulty;
    const position = mathProblems[difficulty].findIndex(item => item.id === data.id);
    const solved = Object.fromEntries(difficulties.flatMap(level => mathProblems[level]
      .filter(item => data.solved?.[item.id] === true).map(item => [item.id, true])));
    return { difficulty, position: Math.max(0, position), solved,
      answer: position >= 0 && typeof data.answer === "string" ? data.answer : "" };
  } catch {
    return empty;
  }
}

export default function MathProblemsPage() {
  const [initial] = useState(restoreProblems);
  const [difficulty, setDifficulty] = useState(initial.difficulty);
  const [position, setPosition] = useState(initial.position);
  const [solved, setSolved] = useState<Record<string, boolean>>(initial.solved);
  const [answer, setAnswer] = useState<string>(initial.answer);
  useEffect(() => {
    try {
      localStorage.setItem(progressKey, JSON.stringify({ difficulty, id: mathProblems[difficulty][position].id, solved, answer }));
    } catch {
      // При недоступном хранилище можно продолжать в текущей вкладке.
    }
  }, [difficulty, position, solved, answer]);
  const [feedback, setFeedback] = useState("");
  const [solutionOpen, setSolutionOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const problems = mathProblems[difficulty];
  const problem = problems[position];
  const completedCount = problems.filter(({ id }) => solved[id]).length;
  const isSolved = Boolean(solved[problem.id]);

  const phone = usePhone();
  const [picker, setPicker] = useState(false);
  const numbers = (
    <div className="problems-picker">
      <div className="problems-picker-heading">
        <span>Выбор задачи</span>
        <span>Решено {completedCount} из {problems.length}</span>
      </div>
      <div className="problems-numbers" role="group" aria-label="Номер задачи">
        {problems.map(({ id }, index) => (
          <button key={id} type="button" onClick={() => selectProblem(index)}
            aria-current={position === index ? "step" : undefined}
            aria-label={`Задача ${index + 1}${solved[id] ? ", решена" : ""}`}>
            {solved[id] ? <Check size={17} aria-hidden="true" /> : index + 1}
          </button>
        ))}
      </div>
    </div>
  );
  function selectProblem(index: number, level = difficulty) {
    setPicker(false);
    if (level === difficulty && position === index) return;
    setDifficulty(level);
    setPosition(index);
    setAnswer("");
    setFeedback("");
    setSolutionOpen(false);
  }

  function moveToProblem(index: number) {
    selectProblem(index);
    headingRef.current?.focus();
  }

  function checkAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (problem.kind !== "number") return;
    const value = answer.trim().replace(/^−/u, "-");
    if (!/^[+-]?\d+$/u.test(value)) {
      setFeedback("Введите целое число.");
    } else if (Number(value) === problem.answer) {
      setSolved((previous) => ({ ...previous, [problem.id]: true }));
      setFeedback("Верно!");
    } else {
      setFeedback("Пока неверно. Попробуйте ещё раз.");
    }
  }

  return (
    <main className="memory-page masikov-refined problems-page">
      <div className="problems-shell">
        <div className="problems-toolbar">
          <Link className="problems-back" href="/math"><ArrowLeft size={17} aria-hidden="true" /> Математика</Link>
          <ThemeToggle />
        </div>
        <h1>Задачи</h1>
        <section className="problems-controls" aria-label="Выбор задачи">
          <div className="problems-levels" role="group" aria-label="Уровень сложности">
            {difficulties.map((level) => (
              <button key={level} type="button" aria-pressed={level === difficulty}
                onClick={() => level !== difficulty && selectProblem(0, level)}>
                {difficultyLabels[level]}
              </button>
            ))}
          </div>
          {phone ? <div className="phone-pager">
            <button type="button" aria-label="Предыдущая задача" disabled={!position} onClick={() => moveToProblem(position - 1)}><ArrowLeft size={18}/></button>
            <button type="button" aria-haspopup="dialog" onClick={() => setPicker(true)}>Задача {position + 1} из {problems.length} <ChevronDown size={16}/></button>
            <button type="button" aria-label="Следующая задача" disabled={position === problems.length - 1} onClick={() => moveToProblem(position + 1)}><ArrowRight size={18}/></button>
            {picker && <Sheet title="Задачи" close={() => setPicker(false)}>{numbers}</Sheet>}
          </div> : numbers}
        </section>

        <article className="problems-card" aria-labelledby="problem-title">
          <p className="problems-meta">Задача {position + 1} из {problems.length} <span aria-hidden="true">·</span> {problem.kind === "number" ? "Числовой ответ" : "Доказательство"}</p>
          <h2 id="problem-title" ref={headingRef} tabIndex={-1}>{problem.title}</h2>
          <p className="problems-prompt">{problem.prompt}</p>
          {problem.source && (
            <p className="problems-source">
              <a href={problem.source.url}>{problem.source.title}</a>
              {problem.source.licenseUrl && <> · <a href={problem.source.licenseUrl}>CC BY-SA 4.0</a></>}
            </p>
          )}

          {problem.kind === "number" ? (
            <form className="problems-form" onSubmit={checkAnswer}>
              <label htmlFor="problem-answer">Ваш ответ</label>
              <div className="problems-answer-row">
                <input id="problem-answer" type="text" inputMode="numeric" autoComplete="off"
                  value={answer} maxLength={24} aria-describedby={feedback ? "problem-feedback" : undefined}
                  onChange={(event) => { setAnswer(event.target.value); setFeedback(""); }} />
                <button type="submit" className="problems-primary">Проверить</button>
              </div>
              <div id="problem-feedback" role="status" className="problems-feedback" data-correct={feedback === "Верно!"}>{feedback}</div>
            </form>
          ) : <p className="problems-proof-hint">Обоснуйте ответ, затем сравните своё доказательство с разбором.</p>}

          <button type="button" className="problems-solution-toggle" aria-expanded={solutionOpen}
            aria-controls="problem-solution" onClick={() => setSolutionOpen(!solutionOpen)}>
            {solutionOpen ? "Скрыть решение" : "Показать решение"} <ChevronDown size={17} aria-hidden="true" />
          </button>
          <div id="problem-solution" className="problems-solution" hidden={!solutionOpen}>
            <ol>{problem.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            {problem.kind === "proof" && (
              <button type="button" className="problems-primary" aria-pressed={isSolved}
                onClick={() => setSolved((previous) => ({ ...previous, [problem.id]: !previous[problem.id] }))}>
                {isSolved ? "Отмечена как решённая" : "Отметить как решённую"}
              </button>
            )}
          </div>

          <nav className="problems-navigation" aria-label="Переход между задачами">
            <button type="button" disabled={position === 0} onClick={() => moveToProblem(position - 1)}>
              <ArrowLeft size={16} aria-hidden="true" /> Предыдущая
            </button>
            <button type="button" disabled={position === problems.length - 1} onClick={() => moveToProblem(position + 1)}>
              Следующая <ArrowRight size={16} aria-hidden="true" />
            </button>
          </nav>
        </article>
      </div>
    </main>
  );
}
