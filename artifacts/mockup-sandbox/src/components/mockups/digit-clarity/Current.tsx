import { useState } from "react";
import { Check, Shuffle } from "lucide-react";
import "./_group.css";

const digitSamples: Record<number, number[]> = {
  1: [7, 5, 2],
  2: [24, 31, 12],
  3: [437, 258, 124],
  4: [2741, 4162, 1324],
};

const digitLabels: Record<number, string> = {
  1: "Однозначные",
  2: "Двузначные",
  3: "Трёхзначные",
  4: "Четырёхзначные",
};

function makePatterns(selectedDigits: number[], addends: 2 | 3) {
  const ordered = [3, 2, 4, 1].filter((digits) => selectedDigits.includes(digits));
  const first = Array.from({ length: addends }, (_, index) => ordered[index % ordered.length]);
  let second: number[];

  if (ordered.length === 2 && addends === 3) {
    second = [ordered[1], ordered[0], ordered[1]];
  } else if (ordered.length <= addends) {
    second = [...first].reverse();
  } else {
    second = Array.from({ length: addends }, (_, index) => ordered[(addends + index) % ordered.length]);
  }

  return [first, second];
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("ru-RU").format(value);
}

export function Current() {
  const [addends, setAddends] = useState<2 | 3>(2);
  const [selectedDigits, setSelectedDigits] = useState([2, 3, 4]);
  const patterns = makePatterns(selectedDigits, addends);

  function toggleDigit(digits: number) {
    const isSelected = selectedDigits.includes(digits);
    if (isSelected && selectedDigits.length <= 2) return;
    setSelectedDigits(isSelected
      ? selectedDigits.filter((value) => value !== digits)
      : [...selectedDigits, digits].sort((left, right) => left - right));
  }

  return (
    <main className="memory-page masikov-refined digit-preview">
      <section className="digit-preview-panel">
        <div className="addition-control">
          <span className="addition-control-label">Сколько чисел складывать</span>
          <div className="addition-control-options" role="group" aria-label="Количество слагаемых">
            {([2, 3] as const).map((count) => (
              <button
                className="addition-option-button"
                type="button"
                key={count}
                aria-pressed={addends === count}
                onClick={() => setAddends(count)}
              >
                {count} слагаемых
              </button>
            ))}
          </div>
        </div>

        <div className="section-caption number-range-caption">
          <div className="section-caption-copy">
            <span className="number-range-title">Числа для примеров</span>
            <span className="section-caption-note">Выберите диапазон</span>
          </div>
        </div>

        <div className="addition-digit-length-control">
          <span className="addition-control-label">Разрядность в примере</span>
          <div className="addition-control-options" role="group" aria-label="Разрядность в примере">
            <button className="addition-option-button" type="button" aria-pressed="false">
              Одинаковая
            </button>
            <button className="addition-option-button" type="button" aria-pressed="true">
              Разная
            </button>
          </div>
        </div>

        <div className="addition-digit-mode-content">
          <div className="setting-row addition-mixed-digit-row">
            <div className="range-setting-copy">
              <span>Сложение</span>
            </div>
            <div className="addition-control-options addition-digit-length-options" role="group" aria-label="Доступные разрядности">
              {[1, 2, 3, 4].map((digits) => {
                const selected = selectedDigits.includes(digits);
                return (
                  <button
                    className="addition-digit-card"
                    type="button"
                    key={digits}
                    aria-pressed={selected}
                    disabled={selected && selectedDigits.length <= 2}
                    onClick={() => toggleDigit(digits)}
                  >
                    <span className="addition-digit-check" aria-hidden="true">
                      {selected && <Check size={11} />}
                    </span>
                    <strong>{formatNumber(digitSamples[digits][0])}</strong>
                    <small>{digits} {digits === 1 ? "разряд" : "разряда"}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="addition-digit-result">
            <div className="addition-digit-result-heading">
              <span>Образец задания</span>
              <span><Shuffle size={12} aria-hidden="true" /> Порядок случайный</span>
            </div>
            <div className="addition-digit-result-list">
              {patterns.map((pattern, rowIndex) => (
                <div
                  key={rowIndex}
                  className={`addition-digit-expression ${pattern.length === 3 ? "is-three" : ""}`}
                >
                  {pattern.map((digits, index) => (
                    <span className="addition-digit-part" key={`${digits}-${index}`}>
                      {index > 0 && <i aria-hidden="true">+</i>}
                      <span className="addition-digit-term" data-digits={digits}>
                        {formatNumber(digitSamples[digits][index % digitSamples[digits].length])}
                      </span>
                    </span>
                  ))}
                  <i aria-hidden="true">= ?</i>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
