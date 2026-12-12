import { useEffect, useState, type PropsWithChildren } from "react";
import { ThemeContext } from "./useTheme";
import type { Theme } from "./types";

const themeKey = "masikov-theme";

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  root.classList.add("theme-changing");
  root.dataset.theme = theme;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-changing")));
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setCurrentTheme] = useState<Theme>(() => document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  useEffect(() => {
    function syncStorage(event: StorageEvent) {
      if (event.key !== themeKey && event.key !== null) return;
      const next = savedTheme() ?? "light";
      applyTheme(next);
      setCurrentTheme(next);
    }
    window.addEventListener("storage", syncStorage);
    return () => window.removeEventListener("storage", syncStorage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const navigationKeys = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);
    function trackKeyboard(event: KeyboardEvent) {
      if (navigationKeys.has(event.key)) root.dataset.keyboardNavigation = "";
    }
    function trackPointer() {
      delete root.dataset.keyboardNavigation;
    }
    window.addEventListener("keydown", trackKeyboard, true);
    window.addEventListener("pointerdown", trackPointer, true);
    return () => {
      window.removeEventListener("keydown", trackKeyboard, true);
      window.removeEventListener("pointerdown", trackPointer, true);
      trackPointer();
    };
  }, []);

  function setTheme(next: Theme) {
    applyTheme(next);
    setCurrentTheme(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      // The selection still applies in the current tab.
    }
  }

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark") }}>
    {children}
  </ThemeContext.Provider>;
}
