import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";

function message(field: HTMLInputElement) {
  const validity = field.validity;
  if (validity.valid) return "";
  if (field.name === "rules") return "Подтвердите согласие с правилами сайта.";
  if (field.name === "nickname") return "Используйте 3–18 букв, цифр или _.";
  if (field.name === "email")
    return validity.valueMissing ? "Введите почту." : "Проверьте адрес почты.";
  return validity.valueMissing
    ? "Введите пароль."
    : `Введите не менее ${field.minLength} символов.`;
}

export default function AccountInput(props: ComponentProps<"input">) {
  const id = useId();
  const [error, setError] = useState("");
  return (
    <>
      <input
        {...props}
        aria-describedby={error ? id : undefined}
        aria-invalid={Boolean(error)}
        onFocus={() => setError("")}
        onClick={() => setError("")}
        onInput={() => setError("")}
        onInvalid={(e) => {
          e.preventDefault();
          const field = e.currentTarget;
          if (field.form?.querySelector("input:invalid") === field)
            field.focus();
          setError(message(field));
        }}
      />
      <small id={id} className="account-input-error" aria-live="polite">
        {error}
      </small>
    </>
  );
}

export function PasswordField({
  title,
  name,
  current = false,
}: {
  title: string;
  name: "password" | "current" | "confirm";
  current?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="account-field password-field">
      <label htmlFor={id}>{title}</label>
      <span>
        <AccountInput
          id={id}
          type={visible ? "text" : "password"}
          name={name}
          autoComplete={current ? "current-password" : "new-password"}
          required
          minLength={8}
          maxLength={128}
          placeholder={
            current || name === "confirm" ? undefined : "От 8 символов"
          }
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </div>
  );
}
