import { useTheme } from "../theme/useTheme";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";

  return (
    <button className="theme-toggle" type="button" aria-label="Тёмная тема" aria-pressed={dark}
      title={dark ? "Включить светлую тему" : "Включить тёмную тему"} onClick={toggleTheme}>
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  );
}
