import { guestPagePrefix } from "../lib/guest-session.ts";
import { scoped } from "../lib/account.ts";
import type { SettingsState } from "./settings";
import type { ExerciseResult } from "../components/session-results";
import type { StoredGeneratorHistory } from "../lib/arithmetic-generator";

const pageSize = 50;
const prefix = scoped("") + guestPagePrefix;
const guest = prefix === guestPagePrefix;
const store = "pages";
const retention = 30 * 24 * 60 * 60 * 1000;
let connection: Promise<IDBDatabase> | undefined;

function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("masikov-practice", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(store).createIndex("saved", "saved");
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("База данных занята"));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }));
}

// Full pages are immutable. A duplicated tab can safely share the same history.
async function archive(id: string, rows: ExerciseResult[]) {
  if (guest) return; // Keep the staged page in sessionStorage only.
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore(store).put({ rows, saved: Date.now() }, id);
  });
  // Only release the synchronous copy after a committed transaction.
  sessionStorage.removeItem(prefix + id);
}

async function loadPage(id: string): Promise<ExerciseResult[]> {
  const staged = sessionStorage.getItem(prefix + id);
  if (staged) {
    const rows = JSON.parse(staged);
    void archive(id, rows).catch(() => {});
    return rows;
  }
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(id);
    request.onerror = () => reject(request.error);
    request.onsuccess = () =>
      request.result ? resolve(request.result.rows) : reject(new Error("Страница результатов недоступна"));
  });
}

async function prune(keep: string[]) {
  const db = await database();
  const expired = IDBKeyRange.upperBound(Date.now() - retention);
  const cursor = db.transaction(store, "readwrite").objectStore(store).index("saved").openCursor(expired);
  cursor.onsuccess = () => {
    const item = cursor.result;
    if (!item) return;
    if (!keep.includes(String(item.primaryKey))) item.delete();
    item.continue();
  };
}

export type HistoryPointer = { slot: 0 | 1; count: number };
type HistoryData = {
  pages: string[];
  tail: ExerciseResult[];
  settings?: SettingsState;
  generatorHistory?: StoredGeneratorHistory;
};

// A checkpoint is committed by switching the pointer in the compact session record.
// Keystrokes and timer ticks reuse the same checkpoint without serializing any rows.
export class ResultStore {
  private settings?: SettingsState;
  private pages: string[] = [];
  private rows?: ExerciseResult[];
  private history?: StoredGeneratorHistory;
  private pointer?: HistoryPointer;

  async restore(pointer: HistoryPointer) {
    if (pointer.slot !== 0 && pointer.slot !== 1) throw new Error("Некорректный снимок");
    const raw = sessionStorage.getItem(prefix + pointer.slot);
    if (!raw) throw new Error("Нет снимка результатов");
    const data: HistoryData = JSON.parse(raw);
    const pages = await Promise.all(data.pages.map(loadPage));
    const results = pages.flat().concat(data.tail);
    if (results.length !== pointer.count || pages.some((page) => page.length !== pageSize)) {
      throw new Error("Неполная история");
    }
    this.pages = data.pages;
    this.pointer = pointer;
    this.rows = results;
    this.history = data.generatorHistory;
    return { results, settings: data.settings, generatorHistory: data.generatorHistory };
  }

  save(
    rows: ExerciseResult[],
    generatorHistory: StoredGeneratorHistory | undefined,
    settings: SettingsState,
    commit: (pointer: HistoryPointer) => void,
  ) {
    if (this.pointer && this.rows === rows && this.history === generatorHistory && this.settings === settings) {
      commit(this.pointer);
      return;
    }
    const pages = this.rows?.[0] === rows[0] ? this.pages.slice() : [];
    let offset = pages.length * pageSize;
    while (rows.length - offset >= pageSize) {
      const page = rows.slice(offset, offset + pageSize);
      const id = prefix + crypto.getRandomValues(new Uint32Array(4)).join("-");
      sessionStorage.setItem(prefix + id, JSON.stringify(page));
      void archive(id, page).catch(() => {
        /* Keep staged rows if IndexedDB is unavailable. */
      });
      pages.push(id);
      offset += pageSize;
    }
    const pointer: HistoryPointer = { slot: this.pointer?.slot === 0 ? 1 : 0, count: rows.length };
    const data: HistoryData = { settings, pages, tail: rows.slice(offset), generatorHistory };
    sessionStorage.setItem(prefix + pointer.slot, JSON.stringify(data));
    commit(pointer);
    if (this.pointer) sessionStorage.removeItem(prefix + this.pointer.slot);
    if (!guest && pages.length && !this.pages.length) void prune(pages).catch(() => {});
    this.pages = pages;
    this.settings = settings;
    this.rows = rows;
    this.history = generatorHistory;
    this.pointer = pointer;
  }

  clear() {
    this.settings = undefined;
    this.rows = undefined;
    this.history = undefined;
    this.pointer = undefined;
    this.pages = [];
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  }
}

// Remove only this account's paged checkpoints on explicit account deletion.
export async function clearAccountPages() {
  new ResultStore().clear();
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(IDBKeyRange.bound(prefix, prefix + "\uffff"));
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
