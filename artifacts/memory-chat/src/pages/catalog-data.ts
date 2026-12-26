export function hasTraining() {
  try {
    const active = JSON.parse(sessionStorage.getItem("masikov-active-practice") ?? "null");
    return active?.started && !active.completed;
  } catch { return false; }
}

export const comingSoonItems = ["soon-two", "soon-three"];

export const descriptions = {
  arithmetic: "Сложение, вычитание, умножение и деление",
  tasks: "Нестандартные и олимпиадные задачи",
};
