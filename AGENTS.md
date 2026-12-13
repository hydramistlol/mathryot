# AGENTS.md — дизайн-система Mathryot

Эти правила применяются к новым и изменяемым элементам основного сайта. Пути ниже указаны от корня репозитория.

## Архитектура

- Основной сайт находится в `artifacts/memory-chat`. Он использует React, TypeScript, Vite и Tailwind CSS 4.1.
- Точка входа стилей и источник токенов — `artifacts/memory-chat/src/index.css`. Светлая тема задаётся в `:root`, тёмная — в `:root[data-theme="dark"]` на `<html>`. Семантические токены имеют префикс `--ui-*`.
- Tailwind подключает тему и утилиты без Preflight. Сохраняй этот способ подключения. Конфигурация цветов находится в `@theme inline` в CSS.
- `artifacts/memory-chat/src/light-palette.css` хранит существующие оттенки светлой темы для совместимости. Для новых элементов используй семантические токены.
- `artifacts/mockup-sandbox` — отдельный Vite-фронтенд со своим `src/index.css`. Для изменений в песочнице сначала проверь её собственные стили и компоненты.

## Токены

| Роль | Текущие токены |
| --- | --- |
| Фон страницы, карточки и всплывающие поверхности | `--ui-bg-base`, `--ui-bg-surface`, `--ui-bg-elevated` |
| Наведение и выбранное состояние | `--ui-bg-hover`, `--ui-bg-selected`, `--ui-bg-selected-hover` |
| Основной и второстепенный текст, текст на акцентной кнопке | `--ui-text-primary`, `--ui-text-secondary`, `--ui-text-on-accent` |
| Разделители, границы контролов и мягкая рамка выбора | `--ui-border-subtle`, `--ui-border-default`, `--ui-border-selected-soft` |
| Существующие границы выбора в отдельных правилах | `--ui-selection-border`, `--ui-selection-border-light` |
| Основное действие, наведение и линия активной вкладки | `--ui-accent-action`, `--ui-accent-action-hover`, `--ui-accent-tab` |
| Клавиатурный фокус | `--ui-focus-ring` |
| Успех, ошибка и предупреждение | `--ui-success`, `--ui-success-bg`, `--ui-success-border`, `--ui-danger`, `--ui-danger-bg`, `--ui-danger-border`, `--ui-warning`, `--ui-warning-bg`, `--ui-warning-border` |
| «Верно» и «Неверно» в тренировке и результатах | `--ui-result-success`, `--ui-result-success-bg`, `--ui-result-danger`, `--ui-result-danger-bg` |
| Шкалы, тени и подложка модальных окон | `--ui-progress-track`, `--ui-progress-fill`, `--ui-shadow`, `--ui-overlay` |

В CSS используй `var(--ui-…)`. В Tailwind используй утилиты, уже связанные с токенами, например `bg-bg-surface`, `text-text-primary` и `border-border-subtle`. Задавай сырые значения цветов в палитре, а в стилях элементов используй их по назначению через токены.

## Компоненты

В таблице пути даны относительно `artifacts/memory-chat/src/`.

| Компонент | Реализация и правила |
| --- | --- |
| Кнопки | `components/ui/button.tsx` для общих кнопок. Кнопки настройки и запуска также используют локальные стили в `settings-redesign.css`. Основное действие использует `--ui-accent-action` и `--ui-text-on-accent`. Второстепенные действия используют нейтральную поверхность и границу. |
| `Switch` | `components/ui/switch.tsx`, классы `.ui-switch` и `.ui-switch-thumb`. В настройках также используется нативная кнопка `.switch` с `role="switch"`. Стили тёмной темы находятся в `theme-controls.css`. У включённого переключателя синий трек и светлый бегунок, у заблокированного — нейтральные цвета. Контур применяется при клавиатурном фокусе. |
| `Checkbox` и `RadioGroup` | `components/ui/checkbox.tsx`, `components/ui/radio-group.tsx`. Общие правила нативных полей и `.ui-check-control` находятся в `theme-controls.css`. Сохраняй `checked`, `disabled` и видимый клавиатурный фокус. |
| `Select` и таймер | `components/ui/select.tsx` и таймер в `App.tsx`. Общие состояния триггера в `theme-controls.css`: нейтральный фон при наведении, подложка выбора и мягкая рамка при открытии. В списках границ сложности выбранный пункт обозначается галочкой. |
| Формат, разрядность и серия | `.addition-format-option` и кнопки в `.addition-choice-row`, `.addition-number-tiles` и `.session-series-options` в `App.tsx` и `addition-workbench.css`. Выбор определяется `input:checked` или `aria-pressed="true"`. Выбранный вариант использует `--ui-bg-selected`, `--ui-border-selected-soft` и `--ui-text-primary`. |
| Вкладки | `.tabs`, `.task-variant-tabs` и `.session-result-categories` в `settings-redesign.css`, `addition-workbench.css` и `practice-session.css`. Для активной вкладки используй основной цвет текста и нижнюю линию `--ui-accent-tab`. |
| Поле ответа и результаты | `.quiet-answer` в `practice-session.css`. Цвет каретки и нижней линии регулируются отдельно. Экран «Серия завершена» находится в `components/session-results.tsx`, его стили — в `practice-session.css`. |

## Протокол добавления нового элемента

1. **Найди аналог.** Определи назначение элемента, его состояния и ближайший существующий компонент. Переиспользуй его стили и поведение, если они подходят.
2. **Подбери токены.**
   1. Проверь фон, текст, границу и интерактивные состояния в обеих темах.
   2. Найди существующий токен с нужной ролью. Введи новый только для роли, которую существующие токены не покрывают.
   3. Добавь переменную с префиксом `--ui-*` в `:root` и `:root[data-theme="dark"]` в `artifacts/memory-chat/src/index.css` и привяжи её к `--color-*` в `@theme inline`.
3. **Подключи утилиты Tailwind 4.** Добавь переменную `--color-*` в блок `@theme inline` в `src/index.css` основного сайта. Например, `--color-bg-surface: var(--ui-bg-surface);` даёт класс `bg-bg-surface`. Переиспользуй существующую привязку, если она уже есть.
4. **Сохрани семантику состояний.** Используй существующие `aria-pressed`, `aria-selected`, `aria-expanded`, `checked` и `disabled` по их назначению. Учитывай `:focus-visible`. Ограничивай CSS нужным компонентом и экраном.
5. **Проверь результат.** Открой затронутый сценарий в обеих темах на десктопе и узком экране. Проверь обычное, выбранное, открытое и заблокированное состояния, если они применимы, а также наведение и клавиатурный фокус. Для изменений кода основного сайта запусти `pnpm --filter @workspace/memory-chat typecheck` и `PORT=3000 BASE_PATH=/ pnpm --filter @workspace/memory-chat build`.

## Композиция настроек

- Размещай секции на фоне страницы. Используй отступы `p-6` или `p-8`, промежутки `gap-8`, свободный межстрочный интервал и тонкую нижнюю линию `--ui-border-subtle`. Убирай сплошную заливку, внешние рамки и тени секций.
- Заголовки основных секций оформляй как `text-xl font-semibold`. Для «Серии» и «Порядка категорий» используй `text-sm font-medium text-text-secondary`, а для значений — основной цвет текста. Список категорий оформляй без плашек.
- Обычные варианты выбора имеют прозрачный фон и второстепенный текст. При наведении используй `--ui-bg-hover` и основной цвет текста. Выбранные варианты обозначай рамкой `--ui-border-selected-soft` и основным текстом без сплошной заливки.
- Сохраняй функциональную границу поля, нижнюю линию активной вкладки и клавиатурный фокус. Сплошную акцентную заливку оставляй для главной кнопки.
