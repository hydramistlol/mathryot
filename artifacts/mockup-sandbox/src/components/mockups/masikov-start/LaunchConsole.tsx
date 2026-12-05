import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Clock3,
  Minus,
  Play,
  Plus,
  Settings,
  X,
} from "lucide-react";
import "./_group.css";

type Mode = "addition" | "subtraction";

export function LaunchConsole() {
  const [mode, setMode] = useState<Mode>("addition");
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const operation = mode === "addition" ? "Сложение" : "Вычитание";
  const range = mode === "addition" ? "1–9" : "10–99";
  const answerTime = mode === "addition" ? "30 сек" : "Без таймера";

  return (
    <main className="launch-page">
      <style>{`
        .launch-page {
          --launch-ink: #1e355d;
          --launch-muted: #71819a;
          --launch-blue: #438fd1;
          --launch-blue-dark: #2878bd;
          --launch-line: #e7edf4;
          --launch-pale: #f3f8fc;
          min-height: 100dvh;
          color: var(--launch-ink);
          background:
            radial-gradient(ellipse at 50% 35%, rgba(223,239,252,.72), transparent 46%),
            #fbfdff;
          font-family: "Inter", sans-serif;
          padding-bottom: 64px;
        }
        .launch-page *, .launch-page *::before, .launch-page *::after { box-sizing: border-box; }
        .launch-page button { color: inherit; font: inherit; }
        .launch-topbar {
          height: 72px; display: flex; align-items: center; gap: 38px;
          padding: 0 max(22px, calc((100% - 1050px) / 2));
          border-bottom: 1px solid rgba(222,231,240,.8);
        }
        .launch-brand { color: var(--launch-ink); font-weight: 800; font-size: 22px; letter-spacing: -.8px; text-decoration: none; }
        .launch-nav { display: flex; align-items: center; gap: 28px; height: 100%; }
        .launch-nav span { color: #53647c; font-size: 13px; font-weight: 600; }
        .launch-nav .is-active { position: relative; color: var(--launch-blue-dark); }
        .launch-nav .is-active::after { content: ""; position: absolute; left: 0; right: 0; bottom: -27px; height: 2px; border-radius: 2px; background: var(--launch-blue); }
        .launch-login { margin-left: auto; border: 1px solid #dfe7ef; border-radius: 8px; background: rgba(255,255,255,.6); padding: 8px 13px; color: #53647c; font-size: 12px; font-weight: 600; }
        .launch-wrap { width: min(100% - 40px, 888px); margin: 0 auto; padding-top: 56px; }
        .launch-eyebrow { display: flex; align-items: center; gap: 9px; color: #6d8099; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
        .launch-eyebrow i { width: 7px; height: 7px; border-radius: 50%; background: #5ea5dd; box-shadow: 0 0 0 4px #e5f2fb; }
        .launch-heading { margin: 16px 0 9px; font-size: clamp(34px, 5vw, 48px); line-height: 1.08; letter-spacing: -.055em; font-weight: 700; }
        .launch-subtitle { margin: 0; max-width: 560px; color: var(--launch-muted); font-size: 15px; line-height: 1.65; }
        .launch-console {
          margin-top: 34px; overflow: hidden; border: 1px solid #e0e9f1; border-radius: 19px;
          background: rgba(255,255,255,.94); box-shadow: 0 22px 60px rgba(48,80,115,.09), 0 2px 8px rgba(48,80,115,.04);
        }
        .console-top {
          display: flex; align-items: center; justify-content: space-between; gap: 16px;
          min-height: 76px; padding: 14px 24px; border-bottom: 1px solid #edf1f5;
        }
        .console-label { display: flex; align-items: center; gap: 12px; }
        .console-label-icon { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 12px; background: #eff7fd; color: #4e8fc3; }
        .console-label strong { display: block; font-size: 13px; font-weight: 700; }
        .console-label small { display: block; margin-top: 4px; color: #8492a5; font-size: 11px; }
        .console-tools { display: flex; align-items: center; gap: 9px; }
        .tool-button {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px;
          padding: 0 11px; border: 1px solid #e5ebf1; border-radius: 9px; background: #fff;
          color: #63748a; font-size: 12px; font-weight: 600; cursor: pointer; transition: background .16s ease, transform .16s ease;
        }
        .tool-button:hover { background: #f7fafc; transform: translateY(-1px); }
        .tool-button:focus-visible, .mode-button:focus-visible, .launch-primary:focus-visible { outline: 3px solid rgba(67,143,209,.3); outline-offset: 2px; }
        .clock-control { display: flex; align-items: center; gap: 9px; padding: 5px 7px 5px 12px; border: 1px solid #e5ebf1; border-radius: 10px; background: #fbfcfe; }
        .clock-caption { color: #7e8da1; font-size: 10px; white-space: nowrap; }
        .clock-value { min-width: 35px; color: var(--launch-ink); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
        .clock-play { width: 28px; height: 28px; display: grid; place-items: center; border: 0; border-radius: 7px; background: #eaf4fc; color: #438bc8; cursor: pointer; }
        .clock-play:hover { background: #dceefb; }
        .console-body { padding: 26px 28px 28px; }
        .body-head { display: flex; align-items: end; justify-content: space-between; gap: 14px; margin-bottom: 17px; }
        .body-head h2 { margin: 0; font-size: 16px; letter-spacing: -.02em; }
        .body-head p { margin: 5px 0 0; color: #8794a6; font-size: 12px; }
        .example-tag { display: inline-flex; align-items: center; gap: 6px; padding: 6px 9px; border-radius: 99px; background: #f3f7fa; color: #7a899c; font-size: 10px; font-weight: 600; white-space: nowrap; }
        .mode-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .mode-button {
          position: relative; display: flex; align-items: center; gap: 13px; min-height: 82px; padding: 15px;
          border: 1px solid #e6ebf1; border-radius: 12px; background: #fff; text-align: left; cursor: pointer;
          transition: border-color .16s ease, background .16s ease, transform .16s ease;
        }
        .mode-button:hover { transform: translateY(-1px); border-color: #bfd8eb; }
        .mode-button.selected { border-color: #82b6dc; background: #f4faff; box-shadow: inset 0 0 0 1px rgba(67,143,209,.08); }
        .mode-glyph { width: 40px; height: 40px; display: grid; place-items: center; flex: none; border-radius: 11px; background: #f0f5f9; color: #69829b; }
        .mode-button.selected .mode-glyph { background: #e2f1fc; color: #428cc9; }
        .mode-copy { min-width: 0; }
        .mode-copy strong { display: block; font-size: 13px; font-weight: 700; }
        .mode-copy small { display: block; margin-top: 5px; color: #78889d; font-size: 11px; }
        .mode-check { position: absolute; top: 11px; right: 11px; width: 17px; height: 17px; display: grid; place-items: center; border: 1px solid #dce4ec; border-radius: 50%; color: transparent; }
        .selected .mode-check { border-color: #438fd1; background: #438fd1; color: white; }
        .selected-summary { display: grid; grid-template-columns: 1fr 1fr; margin-top: 15px; border: 1px solid #e9eef3; border-radius: 12px; background: #fbfcfe; }
        .summary-cell { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 17px; }
        .summary-cell + .summary-cell { border-left: 1px solid #e9eef3; }
        .summary-key { color: #8492a4; font-size: 11px; }
        .summary-value { color: #314765; font-size: 12px; font-weight: 700; }
        .timer-note { display: flex; align-items: flex-start; gap: 9px; margin: 15px 0 0; color: #7b899a; font-size: 11px; line-height: 1.5; }
        .timer-note svg { flex: none; margin-top: 1px; color: #6c9bc0; }
        .console-footer { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-top: 24px; padding-top: 19px; border-top: 1px solid #edf1f5; }
        .footer-copy strong { display: block; font-size: 12px; }
        .footer-copy span { display: block; margin-top: 4px; color: #8794a5; font-size: 11px; }
        .launch-primary {
          display: inline-flex; align-items: center; justify-content: center; gap: 11px; min-width: 185px; min-height: 46px;
          padding: 0 20px; border: 0; border-radius: 10px; background: var(--launch-blue); color: white !important;
          box-shadow: 0 5px 12px rgba(67,143,209,.2); font-size: 13px; font-weight: 700; cursor: pointer;
          transition: transform .16s ease, background .16s ease;
        }
        .launch-primary:hover { transform: translateY(-2px); background: var(--launch-blue-dark); }
        .launch-primary:active { transform: translateY(0); }
        .launch-footnote { margin: 20px 2px 0; color: #91a0b2; font-size: 11px; text-align: center; }
        .launch-footnote b { color: #647990; font-weight: 600; }
        .mini-links { display: flex; justify-content: center; gap: 24px; margin-top: 45px; color: #8493a6; font-size: 11px; }
        .mini-links span { display: inline-flex; align-items: center; gap: 7px; }
        .launch-modal-backdrop { position: fixed; inset: 0; z-index: 5; display: grid; place-items: center; padding: 20px; background: rgba(28,48,73,.24); backdrop-filter: blur(3px); }
        .launch-modal { width: min(100%, 420px); padding: 22px; border: 1px solid #e2eaf1; border-radius: 16px; background: #fff; box-shadow: 0 22px 70px rgba(32,57,82,.2); animation: launch-in .18s ease-out both; }
        .launch-modal-head { display: flex; align-items: center; justify-content: space-between; }
        .launch-modal-head h2 { margin: 0; font-size: 17px; }
        .close-modal { width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 8px; background: #f3f6f8; color: #65778c; cursor: pointer; }
        .launch-modal p { margin: 12px 0 18px; color: #74849a; font-size: 13px; line-height: 1.65; }
        .modal-line { display: flex; align-items: center; justify-content: space-between; padding: 13px 0; border-top: 1px solid #edf1f5; color: #677990; font-size: 12px; }
        .modal-line strong { color: var(--launch-ink); font-size: 12px; }
        .modal-done { width: 100%; height: 40px; margin-top: 14px; border: 0; border-radius: 9px; background: #438fd1; color: white !important; font-size: 12px; font-weight: 700; cursor: pointer; }
        .started-banner { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; padding: 13px 15px; border: 1px solid #cfe7d9; border-radius: 10px; background: #f3fbf6; color: #366b4a; font-size: 12px; }
        .started-banner span { color: #64856e; }
        @keyframes launch-in { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: translateY(0); } }
        @media (max-width: 640px) {
          .launch-topbar { height: 64px; gap: 17px; padding: 0 16px; }
          .launch-brand { font-size: 19px; }
          .launch-nav { gap: 14px; overflow: hidden; }
          .launch-nav span { font-size: 11px; white-space: nowrap; }
          .launch-nav span:nth-child(3) { display: none; }
          .launch-nav .is-active::after { bottom: -23px; }
          .launch-login { padding: 7px 9px; font-size: 11px; }
          .launch-wrap { width: min(100% - 28px, 540px); padding-top: 36px; }
          .launch-heading { margin-top: 13px; }
          .launch-subtitle { font-size: 13px; }
          .launch-console { margin-top: 25px; border-radius: 15px; }
          .console-top { align-items: flex-start; padding: 14px; }
          .console-label { gap: 9px; }
          .console-label-icon { width: 34px; height: 34px; }
          .console-label small { font-size: 10px; }
          .console-tools { gap: 6px; }
          .tool-button { min-height: 34px; padding: 0 8px; }
          .tool-button span { display: none; }
          .clock-control { gap: 6px; padding: 4px 5px 4px 8px; }
          .clock-caption { max-width: 56px; white-space: normal; line-height: 1.1; }
          .clock-play { width: 26px; height: 26px; }
          .console-body { padding: 21px 16px 18px; }
          .mode-switch { gap: 8px; }
          .mode-button { min-height: 78px; padding: 11px 9px; gap: 8px; }
          .mode-glyph { width: 34px; height: 34px; }
          .mode-copy strong { font-size: 11px; }
          .mode-copy small { font-size: 10px; }
          .mode-check { top: 7px; right: 7px; width: 15px; height: 15px; }
          .summary-cell { padding: 12px 10px; align-items: flex-start; flex-direction: column; gap: 5px; }
          .summary-value { font-size: 11px; }
          .console-footer { align-items: stretch; flex-direction: column; gap: 14px; }
          .launch-primary { width: 100%; }
          .mini-links { margin-top: 30px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .launch-page *, .launch-page *::before, .launch-page *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
        }
      `}</style>

      <header className="launch-topbar">
        <a className="launch-brand" href="/" aria-label="Masikov — главная">Masikov</a>
        <nav className="launch-nav" aria-label="Главное меню">
          <span className="is-active">Математика</span>
          <span>Справка</span>
          <span>Подписка</span>
        </nav>
        <button className="launch-login" type="button">Войти</button>
      </header>

      <div className="launch-wrap">
        <div className="launch-eyebrow"><i aria-hidden="true" /> Математика · тренировка</div>
        <h1 className="launch-heading">Время размяться</h1>
        <p className="launch-subtitle">Выберите пример и проверьте, что всё готово. Настройки можно поменять перед каждым занятием.</p>

        <section className="launch-console" aria-label="Подготовка к занятию">
          <div className="console-top">
            <div className="console-label">
              <div className="console-label-icon"><Clock3 size={18} /></div>
              <div>
                <strong>Ваше занятие</strong>
                <small>Подготовка перед стартом</small>
              </div>
            </div>
            <div className="console-tools">
              <button className="tool-button" type="button" onClick={() => setShowSettings(true)} aria-label="Открыть настройки">
                <Settings size={15} /><span>Настройки</span>
              </button>
              <div className="clock-control" aria-label={`Время занятия: ${time}`}>
                <span className="clock-caption">Время занятия</span>
                <span className="clock-value">{time}</span>
                <button className="clock-play" type="button" onClick={() => setRunning((value) => !value)} aria-label={running ? "Поставить время занятия на паузу" : "Запустить время занятия"} title={running ? "Пауза" : "Запустить"}>
                  {running ? <span aria-hidden="true" style={{ fontSize: 13, fontWeight: 800 }}>Ⅱ</span> : <Play size={13} fill="currentColor" />}
                </button>
              </div>
              <button className="tool-button" type="button" onClick={() => setShowHelp(true)} aria-label="Открыть справку">
                <CircleHelp size={16} /><span>Помощь</span>
              </button>
            </div>
          </div>

          <div className="console-body">
            {started && (
              <div className="started-banner" role="status">
                <Check size={17} />
                <div><strong>Тренировка готова к началу</strong><br /><span>Выбрано: {operation}, числа {range}.</span></div>
              </div>
            )}
            <div className="body-head">
              <div>
                <h2>Что будем считать?</h2>
                <p>Выберите пример для этого занятия</p>
              </div>
              <span className="example-tag">Пример настроек</span>
            </div>

            <div className="mode-switch" role="group" aria-label="Выбор арифметической операции">
              <button className={`mode-button ${mode === "addition" ? "selected" : ""}`} type="button" onClick={() => { setMode("addition"); setStarted(false); }} aria-pressed={mode === "addition"}>
                <span className="mode-glyph"><Plus size={19} /></span>
                <span className="mode-copy"><strong>Сложение</strong><small>Числа от 1 до 9</small></span>
                <span className="mode-check"><Check size={11} /></span>
              </button>
              <button className={`mode-button ${mode === "subtraction" ? "selected" : ""}`} type="button" onClick={() => { setMode("subtraction"); setStarted(false); }} aria-pressed={mode === "subtraction"}>
                <span className="mode-glyph"><Minus size={19} /></span>
                <span className="mode-copy"><strong>Вычитание</strong><small>Числа от 10 до 99</small></span>
                <span className="mode-check"><Check size={11} /></span>
              </button>
            </div>

            <div className="selected-summary" aria-live="polite">
              <div className="summary-cell">
                <span className="summary-key">Диапазон чисел</span>
                <span className="summary-value">{range}</span>
              </div>
              <div className="summary-cell">
                <span className="summary-key">Время на ответ</span>
                <span className="summary-value">{answerTime}</span>
              </div>
            </div>
            <p className="timer-note"><Clock3 size={14} /> Таймер ответа ограничивает время на один пример. Часы выше считают всё занятие отдельно.</p>

            <div className="console-footer">
              <div className="footer-copy">
                <strong>Можно начинать, когда будете готовы</strong>
                <span>Примерные параметры, не сохранённые настройки</span>
              </div>
              <button className="launch-primary" type="button" onClick={() => { setStarted(true); setRunning(true); }}>
                Начать занятие <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>
        <p className="launch-footnote"><b>Время занятия</b> — длительность вашей практики · <b>Время на ответ</b> — лимит одного примера</p>
        <div className="mini-links" aria-label="Дополнительные ссылки">
          <span><CircleHelp size={13} />Как это работает</span>
          <span><Settings size={13} />Настройки занятия</span>
        </div>
      </div>

      {showSettings && (
        <div className="launch-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSettings(false); }}>
          <section className="launch-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div className="launch-modal-head"><h2 id="settings-title">Настройки занятия</h2><button className="close-modal" type="button" onClick={() => setShowSettings(false)} aria-label="Закрыть настройки"><X size={17} /></button></div>
            <p>Сейчас показан пример выбранных параметров. Здесь можно быстро сверить режим перед началом.</p>
            <div className="modal-line"><span>Операция</span><strong>{operation}</strong></div>
            <div className="modal-line"><span>Диапазон</span><strong>{range}</strong></div>
            <div className="modal-line"><span>Таймер ответа</span><strong>{answerTime}</strong></div>
            <button className="modal-done" type="button" onClick={() => setShowSettings(false)}>Готово</button>
          </section>
        </div>
      )}
      {showHelp && (
        <div className="launch-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowHelp(false); }}>
          <section className="launch-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
            <div className="launch-modal-head"><h2 id="help-title">Два разных таймера</h2><button className="close-modal" type="button" onClick={() => setShowHelp(false)} aria-label="Закрыть справку"><X size={17} /></button></div>
            <p>Часы занятия идут всё время вашей практики. Кнопка рядом ставит их на паузу. Таймер ответа относится только к одному примеру и задаётся отдельно.</p>
            <div className="modal-line"><span>Время занятия</span><strong>{time}</strong></div>
            <div className="modal-line"><span>На текущий ответ</span><strong>{answerTime}</strong></div>
            <button className="modal-done" type="button" onClick={() => setShowHelp(false)}>Понятно</button>
          </section>
        </div>
      )}
    </main>
  );
}
