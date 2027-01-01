import AccountInput, { PasswordField } from "./account-input";
import UserMenu from "./user-menu";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { X } from "lucide-react";
import { account, api, switchUser } from "../lib/account";
import "./account.css";

const titles = {
  login: "Вход",
  register: "Создать аккаунт",
  forgot: "Восстановить пароль",
  reset: "Новый пароль",
  verify: "Подтверждение почты",

  sent: "Проверьте почту",
};
type View = keyof typeof titles;
export default function AccountButton({ home }: { home: boolean }) {
  if (account) return <UserMenu />;
  return (
    <button
      className="login-label"
      type="button"
      aria-label="Войти"
      data-testid={home ? "link-login" : "text-login"}
      onClick={() => window.dispatchEvent(new Event("open-account"))}
    >
      Войти
    </button>
  );
}
export function AccountDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const token = useRef("");
  const [dialogId, setDialogId] = useState(0);
  function change(next: View, message = "") {
    setView(next);
    setNote(message);
    setError("");
  }
  function open(next: View) {
    setDialogId((value) => value + 1);
    change(next);
    dialog.current?.showModal();
  }
  useEffect(() => {
    const launch = () => open("login");
    window.addEventListener("open-account", launch);
    const match = location.hash.match(
      /^#(verify|reset)=([a-zA-Z0-9._-]{16,4096})$/,
    );
    if (match) {
      token.current = match[2];
      history.replaceState(null, "", location.pathname + location.search);
      open(match[1] as View);
    }
    return () => window.removeEventListener("open-account", launch);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      await api(view, token.current ? { ...data, token: token.current } : data);
      if (view === "login") {
        const me = await api<{ id: string } | null>("me");
        if (!me) throw Error("Для входа разрешите cookie.");
        switchUser(me.id);
      } else if (view === "verify" || view === "reset") {
        token.current = "";
        change(
          "login",
          view === "verify" ? "Почта подтверждена." : "Пароль изменён.",
        );
      } else
        change(
          "sent",
          view === "forgot"
            ? "Если аккаунт существует, придёт ссылка для смены пароля."
            : "Для новой учётной записи придёт ссылка подтверждения. Если вы уже зарегистрированы, войдите.",
        );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Повторите попытку.");
    } finally {
      setBusy(false);
    }
  }
  const password = ["login", "register", "reset"].includes(view);
  return (
    <dialog
      className="account-panel"
      ref={dialog}
      aria-labelledby="account-title"
      onClose={() => {
        token.current = "";
        dialog.current?.querySelector("form")?.reset();
        change("login");
      }}
    >
      <form
        key={view + dialogId}
        onInput={() => setError("")}
        onSubmit={submit}
      >
        <div className="account-head">
          <h2 id="account-title">{titles[view]}</h2>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        {note && <small role="status">{note}</small>}
        {["login", "register", "forgot"].includes(view) && (
          <div className="account-field">
            <label htmlFor="account-email">Электронная почта</label>
            <AccountInput
              id="account-email" type="email"
              pattern={String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`}
              name="email"
              autoComplete="email"
              maxLength={254}
              required
            />
          </div>
        )}
        {password && (
          <PasswordField
            title={view === "reset" ? "Новый пароль" : "Пароль"}
            name="password"
            current={view === "login"}
          />
        )}
        {view === "register" && (
          <div className="account-rules">
            <AccountInput
              aria-labelledby="rules-text"
              name="rules"
              type="checkbox"
              value="terms-v1"
              required
            />
            <div id="rules-text">
              Принимаю{" "}
              <a href="/terms" target="_blank" rel="noopener noreferrer">пользовательское соглашение</a>{" "}и{" "}
              <a href="/rules" target="_blank" rel="noopener noreferrer">
                правила сайта
              </a>
              <div>Если нужно участие родителя, пока тренируйтесь без регистрации.</div>
            </div>
          </div>
        )}
        {["login","register","forgot","reset"].includes(view) && (
          <a className="privacy-notice" href="/privacy" target="_blank" rel="noopener noreferrer">
            Политика обработки персональных данных
          </a>
        )}
        {error && <small role="alert">{error}</small>}
        {view === "login" && (
          <button type="button" onClick={() => change("forgot")}>
            Забыли пароль?
          </button>
        )}
        {view !== "sent" && (
          <button className="primary" disabled={busy}>
            {busy
              ? "Подождите…"
              : {
                  login: "Войти",
                  register: "Создать аккаунт",
                  forgot: "Отправить ссылку",
                  reset: "Сохранить пароль",
                  verify: "Подтвердить почту",
                }[view]}
          </button>
        )}

        <button
          type="button"
          onClick={() => change(view === "login" ? "register" : "login")}
        >
          {view === "login" ? "Создать аккаунт" : "Войти"}
        </button>
      </form>
    </dialog>
  );
}
