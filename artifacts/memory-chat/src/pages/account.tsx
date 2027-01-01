import LegalLinks from "../components/legal-links";
import { AccountPicker } from "../components/account-picker";
import AccountInput, { PasswordField } from "../components/account-input";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { account, api, switchUser } from "../lib/account";
import SiteHeader from "../components/site-header";
import { Statistics } from "./statistics";
import { CircleUserRound, Monitor, Smartphone } from "lucide-react";
import { useTheme } from "../theme/useTheme";
import { pauseKey, pauseOptions } from "../lib/pause-options";
import { scoped } from "../lib/account";
import { clearAccountPages } from "../arithmetic/result-store";
import { usePageTitle } from "../use-page-title";
function ProfileForm({ password = false, onChange = () => {} }) {
  const [revision, resetFields] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (!account || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (password) {
        if (body.current === body.password)
          return setError("Новый пароль должен отличаться от текущего.");
        if (body.password !== body.confirm)
          return setError("Пароли не совпадают.");
        await api("password", {
          current: body.current,
          password: body.password,
        });
        onChange();
        resetFields((n) => n + 1);
        form.reset();
        setNote("Пароль изменён. Другие сеансы завершены.");
      } else {
        const result = await api<{ nickname: string | null }>("profile", body);
        account.nickname = result.nickname;
        onChange();
        window.dispatchEvent(new Event("nickname"));
        setNote("Профиль сохранён.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={save}
      onInput={() => {
        setNote("");
        setError("");
      }}
    >
      {password ? (
        <>
          <h2>Изменить пароль</h2>
          <PasswordField
            key={"current" + revision}
            title="Текущий пароль"
            name="current"
            current
          />
          <PasswordField
            key={"new" + revision}
            title="Новый пароль"
            name="password"
          />
          <PasswordField
            key={"confirm" + revision}
            title="Повторите новый пароль"
            name="confirm"
          />
        </>
      ) : (
        <>
          <div>
            <small>Электронная почта · Подтверждена</small>
            <p>{account?.email}</p>
          </div>
          <div className="account-field">
            <label htmlFor="profile-nickname">Никнейм</label>
            <AccountInput
              id="profile-nickname"
              name="nickname"
              autoComplete="nickname"
              defaultValue={account?.nickname || ""}
              minLength={3}
              maxLength={18}
              pattern="[а-яА-ЯёЁa-zA-Z0-9_]{3,18}"
              placeholder="Введите никнейм"
            />
          </div>
        </>
      )}
      <div className="account-actions">
        <small role={error ? "alert" : "status"}>{error || note}</small>
        <button disabled={busy} className="primary">
          {password ? "Изменить пароль" : "Сохранить"}
        </button>
      </div>
    </form>
  );
}
function Preferences() {
  const { theme, setTheme } = useTheme();
  const [options, set] = useState(pauseOptions);
  const [error, fail] = useState(false);
  function save(next: typeof options) {
    try {
      localStorage.setItem(pauseKey, JSON.stringify(next));
      set(next);
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <section className="account-panel">
      <h2>Настройки на этом устройстве</h2>
      <div className="profile-row">
        Тема
        <AccountPicker
          label="Тема"
          value={theme}
          options={{ light: "Светлая", dark: "Тёмная" }}
          onChange={(v) => setTheme(v === "light" ? "light" : "dark")}
        />
      </div>
      <div className="profile-row">
        Автопауза без таймера
        <AccountPicker
          label="Автопауза без таймера"
          value={String(options.idle)}
          options={{
            0: "Выключена",
            30: "30 секунд",
            60: "1 мин",
            120: "2 мин",
            300: "5 мин",
          }}
          onChange={(v) => save({ ...options, idle: Number(v) })}
        />
      </div>
      <div className="profile-row">
        Пауза при смене вкладки
        <button
          type="button"
          className="pause-switch"
          role="switch"
          aria-label="Пауза при смене вкладки"
          aria-checked={options.hidden}
          onClick={() => save({ ...options, hidden: !options.hidden })}
        />
      </div>
      {error && <small role="alert">Не удалось сохранить настройки.</small>}
    </section>
  );
}
type Device = { current: boolean; agent: string | null; seen: string };
function Devices() {
  const [devices, set] = useState<Device[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<Device[]>("devices")
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) setError("Не удалось получить список сеансов.");
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="account-panel">
      <h2>Активные сеансы</h2>
      {devices?.map(({ agent, current, seen }, i) => {
        const ua = agent || "";
        const Icon = /Android|iPhone|iPad/.test(ua) ? Smartphone : Monitor;
        const os = /Android|iPhone|iPad|Windows|Macintosh|Linux/.exec(ua)?.[0];
        const browser = ["Edg", "Firefox", "Chrome", "Safari"].find((b) =>
          ua.includes(b),
        );
        return (
          <div key={i} className="device">
            <Icon size={20} />
            <div>
              {[browser === "Edg" ? "Edge" : browser, os]
                .filter(Boolean)
                .join(" · ") || "Устройство"}
              {current ? " (этот сеанс)" : ""}
              <small>{new Date(seen).toLocaleString("ru-RU")}</small>
            </div>
          </div>
        );
      })}
      {error && <small role="alert">{error}</small>}

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);

          setError("");
          try {
            await api("logout-all", {});
            switchUser("");
          } catch {
            setError("Не удалось завершить сеансы.");
            setBusy(false);
          }
        }}
      >
        Выйти на всех устройствах
      </button>
    </section>
  );
}
function DeleteAccount() {
  const [open, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function remove(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api("delete-account", {
        password: new FormData(e.currentTarget).get("current"),
      });
    } catch (err) {
      fail((err as Error).message);
      setBusy(false);
      return;
    }
    try {
      localStorage.removeItem(pauseKey);
      for (const key of Object.keys(localStorage))
        if (key.startsWith(scoped("math-queue") + ":"))
          localStorage.removeItem(key);
      sessionStorage.removeItem(scoped("masikov-active-practice"));
      await clearAccountPages();
    } finally {
      switchUser("");
    }
  }
  return (
    <section className="account-panel">
      {!open ? (
        <button className="remove-account" onClick={() => toggle(true)}>
          Удалить аккаунт
        </button>
      ) : (
        <form onSubmit={remove}>
          <h2>Удалить аккаунт?</h2>
          <p>
            Профиль, история, настройки и статистика будут удалены без
            возможности восстановления.
          </p>
          <PasswordField name="current" title="Текущий пароль" current />
          {error && <small role="alert">{error}</small>}
          <div className="profile-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                toggle(false);
                fail("");
              }}
            >
              Отмена
            </button>
            <button className="remove-account" disabled={busy}>
              Удалить навсегда
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
export default function AccountPage({ stats = false }) {
  const [revision, update] = useState(0);
  const page = useRef<HTMLElement>(null);
  const outsideTouch = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    // Radix returns focus from a portalled option after closing the list.
    const input = (event: Event) =>
      page.current?.toggleAttribute(
        "data-pointer",
        event.type === "pointerdown",
      );
    document.addEventListener("pointerdown", input, true);
    document.addEventListener("keydown", input, true);
    return () => {
      document.removeEventListener("pointerdown", input, true);
      document.removeEventListener("keydown", input, true);
    };
  }, []);
  const title = stats ? "Статистика" : "Мой профиль";
  usePageTitle(title);
  return (
    <main className="memory-page masikov-refined">
      <SiteHeader />
      <section
        ref={page}
        onPointerDownCapture={(e) => {
          // Touch adjustment can redirect a nearby tap to the button. Only
          // pointerdown still has the original coordinates, before click snaps.
          outsideTouch.current = null;
          if (e.pointerType !== "touch") return;
          const button = (e.target as Element).closest("button");
          if (!button) return;
          const { left, right, top, bottom } = button.getBoundingClientRect();
          if (
            e.clientX < left ||
            e.clientX >= right ||
            e.clientY < top ||
            e.clientY >= bottom
          ) {
            outsideTouch.current = button;
            e.stopPropagation();
          }
        }}
        onClickCapture={(e) => {
          const outside = outsideTouch.current;
          outsideTouch.current = null;
          if (e.detail && outside?.contains(e.target as Node)) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={
          stats ? "account-page stats-page" : "account-page profile-page"
        }
      >
        <h1>{title}</h1>
        {stats ? (
          <Statistics />
        ) : (
          <>
            <section className="account-panel">
              <h2 className="profile-name">
                <CircleUserRound size={36} strokeWidth={1.6} />
                {account?.nickname || "Юзер"}
              </h2>
              <ProfileForm onChange={() => update((n) => n + 1)} />
            </section>
            <Preferences />
            <section className="account-panel">
              <ProfileForm password onChange={() => update((n) => n + 1)} />
            </section>
            <Devices key={revision} />
            <DeleteAccount />
          </>
        )}
      </section>
      <LegalLinks />
    </main>
  );
}
