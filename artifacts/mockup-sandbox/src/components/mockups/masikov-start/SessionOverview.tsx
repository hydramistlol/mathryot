import { useEffect, useState } from "react";
import {
  ArrowRight,
  CircleHelp,
  Clock3,
  Minus,
  Pause,
  Play,
  Plus,
  Settings,
  X,
} from "lucide-react";
import "./_group.css";

export function SessionOverview() {
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<"settings" | "help" | null>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <main className="memory-page masikov-refined session-overview">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Masikov — на главную">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active" aria-current="page">Математика</span>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="control-strip overview-controls" aria-label="Управление занятием">
        <button className="icon-button control-icon" type="button" onClick={() => setNotice("settings")} aria-label="Открыть настройки">
          <Settings size={18} />
        </button>
        <div className="session-clock" aria-label={`Время занятия: ${clock}`}>
          <Clock3 size={15} aria-hidden="true" />
          <span>{clock}</span>
          <button
            className="play-toggle"
            type="button"
            onClick={() => setRunning((value) => !value)}
            aria-label={running ? "Приостановить время занятия" : "Запустить время занятия"}
          >
            {running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <span className="clock-caption">время занятия</span>
        </div>
        <button className="hint-label help-trigger" type="button" onClick={() => setNotice("help")}>
          <CircleHelp size={15} /> Подсказка
        </button>
      </section>

      <div className="overview-wrap">
        <section className="overview-heading">
          <div className="eyebrow"><span className="eyebrow-dot" /> ПЕРЕД СТАРТОМ</div>
          <h1>{started ? "Хорошего занятия!" : "Вот что будем тренировать"}</h1>
          <p>Проверьте примеры и темп — всё готово к началу.</p>
        </section>

        <section className="practice-card" aria-labelledby="practice-title">
          <div className="card-topline">
            <div>
              <span className="section-kicker">ПЛАН ЗАНЯТИЯ</span>
              <h2 id="practice-title">Две операции</h2>
            </div>
            <span className="plan-badge"><span /> Настроено</span>
          </div>

          <div className="operation-list">
            <article className="operation-row">
              <div className="operation-mark addition" aria-hidden="true"><Plus size={19} strokeWidth={2.4} /></div>
              <div className="operation-main">
                <h3>Сложение</h3>
                <span className="operation-subtitle">Числа от 1 до 9</span>
              </div>
              <div className="operation-timer">
                <span className="timer-label">НА ПРИМЕР</span>
                <strong>30 <small>сек</small></strong>
              </div>
            </article>
            <article className="operation-row">
              <div className="operation-mark subtraction" aria-hidden="true"><Minus size={19} strokeWidth={2.4} /></div>
              <div className="operation-main">
                <h3>Вычитание</h3>
                <span className="operation-subtitle">Числа от 10 до 99</span>
              </div>
              <div className="operation-timer untimed">
                <span className="timer-label">НА ПРИМЕР</span>
                <strong>Без таймера</strong>
              </div>
            </article>
          </div>

          <div className="card-footnote">
            <Clock3 size={15} />
            <span>Время на пример — это не общий таймер занятия.</span>
          </div>
        </section>

        <div className="start-row">
          <button
            className="primary-button overview-start"
            type="button"
            onClick={() => {
              setStarted(true);
              setRunning(true);
            }}
          >
            {started ? "Продолжить занятие" : "Начать занятие"}
            <ArrowRight size={17} />
          </button>
          <span className="start-note">Параметры приведены для примера</span>
        </div>
        {started && <p className="started-note" role="status">Таймер занятия запущен. Можно сосредоточиться на примерах.</p>}
      </div>

      {notice && (
        <div className="overview-scrim" role="presentation" onClick={() => setNotice(null)}>
          <section
            className="overview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="dialog-close" type="button" aria-label="Закрыть" onClick={() => setNotice(null)}><X size={17} /></button>
            <span className="dialog-icon">{notice === "settings" ? <Settings size={19} /> : <CircleHelp size={19} />}</span>
            <h2 id="dialog-title">{notice === "settings" ? "Настройки тренировки" : "Как устроены таймеры"}</h2>
            <p>
              {notice === "settings"
                ? "Это обзор примера: параметры здесь показаны для знакомства и не сохраняются."
                : "Время занятия считает весь сеанс. Таймер у операции задаёт время на один пример."}
            </p>
            <button className="dialog-action" type="button" onClick={() => setNotice(null)}>Понятно</button>
          </section>
        </div>
      )}

      <style>{`
        .session-overview {
          min-height: 100dvh;
          background:
            radial-gradient(ellipse at 50% 255px, rgba(228, 241, 253, .72) 0, rgba(248, 251, 254, .55) 280px, transparent 580px),
            #fff;
          color: #1e355d;
          padding-bottom: 64px;
        }
        .session-overview .overview-controls { grid-template-columns: 96px minmax(0, 1fr) max-content; }
        .session-overview .control-icon { color: #7187a1; }
        .session-overview .session-clock { gap: 8px; }
        .session-overview .clock-caption { margin-left: 3px; color: #91a0b0; font-size: 12px; font-weight: 500; }
        .session-overview .play-toggle { align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: #edf5fc; color: #478fd2; }
        .session-overview .help-trigger { display: inline-flex; align-items: center; gap: 7px; padding: 4px 0; border: 0; background: none; cursor: pointer; }
        .session-overview .overview-wrap { width: min(100% - 40px, 636px); margin: 0 auto; padding-top: 50px; }
        .session-overview .overview-heading { margin: 0 0 25px; }
        .session-overview .eyebrow { display: flex; align-items: center; gap: 8px; color: #7d96ae; font-size: 10px; font-weight: 700; letter-spacing: .13em; }
        .session-overview .eyebrow-dot { width: 7px; height: 7px; border-radius: 50%; background: #55a1dd; box-shadow: 0 0 0 4px #e7f3fc; }
        .session-overview .overview-heading h1 { margin: 13px 0 8px; color: #1e355d; font-size: clamp(25px, 4vw, 32px); line-height: 1.2; letter-spacing: -.8px; font-weight: 700; }
        .session-overview .overview-heading p { margin: 0; color: #75869a; font-size: 14px; line-height: 1.6; }
        .session-overview .practice-card { overflow: hidden; border: 1px solid #e7eef5; border-radius: 15px; background: rgba(255,255,255,.92); box-shadow: 0 12px 32px rgba(37, 76, 115, .055), 0 2px 6px rgba(37,76,115,.025); }
        .session-overview .card-topline { display: flex; justify-content: space-between; align-items: center; padding: 21px 23px 16px; }
        .session-overview .section-kicker { color: #91a0b0; font-size: 9px; font-weight: 700; letter-spacing: .14em; }
        .session-overview .card-topline h2 { margin: 5px 0 0; font-size: 17px; line-height: 1.3; letter-spacing: -.25px; }
        .session-overview .plan-badge { display: flex; align-items: center; gap: 7px; padding: 6px 9px; border: 1px solid #e3f0e9; border-radius: 999px; background: #f6fbf8; color: #59806c; font-size: 11px; font-weight: 600; }
        .session-overview .plan-badge span { width: 6px; height: 6px; border-radius: 50%; background: #6bb68a; }
        .session-overview .operation-list { padding: 0 13px; }
        .session-overview .operation-row { display: flex; align-items: center; min-height: 84px; padding: 14px 10px; border-top: 1px solid #eef2f6; }
        .session-overview .operation-mark { display: grid; width: 42px; height: 42px; flex: 0 0 42px; place-items: center; border-radius: 12px; }
        .session-overview .operation-mark.addition { background: #edf6fd; color: #438dcc; }
        .session-overview .operation-mark.subtraction { background: #f1f3fb; color: #667bad; }
        .session-overview .operation-main { min-width: 0; margin-left: 14px; }
        .session-overview .operation-main h3 { margin: 0 0 5px; color: #263f62; font-size: 14px; font-weight: 650; }
        .session-overview .operation-subtitle { color: #8493a4; font-size: 12px; }
        .session-overview .operation-timer { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; margin-left: auto; text-align: right; }
        .session-overview .timer-label { color: #9aa8b6; font-size: 9px; font-weight: 700; letter-spacing: .09em; }
        .session-overview .operation-timer strong { color: #395777; font-size: 15px; line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; }
        .session-overview .operation-timer strong small { color: #8293a5; font-size: 11px; font-weight: 500; }
        .session-overview .operation-timer.untimed strong { color: #667a92; font-size: 13px; font-weight: 550; }
        .session-overview .card-footnote { display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 10px 23px; border-top: 1px solid #eef2f6; background: #fbfcfd; color: #8291a1; font-size: 11px; }
        .session-overview .card-footnote svg { flex: 0 0 auto; color: #8ca9c2; }
        .session-overview .start-row { display: flex; align-items: center; flex-direction: column; gap: 11px; margin-top: 23px; }
        .session-overview .overview-start { display: inline-flex; align-items: center; justify-content: center; gap: 11px; width: 100%; min-height: 48px; border-radius: 9px; background: #478fd2; font-size: 14px; box-shadow: 0 5px 12px rgba(54,123,187,.16); }
        .session-overview .overview-start svg { transition: transform .16s ease; }
        .session-overview .overview-start:hover svg { transform: translateX(3px); }
        .session-overview .start-note { color: #9aa6b2; font-size: 11px; }
        .session-overview .started-note { margin: 15px 0 0; color: #58836d; font-size: 12px; text-align: center; }
        .session-overview .overview-scrim { position: fixed; z-index: 5; inset: 0; display: grid; place-items: center; padding: 20px; background: rgba(24, 43, 67, .22); }
        .session-overview .overview-dialog { position: relative; width: min(100%, 390px); padding: 28px; border: 1px solid #e5edf4; border-radius: 16px; background: #fff; box-shadow: 0 20px 60px rgba(24,43,67,.18); }
        .session-overview .dialog-close { position: absolute; top: 15px; right: 15px; display: grid; width: 30px; height: 30px; place-items: center; border: 0; border-radius: 8px; background: #f4f7fa; color: #6c8097; cursor: pointer; }
        .session-overview .dialog-icon { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 11px; background: #edf6fd; color: #478fd2; }
        .session-overview .overview-dialog h2 { margin: 17px 0 8px; font-size: 18px; letter-spacing: -.3px; }
        .session-overview .overview-dialog p { margin: 0; color: #71839a; font-size: 13px; line-height: 1.65; }
        .session-overview .dialog-action { width: 100%; min-height: 40px; margin-top: 21px; border: 0; border-radius: 8px; background: #478fd2; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
        @media (max-width: 640px) {
          .session-overview .overview-controls { grid-template-columns: 30px minmax(0,1fr) max-content; column-gap: 12px; }
          .session-overview .clock-caption { display: none; }
          .session-overview .session-clock { gap: 7px; }
          .session-overview .help-trigger { font-size: 12px; }
          .session-overview .overview-wrap { width: calc(100% - 32px); padding-top: 37px; }
          .session-overview .card-topline { padding: 18px 17px 14px; }
          .session-overview .operation-list { padding: 0 8px; }
          .session-overview .operation-row { padding-right: 8px; padding-left: 8px; }
          .session-overview .operation-main { margin-left: 11px; }
          .session-overview .operation-mark { width: 38px; height: 38px; flex-basis: 38px; }
          .session-overview .card-footnote { padding-right: 16px; padding-left: 16px; font-size: 10px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .session-overview *, .session-overview *::before, .session-overview *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; animation-duration: .01ms !important; }
        }
      `}</style>
    </main>
  );
}
