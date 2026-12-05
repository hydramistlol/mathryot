import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Clock3, Pause, Play, Settings2, CircleHelp, Check, X } from 'lucide-react';
import './_group.css';
import './QuietPractice.css';

type Feedback = 'correct' | 'incorrect' | 'timeout';

const examples = [
  { expression: '24 + 38', answer: '62' },
  { expression: '51 − 27', answer: '24' },
  { expression: '16 + 49', answer: '65' },
];

const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function QuietPractice() {
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(144);
  const [remaining, setRemaining] = useState(24);
  const [answerDuration, setAnswerDuration] = useState(30);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [correct, setCorrect] = useState(12);
  const [incorrect, setIncorrect] = useState(2);
  const [taskNumber, setTaskNumber] = useState(15);
  const [exampleIndex, setExampleIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const example = examples[exampleIndex];
  const progress = Math.max(0, remaining / answerDuration);

  useEffect(() => {
    if (paused || feedback) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, feedback]);

  useEffect(() => {
    if (remaining === 0 && !paused && !feedback) {
      setFeedback('timeout');
      setIncorrect((value) => value + 1);
    }
  }, [remaining, paused, feedback]);

  const submitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (paused || feedback || !answer.trim()) return;
    const result = answer.trim() === example.answer ? 'correct' : 'incorrect';
    setFeedback(result);
    if (result === 'correct') setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);
  };

  const nextExample = () => {
    setExampleIndex((value) => (value + 1) % examples.length);
    setTaskNumber((value) => value + 1);
    setAnswer('');
    setFeedback(null);
    setRemaining(answerDuration);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const setDuration = (seconds: number) => {
    setAnswerDuration(seconds);
    setRemaining(seconds);
    setSettingsOpen(false);
  };

  return (
    <main className="memory-page masikov-refined quiet-practice">
      <header className="topbar quiet-topbar">
        <a className="brand" href="/" aria-label="На главную">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <a className="nav-item active" href="/math">Математика</a>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="quiet-shell" aria-label="Тренировка по арифметике">
        <div className="quiet-heading">
          <div>
            <p className="quiet-eyebrow"><span /> АРИФМЕТИКА <i>/</i> СЛОЖЕНИЕ</p>
            <h1>Тренировка</h1>
          </div>
          <div className="quiet-task" aria-label={`Задание ${taskNumber}`}>
            <span>Задание</span>
            <strong>{String(taskNumber).padStart(2, '0')}</strong>
          </div>
        </div>

        <div className="quiet-main">
          <div className="quiet-context">
            <span className={`quiet-live ${paused ? 'is-paused' : ''}`}>
              <i aria-hidden="true" /> {paused ? 'Пауза' : 'Идёт занятие'}
            </span>
            <div className="quiet-tools">
              <div className="quiet-tool-wrap">
                <button
                  className={`quiet-tool ${settingsOpen ? 'is-open' : ''}`}
                  type="button"
                  aria-label="Настройки времени на пример"
                  aria-expanded={settingsOpen}
                  onClick={() => { setSettingsOpen((value) => !value); setHelpOpen(false); }}
                >
                  <Settings2 size={17} /> <span>Настройки</span>
                </button>
                {settingsOpen && (
                  <div className="quiet-popover" role="group" aria-label="Время на пример">
                    <strong>Время на пример</strong>
                    <div className="quiet-duration-options">
                      {[30, 45, 60].map((duration) => (
                        <button
                          type="button"
                          key={duration}
                          aria-pressed={answerDuration === duration}
                          onClick={() => setDuration(duration)}
                        >
                          {duration} сек
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="quiet-tool-wrap">
                <button
                  className={`quiet-tool ${helpOpen ? 'is-open' : ''}`}
                  type="button"
                  aria-label="Подсказка по управлению"
                  aria-expanded={helpOpen}
                  onClick={() => { setHelpOpen((value) => !value); setSettingsOpen(false); }}
                >
                  <CircleHelp size={17} /> <span>Подсказка</span>
                </button>
                {helpOpen && (
                  <div className="quiet-popover quiet-help-popover" role="status">
                    Введите число и нажмите <kbd>Enter</kbd>. Можно ответить в любое время до конца отсчёта.
                  </div>
                )}
              </div>
            </div>
          </div>

          <section className={`quiet-exercise ${paused ? 'is-paused' : ''}`} aria-label="Текущий пример">
            <div className="quiet-countdown" aria-label="Оставшееся время на ответ">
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
                <span style={{ transform: `scaleX(${progress})` }} />
              </div>
            </div>

            <form className="quiet-answer-form" onSubmit={submitAnswer}>
              <div className="quiet-equation">
                <span className="quiet-expression" data-testid="text-problem">{example.expression}</span>
                <span className="quiet-equals" aria-hidden="true">=</span>
                <input
                  ref={inputRef}
                  className={`quiet-answer ${feedback ? `feedback-${feedback}` : ''}`}
                  type="text"
                  inputMode="numeric"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value.replace(/[^\d−-]/g, ''))}
                  placeholder="?"
                  aria-label={`Ответ для примера ${example.expression}`}
                  autoComplete="off"
                  disabled={paused || Boolean(feedback)}
                  data-testid="input-answer"
                />
              </div>
              <div className="quiet-answer-footer">
                <p className={`quiet-feedback ${feedback ? `is-${feedback}` : ''}`} role="status" aria-live="polite">
                  {feedback === 'correct' && <><Check size={15} /> Верно</>}
                  {feedback === 'incorrect' && <><X size={15} /> Не совсем — попробуйте следующий пример</>}
                  {feedback === 'timeout' && <><X size={15} /> Время вышло</>}
                  {!feedback && (paused ? 'Занятие на паузе' : 'Нажмите Enter для ответа')}
                </p>
                {feedback && (
                  <button className="quiet-next" type="button" onClick={nextExample}>
                    Следующий пример <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            </form>
            {paused && <div className="quiet-pause-veil" aria-hidden="true">На паузе</div>}
          </section>

          <section className="quiet-dock" aria-label="Ход занятия">
            <div className="quiet-dock-session">
              <span className="quiet-dock-label">В занятии</span>
              <div className="quiet-elapsed">
                <Clock3 size={16} aria-hidden="true" />
                <strong data-testid="text-session-time">{formatClock(elapsed)}</strong>
                <button
                  className="quiet-pause-button"
                  type="button"
                  onClick={() => setPaused((value) => !value)}
                  aria-label={paused ? 'Продолжить занятие' : 'Приостановить занятие'}
                  aria-pressed={!paused}
                  data-testid="button-session-toggle"
                >
                  {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
                </button>
              </div>
            </div>
            <div className="quiet-dock-rule" aria-hidden="true" />
            <div className="quiet-score" aria-label="Результаты">
              <div className="quiet-score-item">
                <span className="quiet-score-dot is-correct" />
                <span>Верно</span>
                <strong data-testid="text-correct-count">{correct}</strong>
              </div>
              <div className="quiet-score-item">
                <span className="quiet-score-dot is-incorrect" />
                <span>Неверно</span>
                <strong data-testid="text-incorrect-count">{incorrect}</strong>
              </div>
            </div>
            <div className="quiet-dock-note">Ваш темп — ваш ритм</div>
          </section>
        </div>
      </section>
    </main>
  );
}
