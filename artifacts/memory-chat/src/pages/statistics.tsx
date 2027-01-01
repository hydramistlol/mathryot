import { PersonalReview } from "../components/personal-review";
import { AccountPicker } from "../components/account-picker";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Flame,
  Clock3,
  Target,
  CheckCheck,
  Timer,
  CircleX,
  SkipForward,
} from "lucide-react";
import { api, hasRejectedJobs, retryRejectedJobs } from "../lib/account";
import {
  trainingProgress,
  type Dashboard,
  type Row,
  type HistoryRow,
  type Period,
  type Summary,
  summary,
  start,
  shift,
  dayMs,
  periods,
  names,
  modes,
  num,
  duration,
  percent,
  seconds,
  dateLabel,
} from "../lib/metrics";
import "./statistics.css";

const cards = [
  ["solved", "Решено", CheckCheck],
  ["accuracy", "Точность", Target],
  ["ms", "Время", Clock3],
  ["average", "Среднее время ответа", Timer],
  ["wrong", "Ошибки", CircleX],
  ["manual", "Пропущено", SkipForward],
] as const;
type Key = (typeof cards)[number][0];
const display = (s: Summary, k: Key) =>
  k === "accuracy"
    ? percent(s.accuracy)
    : k === "average"
      ? seconds(s.average)
      : k === "ms"
        ? duration(s.ms)
        : num(s[k]);
function comparison(s: Summary, prev: Summary, k: Key) {
  const a = s[k],
    b = prev[k];
  if (a === null || b === null) return "—";
  const d = a - b;
  if (!d) return "Без изменений";
  const sign = d > 0 ? "+" : "−";
  const v = Math.abs(d);
  return (
    sign +
    (k === "accuracy"
      ? num(Math.round(v * 10) / 10) + " п. п."
      : k === "average"
        ? seconds(v)
        : k === "ms"
          ? duration(v)
          : num(v))
  );
}
function group<T>(rows: T[], key: (r: T) => string) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(r);
  }
  return map;
}
function Activity({
  rows,
  from,
  today,
}: {
  rows: Row[];
  from: string;
  today: string;
}) {
  const [metric, setMetric] = useState<Key>("solved");
  const [selected, select] = useState<number>();
  const length = Math.round((Date.parse(today) - Date.parse(from)) / dayMs) + 1;
  const step = Math.ceil(length / 31);
  const groups = group(rows, (r) =>
    String(Math.floor((Date.parse(r.day) - Date.parse(from)) / dayMs / step)),
  );
  const bars = Array.from({ length: Math.ceil(length / step) }, (_, i) =>
    summary(groups.get(String(i)) ?? []),
  );
  const max = Math.max(1, ...bars.map((s) => s[metric] ?? 0));
  const index = selected ?? bars.length - 1;
  function label(i: number) {
    const a = shift(from, i * step),
      b = shift(from, Math.min(length - 1, (i + 1) * step - 1));
    return (
      dateLabel(a) +
      (a === b ? "" : " – " + dateLabel(b)) +
      " · " +
      display(bars[i], metric)
    );
  }
  return (
    <section>
      <h2>Динамика тренировок</h2>
      <div className="stat-tabs">
        {cards.slice(0, 4).map(([k, name]) => (
          <button
            key={k}
            aria-pressed={metric === k}
            onClick={() => setMetric(k)}
          >
            {k === "average" ? "Время ответа" : name}
          </button>
        ))}
      </div>
      <p aria-live="polite">{label(index)}</p>
      <div className="stat-bars">
        {bars.map((s, i) => (
          <button
            key={i}
            aria-label={label(i)}
            aria-pressed={index === i}
            onMouseEnter={() => select(i)}
            onFocus={() => select(i)}
            onClick={() => select(i)}
          >
            <i style={{ height: (100 * (s[metric] ?? 0)) / max + "%" }} />
          </button>
        ))}
      </div>
      <div className="stat-axis">
        <span>{dateLabel(from)}</span>
        <span>{dateLabel(today)}</span>
      </div>
    </section>
  );
}
const weekday = new Intl.DateTimeFormat("ru-RU", {weekday:"short", timeZone:"UTC"});

function Progress({rows, today}: {rows: Row[]; today:string}) {
  const {current,best,week,trained,weak,learning,ranked}=trainingProgress(rows,today);
  const focus = weak[0] ?? learning[0] ?? ranked[0];
  const advice = weak.length
    ? focus.accuracy! < 60
      ? "Начните с 5 простых примеров без таймера. Затем разберите ошибки."
      : "Решите 10 примеров без подсказок. Попробуйте дать хотя бы 8 верных ответов."
    : learning.length
      ? "Для оценки точности нужно 10 ответов без подсказок. Пока набрано " + focus.attempts + " из 10."
      : "Во всех категориях точность от 80 %. Попробуйте 10 примеров с числами на разряд больше.";
  return (
    <div className="stat-split training-progress">
      <section>
        <h2>Серия тренировок</h2>
        <div className="stat-streak">
          <Flame size={18} aria-hidden="true" />
          <strong>Дней подряд · {current}</strong>
          <span>Рекорд · {best}</span>
        </div>
        <div className="training-week">
          {week.map(({day,trained}) => (
            <span key={day} data-trained={trained} aria-current={day===today?"date":undefined}
              title={dateLabel(day)+(trained?" · день засчитан":" · нет верных ответов без подсказок")}>
              {weekday.format(new Date(day))}
              <b>{trained?"✓":Number(day.slice(-2))}</b>
            </span>
          ))}
        </div>
        <p>{trained ? "Сегодняшний день засчитан." : current ? "Продлите серию сегодня." : "Начните серию сегодня."} Для зачёта дня достаточно одного верного ответа без подсказки.</p>
      </section>
      <section>
        <h2>Что потренировать</h2>
        <strong>{names[focus.key]}</strong>
        <p>{advice}</p>
        {weak.length > 0 && <div className="training-weak">
          {weak.map(item=><div key={item.key}><span>{names[item.key]}</span><span>{item.solo} из {item.attempts} · {percent(item.accuracy)}</span></div>)}
        </div>}
        <small>{weak.length ? "Стоит повторить категории с точностью ниже 80 % за 30 дней. Учитываем от 10 ответов без подсказок." : "Рекомендация учитывает все режимы за последние 30 дней."}</small>
        <a className="stat-link" href="/math/arithmetic?panel=settings">Настроить тренировку</a>
      </section>
    </div>
  );
}

function Calendar({ rows, today }: { rows: Row[]; today: string }) {
  const [day, pick] = useState(today);
  const byDay = group(rows, (r) => r.day);
  const count = (d: string) => summary(byDay.get(d) ?? []).solved;
  const first = shift(today, (-(new Date(today).getUTCDay() + 6) % 7) - 51 * 7);
  const days = Array.from({ length: 364 }, (_, i) => shift(first, i)).filter(
    (d) => d <= today,
  );
  const describe = (d: string) => dateLabel(d) + " · решено " + count(d);
  return (
    <section>
      <h2>Активность за 52 недели</h2>
      <div className="stat-calendar">
        {days.map((d) => {
          const n = count(d);
          return (
            <button
              key={d}
              aria-label={describe(d)}
              title={describe(d)}
              tabIndex={d === day ? 0 : -1}
              onKeyDown={(e) => {
                const height = matchMedia("(max-width:640px)").matches ? 14 : 7;
                const delta = (
                  {
                    ArrowUp: -1,
                    ArrowDown: 1,
                    ArrowLeft: -height,
                    ArrowRight: height,
                  } as Record<string, number>
                )[e.key];
                if (delta) {
                  e.preventDefault();
                  (
                    e.currentTarget.parentElement?.children[
                      days.indexOf(d) + delta
                    ] as HTMLElement | undefined
                  )?.focus();
                }
              }}
              onFocus={() => pick(d)}
              onMouseEnter={() => pick(d)}
              onClick={() => pick(d)}
              aria-pressed={day === d}
              data-level={!n ? 0 : n < 10 ? 1 : n < 30 ? 2 : n < 60 ? 3 : 4}
            />
          );
        })}
      </div>
      <p>{describe(day)}</p>
    </section>
  );
}
function Breakdown({ s }: { s: Summary }) {
  return (
    <dl className="stat-list">
      <dt>Верно самостоятельно</dt>
      <dd>{s.solo}</dd>
      <dt>Верно с подсказкой</dt>
      <dd>{s.assisted}</dd>
      {s.unclassified > 0 && (
        <>
          <dt>Верно без детализации</dt>
          <dd>{s.unclassified}</dd>
        </>
      )}
      <dt>Неверно</dt>
      <dd>{s.wrong}</dd>
      <dt>Ручные пропуски</dt>
      <dd>{s.manual}</dd>
      <dt>Время вышло</dt>
      <dd>{s.timeouts}</dd>
      {s.unknown > 0 && (
        <>
          <dt>Без ответа до обновления</dt>
          <dd>{s.unknown}</dd>
        </>
      )}
      <dt>Самостоятельность</dt>
      <dd>{percent(s.independence)}</dd>
    </dl>
  );
}
type Attempt = {
  expression: string;
  answer: string | null;
  outcome: "correct" | "wrong" | "timeout" | "skip";
  assisted: boolean | null;
  ms: number;
};
function Attempts({ query }: { query: string }) {
  const [page, go] = useState(0);
  const [data, set] = useState<{ answers: Attempt[]; more: boolean }>();
  const [failed, fail] = useState(false);
  const [revision, retry] = useState(0);
  useEffect(() => {
    let current = true;
    fail(false);
    set(undefined);
    api<{ answers: Attempt[]; more: boolean }>(
      "answers?" + query + "&offset=" + page * 20,
    )
      .then((d) => {
        if (current) set(d);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [page, query, revision]);
  if (failed)
    return (
      <button className="stat-link" onClick={() => retry((n) => n + 1)}>
        Загрузить ответы заново
      </button>
    );
  if (!data) return <p>Загрузка…</p>;
  return (
    <>
      <ol start={1 + page * 20}>
        {data.answers.map((a, i) => (
          <li key={i}>
            <strong>
              {a.expression}
              {a.answer !== null
                ? (a.expression.includes("?") ? " → " : " = ") + a.answer
                : ""}
            </strong>
            <small>
              {
                {
                  correct: "Верно",
                  wrong: "Ошибка",
                  timeout: "Время вышло",
                  skip: "Пропуск",
                }[a.outcome]
              }
              {a.assisted ? " · с подсказкой" : ""} · {seconds(a.ms)}
            </small>
          </li>
        ))}
      </ol>
      <div className="stat-axis">
        {page > 0 && (
          <button className="stat-link" onClick={() => go(page - 1)}>
            Предыдущие
          </button>
        )}
        {data.more && (
          <button className="stat-link" onClick={() => go(page + 1)}>
            Следующие
          </button>
        )}
      </div>
    </>
  );
}
function History({ rows, filter }: { rows: HistoryRow[]; filter: string }) {
  const [opened, toggle] = useState("");
  const [limit, more] = useState(10);
  const sessions = Array.from(group(rows, (r) => r.id));
  return (
    <section>
      <h2>История тренировок</h2>
      <p>Задания за последние 90 дней в пределах выбранного периода.</p>
      {!sessions.length && <p>Подробных записей пока нет.</p>}
      {sessions.slice(0, limit).map(([id, list]) => {
        const s = summary(list);
        return (
          <details
            key={id}
            open={opened === id}
            onToggle={(e) => {
              const open = e.currentTarget.open;
              toggle((old) => (open ? id : old === id ? "" : old));
            }}
          >
            <summary>
              <ChevronRight size={16} />
              <span>
                {dateLabel(list[0].day)} ·{" "}
                {new Date(list[0].latest).toLocaleTimeString("ru-RU", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                <small>
                  {Array.from(new Set(list.map((r) => names[r.category]))).join(
                    ", ",
                  )}
                </small>
              </span>
              <span>
                {s.solved} решено · {percent(s.accuracy)}
                <small>{duration(s.ms)}</small>
              </span>
            </summary>
            <p>
              {modes[list[0].mode]} · Среднее время ответа {seconds(s.average)}
            </p>
            <Breakdown s={s} />
            {opened === id && <Attempts query={filter + "&training=" + id} />}
          </details>
        );
      })}
      {limit < sessions.length && (
        <button className="stat-link" onClick={() => more(limit + 10)}>
          Показать ещё
        </button>
      )}
    </section>
  );
}
const targets = { 0: "Выкл.", 10: "10", 20: "20", 30: "30", 50: "50", 100: "100" };

export function Statistics() {
  const [saving, save] = useState(false);
  const [goalError, setGoalError] = useState(false);
  const [period, choose] = useState<Period>("week");
  const [category, filter] = useState("");
  const [mode, change] = useState("");
  const [data, set] = useState<Dashboard>();
  const [error, fail] = useState(false);
  const [revision, refresh] = useState(0);
  const update = () => refresh((n) => n + 1);
  useEffect(() => {
    window.addEventListener("statistics-updated", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("statistics-updated", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  useEffect(() => {
    let current = true;
    api<Dashboard>(
      "stats?period=all&view=dashboard&zone=" + new Date().getTimezoneOffset(),
    )
      .then((value) => {
        if (current) {
          set(value);
          fail(false);
        }
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [revision]);
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(update, midnight.getTime() - Date.now() + 500);
    return () => clearTimeout(timer);
  }, [revision]);

  async function changeGoal(value: string) {
    if (saving) return;
    save(true);
    setGoalError(false);
    try {
      const { target } = await api<{target: number}>("goal", {target: Number(value)});
      set(previous => previous && {...previous, target});
      update();
    } catch {
      setGoalError(true);
    } finally {
      save(false);
    }
  }

  if (error)
    return (
      <p role="alert">
        Не удалось загрузить статистику.{" "}
        <button onClick={update}>Повторить</button>
      </p>
    );
  if (!data) return <p>Загрузка…</p>;
  const { today, daily, history, target = 20 } = data;
  const solvedToday = daily.reduce((n, row) => n + (row.day === today ? row.independent : 0), 0);
  const matches = (r: Row) =>
    (!category || category === r.category) && (!mode || mode === r.mode);
  const filtered = daily.filter(matches);
  const from = start(today, period) || filtered[0]?.day || today;
  const previousEnd = shift(from, -1);
  const previousStart = start(previousEnd, period);
  const inPeriod = (r: Row) => r.day >= from && r.day <= today;
  const rows = filtered.filter(inPeriod);
  const prior =
    period === "all"
      ? []
      : filtered.filter((r) => r.day >= previousStart && r.day < from);
  const s = summary(rows),
    prev = summary(prior);
  const key = [category, mode, period].join("-");
  return (
    <div className="dashboard">
      {hasRejectedJobs() && (
        <p role="alert">
          Часть данных не сохранена.{" "}
          <button className="stat-link" onClick={retryRejectedJobs}>
            Повторить отправку
          </button>
        </p>
      )}
      <section className="daily-goal" data-complete={solvedToday >= target} aria-busy={saving}>
        <div>
          <h2>Ежедневная цель</h2>
          <AccountPicker label="Цель на день" options={targets} value={String(target)} onChange={changeGoal} disabled={saving} />
        </div>
        {target > 0 && <>
          <div role="status">
            <strong>{solvedToday} из {target}</strong>
            <span>{solvedToday >= target ? "Цель достигнута" : "Осталось " + (target - solvedToday)}</span>
          </div>
          <progress aria-label="Прогресс за сегодня" value={Math.min(target, solvedToday)} max={target} />
          <small>Верные ответы без подсказок за сегодня по всем категориям и режимам.</small>
        </>}
        {goalError && <span role="alert">Не удалось сохранить цель. Попробуйте ещё раз.</span>}
      </section>
      <Progress rows={daily} today={today} />
      <div className="stat-filters">
        <AccountPicker
          label="Период"
          value={period}
          options={periods}
          onChange={(v) => choose(v as Period)}
        />
        <AccountPicker
          label="Категория"
          value={category}
          options={{ "": "Все категории", ...names }}
          onChange={filter}
        />
        <AccountPicker
          label="Режим"
          value={mode}
          options={{
            "": "Все режимы",
            series: "Серия",
            free: "Без ограничений",
          }}
          onChange={change}
        />
      </div>
      {!rows.length ? (
        <section>За этот период пока нет ответов.</section>
      ) : (
        <>
          <dl className="stat-cards">
            {cards.map(([k, label, Icon]) => (
              <div key={k}>
                <dt>
                  <Icon size={16} />
                  {label}
                </dt>
                <dd>{display(s, k)}</dd>
                {prior.length > 0 && (
                  <dd className="stat-change">{comparison(s, prev, k)}</dd>
                )}
              </div>
            ))}
          </dl>
          {prior.length > 0 && (
            <p>
              Изменения относительно периода {dateLabel(previousStart)} —{" "}
              {dateLabel(previousEnd)}
            </p>
          )}
          {(s.timed < s.solved || rows.some((r) => r.mode === "legacy")) && (
            <p>
              Старые результаты входят в общие суммы. Среднее время и проценты
              учитывают только задания с нужной детализацией.
            </p>
          )}
          <Activity
            key={key + from + today}
            rows={rows}
            from={from}
            today={today}
          />
          <div className="stat-split">
            <section>
              <h2>По категориям</h2>
              <div className="stat-table">
                <span>Действие</span>
                <span>Решено</span>
                <span>Точность</span>
                <span>Среднее</span>
              </div>
              {Array.from(group(rows, (r) => r.category)).map(([op, items]) => {
                const m = summary(items);
                return (
                  <button
                    key={op}
                    className="stat-table"
                    aria-pressed={category === op}
                    onClick={() => filter(category ? "" : op)}
                  >
                    <span>{names[op]}</span>
                    <span>{m.solved}</span>
                    <span>{percent(m.accuracy)}</span>
                    <span>{seconds(m.average)}</span>
                  </button>
                );
              })}
              <p>
                Точность — доля верных среди ответов без подсказок.
                Самостоятельность — доля верных без подсказок среди всех
                заданий, включая пропуски.
              </p>
            </section>
            <section>
              <h2>Результаты</h2>
              <Breakdown s={s} />
            </section>
          </div>
        </>
      )}
      <Calendar key={today + mode + category} rows={filtered} today={today} />
      <PersonalReview />
      <History
        key={key}
        filter={new URLSearchParams({
          category,
          mode,
          from,
          to: today,
        }).toString()}
        rows={history.filter((r) => matches(r) && inPeriod(r))}
      />
    </div>
  );
}
