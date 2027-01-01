import { useRef, useState } from "react";
import { completeAnswerPattern } from "../arithmetic/settings";
import { api } from "../lib/account";
import "../session-results.css";

type Task = { id: string; expression: string };

export function PersonalReview() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const item = tasks[index];

  async function load() {
    setBusy(true);
    try {
      const next = await api<Task[]>("mistakes");
      setTasks(next);
      setIndex(0);
      setMessage(next.length ? "" : "Ошибок для повторения нет.");
      if (next.length) requestAnimationFrame(() => field.current?.focus());
    } catch {
      setMessage("Не удалось загрузить задания. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }
  function advance(correct: boolean) {
    const next = index + 1;
    setIndex(next);
    setMessage(
      next === tasks.length
        ? "Подборка завершена. Пропущенные примеры останутся для повторения."
        : correct
          ? "Верно!"
          : "Пример пропущен.",
    );
    requestAnimationFrame(() => (field.current ?? start.current)?.focus());
  }
  async function check() {
    const answer = field.current?.value.trim() ?? "";
    if (!completeAnswerPattern.test(answer))
      return setMessage("Введите число.");
    setBusy(true);
    try {
      const result = await api<{ correct: boolean }>("review", {
        id: item.id,
        answer,
      });
      if (result.correct) advance(true);
      else {
        setMessage("Попробуйте ещё раз.");
        field.current?.select();
      }
    } catch {
      setMessage(
        "Не удалось проверить ответ. Повторите попытку или откройте подборку заново.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Работа над ошибками</h2>
      <p>
        До 10 разных примеров за последние 90 дней из всех категорий и режимов.
        Верный ответ убирает пример из подборки. Статистика не меняется.
      </p>
      {item ? (
        <form
          className="mistake-review"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void check();
          }}
        >
          <span>
            Задание {index + 1} из {tasks.length}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTasks([]);
              setMessage("");
              requestAnimationFrame(() => start.current?.focus());
            }}
          >
            Закрыть
          </button>
          <strong>
            {item.expression}
            {!item.expression.includes("=") && " = ?"}
          </strong>
          <input
            key={item.id}
            ref={field}
            readOnly={busy}
            aria-label="Ответ при повторении"
            inputMode="decimal"
            autoComplete="off"
            maxLength={16}
            onChange={() => setMessage("")}
          />
          <button disabled={busy} type="submit">
            Проверить
          </button>
          <span role="status">{message}</span>
          <button type="button" disabled={busy} onClick={() => advance(false)}>
            Пропустить
          </button>
        </form>
      ) : (
        <div className="mistake-review">
          <button ref={start} type="button" disabled={busy} onClick={load}>
            {busy
              ? "Загрузка…"
              : tasks.length
                ? "Следующая подборка"
                : "Начать повторение"}
          </button>
          <span role="status">{message}</span>
        </div>
      )}
    </section>
  );
}
