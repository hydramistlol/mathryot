import { clearGuestSession } from "./guest-session.ts";
type Account = {
  nickname: string | null;
  id: string;
  email: string;
  state: Record<string, unknown>;
};
const marker = "math-account";
function activeId() {
  try {
    return localStorage.getItem(marker) || "";
  } catch {
    return "";
  }
}
const id = activeId();
export const scoped = (key: string) => (id ? key + ":" + id : key);
export let account: Account | null = null;

class SessionReadFailure extends Error {}

export async function api<T = unknown>(
  route: string,
  data?: unknown,
): Promise<T> {
  if (["login", "register", "reset", "forgot", "verify"].includes(route)) {
    // Static hosts may return index.html for every path. Never post credentials there.
    const session = await api<Account | null>("me");
    if (session !== null && !session?.id) throw Error("Сервис аккаунтов не подключён к сайту.");
  }
  const response = await fetch("/api/account/" + route, {
    redirect: "error",
    cache: "no-store",
    credentials: "same-origin",
    method: data ? "POST" : "GET",
    headers: {
      "X-Math-App": "1",
      "X-Account": id,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    keepalive: route === "answer",
    signal: AbortSignal.timeout(10000),
  }).catch((error: unknown) => {
    if (route === "me") throw new SessionReadFailure("Не удалось проверить вход. Проверьте соединение и обновите страницу.");
    if (error instanceof DOMException && error.name === "TimeoutError")
      throw Error("Сервер не ответил вовремя. Повторите попытку.");
    throw Error("Нет связи с сервером. Проверьте подключение и повторите попытку.");
  });
  // Login issues a cookie. Only /me can confirm the authenticated account.
  if (route === "login" && response.ok && !response.redirected &&
      (response.status === 204 || response.headers.get("content-type")?.includes("application/json")))
    return {} as T;
  const value = await response.json().catch(() => undefined);
  const endpoint = route.split("?")[0];
  const missing = response.redirected || [404, 405].includes(response.status) ||
    (response.ok && value === undefined);
  const failure = missing
    ? "Сервис аккаунтов не подключён к сайту. Можно тренироваться без входа."
    : "Сервис аккаунтов временно недоступен. Повторите попытку позже.";
  if (endpoint === "me" && (missing || response.status >= 500))
    throw new SessionReadFailure(failure);
  if (endpoint === "login" && (missing || response.status >= 500))
    throw Error(failure);
  if (
    response.status === 401 &&
    ["state", "answer", "stats", "profile", "password", "devices", "answers", "mistakes", "review", "goal"].includes(
      route.split("?")[0],
    ) &&
    id &&
    activeId() === id
  )
    switchUser("");
  if ([400, 413, 422].includes(response.status) && (route === "answer" || route === "state"))
    throw new RejectedJob();
  if (!response.ok || value === undefined)
    throw Error(value?.error || ({
      400: "Проверьте введённые данные.",
      401: route === "login" ? "Неверная почта или пароль." : "Войдите в аккаунт ещё раз.",
      403: "Запрос отклонён. Обновите страницу и повторите попытку.",
      429: "Слишком много попыток. Попробуйте позже.",
    } as Record<number, string>)[response.status] || "Не удалось получить ответ сервера. Попробуйте позже.");
  return value;
}
export async function confirmLogin(email: string) {
  const me = await api<Account | null>("me").catch(async error => {
    if (!(error instanceof SessionReadFailure)) throw error;
    await new Promise(resolve => setTimeout(resolve, 400));
    return api<Account | null>("me");
  });
  if (!me) throw Error("Для входа разрешите cookie для этого сайта.");
  if (!me.id || me.email?.toLowerCase() !== email.trim().toLowerCase())
    throw Error("Не удалось подтвердить аккаунт. Обновите страницу и войдите снова.");
  return me.id;
}

// Do not remove pending updates. They remain scoped to their owner until acknowledged.
function clearSyncedCache() {
  if (!id) return;
  for (const kind of Object.keys(keys) as Kind[]) {
    if (!localStorage.getItem(queuePrefix + kind))
      localStorage.removeItem(scoped(keys[kind]));
  }
}
export function switchUser(next: string) {
  if (!id && next) clearGuestSession();
  if (id && next !== id) clearSyncedCache();
  if (next) localStorage.setItem(marker, next);
  else localStorage.removeItem(marker);
  location.replace(next ? "/math" : "/");
}
const keys = {
  settings: "masikov-settings",
  adaptive: "masikov-adaptive-progress",
  memory: "masikov-multiplication-memory",
};
type Kind = keyof typeof keys;
const queuePrefix = scoped("math-queue") + ":";
class RejectedJob extends Error {}
type Job = { rejected?: boolean; route: "state" | "answer"; body: Record<string, unknown> };
let sending = false;
async function flush() {
  if (!account || sending) return;
  sending = true;
  let changed = false;
  try {
    while (activeId() === id) {
      const entry = readJobs().find(({ job }) => !job.rejected);
      if (!entry) break;
      const { key, job } = entry;
      // A newer settings snapshot may replace this one while the request runs.
      if (
        job.route !== "answer" ||
        Number(job.body.time) > Date.now() - 90 * 86400000
      ) {
        try {
          await api(job.route, job.body);
          changed ||= job.route === "answer";
        } catch (error) {
          if (!(error instanceof RejectedJob)) throw error;
          if (localStorage.getItem(key) === JSON.stringify(job)) {
            localStorage.setItem(key, JSON.stringify({ ...job, rejected: true }));
            changed = true;
          }
          continue;
        }
      }
      if (localStorage.getItem(key) === JSON.stringify(job))
        localStorage.removeItem(key);
    }
  } catch {
    setTimeout(flush, 5000);
  } finally {
    sending = false;
    if (changed) window.dispatchEvent(new Event("statistics-updated"));
  }
}
function readJobs() {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(queuePrefix))
    .sort()
    .flatMap((key) => {
      const raw = localStorage.getItem(key);
      return raw ? [{ key, job: JSON.parse(raw) as Job }] : [];
    });
}
export function hasRejectedJobs() {
  return readJobs().some(({ job }) => job.rejected);
}
export function retryRejectedJobs() {
  for (const { key, job } of readJobs()) {
    if (job.rejected && localStorage.getItem(key) === JSON.stringify(job)) {
      delete job.rejected;
      localStorage.setItem(key, JSON.stringify(job));
    }
  }
  void flush();
}
function enqueue(job: Job) {
  if (!account) return;
  // Separate keys keep one tab from removing another tab's unsent answer.
  const key = queuePrefix + (job.body.id ?? job.body.kind);
  try {
    localStorage.setItem(key, JSON.stringify(job));
    void flush();
  } catch {
    void api(job.route, job.body).catch(() => {
      console.warn("Не удалось сохранить результат тренировки");
    });
  }
}
export function saveState(kind: Kind, data: unknown) {
  localStorage.setItem(scoped(keys[kind]), JSON.stringify(data));
  enqueue({ route: "state", body: { kind, data } });
}
export function saveAnswer(body: Record<string, unknown>) {
  if (!account) return;
  enqueue({
    route: "answer",
    body: {
      ...body,
      id: crypto.randomUUID(),
      time: Date.now(),
      zone: new Date().getTimezoneOffset(),
    },
  });
}
export async function initialize() {
  window.addEventListener("storage", (e) => {
    if (e.key === marker && activeId() !== id) {
      clearSyncedCache();
      location.reload();
    }
  });
  if (!id) return;
  try {
    account = await api<Account | null>("me");
    if (account?.id !== id) return switchUser(account?.id || "");
    for (const kind of Object.keys(keys) as Kind[]) {
      if (readJobs().some(({ job }) => job.body.kind === kind)) continue;
      const data = account.state[kind];
      if (data) localStorage.setItem(scoped(keys[kind]), JSON.stringify(data));
    }
    void flush();
  } catch {
    document.getElementById("root")!.textContent =
      "Не удалось загрузить аккаунт. Обновите страницу для повторной попытки.";
    throw Error("Account unavailable");
  }
}
