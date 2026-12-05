import { useMemo, useState, type PointerEvent } from "react";
import { Check, ChevronDown, ChevronUp, X } from "lucide-react";
import "./_group.css";
import "./AdditionSetup.css";

type Operation = "addition" | "subtraction" | "multiplication" | "division";
type RangeKey = "off" | "1-9" | "10-99" | "100-999" | "1000-9999";
type Carry = "any" | "no" | "yes";
type TaskKind = "sum" | "missing";

const tabs: { id: Operation; label: string }[] = [
  { id: "addition", label: "Сложение" },
  { id: "subtraction", label: "Вычитание" },
  { id: "multiplication", label: "Умножение" },
  { id: "division", label: "Деление" },
];
const ranges: { id: RangeKey; label: string; detail: string }[] = [
  { id: "off", label: "Все разрядности", detail: "Разные разрядности чередуются · 1 – 9 999" },
  { id: "1-9", label: "Однозначные числа", detail: "От 1 до 9" },
  { id: "10-99", label: "Двузначные числа", detail: "От 10 до 99" },
  { id: "100-999", label: "Трёхзначные числа", detail: "От 100 до 999" },
  { id: "1000-9999", label: "Четырёхзначные числа", detail: "От 1 000 до 9 999" },
];
const timers: (number | null)[] = [null, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

function makePreview(range: RangeKey, carry: Carry, kind: TaskKind, addends: number) {
  const digits = range === "1-9" ? 1 : range === "10-99" ? 2 : range === "100-999" ? 3 : range === "1000-9999" ? 4 : 2;
  const power = 10 ** (digits - 1);
  if (kind === "missing") {
    if (digits === 1) {
      return carry === "yes" ? "8 + ? = 15" : carry === "no" ? "2 + ? = 7" : "3 + ? = 8";
    }
    const left = carry === "yes" ? 27 * power / 10 : carry === "no" ? 23 * power / 10 : 34 * power / 10;
    const result = carry === "yes" ? 63 * power / 10 : carry === "no" ? 57 * power / 10 : 79 * power / 10;
    return `${left} + ? = ${result}`;
  }
  if (digits === 1) {
    const first = carry === "yes" ? [8, 7] : carry === "no" ? [3, 4] : [5, 2];
    if (addends === 2) return `${first[0]} + ${first[1]} = ?`;
    if (carry === "no") return addends === 3 ? "3 + 4 + 1 = ?" : "1 + 2 + 3 + 1 = ?";
    return addends === 3 ? `${first[0]} + ${first[1]} + 1 = ?` : `${first[0]} + ${first[1]} + 1 + 2 = ?`;
  }
  const first = carry === "yes" ? [27, 36] : carry === "no" ? [23, 14] : [34, 25];
  const factor = power / 10;
  const values = addends === 2 ? first : carry === "no"
    ? addends === 3 ? [...first, 12] : [...first, 10, 11]
    : addends === 3 ? [...first, 12] : [...first, 12, 11];
  return `${values.map((value) => value * factor).join(" + ")} = ?`;
}

function getCarryNote(range: RangeKey, carry: Carry) {
  if (carry === "any") return "Могут встретиться примеры с переносом и без.";
  const samples: Record<RangeKey, { no: string; yes: string }> = {
    off: { no: "23 + 14 = 37", yes: "28 + 17 = 45" },
    "1-9": { no: "3 + 4 = 7", yes: "8 + 7 = 15" },
    "10-99": { no: "23 + 14 = 37", yes: "28 + 17 = 45" },
    "100-999": { no: "213 + 145 = 358", yes: "286 + 175 = 461" },
    "1000-9999": { no: "2 134 + 1 245 = 3 379", yes: "2 867 + 1 755 = 4 622" },
  };
  return carry === "no"
    ? `Без переноса: ${samples[range].no}.`
    : `С переносом: ${samples[range].yes}.`;
}

function EquationPreview({ expression }: { expression: string }) {
  const [left, right = ""] = expression.split(" = ");
  const terms = left.split(" + ");
  return (
    <div className="as-equation" aria-label={expression}>
      {terms.map((term, index) => (
        <span className="as-equation-part" key={`${term}-${index}`}>
          {term === "?" ? <span className="as-answer-slot">?</span> : <span>{term}</span>}
          {index < terms.length - 1 && <span className="as-equation-operator">+</span>}
        </span>
      ))}
      <span className="as-equation-part">
        <span className="as-equation-operator">=</span>
        {right === "?" ? <span className="as-answer-slot">?</span> : <span>{right}</span>}
      </span>
    </div>
  );
}

export function AdditionSetup() {
  const [selectedTab, setSelectedTab] = useState<Operation>("addition");
  const [enabled, setEnabled] = useState<Record<Operation, boolean>>({
    addition: true, subtraction: true, multiplication: true, division: true,
  });
  const [rangesByOperation, setRangesByOperation] = useState<Record<Operation, RangeKey>>({
    addition: "off", subtraction: "off", multiplication: "off", division: "off",
  });
  const [timerByOperation, setTimerByOperation] = useState<Record<Operation, number | null>>({
    addition: null, subtraction: null, multiplication: null, division: null,
  });
  const [openRange, setOpenRange] = useState(false);
  const [openTimer, setOpenTimer] = useState(false);
  const [kind, setKind] = useState<TaskKind>("sum");
  const [carry, setCarry] = useState<Carry>("any");
  const [addends, setAddends] = useState(2);
  const [custom, setCustom] = useState(() => new URLSearchParams(window.location.search).get("details") === "open");
  const [customExpanded, setCustomExpanded] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const preview = useMemo(() => makePreview(rangesByOperation.addition, carry, kind, addends), [rangesByOperation.addition, carry, kind, addends]);
  const activeRange = ranges.find((range) => range.id === rangesByOperation[selectedTab]) ?? ranges[0];

  function useMixed() {
    setCustom(false);
    setCustomExpanded(false);
  }
  function useCustom() {
    setCustom(true);
    setCustomExpanded(true);
  }
  function resetCustom() {
    setCarry("any");
    setKind("sum");
    setAddends(2);
  }
  function closeMenusOutside(event: PointerEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (!target.closest(".range-control")) setOpenRange(false);
    if (!target.closest(".settings-timer")) setOpenTimer(false);
  }

  return (
    <main className="addition-setup" onPointerDown={closeMenusOutside}>
      <div className="as-frame">
        <header className="as-heading">
          <span className="as-brand">Masikov</span>
          <span className="as-heading-label">Настройки тренировки</span>
        </header>
        {settingsOpen ? (
          <section className="as-panel" aria-label="Настройки тренировки">
            <div className="as-tabs" role="tablist" aria-label="Операции">
              {tabs.map((tab) => (
                <button
                  className="as-tab"
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selectedTab === tab.id}
                  onClick={() => {
                    setSelectedTab(tab.id);
                    setOpenRange(false);
                    setOpenTimer(false);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="as-mode-band"><span>Режим тренировки</span></div>
            <div className="as-enabled-row">
              <span>{enabled[selectedTab] ? "Режим включён" : "Режим выключен"}</span>
              <button
                className="as-switch"
                type="button"
                role="switch"
                aria-label={`${enabled[selectedTab] ? "Выключить" : "Включить"} режим: ${tabs.find((tab) => tab.id === selectedTab)?.label}`}
                aria-checked={enabled[selectedTab]}
                onClick={() => setEnabled((current) => ({ ...current, [selectedTab]: !current[selectedTab] }))}
              />
            </div>

            {selectedTab === "addition" && (
              <section className="as-section" aria-labelledby="as-example-title">
                <div className="as-section-title">
                  <strong id="as-example-title">Какие примеры решать</strong>
                  <span>Можно оставить как есть или настроить</span>
                </div>
                <div className="as-mode-choice" role="radiogroup" aria-label="Тип примеров">
                  <label className="as-choice" data-active={!custom}>
                    <input type="radio" name="addition-mode" checked={!custom} onChange={useMixed} />
                    <span className="as-radio" aria-hidden="true" />
                    <span className="as-choice-copy">
                      <b>Смешанные примеры</b>
                      <small>Суммы и пропущенное число; с переносом и без</small>
                    </span>
                  </label>
                  <label className="as-choice" data-active={custom}>
                    <input type="radio" name="addition-mode" checked={custom} onChange={useCustom} />
                    <span className="as-radio" aria-hidden="true" />
                    <span className="as-choice-copy">
                      <b>Настроить примеры</b>
                      <small>Выберите, что именно тренировать</small>
                    </span>
                  </label>
                </div>
                {custom && customExpanded && (
                  <div className="as-custom">
                    <div className="as-custom-head">
                      <strong>Настройка примеров</strong>
                      <div className="as-custom-actions">
                        <button className="as-reset" type="button" onClick={() => setCustomExpanded(false)} aria-expanded={customExpanded}>Свернуть</button>
                        <button className="as-reset" type="button" onClick={resetCustom}>Сбросить</button>
                      </div>
                    </div>
                    <span className="as-control-label">Перенос через разряд</span>
                    <div className="as-segment" role="group" aria-label="Перенос через разряд">
                      <button type="button" aria-pressed={carry === "any"} onClick={() => setCarry("any")}>Любые</button>
                      <button type="button" aria-pressed={carry === "no"} onClick={() => setCarry("no")}>Без переноса</button>
                      <button type="button" aria-pressed={carry === "yes"} onClick={() => setCarry("yes")}>С переносом</button>
                    </div>
                    <p className="as-carry-example">{getCarryNote(rangesByOperation.addition, carry)}</p>
                    <span className="as-control-label">Что найти</span>
                    <div className="as-segment" role="group" aria-label="Что найти">
                      <button type="button" aria-pressed={kind === "sum"} onClick={() => setKind("sum")}>Сумму</button>
                      <button type="button" aria-pressed={kind === "missing"} onClick={() => setKind("missing")}>Пропущенное число</button>
                    </div>
                    {kind === "sum" && (
                      <>
                        <span className="as-control-label">Сколько чисел складывать</span>
                        <div className="as-segment" role="group" aria-label="Количество слагаемых">
                          {[2, 3, 4].map((count) => (
                            <button key={count} type="button" aria-pressed={addends === count} onClick={() => setAddends(count)}>
                              {count} слагаемых
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <div className="as-example" aria-live="polite">
                      <div className="as-example-heading">
                        <span className="as-example-copy">
                          <b>Пример для решения</b>
                          <span>{kind === "missing" ? "Найдите число вместо вопроса" : `${addends} слагаемых · ${carry === "yes" ? "с переносом" : carry === "no" ? "без переноса" : "перенос возможен"}`}</span>
                        </span>
                        <span className="as-answer-hint">Ответ — вместо ?</span>
                      </div>
                      <EquationPreview expression={preview} />
                    </div>
                  </div>
                )}
                {custom && !customExpanded && (
                  <button className="as-collapse" type="button" onClick={() => setCustomExpanded(true)}>Показать настройки примеров</button>
                )}
                {!custom && (
                  <div className="as-example" aria-live="polite">
                    <div className="as-example-heading">
                      <span className="as-example-copy"><b>Пример для решения</b><span>Виды заданий будут чередоваться</span></span>
                      <span className="as-answer-hint">Ответ — вместо ?</span>
                    </div>
                    <EquationPreview expression={makePreview(rangesByOperation.addition, "any", "sum", 2)} />
                  </div>
                )}
              </section>
            )}

            <div className="section-caption number-range-caption">
              <div className="section-caption-copy">
                <span className="number-range-title">Настройка чисел</span>
                <span className="section-caption-note">Выберите диапазон чисел для примеров</span>
              </div>
            </div>
            <div className="setting-row">
              <div className="range-setting-copy">
                <span>{tabs.find((tab) => tab.id === selectedTab)?.label}</span>
              </div>
              <div className={`range-control ${openRange ? "menu-open" : ""}`}>
                <button
                  className={`select-trigger ${openRange ? "open down" : ""}`}
                  type="button"
                  aria-label="Диапазон чисел"
                  aria-expanded={openRange}
                  aria-haspopup="listbox"
                  onClick={() => {
                    setOpenRange((open) => !open);
                    setOpenTimer(false);
                  }}
                >
                  <span>{activeRange.label}</span>
                  {openRange ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </button>
                {openRange && (
                  <div className="select-menu down">
                    <div className="select-menu-header">
                      <span>Выберите диапазон чисел</span>
                      <button className="select-menu-close" type="button" aria-label="Закрыть выбор диапазона" onClick={() => setOpenRange(false)}>
                        <X size={18} />
                      </button>
                    </div>
                    <div className="select-options-list" role="listbox" aria-label="Диапазон чисел" style={{ maxHeight: 300 }}>
                      {ranges.map((range) => (
                        <button
                          className="select-option range-option"
                          key={range.id}
                          type="button"
                          role="option"
                          aria-selected={rangesByOperation[selectedTab] === range.id}
                          onClick={() => {
                            setRangesByOperation((current) => ({ ...current, [selectedTab]: range.id }));
                            setOpenRange(false);
                          }}
                        >
                          <span className="range-option-copy">
                            <span className="range-option-title">{range.label}</span>
                            <span className="range-option-description">{range.detail}</span>
                          </span>
                          {rangesByOperation[selectedTab] === range.id && <Check size={17} aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="section-caption">
              <span>Время на ответ</span>
            </div>
            <div className="timer-row">
              <div className="timer-copy">
                Таймер
                <div className="timer-note">
                  У каждой вкладки своё время. При выключенном таймере в этой категории отсчёта нет; в другой применяется её настройка.
                </div>
              </div>
              <div className={`settings-timer ${openTimer ? "menu-open" : ""}`}>
                <button
                  className={`select-trigger ${openTimer ? "open down" : ""}`}
                  type="button"
                  aria-label={`Время ответа: ${tabs.find((tab) => tab.id === selectedTab)?.label}`}
                  aria-expanded={openTimer}
                  aria-haspopup="listbox"
                  onClick={() => {
                    setOpenTimer((open) => !open);
                    setOpenRange(false);
                  }}
                >
                  <span>{timerByOperation[selectedTab] === null ? "Отключить" : `${timerByOperation[selectedTab]} сек`}</span>
                  {openTimer ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </button>
                {openTimer && (
                  <div className="select-menu down">
                    <div className="select-menu-header">
                      <span>Выбрать время</span>
                      <button className="select-menu-close" type="button" aria-label="Закрыть выбор времени" onClick={() => setOpenTimer(false)}>
                        <X size={18} />
                      </button>
                    </div>
                    <div className="select-options-list" role="listbox" aria-label="Время на ответ" style={{ maxHeight: 300 }}>
                      {timers.map((time) => (
                        <button
                          className="select-option"
                          key={time ?? "off"}
                          type="button"
                          role="option"
                          aria-selected={timerByOperation[selectedTab] === time}
                          onClick={() => {
                            setTimerByOperation((current) => ({ ...current, [selectedTab]: time }));
                            setOpenTimer(false);
                          }}
                        >
                          <span>{time === null ? "Отключить" : `${time} сек`}</span>
                          {timerByOperation[selectedTab] === time && <Check size={17} aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="as-actions">
              <button className="as-close" type="button" onClick={() => setSettingsOpen(false)}>Закрыть</button>
            </div>
          </section>
        ) : (
          <section className="as-panel">
            <div className="as-mode-band"><span>Режим тренировки</span></div>
            <div className="as-enabled-row">
              <span>{enabled[selectedTab] ? "Режим включён" : "Режим выключен"}</span>
              <button className="as-switch" type="button" role="switch" aria-checked={enabled[selectedTab]} aria-label="Переключить режим" onClick={() => setEnabled((current) => ({ ...current, [selectedTab]: !current[selectedTab] }))} />
            </div>
            <button className="as-close" style={{ width: "100%", marginTop: 16 }} type="button" onClick={() => setSettingsOpen(true)}>Открыть настройки</button>
          </section>
        )}
      </div>
    </main>
  );
}

export default AdditionSetup;
