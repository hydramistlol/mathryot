import { useRef, useState } from 'react';
import { Clock3, Pause, Play, Settings } from 'lucide-react';
import './_group.css';
export function Current() {
const [paused,setPaused]=useState(false); const [answer,setAnswer]=useState(''); const [answerFeedback,setAnswerFeedback]=useState<string|null>(null);
const inputRef=useRef<HTMLInputElement>(null); const correct=12, incorrect=2, elapsed=144, answerFeedbackSequence=0;
const problem={operation:'addition' as const}; const operationNames={addition:'Сложение'}; const problemExpression='24 + 38'; const hasLongEquation=false; const hasEnabledOperation=true; const currentAnswerTime=30, remaining=24, answerDuration=30, progress=.8;
const formatClock=(n:number)=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
const startSession=()=>setPaused(false); const toggleSettings=()=>{}; const submitAnswer=(e:React.FormEvent)=>{e.preventDefault();setAnswerFeedback(answer==='62'?'correct':'incorrect');};
return (    <main className="memory-page masikov-refined focus-experience">
      <header className="topbar">
        <a className="brand" href="/" aria-label="На главную" data-testid="text-brand">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <a className="nav-item active" href="/math" data-testid="text-nav-math">Математика</a>
          <span className="nav-item" data-testid="text-nav-help">Справка</span>
          <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
        </nav>
        <span className="login-label" data-testid="text-login">Войти</span>
      </header>
      <section className="control-strip" aria-label="Управление тренировкой">
        <button className="icon-button" onClick={toggleSettings} aria-label="Настройки" data-testid="button-settings">
          <Settings size={19} strokeWidth={2.5} />
        </button>
        <span className="hint-label focus-help-label" data-testid="text-hint">
          <span className="help-mark" aria-hidden="true">?</span>
          Подсказка
        </span>
      </section>


<section className="focus-content" aria-label="Решение примеров">
<div className="focus-heading"><div><span className="focus-kicker">MASIKOV / АРИФМЕТИКА</span><h1>Тренировка</h1></div><span className="focus-heading-note">Задание 15</span></div>
<div className="focus-board is-active"><section className="focus-board-main" aria-label="Текущий пример">                  <div className="board-topline">
                    <span className="board-operation">{operationNames[problem.operation]}</span>
                    <div className="active-session-controls">
                      <div className="focus-session-clock" data-testid="text-session-time">
                        <Clock3 size={15} aria-hidden="true" />
                        <span>{formatClock(elapsed)}</span>
                        <button className="focus-session-toggle" disabled={!hasEnabledOperation} aria-label={paused ? "Продолжить занятие" : "Приостановить занятие"} aria-pressed={!paused} data-testid="button-session-toggle" onClick={() => {
                          if (paused) startSession();
                          else setPaused(true);
                        }}>
                          {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
                        </button>
                      </div>
                      <span className={`board-live-state ${paused ? "paused" : "running"}`}>
                        <span aria-hidden="true" />
                        {paused ? "Пауза" : "Идёт занятие"}
                      </span>
                    </div>
                  </div>
                  <div className="active-problem">
                    {currentAnswerTime !== null && (
                      <div className="answer-timer" data-testid="answer-countdown">
                        <div className="answer-timer-labels">
                          <span>Время на пример</span>
                          <strong data-testid="text-answer-time-left">{remaining} <small>сек</small></strong>
                        </div>
                        <div
                          className="answer-timer-track"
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
                    <form className="equation-form" onSubmit={submitAnswer}>
                      <div className={`equation-line ${hasLongEquation ? "long-answer" : ""}`}>
                        <span className="equation-expression" data-testid="text-problem">{problemExpression}</span>
                        <div className="equation-answer-group">
                          <span className="equation-equals" aria-hidden="true">=</span>
                          <input
                            ref={inputRef}
                            className={`equation-input ${answerFeedback ? `feedback-${answerFeedback}` : ""}`}
                            type="text"
                            inputMode="decimal"
                            value={answer}
                            onChange={(event) => {
                              setAnswer(event.target.value);
                              if (answerFeedback) setAnswerFeedback(null);
                            }}
                            placeholder="?"
                            aria-label={`Ответ для примера ${problemExpression}`}
                            autoComplete="off"
                            disabled={paused}
                            data-testid="input-answer"
                          />
                        </div>
                      </div>
                      <p className="equation-hint" role="status" aria-live="polite">
                        {answerFeedback
                          ? answerFeedback === "correct" ? "Верно" : "Неверно — следующий пример"
                          : paused ? "Занятие на паузе" : "Введите ответ и нажмите Enter"}
                      </p>
                    </form>
                  </div>
</section><aside className="focus-board-aside aside-live">                  <div className="aside-label">РЕЗУЛЬТАТ</div>
                  <div className="score-stat correct">
                    <span>Верно</span>
                    <strong key={`correct-${answerFeedbackSequence}`} data-testid="text-correct-count">{correct}</strong>
                  </div>
                  <div className="score-stat incorrect">
                    <span>Неверно</span>
                    <strong key={`incorrect-${answerFeedbackSequence}`} data-testid="text-incorrect-count">{incorrect}</strong>
                  </div>
</aside></div></section></main>);
}
