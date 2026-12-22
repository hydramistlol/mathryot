import {
  Component,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';

export interface ErrorFallbackProps {
  error: Error;
  resetError: () => void;
}

/** Параметры границы ошибок: содержимое, резервный экран и ключ сброса. */
interface ErrorBoundaryProps {
  children: ReactNode;
  FallbackComponent?: ComponentType<ErrorFallbackProps>;
  /** При изменении ключа сбрасывает ошибку; удобно передавать текущий маршрут. */
  resetKey?: unknown;
}

/** Состояние границы: текущая ошибка либо null, если экран работает. */
interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Приводит произвольное значение ошибки к экземпляру Error.
 * Принимает неизвестное значение; возвращает Error с читаемым сообщением.
 */
function toError(value: unknown): Error {
  if (value instanceof Error) {
    return value;
  }
  if (typeof value === 'string') {
    return new Error(value);
  }
  try {
    return new Error(JSON.stringify(value));
  } catch {
    return new Error(String(value));
  }
}

/**
 * Показывает безопасный экран восстановления после ошибки.
 * Принимает ошибку и обработчик сброса; возвращает резервную разметку.
 */
function DefaultFallback({ error, resetError }: ErrorFallbackProps) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-bg-base p-6">
      <div className="max-w-lg w-full text-center">
        <h1 className="text-xl font-semibold text-text-primary">
          Не удалось открыть страницу
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Проверьте подключение к интернету и попробуйте ещё раз.
        </p>
        {/* В режиме разработки показывает подробности; в production они скрыты. */}
        {import.meta.env.DEV ? (
          <pre className="mt-4 overflow-x-auto rounded bg-bg-elevated p-3 text-left text-xs text-text-primary">
            {error.message || String(error)}
          </pre>
        ) : null}
        <button
          type="button"
          onClick={() => /dynamic.*import|module script|chunk/i.test(error.message) ? window.location.reload() : resetError()}
          className="mt-4 rounded bg-bg-elevated px-4 py-2 text-sm text-text-primary hover:bg-bg-hover"
        >
          Повторить
        </button>
      </div>
    </div>
  );
}

/**
 * Локализует ошибки React-компонентов и позволяет восстановить экран без перезагрузки сайта.
 * Принимает дочерние элементы и необязательный резервный компонент; рендерит рабочий экран
 * или fallback с возможностью сброса ошибки.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  /** Сохраняет пойманную ошибку в состояние границы. */
  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: toError(error) };
  }

  /** Записывает ошибку и стек компонентов в консоль разработчика. */
  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(
      'ErrorBoundary caught an error:',
      toError(error),
      info.componentStack,
    );
  }

  /** Сбрасывает сохранённую ошибку, когда приложение перешло на другой маршрут. */
  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.error !== null &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.resetError();
    }
  }

  /** Очищает ошибку, чтобы пользователь мог повторно открыть экран. */
  resetError = (): void => {
    this.setState({ error: null });
  };

  /** Показывает дочерний экран либо резервный экран, если он завершился с ошибкой. */
  render(): ReactNode {
    const { error } = this.state;
    if (error === null) {
      return this.props.children;
    }
    const Fallback = this.props.FallbackComponent ?? DefaultFallback;
    return <Fallback error={error} resetError={this.resetError} />;
  }
}
