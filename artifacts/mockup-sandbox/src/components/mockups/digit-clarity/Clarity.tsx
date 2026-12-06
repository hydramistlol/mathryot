import { useState } from "react";
import { Check, Shuffle } from "lucide-react";
import "./_group.css";

const digitSamples: Record<number, number[]> = {
  1: [7, 5, 2],
  2: [24, 31, 12],
  3: [437, 258, 124],
  4: [2741, 4162, 1324],
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("ru-RU").format(value);
}

function makePatterns(selectedDigits: number[], addends: 2 | 3, shuffleStep: number) {
  const available = [...selectedDigits].sort((left, right) => left - right);
  if (available.length === 0) return [];

  const rowCount = Math.max(2, Math.min(3, available.length));
  return Array.from({ length: rowCount }, (_, rowIndex) =>
    Array.from({ length: addends }, (_, termIndex) => {
      const digitIndex = (rowIndex + termIndex + shuffleStep) % available.length;
      return available[digitIndex];
    }),
  );
}

export function Clarity() {
  const [addends, setAddends] = useState<2 | 3>(2);
  const [selectedDigits, setSelectedDigits] = useState([2, 3, 4]);
  const [shuffleStep, setShuffleStep] = useState(0);
  const patterns = makePatterns(selectedDigits, addends, shuffleStep);

  function toggleDigit(digits: number) {
    const isSelected = selectedDigits.includes(digits);
    if (isSelected && selectedDigits.length <= 2) return;
    setSelectedDigits(
      isSelected
        ? selectedDigits.filter((value) => value !== digits)
        : [...selectedDigits, digits].sort((left, right) => left - right),
    );
  }

  return (
    <main className="memory-page masikov-refined digit-preview">
      <section className="digit-preview-panel">
        <div className="addition-control">
          <span className="addition-control-label">Чисел в одном примере</span>
          <div className="addition-control-options" role="group" aria-label="Чисел в одном примере">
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
            <span className="number-range-title">Доступные разрядности</span>
            <span className="section-caption-note">Для разных примеров</span>
          </div>
        </div>

        <div className="addition-digit-mode-content">
          <div className="setting-row addition-mixed-digit-row">
            <div className="range-setting-copy">
              <span>Выберите разрядности</span>
            </div>
            <div
              className="addition-control-options addition-digit-length-options"
              role="group"
              aria-label="Доступные разрядности"
            >
              {[1, 2, 3, 4].map((digits) => {
                const selected = selectedDigits.includes(digits);
                const sample = digitSamples[digits][0];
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
                    <strong>{formatNumber(sample)}</strong>
                    <small>{digits} {digits === 1 ? "разряд" : "разряда"}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="addition-digit-result">
            <div className="addition-digit-result-heading">
              <span>Так выглядят примеры</span>
              <button
                className="addition-example-shuffle"
                type="button"
                onClick={() => setShuffleStep((step) => step + 1)}
                aria-label="Перемешать примеры"
              >
                <Shuffle size={12} aria-hidden="true" />
                Перемешать
              </button>
            </div>
            <div className="addition-digit-result-list">
              {patterns.map((pattern, rowIndex) => (
                <div
                  key={`${shuffleStep}-${rowIndex}`}
                  className={`addition-digit-expression ${pattern.length === 3 ? "is-three" : ""}`}
                >
                  {pattern.map((digits, index) => (
                    <span className="addition-digit-part" key={`${digits}-${index}`}>
                      {index > 0 && <i aria-hidden="true">+</i>}
                      <span className="addition-digit-term" data-digits={digits}>
                        {formatNumber(digitSamples[digits][(rowIndex + index + shuffleStep) % digitSamples[digits].length])}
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
