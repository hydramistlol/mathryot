import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Pause, Play, Settings, X } from "lucide-react";
import "./_group.css";

type Operation = "addition" | "subtraction" | "multiplication" | "division";
type RangeKey = "1-9" | "10-99" | "100-999" | "1000-9999" | "off";
type SettingsState = { enabled: Record<Operation, boolean>; ranges: Record<Operation, RangeKey>; mixRange: RangeKey; answerTime: number | null };
type Problem = { left: number; right: number; operation: Operation; answer: number };

const operationNames: Record<Operation, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
const operations: Operation[] = ["addition", "subtraction", "multiplication", "division"];
const tabs: { id: Operation | "mix"; label: string }[] = [
  { id: "addition", label: "Сложение" },
  { id: "subtraction", label: "Вычитание" },
  { id: "multiplication", label: "Умножение" },
  { id: "division", label: "Деление" },
  { id: "mix", label: "Микс" },
];
const rangeOptions: { id: RangeKey; label: string; display: string; min: number; max: number }[] = [
  { id: "1-9", label: "1–9", display: "1.1", min: 1, max: 9 },
  { id: "10-99", label: "10–99", display: "2.2", min: 10, max: 99 },
  { id: "100-999", label: "100–999", display: "3.3", min: 100, max: 999 },
  { id: "1000-9999", label: "1000–9999", display: "4.4", min: 1000, max: 9999 },
  { id: "off", label: "Отключить", display: "Отключить", min: 1, max: 9999 },
];
const rangeMenuOptions = [rangeOptions[4], ...rangeOptions.slice(0, 4)];
const answerTimeOptions: { value: number | null; label: string }[] = [
  { value: null, label: "Отключить" },
  ...[10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((value) => ({ value, label: `${value} сек` })),
];
const validAnswerTimes = new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
const initialSettings: SettingsState = {
  enabled: { addition: true, subtraction: false, multiplication: false, division: false },
  ranges: { addition: "1-9", subtraction: "1-9", multiplication: "1-9", division: "1-9" },
  mixRange: "1-9",
  answerTime: 30,
};

function readSettings(): SettingsState {
  try {
    const stored = localStorage.getItem("masikov-settings");
    if (!stored) return initialSettings;
    const parsed = JSON.parse(stored) as SettingsState;
    return {
      enabled: { ...initialSettings.enabled, ...parsed.enabled },
      ranges: { ...initialSettings.ranges, ...parsed.ranges },
      mixRange: parsed.mixRange || "1-9",
      answerTime:
        parsed.answerTime === null
          ? null
          : typeof parsed.answerTime === "number" && validAnswerTimes.has(parsed.answerTime)
            ? parsed.answerTime
            : 30,
    };
  } catch {
    return initialSettings;
  }
}
function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function makeProblem(settings: SettingsState, useMixRange = false): Problem {
  const available = operations.filter((op) => settings.enabled[op]);
  const operation = available.length ? available[randomInt(0, available.length - 1)] : "addition";
  const rangeKey = useMixRange ? settings.mixRange : settings.ranges[operation];
  const range = rangeOptions.find((item) => item.id === rangeKey) ?? rangeOptions[0];
  let left = randomInt(range.min, range.max);
  let right = randomInt(range.min, range.max);
  if (operation === "subtraction") {
    if (right > left) [left, right] = [right, left];
    return { left, right, operation, answer: left - right };
  }
  if (operation === "multiplication") return { left, right, operation, answer: left * right };
  if (operation === "division") {
    right = randomInt(range.min, range.max);
    const quotient = randomInt(1, Math.max(1, Math.floor(range.max / right)));
    left = right * quotient;
    return { left, right, operation, answer: quotient };
  }
  return { left, right, operation, answer: left + right };
}
function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function App() {
  const [settings, setSettings] = useState<SettingsState>(readSettings);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [selectedTab, setSelectedTab] = useState<Operation | "mix">("addition");
  const [openRange, setOpenRange] = useState(false);
  const [menuDirection, setMenuDirection] = useState<"up" | "down">("down");
  const [rangeMenuMaxHeight, setRangeMenuMaxHeight] = useState(rangeMenuOptions.length * 40);
  const [openTimer, setOpenTimer] = useState(false);
  const [timerMenuDirection, setTimerMenuDirection] = useState<"up" | "down">("down");
  const [timerMenuMaxHeight, setTimerMenuMaxHeight] = useState(320);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sessionUsesMixRange, setSessionUsesMixRange] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [remaining, setRemaining] = useState(30);
  const [correct, setCorrect] = useState(0);
  const [incorrect, setIncorrect] = useState(0);
  const [problem, setProblem] = useState<Problem>(() => makeProblem(initialSettings));
  const [answer, setAnswer] = useState("");
  const rangeButtonRef = useRef<HTMLButtonElement>(null);
  const rangeControlRef = useRef<HTMLDivElement>(null);
  const rangeMenuRef = useRef<HTMLDivElement>(null);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const timerControlRef = useRef<HTMLDivElement>(null);
  const timerMenuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem("masikov-settings", JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!openTimer && !openRange) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (openTimer && timerControlRef.current && !timerControlRef.current.contains(event.target as Node)) {
        setOpenTimer(false);
      }
      if (openRange && rangeControlRef.current && !rangeControlRef.current.contains(event.target as Node)) {
        setOpenRange(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenTimer(false);
        setOpenRange(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openRange, openTimer]);

  useEffect(() => {
    const menu = timerMenuRef.current;
    if (!openTimer || !menu) return;
    const selectedIndex = answerTimeOptions.findIndex((option) => option.value === settings.answerTime);
    const rowHeight = 40;
    if (timerMenuDirection === "up") {
      const reversedIndex = answerTimeOptions.length - 1 - Math.max(0, selectedIndex);
      menu.scrollTop = Math.max(0, reversedIndex * rowHeight - (menu.clientHeight - rowHeight));
    } else {
      menu.scrollTop = Math.max(0, selectedIndex * rowHeight);
    }
  }, [openTimer, settings.answerTime, timerMenuDirection]);

  useEffect(() => {
    if (!started || paused) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
      if (settings.answerTime !== null) {
        setRemaining((value) => {
          if (value <= 1) {
            setIncorrect((count) => count + 1);
             setProblem(makeProblem(settings, sessionUsesMixRange));
            setAnswer("");
            return settings.answerTime ?? 30;
          }
          return value - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, paused, settings, sessionUsesMixRange]);

  const currentRange = selectedTab === "mix" ? settings.mixRange : settings.ranges[selectedTab];
  const currentRangeLabel = rangeOptions.find((option) => option.id === currentRange)?.display ?? "1.1";
  const answerDuration = settings.answerTime ?? 30;
  const progress = settings.answerTime === null ? 1 : Math.max(0, Math.min(1, remaining / answerDuration));
  const enabledOperationCount = operations.filter((operation) => settings.enabled[operation]).length;
  const hasEnabledOperation = enabledOperationCount > 0;

  useEffect(() => {
    const menu = rangeMenuRef.current;
    if (!openRange || !menu) return;
    const selectedIndex = rangeMenuOptions.findIndex((option) => option.id === currentRange);
    const rowHeight = 40;
    if (menuDirection === "up") {
      const reversedIndex = rangeMenuOptions.length - 1 - Math.max(0, selectedIndex);
      menu.scrollTop = Math.max(0, reversedIndex * rowHeight - (menu.clientHeight - rowHeight));
    } else {
      menu.scrollTop = Math.max(0, selectedIndex * rowHeight);
    }
  }, [currentRange, menuDirection, openRange]);

  function toggleSettings() {
    setSettingsOpen((open) => !open);
    setOpenRange(false);
    setOpenTimer(false);
  }
  function updateSettings(next: SettingsState) {
    setSettings(next);
  }
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    updateSettings({ ...settings, enabled });
  }
  function openRangeMenu() {
    if (!openRange && rangeButtonRef.current) {
      const rect = rangeButtonRef.current.getBoundingClientRect();
      const headerHeight = 52;
      const optionsHeight = rangeMenuOptions.length * 40;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < headerHeight + optionsHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setMenuDirection(openUp ? "up" : "down");
      setRangeMenuMaxHeight(Math.max(120, Math.min(optionsHeight, availableSpace - headerHeight - 8)));
    }
    setOpenTimer(false);
    setOpenRange((open) => !open);
  }
  function openTimerMenu() {
    if (!openTimer && timerButtonRef.current) {
      const rect = timerButtonRef.current.getBoundingClientRect();
      const menuHeaderHeight = 52;
      const optionsHeight = 320;
      const menuHeight = menuHeaderHeight + optionsHeight;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setTimerMenuDirection(openUp ? "up" : "down");
      setTimerMenuMaxHeight(Math.max(120, Math.min(optionsHeight, availableSpace - menuHeaderHeight - 8)));
    }
    setOpenRange(false);
    setOpenTimer((open) => !open);
  }
  function selectRange(range: RangeKey) {
    if (selectedTab === "mix") updateSettings({ ...settings, mixRange: range });
    else updateSettings({ ...settings, ranges: { ...settings.ranges, [selectedTab]: range } });
    setOpenRange(false);
  }
  function selectAnswerTime(value: number | null) {
    updateSettings({ ...settings, answerTime: value });
    setOpenTimer(false);
  }
  function startSession() {
    if (started) {
      setPaused(false);
      return;
    }
    if (!hasEnabledOperation) return;
    const useMixRange = selectedTab === "mix";
    setSessionUsesMixRange(useMixRange);
    setProblem(makeProblem(settings, useMixRange));
    setCorrect(0);
    setIncorrect(0);
    setElapsed(0);
    setRemaining(settings.answerTime ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }
  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || !started || paused) return;
    const isCorrect = Number(answer) === problem.answer;
    if (isCorrect) setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);
    setProblem(makeProblem(settings, sessionUsesMixRange));
    setAnswer("");
    setRemaining(settings.answerTime ?? 30);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  return (
    <main className="memory-page">
      <header className="topbar">
        <div className="brand" data-testid="text-brand">Masikov</div>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active" data-testid="text-nav-math">Математика</span>
          <span className="nav-item" data-testid="text-nav-help">Справка</span>
          <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
        </nav>
        <span className="login-label" data-testid="text-login">Войти</span>
      </header>
      <section className="control-strip" aria-label="Управление тренировкой">
        <div className="strip-left">
          <button className="icon-button" onClick={toggleSettings} aria-label="Настройки" data-testid="button-settings">
            <Settings size={19} strokeWidth={2.5} />
          </button>
          <div className="session-clock" data-testid="text-session-time">
            <span>{formatClock(elapsed)}</span>
            <button className="play-toggle" disabled={!hasEnabledOperation} aria-label={paused || !started ? "Запустить" : "Пауза"} data-testid="button-session-toggle" onClick={() => {
              if (!started || paused) startSession();
              else setPaused(true);
            }}>
              {started && !paused ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            </button>
          </div>
        </div>
        <span className="hint-label" data-testid="text-hint">Подсказка</span>
        <div />
      </section>

      {settingsOpen ? (
        <section className="settings-stage" data-testid="panel-settings">
          <div className="tabs" role="tablist" aria-label="Операции">
            {tabs.map((tab) => (
              <button key={tab.id} role="tab" aria-selected={selectedTab === tab.id} className={`tab ${selectedTab === tab.id ? "selected" : ""}`} onClick={() => { setSelectedTab(tab.id); setOpenRange(false); setOpenTimer(false); }} data-testid={`tab-${tab.id}`}>
                {tab.label}
              </button>
            ))}
          </div>
          <div className="setting-band">
            <span>Выбор режима</span>
            <span className="save-state" data-testid="status-saved">Сохранено</span>
          </div>
          {selectedTab === "mix" ? (
            <>
              <div className="setting-row"><span>Операции в миксе</span></div>
              {operations.map((operation) => (
                <div className="setting-row" key={operation}>
                  <span>{operationNames[operation]}</span>
                  <button className={`switch ${settings.enabled[operation] ? "on" : ""}`} role="switch" aria-checked={settings.enabled[operation]} aria-label={`Включить: ${operationNames[operation]}`} disabled={settings.enabled[operation] && enabledOperationCount === 1} data-testid={`switch-${operation}`} onClick={() => toggleOperation(operation)} />
                </div>
              ))}
            </>
          ) : (
            <div className="setting-row">
              <span>{operationNames[selectedTab]}</span>
              <button className={`switch ${settings.enabled[selectedTab] ? "on" : ""}`} role="switch" aria-checked={settings.enabled[selectedTab]} aria-label={`Включить: ${operationNames[selectedTab]}`} disabled={settings.enabled[selectedTab] && enabledOperationCount === 1} data-testid={`switch-${selectedTab}`} onClick={() => toggleOperation(selectedTab)} />
            </div>
          )}
          <div className="section-caption">Настройка чисел</div>
          <div className="setting-row">
            <span>{selectedTab === "mix" ? "Общий диапазон" : operationNames[selectedTab]}</span>
            <div className={`range-control ${openRange ? "menu-open" : ""}`} ref={rangeControlRef}>
              <button
                ref={rangeButtonRef}
                className={`select-trigger ${openRange ? `open ${menuDirection}` : ""}`}
                type="button"
                aria-label="Разрядность"
                aria-expanded={openRange}
                aria-haspopup="listbox"
                onClick={openRangeMenu}
                data-testid="button-range-menu"
              >
                <span>{currentRangeLabel}</span>
                {openRange ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
              {openRange && (
                <div className={`select-menu ${menuDirection}`} data-testid="menu-ranges">
                  <div className="select-menu-header">
                    <span>Выбрать разрядность</span>
                    <button
                      className="select-menu-close"
                      type="button"
                      aria-label="Закрыть выбор разрядности"
                      onClick={() => setOpenRange(false)}
                      data-testid="button-close-range-menu"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div
                    ref={rangeMenuRef}
                    className="select-options-list"
                    style={{ maxHeight: rangeMenuMaxHeight }}
                    role="listbox"
                    aria-label="Разрядность"
                    data-testid="list-ranges"
                  >
                    {(menuDirection === "up" ? [...rangeMenuOptions].reverse() : rangeMenuOptions).map((option) => (
                      <button
                        className="select-option"
                        key={option.id}
                        type="button"
                        role="option"
                        aria-selected={currentRange === option.id}
                        onClick={() => selectRange(option.id)}
                        data-testid={`option-range-${option.id}`}
                      >
                        <span>{option.label}</span>
                        {currentRange === option.id && <Check size={17} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="section-caption">Регулировка времени</div>
          <div className="timer-row">
            <div className="timer-copy">
              Таймер
              <div className="timer-note">Выберите для себя время или отключите его</div>
            </div>
            <div className={`settings-timer ${openTimer ? "menu-open" : ""}`} ref={timerControlRef}>
              <button
                ref={timerButtonRef}
                className={`select-trigger ${openTimer ? `open ${timerMenuDirection}` : ""}`}
                type="button"
                aria-label="Время ответа"
                aria-expanded={openTimer}
                aria-haspopup="listbox"
                onClick={openTimerMenu}
                data-testid="button-answer-timer"
              >
                <span>{settings.answerTime === null ? "Отключить" : `${settings.answerTime}сек`}</span>
                {openTimer ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
              {openTimer && (
                <div
                  className={`select-menu ${timerMenuDirection}`}
                  data-testid="menu-answer-times"
                >
                  <div className="select-menu-header">
                    <span>Выбрать время</span>
                    <button
                      className="select-menu-close"
                      type="button"
                      aria-label="Закрыть выбор времени"
                      onClick={() => setOpenTimer(false)}
                      data-testid="button-close-timer-menu"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div
                    ref={timerMenuRef}
                    className="select-options-list"
                    style={{ maxHeight: timerMenuMaxHeight }}
                    role="listbox"
                    aria-label="Время ответа"
                    data-testid="list-answer-times"
                  >
                    {(timerMenuDirection === "up" ? [...answerTimeOptions].reverse() : answerTimeOptions).map((option) => (
                      <button
                        className="select-option"
                        key={option.value ?? "off"}
                        type="button"
                        role="option"
                        aria-selected={settings.answerTime === option.value}
                        onClick={() => selectAnswerTime(option.value)}
                        data-testid={`option-answer-time-${option.value ?? "off"}`}
                      >
                        <span>{option.label}</span>
                        {settings.answerTime === option.value && <Check size={17} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="close-row">
            <button className="primary-button close-button" onClick={toggleSettings} data-testid="button-close-settings">Закрыть</button>
          </div>
        </section>
      ) : started ? (
        <section className="center-stage exercise" data-testid="panel-exercise">
          <div className="scoreline" data-testid="text-score">
            <span>Верно: {correct}</span><span>Неверно: {incorrect}</span>
          </div>
          <div className="problem" data-testid="text-problem">
            {problem.left} {problem.operation === "addition" ? "+" : problem.operation === "subtraction" ? "−" : problem.operation === "multiplication" ? "×" : "÷"} {problem.right}
          </div>
          <form className="answer-form" onSubmit={submitAnswer}>
            <input ref={inputRef} className="answer-input" type="number" inputMode="numeric" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="=?" aria-label="Ваш ответ" disabled={paused} autoComplete="off" data-testid="input-answer" />
          </form>
          {settings.answerTime !== null && <div className="countdown-track" aria-label="Осталось времени"><div className="countdown-fill" style={{ transform: `scaleX(${progress})` }} data-testid="progress-answer-time" /></div>}
        </section>
      ) : (
        <section className="center-stage start-stage">
          <button className="primary-button" onClick={startSession} disabled={!hasEnabledOperation} data-testid="button-start">Начать</button>
        </section>
      )}
    </main>
  );
}

export function Current() {
  return <App />;
}
