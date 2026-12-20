import { useEffect, useRef, useState } from "react";
import { readAdaptiveProfiles, storeAdaptiveProfiles } from "../lib/adaptive-practice";
import { readMemory, saveMemory } from "../lib/multiplication-memory";

// Keep the last unsaved value in this tab, including across route changes.
function progressStore<T extends object>(read: (fallback?: T) => T, write: (value: T) => boolean) {
  let pending: T | undefined;
  return {
    load(fallback?: T) {
      return pending ?? read(fallback);
    },
    save(value: T) {
      pending = write(value) ? undefined : value;
    },
    retry() {
      if (pending && write(pending)) pending = undefined;
    },
    get failed() {
      return pending !== undefined;
    },
  };
}

const profiles = progressStore(readAdaptiveProfiles, storeAdaptiveProfiles);
const facts = progressStore(readMemory, saveMemory);
const failed = () => profiles.failed || facts.failed;

export function useProgress() {
  const [initialProfiles] = useState(() => profiles.load());
  const [initialMemory] = useState(() => facts.load());
  const adaptiveProfiles = useRef(initialProfiles);
  const memory = useRef(initialMemory);
  const [progressSaveFailed, setFailed] = useState(failed);

  function refreshProfiles() {
    memory.current = facts.load(memory.current);
    adaptiveProfiles.current = profiles.load(adaptiveProfiles.current);
  }

  useEffect(() => {
    window.addEventListener("storage", refreshProfiles);
    return () => window.removeEventListener("storage", refreshProfiles);
  }, []);

  useEffect(() => {
    if (!progressSaveFailed) return;
    const retry = () => {
      profiles.retry();
      facts.retry();
      if (!failed()) setFailed(false);
    };
    const timer = window.setInterval(retry, 5000);
    window.addEventListener("focus", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", retry);
    };
  }, [progressSaveFailed]);

  function saveProfiles() {
    profiles.save(adaptiveProfiles.current);
    setFailed(failed());
  }
  function saveFacts() {
    facts.save(memory.current);
    setFailed(failed());
  }
  return { adaptiveProfiles, memory, refreshProfiles, saveProfiles, saveFacts, progressSaveFailed };
}
