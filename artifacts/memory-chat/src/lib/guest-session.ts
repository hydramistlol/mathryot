// Guest checkpoints belong to the current tab. Account keys have a user prefix.
export const guestSessionKey = "masikov-active-practice";
export const guestPagePrefix = "masikov-practice-page:";

export function clearGuestSession() {
  try {
    sessionStorage.removeItem(guestSessionKey);
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(guestPagePrefix)) sessionStorage.removeItem(key);
    }
  } catch {
    // Training can still run when browser storage is disabled.
  }
}
