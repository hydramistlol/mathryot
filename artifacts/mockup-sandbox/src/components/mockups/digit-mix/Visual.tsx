import { Fragment, useState } from "react";
import { Check, Shuffle } from "lucide-react";
import "./_group.css";
import "./_preview.css";
import "./Visual.css";

// Isolated design prototype. No storage or changes to the live arithmetic app.
export function Visual() {
  const [count, setCount] = useState(2);
  const [different, setDifferent] = useState(true);
  const [digits, setDigits] = useState([3, 4]);
  const ordered = [...digits].sort((a, b) => a - b);
  const patterns = count === 2
    ? [[ordered[0], ordered[1]], [ordered.at(-1)!, ordered.at(-2)!]]
    : ordered.length === 2
      ? [[ordered[0], ordered[1], ordered[0]], [ordered[1], ordered[0], ordered[1]]]
      : [[ordered[0], ordered[1], ordered[2]], [ordered.at(-1)!, ordered.at(-2)!, ordered[0]]];
  const samples: Record<number, number[]> = {
    1: [3, 5, 2], 2: [24, 31, 12], 3: [437, 258, 124], 4: [2741, 4162, 1324],
  };
  return (
    <main className="memory-page masikov-refined digit-preview">
      <section className="digit-preview-panel">
        <div className="digit-count">
          <span>Сколько чисел складывать</span>
          <div className="addition-control-options" role="group" aria-label="Количество слагаемых">
            {[2, 3].map(value => <button key={value} type="button" className="addition-option-button" aria-pressed={count === value} onClick={() => setCount(value)}>{value} слагаемых</button>)}
          </div>
        </div>
        <div className="section-caption number-range-caption">
          <div className="section-caption-copy">
            <span className="number-range-title">Числа для примеров</span>
            <span className="section-caption-note">Выберите диапазон</span>
          </div>
        </div>
        <div className="digit-mode">
          <span className="addition-control-label">Разрядность в примере</span>
          <div className="addition-control-options" role="group" aria-label="Разрядность в примере">
            <button className="addition-option-button" type="button" aria-pressed={!different} onClick={() => setDifferent(false)}>Одинаковая</button>
            <button className="addition-option-button" type="button" aria-pressed={different} onClick={() => setDifferent(true)}>Разная</button>
          </div>
        </div>
        {different ? <>
          <div className="digit-width-row">
            <span className="digit-width-label">Сложение</span>
            <div className="digit-cards" role="group" aria-label="Доступные разрядности">
              {[1, 2, 3, 4].map(value => {
                const selected = digits.includes(value);
                return <button className="digit-card" type="button" key={value} aria-pressed={selected} disabled={selected && digits.length <= 2} onClick={() => setDigits(selected ? digits.filter(digit => digit !== value) : [...digits, value])}>
                  <span className="digit-check">{selected && <Check size={11} />}</span>
                  <strong>{({ 1: "7", 2: "24", 3: "437", 4: "2741" })[value as 1 | 2 | 3 | 4]}</strong>
                  <small>{value} {value === 1 ? "разряд" : "разряда"}</small>
                </button>;
              })}
            </div>
          </div>
          <div className="digit-result">
            <div className="digit-result-heading">
              <span>Образец задания</span>
              <span><Shuffle size={12} />Порядок случайный</span>
            </div>
            <div className="digit-result-list">
              {patterns.map((pattern, row) => <div key={row} className={`digit-expression ${count === 3 ? "is-three" : ""}`}>
                {pattern.map((length, index) => <Fragment key={index}>
                  {index > 0 && <i>+</i>}
                  <span className="digit-term" data-digits={length}>{samples[length][count === 2 ? 0 : index].toLocaleString("ru-RU")}</span>
                </Fragment>)}
                <i>= ?</i>
              </div>)}
            </div>
          </div>
        </> : <div className="digit-example-same">{Array.from({ length: count }, (_, index) => samples[1][index]).join(" + ")} = ?</div>}
      </section>
    </main>
  );
}
