import { initialize } from "./lib/account";
import { createRoot } from "react-dom/client";

import App from "./App";
import { ErrorBoundary } from "@/components/error-boundary";

import { ThemeProvider } from "./theme/ThemeProvider";
import "./index.css";
import "./theme-controls.css";
import "./phone.css";

/**
 * Подключает стили и запускает React-приложение в корневом элементе страницы.
 * ErrorBoundary не даёт ошибке одного экрана уронить всё приложение.
 */
void initialize().then(() =>
  createRoot(document.getElementById("root")!, {
    // Выводит пойманную ошибку в консоль, не включая поверх страницы оверлей разработки.
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(
    <ThemeProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </ThemeProvider>,
  ),
);
