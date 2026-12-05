import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, CircleHelp, Clock3, Pause, Play, Settings, X } from "lucide-react";
import "./_group.css";
import "./FocusPrototype.css";

type PreviewPanel = "settings" | "help" | null;
type AnswerFeedback = "correct" | "incorrect" | null;

const answerTime = 20;
const previewProblems = [
  { expression: "8 + 7", answer: 15, operation: "Сложение" },
  { expression: "14 − 6", answer: 8, operation: "Вычитание" },
  { expression: "9 × 4", answer: 36, operation: "Умножение" },
  { expression: "72 ÷ 8", answer: 9, operation: "Деление" },
];

export function FocusPrototype() {
  const [elapsed, setElapsed] = useState(0);
  const [remaining, setRemaining] = useState(answerTime);
  const [clockRunning, setClockRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [panel, setPanel] = useState<PreviewPanel>(null);
  const [problemIndex, setProblemIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback>(null);
  const answerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!started || !clockRunning) return;
    const interval = window.setInterval(() => setElapsed((time) => time + 1), 1000);
    return () => window.clearInterval(interval);
  }, [clockRunning, started]);

  useEffect(() => {
    if (!started || !clockRunning || answerFeedback) return;
    const timeout = window.setTimeout(() => {
      if (remaining <= 1) {
        setRemaining(0);
        setIncorrectCount((count) => count + 1);
        setAnswerFeedback("incorrect");
        setAnswer("");
      } else {
        setRemaining((time) => time - 1);
      }
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [answerFeedback, clockRunning, remaining, started]);

  useEffect(() => {
    if (!answerFeedback) return;
    const transition = window.setTimeout(() => {
      setProblemIndex((index) => (index + 1) % previewProblems.length);
      setRemaining(answerTime);
      setAnswerFeedback(null);
    }, 560);
    return () => window.clearTimeout(transition);
  }, [answerFeedback]);

  useEffect(() => {
    if (started && clockRunning && !answerFeedback) answerInputRef.current?.focus();
  }, [answerFeedback, clockRunning, problemIndex, started]);

  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const problem = previewProblems[problemIndex];
  const timerProgress = Math.max(0, Math.min(1, remaining / answerTime));

  function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || !clockRunning || answerFeedback) return;

    const isCorrect = Number(answer.trim().replace(",", ".")) === problem.answer;
    setAnswerFeedback(isCorrect ? "correct" : "incorrect");
    if (isCorrect) setCorrectCount((count) => count + 1);
    else setIncorrectCount((count) => count + 1);
    setAnswer("");
  }

  function startPractice() {
    setStarted(true);
    setClockRunning(true);
  }

  return (
    <main className="memory-page masikov-refined focus-prototype">
      <header className="topbar">
        <a className="brand" href="/" aria-label="На главную">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active">Математика</span>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="control-strip" aria-label="Управление тренировкой">
        <button className="icon-button" type="button" aria-label="Настройки" onClick={() => setPanel("settings")}>
          <Settings size={19} strokeWidth={2.4} />
        </button>
        {started && (
          <div className="focus-session-clock" aria-label={`Время занятия ${clock}`}>
            <Clock3 size={15} aria-hidden="true" />
            <span>{clock}</span>
            <button
              className="focus-session-toggle"
              type="button"
              aria-label={clockRunning ? "Приостановить занятие" : "Продолжить занятие"}
              aria-pressed={clockRunning}
              onClick={() => setClockRunning((running) => !running)}
            >
              {clockRunning ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
            </button>
          </div>
        )}
        <button className="hint-label focus-help-button" type="button" onClick={() => setPanel("help")}>
          <CircleHelp size={15} aria-hidden="true" />
          Подсказка
        </button>
      </section>

      <section className="focus-content" aria-label={started ? "Решение примеров" : "Подготовка к занятию"}>
        <div className="focus-heading">
          <div>
            <span className="focus-kicker">МАСИКОВ / АРИФМЕТИКА</span>
            <h1>{started ? "Тренировка" : "Арифметика"}</h1>
          </div>
          {started ? (
            <span className="focus-heading-note">Пример {problemIndex + 1} / {previewProblems.length}</span>
          ) : (
            <span className="focus-mode-count"><Check size={14} aria-hidden="true" /> 4 режима включены</span>
          )}
        </div>

        <div className={`focus-board ${started ? "is-active" : "is-ready"}`}>
          <section className="focus-board-main" aria-label={started ? "Текущий пример" : "Предпросмотр примера"}>
            {started ? (
              <>
                <div className="board-topline">
                  <span className="board-operation">{problem.operation}</span>
                  <span className={`board-live-state ${clockRunning ? "running" : "paused"}`}>
                    <span aria-hidden="true" />
                    {clockRunning ? "Идёт занятие" : "Пауза"}
                  </span>
                </div>
                <div className="answer-timer">
                  <div className="answer-timer-labels">
                    <span>Время на пример</span>
                    <strong>{remaining} <small>сек</small></strong>
                  </div>
                  <div
                    className="answer-timer-track"
                    role="progressbar"
                    aria-label="Оставшееся время на ответ"
                    aria-valuemin={0}
                    aria-valuemax={answerTime}
                    aria-valuenow={remaining}
                  >
                    <span style={{ transform: `scaleX(${timerProgress})` }} />
                  </div>
                </div>
                <form className="equation-form" onSubmit={submitAnswer}>
                  <div className="equation-line">
                    <span className="equation-expression">{problem.expression}</span>
                    <span className="equation-equals">=</span>
                    <input
                      ref={answerInputRef}
                      className={`equation-input ${answerFeedback ? `feedback-${answerFeedback}` : ""}`}
                      type="text"
                      inputMode="decimal"
                      value={answer}
                      onChange={(event) => setAnswer(event.target.value)}
                      placeholder="?"
                      aria-label="Ваш ответ"
                      autoComplete="off"
                      disabled={!clockRunning || Boolean(answerFeedback)}
                    />
                  </div>
                  <p className="equation-hint">
                    {answerFeedback
                      ? answerFeedback === "correct" ? "Верно" : "Не совпало — следующий пример"
                      : clockRunning ? "Введите ответ и нажмите Enter" : "Занятие на паузе"}
                  </p>
                </form>
              </>
            ) : (
              <>
                <div className="board-topline">
                  <span className="board-operation">Пример для разминки</span>
                  <span className="board-preview-tag">Предпросмотр</span>
                </div>
                <div className="preview-equation" aria-label="Пример: восемь плюс семь">
                  <span>8 <i>+</i> 7</span>
                  <span className="equation-equals">=</span>
                  <span className="preview-answer-slot">?</span>
                </div>
                <div className="preview-caption">
                  <span className="preview-caption-mark" aria-hidden="true" />
                  Первый пример появится после старта
                </div>
              </>
            )}
          </section>

          <aside className={`focus-board-aside ${started ? "aside-live" : "aside-ready"}`}>
            {started ? (
              <>
                <div className="aside-label">РЕЗУЛЬТАТ</div>
                <div className="score-stat correct">
                  <span>Верно</span>
                  <strong key={`correct-${correctCount}`}>{correctCount}</strong>
                </div>
                <div className="score-stat incorrect">
                  <span>Неверно</span>
                  <strong key={`incorrect-${incorrectCount}`}>{incorrectCount}</strong>
                </div>
              </>
            ) : (
              <>
                <div className="aside-label">ЗАНЯТИЕ</div>
                <div className="ready-time">
                  <span>Общее время</span>
                  <strong><Clock3 size={16} aria-hidden="true" /> 0:00</strong>
                </div>
                <div className="ready-time answer-time">
                  <span>На один пример</span>
                  <strong>20 сек</strong>
                </div>
                <div className="ready-operations" aria-label="Четыре режима тренировки">
                  <span>+</span><span>−</span><span>×</span><span>÷</span>
                  <small>4 режима</small>
                </div>
                <button className="focus-start-button" type="button" onClick={startPractice}>
                  <span>Начать занятие</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
                <span className="ready-footnote">Настройки доступны по шестерёнке</span>
              </>
            )}
          </aside>
        </div>
      </section>

      {panel && (
        <div className="focus-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPanel(null);
        }}>
          <section className="focus-dialog" role="dialog" aria-modal="true" aria-labelledby="focus-dialog-title">
            <button className="focus-dialog-close" type="button" aria-label="Закрыть" onClick={() => setPanel(null)}>
              <X size={18} />
            </button>
            <span className="focus-kicker">{panel === "settings" ? "НАСТРОЙКИ" : "ПОДСКАЗКА"}</span>
            <h2 id="focus-dialog-title">{panel === "settings" ? "Параметры занятия" : "Два разных таймера"}</h2>
            {panel === "settings" ? (
              <p>В полной тренировке режимы и диапазоны меняются в настройках до старта. Здесь показан визуальный макет.</p>
            ) : (
              <>
                <p>Общее время считает длительность всего занятия. Таймер на панели ограничивает время для одного примера.</p>
                <div className="focus-dialog-note"><Clock3 size={16} /><span>Если время на ответ истечёт, появится следующий пример.</span></div>
              </>
            )}
            <button className="focus-dialog-done" type="button" onClick={() => setPanel(null)}>Понятно</button>
          </section>
        </div>
      )}
    </main>
  );
}
