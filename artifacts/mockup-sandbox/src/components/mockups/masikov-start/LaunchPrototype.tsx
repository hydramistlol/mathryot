import { useEffect, useState, type FormEvent } from "react";
import { Check, CircleHelp, Pause, Play, Settings, X } from "lucide-react";
import "./_group.css";
import "./LaunchPrototype.css";

type PreviewPanel = "settings" | "help" | null;
type AnswerFeedback = "correct" | "incorrect" | null;

const previewProblems = [
  { expression: "8 + 7", answer: 15, operation: "Сложение" },
  { expression: "14 − 6", answer: 8, operation: "Вычитание" },
  { expression: "9 × 4", answer: 36, operation: "Умножение" },
  { expression: "72 ÷ 8", answer: 9, operation: "Деление" },
];

export function LaunchPrototype() {
  const [elapsed, setElapsed] = useState(0);
  const [clockRunning, setClockRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [panel, setPanel] = useState<PreviewPanel>(null);
  const [problemIndex, setProblemIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback>(null);

  useEffect(() => {
    if (!clockRunning) return;
    const interval = window.setInterval(() => setElapsed((time) => time + 1), 1000);
    return () => window.clearInterval(interval);
  }, [clockRunning]);

  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const problem = previewProblems[problemIndex];

  function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || !clockRunning || answerFeedback) return;

    const isCorrect = Number(answer.trim().replace(",", ".")) === problem.answer;
    setAnswerFeedback(isCorrect ? "correct" : "incorrect");
    if (isCorrect) setCorrectCount((count) => count + 1);
    else setIncorrectCount((count) => count + 1);
    setAnswer("");

    window.setTimeout(() => {
      setProblemIndex((index) => (index + 1) % previewProblems.length);
      setAnswerFeedback(null);
    }, 550);
  }

  return (
    <main className="memory-page masikov-refined launch-prototype">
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
        <button className="icon-button launch-icon-button" type="button" aria-label="Настройки" onClick={() => setPanel("settings")}>
          <Settings size={19} strokeWidth={2.5} />
        </button>
        {started && (
          <div className="practice-session-clock" aria-label={`Время занятия ${clock}`}>
            <span>{clock}</span>
            <button
              className="practice-session-toggle"
              type="button"
              aria-label={clockRunning ? "Приостановить занятие" : "Продолжить занятие"}
              aria-pressed={clockRunning}
              onClick={() => setClockRunning((running) => !running)}
            >
              {clockRunning ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            </button>
          </div>
        )}
        <button className="hint-label launch-help-button" type="button" onClick={() => setPanel("help")}>
          <CircleHelp size={15} />
          Подсказка
        </button>
      </section>

      {!started ? (
        <section className="launch-content" aria-label="Подготовка к занятию">
          <div className="launch-intro">
            <span className="launch-eyebrow">АРИФМЕТИКА</span>
            <h1>Арифметика</h1>
          </div>

          <div className="launch-summary" role="status" aria-label="Сводка настроек">
            <span className="summary-mark"><Check size={14} /></span>
            <strong>4 режима включены</strong>
            <span className="summary-tag">пример настроек</span>
          </div>

          <div className="launch-action">
            <div className="session-launch-panel">
              <div className="session-launch-copy">
                <span className="session-launch-label">Общее время занятия</span>
                <span className="session-launch-hint">Начнёт отсчёт вместе с занятием</span>
              </div>
              <div className="session-launch-controls">
                <span className="session-launch-time" aria-label={`Общее время занятия ${clock}`}>{clock}</span>
              </div>
            </div>
            <button
              className="primary-button launch-primary"
              type="button"
              onClick={() => {
                setStarted(true);
                setClockRunning(true);
              }}
            >
              Начать занятие
            </button>
            <p className="launch-note">Лимит ответа настраивается отдельно для каждого режима.</p>
          </div>
        </section>
      ) : (
        <section className="practice-content" aria-label="Решение примера">
          <div className="practice-scoreline" aria-label={`Верно ${correctCount}, неверно ${incorrectCount}`}>
            <span className="practice-score-item">Верно <strong className="practice-score-correct">{correctCount}</strong></span>
            <span className="practice-score-item">Неверно <strong className="practice-score-incorrect">{incorrectCount}</strong></span>
          </div>

          <div className="practice-problem-area">
            <span className="practice-operation">{problem.operation}</span>
            <div className="practice-problem" aria-label={`Пример: ${problem.expression}`} key={problemIndex}>{problem.expression}</div>
          </div>

          <form className="practice-answer-form" onSubmit={submitAnswer}>
            <input
              className="practice-answer-input"
              type="text"
              inputMode="decimal"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="=?"
              aria-label="Ваш ответ"
              autoComplete="off"
              autoFocus
              disabled={!clockRunning || Boolean(answerFeedback)}
            />
          </form>
          <p className="practice-answer-hint">{clockRunning ? "Введите ответ и нажмите Enter" : "Занятие на паузе"}</p>

          <div className="practice-answer-timer" aria-label="Время на ответ: 20 секунд">
            <div className="practice-answer-timer-head">
              <span>Время на ответ</span>
              <strong>20 сек</strong>
            </div>
            <div className="practice-answer-track" aria-hidden="true">
              <span />
            </div>
          </div>

          {answerFeedback && (
            <p className={`practice-answer-feedback ${answerFeedback}`} role="status">
              {answerFeedback === "correct" ? "Верно" : "Пока неверно — следующий пример"}
            </p>
          )}
        </section>
      )}

      {panel && (
        <div className="launch-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPanel(null);
        }}>
          <section className="launch-dialog" role="dialog" aria-modal="true" aria-labelledby="launch-dialog-title">
            <button className="dialog-close" type="button" aria-label="Закрыть" onClick={() => setPanel(null)}><X size={18} /></button>
            <span className="preview-kicker">{panel === "settings" ? "НАСТРОЙКИ" : "КАК ЭТО РАБОТАЕТ"}</span>
            <h2 id="launch-dialog-title">{panel === "settings" ? "Параметры занятия" : "Два разных таймера"}</h2>
            {panel === "settings" ? (
              <>
                <p>Полный список режимов и диапазонов находится в настройках. На стартовом экране показано только их количество.</p>
                <div className="dialog-preview-note"><strong>Пример для макета</strong><span>4 режима включены. Эти значения не сохраняются.</span></div>
              </>
            ) : (
              <>
                <p>Счётчик показывает общее время занятия и запускается вместе с ним.</p>
                <div className="dialog-preview-note"><strong>Время на ответ</strong><span>Настраивается отдельно для каждого режима.</span></div>
                <p className="dialog-muted">Поставьте занятие на паузу или продолжите его кнопкой рядом со счётчиком.</p>
              </>
            )}
            <button className="dialog-done" type="button" onClick={() => setPanel(null)}>Понятно</button>
          </section>
        </div>
      )}
    </main>
  );
}
