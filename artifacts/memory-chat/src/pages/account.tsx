import AccountInput from "../components/account-input";
import { useState, type FormEvent } from "react";
import { account, api, switchUser } from "../lib/account";
import SiteHeader from "../components/site-header";
import { Statistics } from "../components/account-button";
import { usePageTitle } from "../use-page-title";
function ProfileForm({ password = false }) {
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
        await api("password", body);
        form.reset();
        setNote("Пароль изменён. Другие сеансы завершены.");
      } else {
        const result = await api<{ nickname: string | null }>("profile", body);
        account.nickname = result.nickname;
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
          <label>
            Текущий пароль
            <AccountInput
              autoComplete="current-password"
              type="password"
              name="current"
              required
              minLength={8}
              maxLength={128}
            />
          </label>
          <label>
            Новый пароль
            <AccountInput
              autoComplete="new-password"
              type="password"
              name="password"
              placeholder="От 8 символов"
              required
              minLength={8}
              maxLength={128}
            />
          </label>
        </>
      ) : (
        <>
          <div>
            <small>Электронная почта</small>
            <p>{account?.email}</p>
          </div>
          <label>
            Никнейм
            <AccountInput
              name="nickname"
              autoComplete="nickname"
              defaultValue={account?.nickname || ""}
              minLength={3}
              maxLength={18}
              pattern="[а-яА-ЯёЁa-zA-Z0-9_]{3,18}"
              placeholder="Введите никнейм"
            />
            <small>
              3–18 символов. Кириллица, латиница, цифры и _. Оставьте поле
              пустым для имени «Юзер».
            </small>
          </label>
        </>
      )}
      {error && <small role="alert">{error}</small>}
      {note && <small role="status">{note}</small>}
      <button disabled={busy} className="primary">
        {password ? "Изменить пароль" : "Сохранить"}
      </button>
      {password && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setNote("");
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
      )}
    </form>
  );
}
export default function AccountPage({ stats = false }) {
  const title = stats ? "Статистика" : "Мой профиль";
  usePageTitle(title);
  return (
    <main className="memory-page masikov-refined">
      <SiteHeader />
      <section className="account-page">
        <h1>{title}</h1>
        <div className="account-panel">
          {stats ? (
            <Statistics />
          ) : (
            <>
              <ProfileForm />
              <ProfileForm password />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
