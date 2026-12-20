import { useEffect, useState } from "react";
import { ResultStore } from "./result-store";
import { readStoredPracticeSession, type StoredPracticeSession } from "./session";

export function useStoredSession() {
  const [store] = useState(() => new ResultStore());
  const [session, setSession] = useState<StoredPracticeSession | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    readStoredPracticeSession(store).then(
      (value) => {
        if (active) setSession(value);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [store]);

  function discard() {
    setFailed(false);
    setSession(null);
  }
  return { store, session, failed, discard };
}
