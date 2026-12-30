import AccountInput from "./account-input";
import UserMenu from "./user-menu";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Eye, EyeOff, X } from "lucide-react";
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
const periods = {
  day: "Сегодня",
  week: "7 дней",
  month: "Месяц",
  half: "Полгода",
  year: "Год",
  all: "Всё время",
};
const names: Record<string, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
type Row = {
  category: string;
  correct: number;
  wrong: number;
  skipped: number;
  ms: number;
};
export function Statistics() {
  const [period, setPeriod] = useState("week");
  const [category, setCategory] = useState("");
  const [rows, setRows] = useState<Row[] | null>();
  useEffect(() => {
    let current = true;
    setRows(undefined);
    api<Row[]>(
      "stats?period=" + period + "&zone=" + new Date().getTimezoneOffset(),
    )
      .then((data) => {
        if (current) setRows(data);
      })
      .catch(() => {
        if (current) setRows(null);
      });
    return () => {
      current = false;
    };
  }, [period]);
  const filtered =
    rows?.filter((r) => !category || category === r.category) || [];
  const sum = (key: Exclude<keyof Row, "category">) =>
    filtered.reduce((n, r) => n + r[key], 0);
  const seconds = Math.round(sum("ms") / 1000);
  return (
    <>
      <div className="account-filters">
        <select
          aria-label="Период"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          {Object.entries(periods).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Категория"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Все категории</option>
          {Object.entries(names).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {rows === null ? (
        "Ошибка загрузки"
      ) : !rows ? (
        "Загрузка…"
      ) : !filtered.length ? (
        "За этот период пока нет ответов."
      ) : (
        <dl>
          <dt>Время</dt>
          <dd>
            {Math.floor(seconds / 3600)} ч {Math.floor(seconds / 60) % 60} мин{" "}
            {seconds % 60} с
          </dd>
          <dt>Решено</dt>
          <dd>{sum("correct") + sum("wrong")}</dd>
          <dt>Правильно</dt>
          <dd>{sum("correct")}</dd>
          <dt>Ошибки</dt>
          <dd>{sum("wrong")}</dd>
          <dt>Пропущено</dt>
          <dd>{sum("skipped")}</dd>
        </dl>
      )}
    </>
  );
}
export default function AccountButton({ home }: { home: boolean }) {
  if (account) return <UserMenu />;
  return (
    <button
      className={home ? "home-entry-login" : "login-label"}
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
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const token = useRef("");
  const [dialogId, setDialogId] = useState(0);
  function change(next: View, message = "") {
    setView(next);
    setNote(message);
    setError("");
    show(false);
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
          <label>
            Электронная почта
            <AccountInput
              type="email"
              pattern={String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`}
              name="email"
              autoComplete="email"
              maxLength={254}
              required
            />
          </label>
        )}
        {password && (
          <label>
            Пароль
            <span>
              <AccountInput
                type={visible ? "text" : "password"}
                name="password"
                autoComplete={
                  view === "login" ? "current-password" : "new-password"
                }
                required
                minLength={8}
                maxLength={128}
                placeholder={view === "login" ? "" : "От 8 символов"}
              />
              <button
                type="button"
                aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
        )}
        {view === "register" && (
          <div className="account-rules">
            <AccountInput
              id="accept-rules"
              name="rules"
              type="checkbox"
              value="accepted"
              required
            />
            <div>
              <label htmlFor="accept-rules">
                Подтверждая регистрацию, вы соглашаетесь{" "}
              </label>
              <a href="/rules" target="_blank" rel="noopener noreferrer">
                с правилами сайта
              </a>
            </div>
          </div>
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
          {view === "login" ? "Создать аккаунт" : "Вернуться ко входу"}
        </button>
      </form>
    </dialog>
  );
}
