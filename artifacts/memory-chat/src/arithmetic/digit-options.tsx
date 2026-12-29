import { CheckMark } from "../components/check-mark";
import type { Operation } from "../lib/arithmetic-generator";
import { rangeOptions } from "./settings";

export function DigitOptions({ operation, lengths, onChange }: {
  operation: Operation;
  lengths: number[];
  onChange: (lengths: number[]) => void;
}) {
  return (
    <div className="addition-number-tiles" role="group" aria-label="Допустимые разрядности">
      {rangeOptions.slice(0, 4).map(({ display }, index) => {
        const digits = index + 1;
        const selected = lengths.includes(digits);
        const label = digits === 1 ? "1 разряд" : `${digits} разряда`;
        return (
          <button key={digits} type="button" aria-pressed={selected}
            disabled={selected && lengths.length <= 2}
            data-testid={`${operation}-digit-length-${digits}`}
            onClick={() => onChange(selected
              ? lengths.filter(value => value !== digits)
              : [...lengths, digits].sort((a, b) => a - b))}>
            <strong>{label}</strong>
            <small>{display}</small>
            <CheckMark />
          </button>
        );
      })}
    </div>
  );
}
