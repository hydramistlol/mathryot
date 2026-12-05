import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleHelp, Clock3, Pause, Play, Settings, X } from "lucide-react";
import "./_group.css";

export function Focus() {
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <main className="memory-page masikov-refined focus-page">
      <style>{`
        .focus-page { --focus-ink:#1e355d; --focus-blue:#478fd2; --focus-soft:#f4f8fc; min-height:100dvh; background:radial-gradient(ellipse at 50% 210px,#f5f9fd 0,#fff 470px); color:var(--focus-ink); }
        .focus-page .focus-topbar { max-width:1120px; margin:auto; display:grid; grid-template-columns:120px 1fr auto; align-items:center; height:76px; padding:0 28px; border-bottom:1px solid #edf1f5; gap:40px; }
        .focus-page .brand { color:var(--focus-ink); font-size:22px; font-weight:800; letter-spacing:-.8px; text-decoration:none; }
        .focus-page .nav-links { display:flex; align-items:center; gap:30px; }
        .focus-page .nav-item { color:#78889c; font-size:14px; font-weight:600; }
        .focus-page .nav-item.active { color:var(--focus-blue); }
        .focus-page .login-label { padding:8px 14px; border:1px solid #e5ebf2; border-radius:8px; color:#344967; font-size:13px; font-weight:600; }
        .focus-page .focus-toolbar { max-width:1120px; height:54px; margin:auto; padding:0 28px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #edf1f5; }
        .focus-page .toolbar-left { display:flex; align-items:center; gap:24px; }
        .focus-page .tool-button { display:inline-flex; align-items:center; gap:8px; border:0; padding:7px 9px; border-radius:8px; background:transparent; color:#8192a7; font-size:13px; cursor:pointer; }
        .focus-page .tool-button:hover { background:#f1f6fb; color:#4c6d91; }
        .focus-page .clock-chip { display:flex; align-items:center; gap:10px; color:#667e9a; font-size:13px; font-weight:600; font-variant-numeric:tabular-nums; }
        .focus-page .play-toggle { width:28px; height:28px; display:grid; place-items:center; border:1px solid #e5edf5; border-radius:50%; color:#5687b6; background:#fff; cursor:pointer; }
        .focus-page .help-button { color:#8a9aad; }
        .focus-page .focus-layout { width:min(980px,calc(100% - 48px)); margin:0 auto; padding:64px 0 72px; display:grid; grid-template-columns:minmax(0,1fr) 300px; align-items:center; gap:70px; }
        .focus-page .focus-main { padding:10px 0 16px; }
        .focus-page .eyebrow { display:flex; align-items:center; gap:10px; margin:0 0 20px; color:#7b91a9; font-size:12px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; }
        .focus-page .eyebrow::before { content:""; width:23px; height:1px; background:#8eb9df; }
        .focus-page .focus-title { max-width:540px; margin:0; color:#1e355d; font-size:clamp(39px,5.2vw,62px); line-height:1.04; font-weight:700; letter-spacing:-.065em; }
        .focus-page .focus-lede { margin:19px 0 32px; color:#74869b; font-size:16px; line-height:1.65; }
        .focus-page .primary-button { display:flex; width:min(100%,350px); height:58px; align-items:center; justify-content:space-between; padding:0 20px 0 23px; border:0; border-radius:12px; background:#478fd2; box-shadow:0 8px 20px rgba(59,128,190,.18); color:#fff; font-size:16px; font-weight:650; cursor:pointer; transition:transform .16s ease,background .16s ease; }
        .focus-page .primary-button:hover { transform:translateY(-2px); background:#377fbe; }
        .focus-page .primary-button:focus-visible,.focus-page button:focus-visible { outline:3px solid #9bc8ed; outline-offset:3px; }
        .focus-page .start-note { display:flex; align-items:center; gap:8px; margin:14px 0 0 2px; color:#8a9aac; font-size:12px; }
        .focus-page .start-note svg { color:#70a3d1; }
        .focus-page .setup-card { position:relative; padding:23px 22px 19px; border:1px solid #e9eff5; border-radius:16px; background:rgba(255,255,255,.92); box-shadow:0 18px 50px rgba(45,77,112,.055); }
        .focus-page .setup-head { display:flex; align-items:flex-start; justify-content:space-between; margin-bottom:17px; }
        .focus-page .setup-label { margin:0; color:#253e60; font-size:14px; font-weight:700; }
        .focus-page .setup-caption { margin:5px 0 0; color:#99a6b5; font-size:11px; }
        .focus-page .practice-row { display:grid; grid-template-columns:33px minmax(0,1fr) auto; gap:11px; align-items:center; padding:14px 0; border-top:1px solid #f0f3f7; }
        .focus-page .practice-mark { width:32px; height:32px; display:grid; place-items:center; border-radius:9px; background:#edf6fd; color:#478fd2; font-size:15px; font-weight:700; }
        .focus-page .practice-name { margin:0; color:#354c69; font-size:12px; font-weight:650; }
        .focus-page .practice-range { margin:4px 0 0; color:#9aa7b6; font-size:11px; }
        .focus-page .practice-time { color:#69839e; font-size:10px; text-align:right; white-space:nowrap; }
        .focus-page .practice-time strong { display:block; margin-bottom:4px; color:#526e8d; font-size:11px; font-weight:650; }
        .focus-page .card-foot { display:flex; align-items:center; justify-content:space-between; padding-top:14px; border-top:1px solid #f0f3f7; color:#99a6b5; font-size:10px; }
        .focus-page .card-foot span:first-child { display:flex; align-items:center; gap:6px; }
        .focus-page .edit-button { display:flex; align-items:center; gap:5px; padding:4px; border:0; background:none; color:#6f91b2; font-size:11px; cursor:pointer; }
        .focus-page .settings-panel { margin-top:13px; padding:13px; border-radius:10px; background:#f5f8fb; color:#71839a; font-size:11px; line-height:1.55; }
        .focus-page .settings-panel strong { display:block; margin-bottom:4px; color:#455f7e; }
        .focus-page .help-popover { position:absolute; z-index:2; top:44px; right:24px; width:245px; padding:14px 15px; border:1px solid #e6edf4; border-radius:11px; background:#fff; box-shadow:0 12px 35px rgba(37,63,94,.12); color:#70839a; font-size:12px; line-height:1.5; }
        .focus-page .help-popover strong { display:block; margin-bottom:5px; color:#304b6b; }
        .focus-page .active-state { width:min(350px,100%); padding:15px 17px; border:1px solid #dcebf7; border-radius:12px; background:#f4f9fd; }
        .focus-page .active-state strong { display:block; margin-bottom:5px; color:#315b83; font-size:14px; }
        .focus-page .active-state span { color:#7c91a6; font-size:12px; }
        .focus-page .active-state button { display:block; margin-top:12px; padding:0; border:0; background:none; color:#478fd2; font-size:12px; font-weight:650; cursor:pointer; }
        @media(max-width:700px) {
          .focus-page .focus-topbar { height:66px; grid-template-columns:auto 1fr auto; gap:12px; padding:0 17px; }
          .focus-page .brand { font-size:19px; }
          .focus-page .nav-links { gap:13px; overflow:hidden; }
          .focus-page .nav-item { font-size:11px; }
          .focus-page .nav-item:nth-child(3) { display:none; }
          .focus-page .login-label { padding:6px 8px; font-size:11px; }
          .focus-page .focus-toolbar { padding:0 16px; }
          .focus-page .toolbar-left { gap:10px; }
          .focus-page .tool-button { padding:6px; }
          .focus-page .tool-button span { display:none; }
          .focus-page .focus-layout { width:min(520px,calc(100% - 36px)); padding:45px 0 48px; grid-template-columns:1fr; gap:35px; }
          .focus-page .focus-main { padding:0; }
          .focus-page .focus-title { max-width:430px; font-size:clamp(40px,11vw,56px); }
          .focus-page .focus-lede { margin:15px 0 25px; font-size:14px; }
          .focus-page .setup-card { padding:19px 18px 16px; }
        }
        @media(prefers-reduced-motion:reduce) { .focus-page * { transition:none!important; } }
      `}</style>
      <header className="focus-topbar">
        <a className="brand" href="/" aria-label="Masikov — на главную">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active">Математика</span>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="focus-toolbar" aria-label="Управление занятием">
        <div className="toolbar-left">
          <button className="tool-button" type="button" aria-label="Настройки тренировки" onClick={() => setSettingsOpen((open) => !open)}>
            <Settings size={17} /><span>Настройки</span>
          </button>
          <div className="clock-chip" aria-label={`Время занятия ${elapsed}`}>
            <span>{elapsed}</span>
            <button className="play-toggle" type="button" aria-label={running ? "Пауза времени занятия" : "Запустить время занятия"} onClick={() => setRunning((value) => !value)}>
              {running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
            </button>
          </div>
        </div>
        <button className="tool-button help-button" type="button" aria-label="Подсказка" aria-expanded={helpOpen} onClick={() => setHelpOpen((open) => !open)}>
          <CircleHelp size={17} /><span>Подсказка</span>
        </button>
      </section>

      <div className="focus-layout">
        <section className="focus-main">
          <p className="eyebrow">Время для математики</p>
          <h1 className="focus-title">{started ? "Хорошее начало." : "Начните с одного примера."}</h1>
          <p className="focus-lede">{started ? "Тренировка уже идёт. Сосредоточьтесь на примере — остальное подождёт." : "Короткая тренировка поможет разогреться. Ваши выбранные упражнения уже готовы."}</p>
          {started ? (
            <div className="active-state" role="status">
              <strong>Занятие началось</strong>
              <span>Время занятия: {elapsed}</span>
              <button type="button" onClick={() => { setStarted(false); setRunning(false); }}>Завершить предварительный просмотр</button>
            </div>
          ) : (
            <>
              <button className="primary-button" type="button" onClick={() => { setStarted(true); setRunning(true); }}>
                <span>Начать тренировку</span><ArrowRight size={19} />
              </button>
              <p className="start-note"><Check size={14} /> Можно начать сразу — настройки останутся под рукой</p>
            </>
          )}
        </section>

        <aside className="setup-card" aria-label="Примеры выбранных упражнений">
          {helpOpen && <div className="help-popover" role="status"><strong>Подсказка</strong>Это время занятия. Оно показывает, сколько длится ваша тренировка, и не ограничивает время на ответ.</div>}
          <div className="setup-head">
            <div><p className="setup-label">Сегодня в тренировке</p><p className="setup-caption">Пример настроек · можно изменить</p></div>
            <Clock3 size={17} color="#9aafc5" />
          </div>
          <div className="practice-row">
            <span className="practice-mark">+</span>
            <div><p className="practice-name">Сложение</p><p className="practice-range">Числа от 1 до 9</p></div>
            <div className="practice-time"><strong>30 секунд</strong>на пример</div>
          </div>
          <div className="practice-row">
            <span className="practice-mark" style={{ background: "#f0f4f9", color: "#6f89a7" }}>−</span>
            <div><p className="practice-name">Вычитание</p><p className="practice-range">Числа от 10 до 99</p></div>
            <div className="practice-time"><strong>Без таймера</strong>на ответ</div>
          </div>
          <div className="card-foot">
            <span><Check size={13} /> 2 упражнения</span>
            <button className="edit-button" type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((open) => !open)}>Настроить <ArrowRight size={12} /></button>
          </div>
          {settingsOpen && <div className="settings-panel"><strong>Настройки для примера</strong>Сложение: 1–9 · 30 секунд на ответ<br />Вычитание: 10–99 · без ограничения времени<br /><span>Это демонстрационные значения — они не сохраняются.</span><button className="edit-button" type="button" onClick={() => setSettingsOpen(false)}><X size={12} /> Свернуть</button></div>}
        </aside>
      </div>
    </main>
  );
}
