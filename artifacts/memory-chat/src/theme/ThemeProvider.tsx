import { useEffect, useState, type PropsWithChildren } from "react";
import { ThemeContext } from "./useTheme";
import type { Theme } from "./types";

const themeKey = "masikov-theme";
const schemeQuery = "(prefers-color-scheme: dark)";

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
  const [explicit, setExplicit] = useState(() => savedTheme() !== null);

  useEffect(() => {
    const scheme = window.matchMedia(schemeQuery);
    function syncTheme() {
      const current = savedTheme();
      setExplicit(current !== null);
      const next = current ?? (scheme.matches ? "dark" : "light");
      applyTheme(next);
      setCurrentTheme(next);
    }
    function syncSystem() {
      if (!explicit) syncTheme();
    }
    function syncStorage(event: StorageEvent) {
      if (event.key === themeKey || event.key === null) syncTheme();
    }
    scheme.addEventListener("change", syncSystem);
    window.addEventListener("storage", syncStorage);
    return () => {
      scheme.removeEventListener("change", syncSystem);
      window.removeEventListener("storage", syncStorage);
    };
  }, [explicit]);

  function setTheme(next: Theme) {
    applyTheme(next);
    setCurrentTheme(next);
    setExplicit(true);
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
