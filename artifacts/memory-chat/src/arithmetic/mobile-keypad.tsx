import { Delete } from "lucide-react";
import type { ReactNode } from "react";
import { mobileAnswerKeypadKeys } from "./settings";

export function MobileKeypad({
  paused,
  pressMobileAnswerKey,
  children,
}: {
  paused: boolean;
  pressMobileAnswerKey: (key: string) => void;
  children: ReactNode;
}) {
  return (
    <div
      className="quiet-mobile-keypad"
      role="group"
      aria-label="Цифровая клавиатура"
      data-testid="mobile-answer-keypad"
    >
      <div className="quiet-mobile-keypad-grid">
        {mobileAnswerKeypadKeys.map((key) => (
          <button
            key={key.value}
            className={`quiet-mobile-key ${key.value === "backspace" ? "is-edit" : ""}`}
            type="button"
            aria-label={key.label}
            disabled={paused}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => pressMobileAnswerKey(key.value)}
            data-testid={`keypad-key-${key.value}`}
          >
            {key.value === "backspace" ? <Delete size={22} strokeWidth={1.8} aria-hidden="true" /> : key.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
