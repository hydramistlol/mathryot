import { Sheet, usePhone } from "../components/phone";
import { useState, useRef, useEffect, useLayoutEffect, type CSSProperties, type RefObject } from "react";
import { Clock3, ChevronDown, Check, X } from "lucide-react";
import { operationNames, answerTimeOptions, type SettingsState } from "./settings";
import type { Operation } from "../lib/arithmetic-generator";

export function TimerSettings({
  settings,
  selectedTab,
  settingsActionsRef,
  setDraftSettings,
}: {
  settings: SettingsState;
  selectedTab: Operation;
  settingsActionsRef: RefObject<HTMLDivElement | null>;
  setDraftSettings: (next: SettingsState) => void;
}) {
  const phone = usePhone();
  const [openTimer, setOpenTimer] = useState(false);
  const [timerMenuDirection, setTimerMenuDirection] = useState<"up" | "down">("down");
  const [timerMenuMaxHeight, setTimerMenuMaxHeight] = useState(320);
  const timerButtonRef = useRef<HTMLButtonElement>(null);
  const timerControlRef = useRef<HTMLDivElement>(null);
  const timerMenuRef = useRef<HTMLDivElement>(null);
  // Клик вне меню закрывает его, а касание в начале свайпа — нет.
  useEffect(() => {
    if (!openTimer) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      const control = timerControlRef.current;
      if (control && event.target instanceof Node && !control.contains(event.target)) {
        setOpenTimer(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (timerControlRef.current?.contains(document.activeElement)) {
        timerButtonRef.current?.focus({ preventScroll: true });
      }
      setOpenTimer(false);
    };

    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openTimer]);

  // При открытии помещает выбранное время в видимую часть меню.
  useLayoutEffect(() => {
    const menu = timerMenuRef.current;
    const selected = menu?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!openTimer || !menu || !selected) return;
    menu.scrollTop = Math.max(0, selected.offsetTop - (menu.clientHeight - selected.offsetHeight) / 2);
    selected.focus({ preventScroll: true });
  }, [openTimer]);

  /** Открывает или закрывает список времени ответа с учётом свободного места на экране. */
  function openTimerMenu() {
    if (!openTimer && timerButtonRef.current && !window.matchMedia("(max-width: 760px)").matches) {
      const rect = timerButtonRef.current.getBoundingClientRect();
      const menuHeaderHeight = 62;
      const numberOfRows = 1 + Math.ceil(answerTimeOptions.filter(({ value }) => value !== null).length / 3);
      const optionsHeight = numberOfRows * 44 + (numberOfRows - 1) * 4;
      const menuHeight = menuHeaderHeight + optionsHeight;
      const actionsTop = settingsActionsRef.current?.getBoundingClientRect().top ?? window.innerHeight;
      const spaceBelow = Math.min(window.innerHeight, actionsTop) - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const availableSpace = openUp ? spaceAbove : spaceBelow;
      setTimerMenuDirection(openUp ? "up" : "down");
      setTimerMenuMaxHeight(Math.max(44, Math.min(optionsHeight, availableSpace - menuHeaderHeight - 8)));
    }

    setOpenTimer((open) => !open);
  }

  /** Обновляет лимит времени выбранного действия в черновике. */
  function selectAnswerTime(value: number | null) {
    setDraftSettings({ ...settings, answerTimes: { ...settings.answerTimes, [selectedTab]: value } });
    setOpenTimer(false);
    timerButtonRef.current?.focus({ preventScroll: true });
  }

  const options = (
    <div
      id="timer-picker-list"
      ref={timerMenuRef}
      className="timer-picker-options"
      style={{ "--timer-options-height": `${timerMenuMaxHeight}px` } as CSSProperties}
      role="listbox"
      aria-label="Время ответа"
      data-testid="list-answer-times"
    >
      {answerTimeOptions.map(({ value, label }) => (
        <button
          className={value === null ? "timer-picker-option timer-picker-off" : "timer-picker-option"}
          key={value ?? "off"}
          type="button"
          role="option"
          aria-selected={settings.answerTimes[selectedTab] === value}
          onClick={() => selectAnswerTime(value)}
          data-testid={`option-answer-time-${selectedTab}-${value ?? "off"}`}
        >
          <span>{value === null ? "Без таймера" : label}</span>
          {settings.answerTimes[selectedTab] === value && <Check size={14} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
  return (
    <section className="addition-panel timer-settings-panel" aria-labelledby="timer-settings-title">
      <div className="timer-row arithmetic-setting-row">
        <div className="timer-copy">
          <h2 className="timer-title" id="timer-settings-title">
            Лимит на пример
          </h2>
          <p className="arithmetic-setting-description">
            {selectedTab === "multiplication"
              ? "Сколько времени даётся на ответ в каждом примере"
              : "Время на один ответ для выбранной категории."}
            {" "}Изменение лимита действует со следующего примера.
          </p>
        </div>
        <div className={`settings-timer ${openTimer ? "menu-open" : ""}`} ref={timerControlRef}>
          <button
            ref={timerButtonRef}
            className="timer-picker-trigger"
            type="button"
            aria-label={`Время ответа: ${operationNames[selectedTab]}, ${settings.answerTimes[selectedTab] === null ? "без таймера" : `${settings.answerTimes[selectedTab]} сек`}`}
            aria-expanded={openTimer}
            aria-haspopup="listbox"
            aria-controls={openTimer ? "timer-picker-list" : undefined}
            onClick={openTimerMenu}
            data-testid="button-answer-timer"
          >
            <Clock3 size={16} aria-hidden="true" />
            <span>
              {settings.answerTimes[selectedTab] === null
                ? "Без таймера"
                : `${settings.answerTimes[selectedTab]} сек`}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {openTimer && phone ? (
            <Sheet title="Время на пример" close={() => setOpenTimer(false)} testId="button-close-timer-menu">
              <div data-testid="menu-answer-times">{options}</div>
            </Sheet>
          ) : openTimer && (
            <div className={`timer-picker-menu ${timerMenuDirection}`} data-testid="menu-answer-times">
              <div className="timer-picker-heading">
                <span>Время на пример</span>
                <button
                  type="button"
                  aria-label="Закрыть выбор времени"
                  onClick={() => {
                    setOpenTimer(false);
                    timerButtonRef.current?.focus({ preventScroll: true });
                  }}
                  data-testid="button-close-timer-menu"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              {options}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
