import { scoped } from "../lib/account.ts";
export function hasTraining() {
  try {
    const active = JSON.parse(sessionStorage.getItem(scoped("masikov-active-practice")) ?? "null");
    return active?.started && !active.completed;
  } catch { return false; }
}

export const descriptions = {
  arithmetic: "Сложение, вычитание, умножение и деление",
  tasks: "Нестандартные и олимпиадные задачи",
};
