# Темы Masikov

| Файл | Назначение |
|---|---|
| `src/styles/tokens.css` | Оттенки палитры |
| `src/styles/themes.css` | Семантические роли светлой и тёмной тем, совместимые цвета Radix |
| `src/styles/index.css` | Входная точка Tailwind 4 и стили приложения |
| `src/theme/` | Типы, `ThemeProvider` и `useTheme` |
| `src/components/ui/` | Общие компоненты `Button`, `Card`, `Input` и `Badge` |

Tailwind 4 получает цветовые утилиты из `@theme`. Приложение сохраняет существующий CSS-сброс и подключает слой утилит Tailwind. Браузер выставляет `data-theme` на `html` до первой отрисовки. Выбор сохраняется под ключом `masikov-theme`, а при первом визите действует системная тема.

## Правила для новых компонентов

- Страница использует `bg-bg-base`, карточки и модальные окна — `bg-bg-surface`, меню и подсказки — `bg-bg-elevated`.
- Основной текст использует `text-text-primary`, второстепенный — `text-text-secondary`. Границы используют `border-border-default` или `border-border-subtle`.
- Акцентные ссылки используют `text-accent hover:text-accent-hover active:text-accent-active`. Для залитой кнопки используйте `Button variant="primary"`: пара `bg-accent-fill text-text-on-solid` сохраняет приглушённую заливку в тёмной теме. Для фона `bg-accent` используется `text-text-inverse`.
- Для сообщений используйте пары `text-success bg-success-subtle`, `text-danger bg-danger-subtle` и `text-warning bg-warning-subtle`.
- Для фокуса используйте `focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2`.
- В JSX используйте цветовые утилиты. В обычных CSS-файлах обращайтесь к семантическим `var(--color-…)`. Значения цветов добавляйте только в `tokens.css`, а назначение ролей — в `themes.css`. Компонентам достаточно унаследовать тему через CSS.

## Пример

```tsx
<Card>
  <CardHeader>
    <CardTitle>Тренировка</CardTitle>
    <CardDescription>Введите ответ на пример.</CardDescription>
  </CardHeader>
  <CardContent>
    <label htmlFor="answer">Ответ</label>
    <Input id="answer" aria-invalid={false} disabled={false} />
    <div className="mt-4 flex flex-wrap gap-2">
      <Button variant="primary">Проверить</Button>
      <Button variant="secondary">Пропустить</Button>
      <Button variant="danger">Сбросить</Button>
      <Badge variant="success">Верно</Badge>
      <Badge variant="danger">Неверно</Badge>
      <Badge variant="warning">На паузе</Badge>
      <Badge variant="accent">Новая серия</Badge>
    </div>
  </CardContent>
</Card>
```

## Синий акцент тёмной темы

Значения до обновления. Фон страницы `#0D1117`, карточки `#161B22`, меню `#21262D`, основной текст `#D1D7E0`, вторичный `#A2ADBA`, обычная граница `#484F58`, тихий разделитель `#30363D`, акцент `#82A9D8`. Поверхности сохранены. Разделитель усилен, а для границ полей используется отдельный, более контрастный цвет.

Соответствие семантики примитивам в `src/styles/tokens.css`.

| Семантический токен | Примитив | Тёмное значение |
|---|---|---|
| `--color-bg-base` | `--neutral-950` | `#0D1117` |
| `--color-bg-surface` | `--neutral-900` | `#161B22` |
| `--color-bg-elevated` | `--neutral-800` | `#21262D` |
| `--color-text-primary` | `--neutral-150-dark` | `#E6EDF3` |
| `--color-text-secondary` | `--neutral-350-dark` | `#A2ADBA` |
| `--color-text-inverse` | `--neutral-950` | `#0D1117` |
| `--color-border-default` | `--neutral-600` | `#66768A` |
| `--color-border-subtle` | `--neutral-700` | `#4A5665` |
| `--color-accent` | `--blue-300` | `#58A6FF` |
| `--color-accent-hover` | `--blue-250` | `#79B8FF` |
| `--color-accent-active` | `--blue-200` | `#A5CEFF` |
| `--color-accent-subtle` | `--blue-950` | `#1C2837` |
| `--color-accent-indicator` | `--blue-550-dark` | `#2F81F7` |
| `--color-accent-fill` | `--blue-750-dark` | `#2569D8` |
| `--color-success` / `--color-success-subtle` | `--green-300` / `--green-950` | `#3FB950` / `#142A1B` |
| `--color-danger` / `--color-danger-subtle` | `--red-300` / `--red-950` | `#FF7B72` / `#352022` |
| `--color-warning` / `--color-warning-subtle` | `--amber-300` / `--amber-950` | `#D29922` / `#322714` |

В `src/styles/themes.css` один и тот же набор семантических имён объявлен через `@theme static` и переопределён внутри `:root[data-theme="dark"]`. Например, `--color-accent` даёт Tailwind классы `bg-accent`, `text-accent` и `outline-accent`, а `--color-accent-hover` даёт `hover:bg-accent-hover`. Для Tailwind 4 отдельный TypeScript-конфиг цветам не требуется.

Коэффициенты WCAG для проверенных пар. Для обычного текста минимум 4,5:1. Для крупного текста и существенных границ и иконок интерфейса минимум 3:1.

| Проверенная пара | Контраст |
|---|---:|
| Основной текст на карточке | 14,64:1 |
| Вторичный текст на фоне меню | 6,68:1 |
| Синий текст и фокус на фоне меню | 6,03:1 |
| Белый текст кнопки на синей заливке | 5,13:1 |
| Белый текст кнопки при наведении | 4,63:1 |
| Граница поля на фоне меню | 3,28:1 |
| Успех на зелёной подложке | 6,00:1 |
| Ошибка на красной подложке | 6,03:1 |
| Предупреждение на янтарной подложке | 5,79:1 |

Синий `#2F81F7` с белым текстом даёт 3,75:1, поэтому он используется на индикаторе, а для залитой кнопки берётся `bg-accent-fill text-text-on-solid`. Слабый разделитель используется в декоративной роли. Границу поля задаёт `border-border-default`, фокус — `focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40` с контрастным контуром. Неактивные кнопки используют `disabled:bg-bg-surface disabled:text-text-secondary disabled:border-border-subtle disabled:cursor-not-allowed`.
