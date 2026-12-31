import { scoped } from "./account";
export const pauseKey = scoped("masikov-pauses");
export function pauseOptions() {
  try {
    const value = JSON.parse(localStorage.getItem(pauseKey) || "{}");
    return {
      idle: [0, 30, 60, 120, 300].includes(value.idle)
        ? Number(value.idle)
        : 60,
      hidden: value.hidden !== false,
    };
  } catch {
    return { idle: 60, hidden: true };
  }
}
