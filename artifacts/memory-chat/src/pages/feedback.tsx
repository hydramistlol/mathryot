import { useState, type FormEvent } from "react";
import SiteHeader from "../components/site-header";
import LegalLinks from "../components/legal-links";
import { usePageTitle } from "../use-page-title";
import "./feedback.css";

export default function Feedback() {
  usePageTitle("Обратная связь — Masikov");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [sent, success] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const message = String(data.get("message")).trim();
    if (message.length < 10) return fail("Напишите хотя бы 10 символов.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return fail("Проверьте адрес электронной почты.");
    setBusy(true);
    fail("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Math-App": "1" },
        body: JSON.stringify({ email, message }),
        signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      if (!response.ok) return fail(result.error || "Повторите попытку позже.");
      if (result.delivery === "portable")
        success(
          "Сообщение сохранено в тестовом ящике Portable на этом компьютере. Разработчику оно не отправлено.",
        );
      else if (result.delivery === "mailpit")
        success("Сообщение отправлено в локальный Mailpit.");
      else if (result.delivery === "sent")
        success("Спасибо! Сообщение отправлено.");
      else throw Error();
    } catch {
      fail(
        "Не удалось подтвердить отправку. Проверьте соединение и попробуйте позже.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="memory-page masikov-refined">
      <SiteHeader />
      <div className="account-page feedback-page">
        <h1>Обратная связь</h1>
        <section className="account-panel">
          {sent ? (
            <>
              <p role="status">{sent}</p>
              <button className="primary" onClick={() => success("")}>
                Написать ещё
              </button>
            </>
          ) : (
            <form onSubmit={submit} noValidate onInput={() => fail("")}>
              <p>
                Расскажите об ошибке или предложите улучшение. Не присылайте
                пароли и ссылки из писем.
              </p>
              {["localhost", "127.0.0.1"].includes(location.hostname) && (
                <p>
                  Локальная версия. Сообщение попадёт только в тестовый ящик.
                </p>
              )}
              <label htmlFor="feedback-message">Сообщение</label>
              <textarea
                name="message"
                id="feedback-message"
                required
                minLength={10}
                maxLength={2000}
                rows={6}
                disabled={busy}
              />
              <label htmlFor="feedback-email">
                Почта для ответа · необязательно
              </label>
              <input
                id="feedback-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                disabled={busy}
              />
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                Как мы обрабатываем данные
              </a>
              {error && <small role="alert">{error}</small>}
              <button type="submit" className="primary" disabled={busy}>
                {busy ? "Отправляем…" : "Отправить"}
              </button>
            </form>
          )}
        </section>
        <LegalLinks />
      </div>
    </main>
  );
}
