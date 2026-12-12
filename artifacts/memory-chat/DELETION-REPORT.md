# Удаление старых макетов

Из `artifacts/mockup-sandbox/src/components/mockups/` удалены **45 файлов в 9 папках** — `addition-setup`, `addition-visual`, `arithmetic-practice`, `digit-clarity`, `digit-mix`, `masikov-home`, `masikov-settings`, `masikov-start` и `math-categories`. Вместе с ними удалены локальные стили и переменные.

| Файл | Изменение |
|---|---|
| `artifacts/mockup-sandbox/src/App.tsx` | Добавлены пустое состояние галереи и заглушка с возвратом в галерею для недоступных макетов. |
| `artifacts/mockup-sandbox/src/.generated/mockup-components.ts` | Плагин Vite заново сгенерировал реестр без записей. |
| `artifacts/memory-chat/THEME-AUDIT.md` | Реестр помечен как исторический снимок, сделанный до удаления. |
| `artifacts/memory-chat/src/components/ui/select.tsx` | Убрана директива `'use client'` из клиентского Vite-приложения. Предупреждение о sourcemap возникало при попытке Rollup указать место этой директивы. |
| `artifacts/memory-chat/DELETION-REPORT.md` | Добавлена эта сводка. |

## Проверки

- `memory-chat` — TypeScript и production-сборка прошли.
- `mockup-sandbox` — TypeScript и production-сборка прошли.
- В браузере проверены 21 прежний адрес предпросмотра, переход в пустую галерею и четыре основных маршрута сайта.

## Для будущих макетов

Сохранены генератор `artifacts/mockup-sandbox/mockupPreviewPlugin.ts`, динамический маршрут `/preview/*` и галерея с состоянием «Нет доступных макетов». При появлении нового макета генератор добавит его в реестр. Общие компоненты, стили и маршрутизация сайта сохранены.
