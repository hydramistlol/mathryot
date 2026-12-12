# Сквозной аудит тем Mathryot

> Исторический отчёт. Девять старых групп макетов впоследствии удалены из песочницы. Реестр ниже отражает состояние на момент аудита.

| Компонент / файл | Проблема | Текущий класс/токен до правки | Предлагаемое исправление |
|---|---|---|---|
| Оба фронтенда, `checkbox.tsx`, `radio-group.tsx` | Акцентная обводка у пустого контрола | `border-primary` | Исправлено. Нейтральная `border-border-default` на сайте и `border-input` в песочнице |
| Сайт, `addition-workbench.css`, `settings-redesign.css`, `math-problems.css` | У обычных опций формата, длины, таблиц, серии, таймера, адаптивных списков, уровня и номера задачи слабо видна граница. Выбранные элементы получают насыщенный синий фон | `--color-border-subtle` или прозрачная граница. Выбор через `--color-control-selected` и `--color-control-selected-border` | Исправлено. Нейтральный контур в покое, лёгкая подложка и синяя рамка у выбранных |
| Сайт, `toggle.tsx`, `calendar.tsx`, `field.tsx` | У выбора заливка была полной или зависела от цвета основной кнопки | `bg-accent`, `bg-primary`, `bg-primary/5` | Исправлено. `bg-control-selected border-control-selected-border` |
| Сайт, `command.tsx`, `dropdown-menu.tsx`, `menubar.tsx`, `context-menu.tsx`, `navigation-menu.tsx`, `item.tsx`, `dialog.tsx` | Яркая заливка при наведении, фокусе, раскрытии или выборе. У кнопки закрытия диалога заливка привязана к открытию всего диалога | `focus:bg-accent`, `data-[state=open]:bg-accent`, `data-[selected=true]:bg-accent`, `bg-accent/50` | Исправлено. Тонированная поверхность для составных меню, отдельный контур фокуса, нейтральная кнопка закрытия |
| Сайт, тема и общие UI-компоненты. Песочница, `index.css` и галерея | Проверка пояснений, подсказок, подписей, источников, таймеров, счётчиков, статусов и заглушек | Сайт — `--color-text-secondary`, `--quiet-muted`, `--refined-muted`, `text-muted-foreground`. Песочница — `--muted-foreground`, `text-gray-400/500` | Сайт — исходный `#A2ADBA` проходит проверки. Песочница — галерея переведена на семантический цвет, вторичный тёмный текст осветлён |
| Сайт, таблицы и разделители, шапка, настройки, серия, таблица результатов, подсказки, каталог и задачи. Песочница, `index.css` | Тонкие линии плохо отделяют соседние участки | `--color-border-subtle`, `--result-line`, `--quiet-line`, `--refined-line`, `bg-border`, `--border` | Исправлено. Тихий разделитель получил больше контраста. Для важных границ у полей используется `--color-border-default` |
| Сайт, `dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `drawer.tsx`, панели настроек. Песочница, `index.css` | Окна получали фон страницы, вложенные панели и область настроек имели одинаковый фон. У макетов значения `--card` и `--popover` совпадали с `--background` | `bg-background`, одинаковый `--color-bg-surface` | Исправлено. Поверхности окон и вложенных панелей разведены. Песочница получила отдельные тона карточек и всплывающих окон |
| Сайт, ссылки шапки и каталога, действия настроек и сессии, составные элементы Radix и cmdk. Песочница, нативные контролы и общая библиотека | Часть элементов полагалась на браузерный контур или подавляла его через `outline-none` | Локальные `:focus`, кольца отдельных компонентов или стандарт браузера | Добавлен общий `:focus-visible` для клавиатуры, в том числе для меню, открытых через портал |
| Песочница, `App.tsx`, девять групп прототипов и библиотека. Сайт, `public/favicon.svg` | Жёсткие цвета в галерее, отдельных шаблонах прототипов и статическом изображении | `text-gray-*`, `bg-gray-*`, `color: "red"`, CSS-литералы и отдельные утилиты фиксированной палитры | Галерея переведена на токены. Для прототипов и оставшихся шаблонов дана карта миграции ниже. Цвет внутри статического фавикона относится к самому изображению |

## Как читать реестр

Проверено 221 исходное представление CSS, TS, TSX, HTML и SVG по репозиторию. Реестр в конце перечисляет места до правок, чтобы их можно было сопоставить с исходной версией. Поиск включает кандидатов, например синий цвет при фокусе, кнопки действия и сами объявления палитры. Наличие строки в реестре не означает дефект.

Поставляемые пользователям маршруты сайта проверены отдельно. Песочница запускается своим Vite-проектом и содержит стенд для старых макетов, ссылки на него отсутствуют в маршрутизаторе сайта. Пакеты API, схем и базы данных проверены на наличие представлений и тематических стилей, применимых к этому аудиту. Зависимости и продукты сборки исключены.

## Исправления до и после

### 1. Рамка в покое

```diff
- border border-primary
+ border border-border-default
```

У `Checkbox` заливка `data-[state=checked]:bg-primary` остаётся у маленькой отметки. У кнопок «Ответить» и «Начать» синий означает основное действие. Синий при `focus-visible` означает клавиатурный фокус. Полный указатель мест находится в разделе 1 реестра.

### 2. Выбор карточки

```diff
- data-[state=on]:bg-accent data-[state=on]:text-accent-foreground
+ border border-transparent data-[state=on]:bg-control-selected
+ data-[state=on]:border-control-selected-border data-[state=on]:text-text-primary
```

Настройки формата, разрядности, серии, таймера, адаптивных диапазонов и выбор задачи используют общую подложку `#1C2837` и контур `#2F81F7`. Переключатель темы обозначает режим иконкой, а переключатели включения операции и адаптации используют цвет дорожки в состоянии «Включено». Эти компактные индикаторы отличаются по назначению от выбранных карточек.

### 3. Второстепенный текст

```diff
- <p className="text-sm text-gray-400">
+ <p className="text-sm text-muted-foreground">
```

У токена сайта `#A2ADBA` контраст **8,31:1** на `#0D1117`, **7,60:1** на `#161B22` и **6,68:1** на `#21262D`. Порог 4,5:1 соблюдён на всех трёх поверхностях. Алиасы вторичного текста разрешаются в этот же токен. Полный список их употреблений приведён в разделе 3 реестра.

### 4. Разделитель

```diff
- --neutral-700: #3d4652;
+ --neutral-700: #4a5665;
```

Контраст декоративной линии на поверхности карточки вырос с **1,81:1** до **2,31:1**. Границы, необходимые для различения контрола, получают `--color-border-default`, который даёт **3,28:1** на фоне открытого меню. Норму 3:1 здесь проверяем для границы контрола, декоративные разделители служат для группировки.

### 5. Поверхность

```diff
- border bg-background
+ border border-border-subtle bg-bg-surface
```

Модальные окна получают поверхность карточки, выпадающие меню — приподнятую. Панель внутри настроек имеет `--color-bg-subtle`, тогда как внешняя область — `--color-bg-surface`. Карточки главной категории, задач, ошибки и итогов уже имеют собственную поверхность с контуром.

### 6. Клавиатурный фокус

```diff
- .nav-item { transition: color .16s ease; }
+ :where(a[href], button, input, [role="tab"], [role="option"]):focus-visible {
+   outline: 2px solid var(--color-accent);
+   outline-offset: 2px;
+ }
```

Рабочий селектор также охватывает меню, радиогруппы, переключатели, ползунки и редактируемые поля. Контур сфокусированной текстовой ошибки может брать семантический цвет ошибки из её собственного компонента.

### 7. Литеральные цвета

```diff
- <pre style={{ color: "red", padding: "2rem", fontFamily: "system-ui" }}>
+ <pre className="p-8 font-sans text-destructive">
```

Карта миграции для отдельной песочницы. В группах `addition-setup`, `addition-visual`, `arithmetic-practice`, `digit-clarity`, `digit-mix`, `masikov-home`, `masikov-settings`, `masikov-start` и `math-categories` фоны панелей можно постепенно заменять на `--card`, фон страницы на `--background`, серый текст на `--muted-foreground`, линии на `--border`, выбранное состояние на `--accent`, ошибки на `--destructive`. В классах песочницы используются `bg-card`, `bg-background`, `text-muted-foreground`, `border-border` и `text-destructive`. Исходные цвета исторических макетов сохранены для сравнения дизайнов. Реестр отмечает их расположение. Литералы в `tokens.css` и значениях палитры песочницы являются определениями источников цвета.

Токены сайта обновлены в `src/styles/themes.css` и `src/styles/tokens.css`. Клавиатурный стиль добавлен в `src/theme.css` и в стили песочницы.

## Реестр проверенных мест

Числа после файлов — номера строк до правок.

### 1. Границы и кольца с акцентом

- `artifacts/memory-chat/src/addition-settings-refined.css` — 117, 185, 222.
- `artifacts/memory-chat/src/addition-workbench.css` — 119, 247, 465, 487, 531, 603.
- `artifacts/memory-chat/src/components/ui/badge.tsx` — 8.
- `artifacts/memory-chat/src/components/ui/calendar.tsx` — 72, 203.
- `artifacts/memory-chat/src/components/ui/checkbox.tsx` — 13.
- `artifacts/memory-chat/src/components/ui/dialog.tsx` — 44.
- `artifacts/memory-chat/src/components/ui/field.tsx` — 119.
- `artifacts/memory-chat/src/components/ui/input-group.tsx` — 24.
- `artifacts/memory-chat/src/components/ui/input-otp.tsx` — 42.
- `artifacts/memory-chat/src/components/ui/input.tsx` — 12.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 33.
- `artifacts/memory-chat/src/components/ui/radio-group.tsx` — 28.
- `artifacts/memory-chat/src/components/ui/resizable.tsx` — 31.
- `artifacts/memory-chat/src/components/ui/select.tsx` — 21.
- `artifacts/memory-chat/src/components/ui/sheet.tsx` — 66.
- `artifacts/memory-chat/src/components/ui/slider.tsx` — 20.
- `artifacts/memory-chat/src/components/ui/switch.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/tabs.tsx` — 29, 44.
- `artifacts/memory-chat/src/components/ui/textarea.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/toast.tsx` — 62.
- `artifacts/memory-chat/src/components/ui/toggle.tsx` — 7.
- `artifacts/memory-chat/src/index.css` — 65.
- `artifacts/memory-chat/src/pages/math-categories.css` — 53.
- `artifacts/memory-chat/src/pages/math-problems.css` — 69, 138.
- `artifacts/memory-chat/src/practice-session.css` — 212, 1163, 1722.
- `artifacts/memory-chat/src/settings-redesign.css` — 422, 490, 545, 852, 962, 1776, 1797, 1878, 1964, 2354, 2360, 2361, 2537, 2561, 2701, 2736, 2762, 2908, 3160, 3251.
- `artifacts/memory-chat/src/styles/themes.css` — 121, 133, 141.
- `artifacts/memory-chat/src/theme.css` — 19.
- `artifacts/mockup-sandbox/src/components/ui/badge.tsx` — 7.
- `artifacts/mockup-sandbox/src/components/ui/button.tsx` — 8.
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx` — 73, 204.
- `artifacts/mockup-sandbox/src/components/ui/checkbox.tsx` — 14.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 45.
- `artifacts/mockup-sandbox/src/components/ui/field.tsx` — 120.
- `artifacts/mockup-sandbox/src/components/ui/input-group.tsx` — 23.
- `artifacts/mockup-sandbox/src/components/ui/input-otp.tsx` — 43.
- `artifacts/mockup-sandbox/src/components/ui/input.tsx` — 11.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 34.
- `artifacts/mockup-sandbox/src/components/ui/radio-group.tsx` — 29.
- `artifacts/mockup-sandbox/src/components/ui/resizable.tsx` — 32.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 22.
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx` — 67.
- `artifacts/mockup-sandbox/src/components/ui/slider.tsx` — 21.
- `artifacts/mockup-sandbox/src/components/ui/switch.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/tabs.tsx` — 30, 45.
- `artifacts/mockup-sandbox/src/components/ui/textarea.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/toast.tsx` — 63.
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx` — 8.

### 2. Выбор, сплошной фон и подсветка

- `artifacts/memory-chat/src/App.tsx` — 706, 708, 1086, 1112, 1814, 1917, 1919, 1921, 1933, 2055, 2132, 2226, 2231, 2302, 2324, 2341, 2554.
- `artifacts/memory-chat/src/addition-settings-refined.css` — 41, 116, 186, 344, 349.
- `artifacts/memory-chat/src/addition-workbench.css` — 120, 532, 604, 661, 663, 668, 672.
- `artifacts/memory-chat/src/components/ui/calendar.tsx` — 106, 110, 112, 193, 203.
- `artifacts/memory-chat/src/components/ui/checkbox.tsx` — 13.
- `artifacts/memory-chat/src/components/ui/command.tsx` — 117.
- `artifacts/memory-chat/src/components/ui/context-menu.tsx` — 27, 80, 96, 99, 120.
- `artifacts/memory-chat/src/components/ui/dialog.tsx` — 44.
- `artifacts/memory-chat/src/components/ui/dropdown-menu.tsx` — 29, 86, 102, 105, 126.
- `artifacts/memory-chat/src/components/ui/field.tsx` — 119.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 33.
- `artifacts/memory-chat/src/components/ui/menubar.tsx` — 58, 75, 136, 152, 155, 175.
- `artifacts/memory-chat/src/components/ui/navigation-menu.tsx` — 43.
- `artifacts/memory-chat/src/components/ui/progress.tsx` — 14, 20.
- `artifacts/memory-chat/src/components/ui/sidebar.tsx` — 519, 687.
- `artifacts/memory-chat/src/components/ui/skeleton.tsx` — 9.
- `artifacts/memory-chat/src/components/ui/slider.tsx` — 17, 18.
- `artifacts/memory-chat/src/components/ui/sonner.tsx` — 21.
- `artifacts/memory-chat/src/components/ui/switch.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/toggle.tsx` — 7, 13.
- `artifacts/memory-chat/src/components/ui/tooltip.tsx` — 22.
- `artifacts/memory-chat/src/index.css` — 42, 56, 58, 68, 73, 74, 79.
- `artifacts/memory-chat/src/lib/addition-preview.ts` — 126.
- `artifacts/memory-chat/src/pages/math-categories.css` — 37, 51, 54, 58, 64, 78, 84, 136, 139, 172, 177, 184.
- `artifacts/memory-chat/src/pages/math-problems.css` — 70.
- `artifacts/memory-chat/src/practice-session.css` — 93, 117, 122, 213, 236, 240, 724, 965, 1271, 1274, 1439, 1614, 1789, 1831, 1851.
- `artifacts/memory-chat/src/settings-redesign.css` — 16, 55, 161, 165, 247, 297, 421, 491, 593, 622, 685, 691, 782, 830, 832, 846, 887, 895, 902, 927, 964, 1021, 1026, 1525, 1923, 1939, 2013, 2240, 2247, 2251, 2255, 2259, 2265, 2279, 2287, 2288, 2291, 2305, 2315, 2320, 2325, 2330, 2336, 2340, 2344, 2348, 2352, 2359, 2365, 2372, 2376, 2380, 2385, 2392, 2397, 2403, 2408, 2419, 2424, 2431, 2436, 2440, 2446, 2451, 2455, 2459, 2463, 2469, 2473, 2536, 2560, 2564, 2571, 2702, 2763, 3085, 3161, 3250, 3252.
- `artifacts/memory-chat/src/styles/themes.css` — 119, 121, 136, 138.
- `artifacts/memory-chat/src/theme.css` — 102, 106.
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.css` — 23, 24, 29, 30, 38, 41, 42, 95, 100.
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.tsx` — 141, 160, 172, 173, 180, 181, 289, 347, 371.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Current.tsx` — 431, 433, 1577, 1604, 1625, 1715, 1720, 1730, 1735, 1907, 2102, 2181.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css` — 41, 137.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.tsx` — 432, 434, 1577, 1604, 1625, 1715, 1720, 1730, 1735, 1905, 2105, 2184.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css` — 41, 57, 72, 73, 178, 284, 288, 556, 728, 757, 2152, 2379, 2386, 2394, 2398, 2404, 2418, 2426, 2430, 2444, 2454, 2459, 2464, 2469, 2475, 2479, 2483, 2487, 2491, 2498, 2504, 2511, 2519, 2524, 2531, 2536, 2542, 2547, 2558, 2563, 2570, 2575, 2579, 2585, 2590, 2594, 2598, 2602, 2608, 2612, 2675, 2699, 2703, 3876.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css` — 379.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/_group.css` — 27, 43, 57, 58, 160, 237, 241, 498, 647, 676, 1942, 2169, 2176, 2184, 2188, 2194, 2208, 2216, 2220, 2234, 2244, 2249, 2254, 2259, 2265, 2269, 2273, 2277, 2281, 2288, 2294, 2301, 2309, 2314, 2321, 2326, 2332, 2337, 2348, 2353, 2360, 2365, 2369, 2375, 2380, 2384, 2388, 2392, 2398, 2402.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Current.tsx` — 128.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_group.css` — 41, 57, 72, 73, 178, 284, 288, 556, 728, 757, 2115, 2342, 2349, 2357, 2361, 2367, 2381, 2389, 2393, 2407, 2417, 2422, 2427, 2432, 2438, 2442, 2446, 2450, 2454, 2461, 2467, 2474, 2482, 2487, 2494, 2499, 2505, 2510, 2521, 2526, 2533, 2538, 2542, 2548, 2553, 2557, 2561, 2565, 2571, 2575, 2638, 2661, 2665.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/MemberCatalog.tsx` — 77.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/PublicHome.tsx` — 67.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/_group.css` — 268.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Current.tsx` — 244, 316, 331, 338, 386, 450.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.css` — 48, 125, 129, 386, 535, 564.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.tsx` — 955, 985, 1006, 1150, 1226.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/_group.css` — 27, 43, 57, 58.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Focus.tsx` — 28, 65, 66, 67, 68.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.css` — 617.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchConsole.tsx` — 64, 65, 109, 111, 116, 117, 134, 157.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/_group.css` — 88.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.css` — 1, 14, 21, 70, 78.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/_group.css` — 88, 138, 145, 151, 250.
- `artifacts/mockup-sandbox/src/components/ui/badge.tsx` — 13.
- `artifacts/mockup-sandbox/src/components/ui/button.tsx` — 14.
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx` — 107, 111, 113, 194, 204.
- `artifacts/mockup-sandbox/src/components/ui/checkbox.tsx` — 14.
- `artifacts/mockup-sandbox/src/components/ui/command.tsx` — 118.
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx` — 28, 81, 97, 100, 121.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 45.
- `artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx` — 30, 87, 103, 106, 127.
- `artifacts/mockup-sandbox/src/components/ui/field.tsx` — 120.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 34.
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx` — 59, 76, 137, 153, 156, 176.
- `artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx` — 44.
- `artifacts/mockup-sandbox/src/components/ui/progress.tsx` — 15, 21.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 121.
- `artifacts/mockup-sandbox/src/components/ui/sidebar.tsx` — 509, 675.
- `artifacts/mockup-sandbox/src/components/ui/skeleton.tsx` — 9.
- `artifacts/mockup-sandbox/src/components/ui/slider.tsx` — 18, 19.
- `artifacts/mockup-sandbox/src/components/ui/sonner.tsx` — 21.
- `artifacts/mockup-sandbox/src/components/ui/switch.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx` — 8, 14.
- `artifacts/mockup-sandbox/src/components/ui/tooltip.tsx` — 23.

### 3. Второстепенный текст

- `artifacts/memory-chat/src/addition-settings-refined.css` — 3, 36, 96, 135, 275, 295.
- `artifacts/memory-chat/src/addition-workbench.css` — 237, 679.
- `artifacts/memory-chat/src/components/ui/accordion.tsx` — 34.
- `artifacts/memory-chat/src/components/ui/alert-dialog.tsx` — 91.
- `artifacts/memory-chat/src/components/ui/badge.tsx` — 17.
- `artifacts/memory-chat/src/components/ui/breadcrumb.tsx` — 21.
- `artifacts/memory-chat/src/components/ui/button.tsx` — 7.
- `artifacts/memory-chat/src/components/ui/calendar.tsx` — 83, 89, 98, 116, 120.
- `artifacts/memory-chat/src/components/ui/card.tsx` — 48.
- `artifacts/memory-chat/src/components/ui/chart.tsx` — 196, 236, 297.
- `artifacts/memory-chat/src/components/ui/command.tsx` — 29, 46, 89, 133.
- `artifacts/memory-chat/src/components/ui/context-menu.tsx` — 172.
- `artifacts/memory-chat/src/components/ui/dialog.tsx` — 44, 102.
- `artifacts/memory-chat/src/components/ui/drawer.tsx` — 98.
- `artifacts/memory-chat/src/components/ui/empty.tsx` — 75.
- `artifacts/memory-chat/src/components/ui/field.tsx` — 145, 175.
- `artifacts/memory-chat/src/components/ui/form.tsx` — 138.
- `artifacts/memory-chat/src/components/ui/input-group.tsx` — 37, 120.
- `artifacts/memory-chat/src/components/ui/input.tsx` — 12.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 136.
- `artifacts/memory-chat/src/components/ui/kbd.tsx` — 8.
- `artifacts/memory-chat/src/components/ui/menubar.tsx` — 227.
- `artifacts/memory-chat/src/components/ui/select.tsx` — 21.
- `artifacts/memory-chat/src/components/ui/sheet.tsx` — 122.
- `artifacts/memory-chat/src/components/ui/sonner.tsx` — 19, 23.
- `artifacts/memory-chat/src/components/ui/table.tsx` — 75, 104.
- `artifacts/memory-chat/src/components/ui/tabs.tsx` — 14.
- `artifacts/memory-chat/src/components/ui/textarea.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/toggle.tsx` — 7.
- `artifacts/memory-chat/src/index.css` — 44, 46, 50, 53, 66, 85, 96.
- `artifacts/memory-chat/src/pages/math-categories.css` — 87, 109, 147.
- `artifacts/memory-chat/src/practice-session.css` — 10, 43, 55, 282, 327, 434, 459, 488, 517, 562, 577, 604, 746, 1048, 1131, 1174, 1199, 1285, 1305, 1323, 1371, 1397, 1406, 1427, 1464, 1493, 1728.
- `artifacts/memory-chat/src/settings-redesign.css` — 75, 95, 120, 125, 151, 201, 225, 306, 344, 359, 449, 616, 657, 670, 708, 802, 873, 891, 908, 951, 976, 989, 1413, 1452, 1512, 1585, 1596, 1605, 1663, 1676, 1687, 1705, 1807, 1823, 1845, 1857, 1873, 1908, 1954, 1965, 2292, 2321, 2368, 2382, 2388, 2504, 2589, 2729, 2780, 2837, 2865, 2900.
- `artifacts/memory-chat/src/styles/themes.css` — 10, 67, 126.
- `artifacts/memory-chat/src/theme.css` — 27, 71, 93.
- `artifacts/mockup-sandbox/src/App.tsx` — 106, 109, 111.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css` — 3, 118, 156.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css` — 3175.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css` — 7.
- `artifacts/mockup-sandbox/src/components/ui/accordion.tsx` — 35.
- `artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx` — 92.
- `artifacts/mockup-sandbox/src/components/ui/breadcrumb.tsx` — 22.
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx` — 84, 90, 99, 117, 121.
- `artifacts/mockup-sandbox/src/components/ui/card.tsx` — 50.
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx` — 196, 236, 297.
- `artifacts/mockup-sandbox/src/components/ui/command.tsx` — 30, 47, 90, 134.
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx` — 173.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 45, 103.
- `artifacts/mockup-sandbox/src/components/ui/drawer.tsx` — 99.
- `artifacts/mockup-sandbox/src/components/ui/empty.tsx` — 76.
- `artifacts/mockup-sandbox/src/components/ui/field.tsx` — 146, 176.
- `artifacts/mockup-sandbox/src/components/ui/form.tsx` — 136.
- `artifacts/mockup-sandbox/src/components/ui/input-group.tsx` — 35, 118.
- `artifacts/mockup-sandbox/src/components/ui/input.tsx` — 11.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 137.
- `artifacts/mockup-sandbox/src/components/ui/kbd.tsx` — 8.
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx` — 228.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 22.
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx` — 123.
- `artifacts/mockup-sandbox/src/components/ui/sonner.tsx` — 19, 23.
- `artifacts/mockup-sandbox/src/components/ui/table.tsx` — 76, 105.
- `artifacts/mockup-sandbox/src/components/ui/tabs.tsx` — 15.
- `artifacts/mockup-sandbox/src/components/ui/textarea.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx` — 8.
- `artifacts/mockup-sandbox/src/index.css` — 22, 92, 141, 182.

### 4. Разделители и тонкие границы

- `artifacts/memory-chat/src/addition-settings-refined.css` — 4, 13, 22, 31, 54, 65, 84, 111, 144, 177, 194, 205, 217, 230, 242, 253, 264, 287, 315, 325.
- `artifacts/memory-chat/src/addition-workbench.css` — 27, 65, 102, 205, 345, 391, 407, 429, 461, 481, 516, 578, 619, 677.
- `artifacts/memory-chat/src/components/ui/badge.tsx` — 17, 19.
- `artifacts/memory-chat/src/components/ui/breadcrumb.tsx` — 74, 88, 112.
- `artifacts/memory-chat/src/components/ui/button-group.tsx` — 2, 59, 63, 65, 79.
- `artifacts/memory-chat/src/components/ui/button.tsx` — 7, 15, 16.
- `artifacts/memory-chat/src/components/ui/card.tsx` — 10.
- `artifacts/memory-chat/src/components/ui/chart.tsx` — 179.
- `artifacts/memory-chat/src/components/ui/command.tsx` — 98, 99, 100, 102, 108, 151.
- `artifacts/memory-chat/src/components/ui/context-menu.tsx` — 153, 154, 155, 157, 163, 189.
- `artifacts/memory-chat/src/components/ui/dropdown-menu.tsx` — 159, 160, 161, 163, 169, 192.
- `artifacts/memory-chat/src/components/ui/field.tsx` — 5, 155, 172, 239.
- `artifacts/memory-chat/src/components/ui/input-otp.tsx` — 58, 66, 68.
- `artifacts/memory-chat/src/components/ui/input.tsx` — 12.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 3, 18, 21, 23, 38, 187.
- `artifacts/memory-chat/src/components/ui/menubar.tsx` — 208, 209, 210, 212, 218, 242.
- `artifacts/memory-chat/src/components/ui/select.tsx` — 135, 136, 137, 139, 145, 155.
- `artifacts/memory-chat/src/components/ui/separator.tsx` — 2, 5, 6, 7, 13, 26, 28.
- `artifacts/memory-chat/src/components/ui/sidebar.tsx` — 7, 357, 360, 362, 723.
- `artifacts/memory-chat/src/components/ui/sonner.tsx` — 18.
- `artifacts/memory-chat/src/index.css` — 13, 38, 43, 44, 64, 71, 88, 89, 90, 91, 92, 95, 98, 101.
- `artifacts/memory-chat/src/pages/home.css` — 47, 59.
- `artifacts/memory-chat/src/pages/math-categories.css` — 28, 39, 69, 129, 138.
- `artifacts/memory-chat/src/pages/math-problems.css` — 30, 153.
- `artifacts/memory-chat/src/practice-session.css` — 11, 62, 73, 151, 219, 268, 353, 367, 395, 424, 456, 465, 481, 536, 546, 589, 611, 672, 679, 691, 709, 738, 770, 783, 902, 979, 1140, 1232, 1249, 1265, 1273, 1302, 1316, 1385, 1386, 1424, 1612, 1712, 1808.
- `artifacts/memory-chat/src/settings-redesign.css` — 17, 32, 70, 133, 145, 188, 211, 321, 403, 412, 471, 484, 524, 540, 559, 566, 571, 576, 780, 809, 870, 879, 900, 940, 1012, 1038, 1186, 1421, 1450, 1494, 1509, 1524, 1543, 1615, 1673, 1775, 1796, 1837, 1898, 2026, 2242, 2268, 2282, 2353, 2374, 2387, 2415, 2481, 2523, 2532, 2555, 2600, 2608, 2684, 2696, 2726, 2757, 2812, 2836, 3050, 3060, 3144, 3173, 3194, 3231.
- `artifacts/memory-chat/src/styles/themes.css` — 7, 8, 64, 65, 124, 131, 132, 140, 145, 146.
- `artifacts/memory-chat/src/theme.css` — 15, 26, 68, 76, 97.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css` — 4, 31, 54, 65, 106, 165, 215, 226, 251, 274, 336, 346.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css` — 3176, 3227, 3236.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css` — 8, 91, 99.
- `artifacts/mockup-sandbox/src/components/ui/breadcrumb.tsx` — 75, 89, 113.
- `artifacts/mockup-sandbox/src/components/ui/button-group.tsx` — 5, 60, 64, 66, 80.
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx` — 179.
- `artifacts/mockup-sandbox/src/components/ui/command.tsx` — 99, 100, 101, 103, 109, 152.
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx` — 154, 155, 156, 158, 164, 190.
- `artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx` — 160, 161, 162, 164, 170, 193.
- `artifacts/mockup-sandbox/src/components/ui/field.tsx` — 8, 156, 173, 240.
- `artifacts/mockup-sandbox/src/components/ui/input-otp.tsx` — 59, 67, 69.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 6, 19, 22, 24, 39, 188.
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx` — 209, 210, 211, 213, 219, 243.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 136, 137, 138, 140, 146, 156.
- `artifacts/mockup-sandbox/src/components/ui/separator.tsx` — 2, 6, 7, 8, 14, 27, 29.
- `artifacts/mockup-sandbox/src/components/ui/sidebar.tsx` — 12, 348, 351, 353, 711.
- `artifacts/mockup-sandbox/src/components/ui/sonner.tsx` — 18.
- `artifacts/mockup-sandbox/src/index.css` — 166.

### 5. Фон страниц и контейнеров

- `artifacts/memory-chat/src/addition-settings-refined.css` — 5, 7, 12, 24, 57, 113, 118, 146, 207, 223, 232, 244, 254, 266, 317, 328.
- `artifacts/memory-chat/src/addition-workbench.css` — 29, 104, 174, 207, 249, 258, 270, 327, 393, 431, 449, 466, 483, 518, 580, 621, 638, 678.
- `artifacts/memory-chat/src/components/ui/alert-dialog.tsx` — 36.
- `artifacts/memory-chat/src/components/ui/alert.tsx` — 10.
- `artifacts/memory-chat/src/components/ui/badge.tsx` — 17.
- `artifacts/memory-chat/src/components/ui/button.tsx` — 7, 15, 16, 17.
- `artifacts/memory-chat/src/components/ui/calendar.tsx` — 31, 76.
- `artifacts/memory-chat/src/components/ui/card.tsx` — 10.
- `artifacts/memory-chat/src/components/ui/chart.tsx` — 179, 214.
- `artifacts/memory-chat/src/components/ui/command.tsx` — 17, 46.
- `artifacts/memory-chat/src/components/ui/context-menu.tsx` — 46, 62.
- `artifacts/memory-chat/src/components/ui/dialog.tsx` — 38.
- `artifacts/memory-chat/src/components/ui/drawer.tsx` — 43.
- `artifacts/memory-chat/src/components/ui/dropdown-menu.tsx` — 49, 67.
- `artifacts/memory-chat/src/components/ui/empty.tsx` — 35.
- `artifacts/memory-chat/src/components/ui/field.tsx` — 175.
- `artifacts/memory-chat/src/components/ui/hover-card.tsx` — 18.
- `artifacts/memory-chat/src/components/ui/input-group.tsx` — 136, 152.
- `artifacts/memory-chat/src/components/ui/input.tsx` — 12.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 37, 78.
- `artifacts/memory-chat/src/components/ui/kbd.tsx` — 10.
- `artifacts/memory-chat/src/components/ui/menubar.tsx` — 43, 94, 117.
- `artifacts/memory-chat/src/components/ui/navigation-menu.tsx` — 43, 88.
- `artifacts/memory-chat/src/components/ui/popover.tsx` — 21.
- `artifacts/memory-chat/src/components/ui/select.tsx` — 21, 77.
- `artifacts/memory-chat/src/components/ui/sheet.tsx` — 33.
- `artifacts/memory-chat/src/components/ui/sidebar.tsx` — 220, 312, 329, 483.
- `artifacts/memory-chat/src/components/ui/slider.tsx` — 20.
- `artifacts/memory-chat/src/components/ui/sonner.tsx` — 18.
- `artifacts/memory-chat/src/components/ui/switch.tsx` — 19.
- `artifacts/memory-chat/src/components/ui/tabs.tsx` — 29.
- `artifacts/memory-chat/src/components/ui/textarea.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/toast.tsx` — 29, 62.
- `artifacts/memory-chat/src/components/ui/toggle.tsx` — 11, 13.
- `artifacts/memory-chat/src/index.css` — 7, 14, 23, 36, 61, 67, 75, 77, 82, 88, 89, 92, 97, 102, 103.
- `artifacts/memory-chat/src/pages/home.css` — 4, 51, 60.
- `artifacts/memory-chat/src/pages/math-categories.css` — 31, 41, 54, 72, 131, 146.
- `artifacts/memory-chat/src/pages/math-problems.css` — 32, 57, 136, 143, 157.
- `artifacts/memory-chat/src/practice-session.css` — 4, 75, 153, 168, 220, 305, 336, 355, 369, 397, 426, 458, 466, 483, 538, 548, 591, 613, 667, 681, 711, 723, 787, 800, 904, 922, 981, 989, 1068, 1164, 1234, 1251, 1266, 1284, 1304, 1317, 1370, 1387, 1426, 1451, 1723, 1810.
- `artifacts/memory-chat/src/settings-redesign.css` — 18, 22, 104, 135, 234, 265, 323, 405, 413, 423, 473, 485, 505, 526, 541, 546, 594, 628, 643, 714, 754, 758, 811, 831, 853, 872, 880, 903, 942, 1014, 1191, 1390, 1394, 1398, 1423, 1431, 1496, 1511, 1545, 1559, 1560, 1595, 1675, 1726, 1779, 1839, 1840, 1900, 2243, 2252, 2270, 2283, 2333, 2355, 2377, 2483, 2525, 2533, 2538, 2557, 2602, 2686, 2697, 2728, 2737, 2814, 3051, 3062, 3071, 3146, 3175, 3195, 3233, 3247.
- `artifacts/memory-chat/src/styles/themes.css` — 113, 115, 117, 122, 125, 134.
- `artifacts/memory-chat/src/theme.css` — 14, 25, 70, 88, 98.
- `artifacts/mockup-sandbox/src/App.tsx` — 101.
- `artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx` — 37.
- `artifacts/mockup-sandbox/src/components/ui/alert.tsx` — 11.
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx` — 32, 77.
- `artifacts/mockup-sandbox/src/components/ui/card.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx` — 179, 214.
- `artifacts/mockup-sandbox/src/components/ui/command.tsx` — 18, 47.
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx` — 47, 63.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 39.
- `artifacts/mockup-sandbox/src/components/ui/drawer.tsx` — 44.
- `artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx` — 50, 68.
- `artifacts/mockup-sandbox/src/components/ui/empty.tsx` — 36.
- `artifacts/mockup-sandbox/src/components/ui/field.tsx` — 176.
- `artifacts/mockup-sandbox/src/components/ui/hover-card.tsx` — 19.
- `artifacts/mockup-sandbox/src/components/ui/input-group.tsx` — 134, 150.
- `artifacts/mockup-sandbox/src/components/ui/input.tsx` — 11.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 38, 79.
- `artifacts/mockup-sandbox/src/components/ui/kbd.tsx` — 10.
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx` — 44, 95, 118.
- `artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx` — 44, 89.
- `artifacts/mockup-sandbox/src/components/ui/popover.tsx` — 22.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 22, 78.
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx` — 34.
- `artifacts/mockup-sandbox/src/components/ui/sidebar.tsx` — 213, 303, 320, 473.
- `artifacts/mockup-sandbox/src/components/ui/slider.tsx` — 21.
- `artifacts/mockup-sandbox/src/components/ui/sonner.tsx` — 18.
- `artifacts/mockup-sandbox/src/components/ui/switch.tsx` — 20.
- `artifacts/mockup-sandbox/src/components/ui/tabs.tsx` — 30.
- `artifacts/mockup-sandbox/src/components/ui/textarea.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/toast.tsx` — 30, 63.
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx` — 12, 14.
- `artifacts/mockup-sandbox/src/index.css` — 81, 83, 85, 130, 132, 134, 169.

### 6. Интерактивность и фокус

- `artifacts/memory-chat/src/App.tsx` — 594, 597, 628, 660, 663, 1039, 1704, 1707, 1713, 1721, 1768, 1776, 1787, 1790, 1809, 1813, 1815, 1847, 1851, 1880, 1890, 1891, 1932, 1934, 1968, 1969, 1988, 1989, 2005, 2006, 2017, 2019, 2051, 2055, 2067, 2068, 2076, 2077, 2091, 2093, 2102, 2103, 2130, 2146, 2150, 2161, 2165, 2180, 2185, 2195, 2200, 2224, 2226, 2231, 2241, 2242, 2255, 2256, 2273, 2275, 2297, 2299, 2301, 2304, 2324, 2332, 2338, 2355, 2356, 2364, 2365, 2377, 2378, 2390, 2392, 2418, 2419, 2427, 2428, 2474, 2479, 2483, 2574, 2578, 2587, 2593, 2616, 2661, 2668, 2676, 2682, 2701, 2705.
- `artifacts/memory-chat/src/addition-settings-refined.css` — 352.
- `artifacts/memory-chat/src/addition-workbench.css` — 611.
- `artifacts/memory-chat/src/components/error-boundary.tsx` — 65, 67.
- `artifacts/memory-chat/src/components/practice-help-dialog.tsx` — 604, 605, 608.
- `artifacts/memory-chat/src/components/session-results.tsx` — 42, 50, 116, 160, 163.
- `artifacts/memory-chat/src/components/theme-toggle.tsx` — 9, 10.
- `artifacts/memory-chat/src/components/ui/accordion.tsx` — 9, 10, 12, 21, 22, 25, 35, 38.
- `artifacts/memory-chat/src/components/ui/alert-dialog.tsx` — 8, 99, 100, 102, 108.
- `artifacts/memory-chat/src/components/ui/badge.tsx` — 8.
- `artifacts/memory-chat/src/components/ui/button-group.tsx` — 7.
- `artifacts/memory-chat/src/components/ui/button.tsx` — 7.
- `artifacts/memory-chat/src/components/ui/carousel.tsx` — 213, 242.
- `artifacts/memory-chat/src/components/ui/chart.tsx` — 52.
- `artifacts/memory-chat/src/components/ui/checkbox.tsx` — 13.
- `artifacts/memory-chat/src/components/ui/command.tsx` — 46, 111, 112, 114, 117, 124.
- `artifacts/memory-chat/src/components/ui/context-menu.tsx` — 8, 27, 72, 73, 77, 80, 87, 96, 103, 105, 120, 126, 128.
- `artifacts/memory-chat/src/components/ui/dialog.tsx` — 8, 12, 44, 47.
- `artifacts/memory-chat/src/components/ui/drawer.tsx` — 16, 20.
- `artifacts/memory-chat/src/components/ui/dropdown-menu.tsx` — 10, 29, 78, 79, 83, 86, 93, 102, 109, 111, 126, 132, 134.
- `artifacts/memory-chat/src/components/ui/hover-card.tsx` — 7, 18.
- `artifacts/memory-chat/src/components/ui/input-group.tsx` — 14, 24, 68, 136, 152.
- `artifacts/memory-chat/src/components/ui/input.tsx` — 9, 12.
- `artifacts/memory-chat/src/components/ui/item.tsx` — 33.
- `artifacts/memory-chat/src/components/ui/menubar.tsx` — 52, 53, 55, 58, 64, 75, 128, 129, 133, 136, 143, 152, 159, 161, 175, 181, 183.
- `artifacts/memory-chat/src/components/ui/navigation-menu.tsx` — 40, 43, 47, 48, 50, 60, 62.
- `artifacts/memory-chat/src/components/ui/popover.tsx` — 7, 21.
- `artifacts/memory-chat/src/components/ui/radio-group.tsx` — 21, 22, 25, 28, 36, 39.
- `artifacts/memory-chat/src/components/ui/resizable.tsx` — 31.
- `artifacts/memory-chat/src/components/ui/select.tsx` — 15, 16, 18, 21, 30, 32, 114, 115, 117, 120, 126, 128, 130, 131, 133.
- `artifacts/memory-chat/src/components/ui/sheet.tsx` — 11, 13, 66, 69.
- `artifacts/memory-chat/src/components/ui/sidebar.tsx` — 257, 269, 270, 286, 290, 291, 408, 429, 477, 564, 689.
- `artifacts/memory-chat/src/components/ui/slider.tsx` — 20.
- `artifacts/memory-chat/src/components/ui/switch.tsx` — 11.
- `artifacts/memory-chat/src/components/ui/tabs.tsx` — 23, 24, 26, 29, 35, 44.
- `artifacts/memory-chat/src/components/ui/textarea.tsx` — 9, 11.
- `artifacts/memory-chat/src/components/ui/toast.tsx` — 62, 77.
- `artifacts/memory-chat/src/components/ui/toggle-group.tsx` — 35, 36, 42, 54, 58.
- `artifacts/memory-chat/src/components/ui/toggle.tsx` — 7.
- `artifacts/memory-chat/src/components/ui/tooltip.tsx` — 11.
- `artifacts/memory-chat/src/index.css` — 31, 32, 48, 64, 97, 103.
- `artifacts/memory-chat/src/pages/home.css` — 63.
- `artifacts/memory-chat/src/pages/home.tsx` — 19.
- `artifacts/memory-chat/src/pages/math-categories.css` — 58.
- `artifacts/memory-chat/src/pages/math-categories.tsx` — 16, 20, 35, 50, 58.
- `artifacts/memory-chat/src/pages/math-problems.css` — 159.
- `artifacts/memory-chat/src/pages/math-problems.tsx` — 56, 63, 64, 76, 88, 92, 93, 110, 111, 118, 125, 128.
- `artifacts/memory-chat/src/practice-session.css` — 224, 340, 341, 470, 992, 1035, 1142, 1161, 1162, 1169, 1277, 1278, 1721.
- `artifacts/memory-chat/src/settings-redesign.css` — 384, 416, 627, 1528, 1778, 1795, 1985, 2359, 2746, 2914, 2915, 3256, 3257.
- `artifacts/memory-chat/src/theme.css` — 80.
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.css` — 92, 102, 110.
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.tsx` — 134, 136, 139, 142, 155, 158, 161, 171, 173, 181, 194, 195, 200, 201, 202, 207, 208, 215, 235, 260, 266, 278, 284, 288, 290, 318, 324, 336, 342, 346, 348, 363, 371, 373.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Current.tsx` — 19, 907, 1524, 1560, 1562, 1572, 1574, 1576, 1579, 1604, 1623, 1639, 1643, 1654, 1659, 1674, 1679, 1689, 1695, 1714, 1716, 1731, 1754, 1758, 1763, 1767, 1783, 1788, 1812, 1816, 1821, 1825, 1839, 1845, 1866, 1873, 1883, 1887, 1902, 1906, 1908, 1936, 1941, 1957, 1962, 2061, 2068, 2078, 2082, 2097, 2101, 2103, 2133, 2140, 2157, 2161, 2176, 2180, 2182, 2195, 2230, 2234, 2243, 2249, 2272, 2328, 2335, 2342, 2348, 2365, 2368, 2415, 2418, 2504.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css` — 373.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.tsx` — 19, 907, 1524, 1560, 1562, 1572, 1574, 1576, 1579, 1604, 1623, 1639, 1643, 1654, 1659, 1674, 1679, 1689, 1695, 1714, 1716, 1731, 1754, 1758, 1763, 1767, 1783, 1788, 1810, 1814, 1819, 1823, 1837, 1843, 1864, 1871, 1881, 1885, 1900, 1904, 1906, 1934, 1939, 1955, 1960, 2027, 2064, 2071, 2081, 2085, 2100, 2104, 2106, 2136, 2143, 2160, 2164, 2179, 2183, 2185, 2198, 2233, 2237, 2246, 2252, 2275, 2331, 2338, 2345, 2351, 2368, 2371, 2418, 2421, 2507.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css` — 30, 31, 47, 63, 97, 103, 519, 551, 762, 1667, 1917, 1934, 2124, 2498, 2889, 3057, 3058, 3308, 3309, 3438, 3640, 3747, 3766, 3767, 3774, 3882, 3883.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_practice-help-dialog.tsx` — 575, 576, 579.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/Current.tsx` — 12, 14, 21, 39, 76.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css` — 142, 143, 256.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.tsx` — 78, 80, 106, 111, 120, 124, 134, 139, 174, 196, 211, 214.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/_group.css` — 33, 49, 82, 88, 465, 681, 1707, 1724, 1914, 2288.
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Clarity.tsx` — 52, 57, 86, 92, 108, 111.
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Controls.css` — 122.
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Current.tsx` — 59, 64, 82, 85, 100, 106.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Current.tsx` — 32, 36, 44, 48, 71, 77, 87, 94, 104, 108, 123, 127, 129.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Visual.tsx` — 27, 39, 40, 49.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_group.css` — 30, 31, 47, 63, 97, 103, 519, 551, 762, 1880, 1897, 2087, 2461, 2862, 2863.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_preview.css` — 4.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/MemberCatalog.tsx` — 24, 26, 27, 50, 53, 71, 73, 76, 79.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/PublicHome.tsx` — 28, 30, 31, 33, 45, 61, 63, 66, 69.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/_group.css` — 30, 31.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Current.tsx` — 295, 300, 314, 316, 331, 338, 345, 352, 362, 366, 381, 385, 387, 406, 413, 426, 430, 445, 449, 451, 464, 476, 482.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.css` — 353, 569.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.tsx` — 924, 933, 938, 950, 952, 954, 957, 985, 1004, 1020, 1024, 1035, 1040, 1055, 1060, 1070, 1076, 1109, 1116, 1126, 1130, 1145, 1149, 1151, 1178, 1185, 1202, 1206, 1221, 1225, 1227, 1240, 1253, 1268.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/_group.css` — 33, 49, 82, 88.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Current.tsx` — 8, 18, 23, 31.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Focus.tsx` — 45, 89, 100, 105, 110, 124, 128, 154, 156.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.css` — 321, 332, 584.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.tsx` — 88, 98, 105, 110, 116, 166, 233, 249, 262.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchConsole.tsx` — 91, 192, 198, 216, 222, 226, 248, 253, 277, 293, 298, 305, 309.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchPrototype.css` — 259, 268, 436.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchPrototype.tsx` — 55, 65, 71, 76, 82, 111, 114, 137, 175, 190.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/SessionOverview.tsx` — 32, 42, 48, 51, 58, 111, 114, 128, 134, 136, 144.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Current.tsx` — 10, 14, 24, 34.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.css` — 21.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.tsx` — 11, 15, 25, 37.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/_group.css` — 151.
- `artifacts/mockup-sandbox/src/components/ui/accordion.tsx` — 10, 11, 13, 22, 23, 26, 36, 39.
- `artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx` — 9, 100, 101, 103, 109.
- `artifacts/mockup-sandbox/src/components/ui/badge.tsx` — 7.
- `artifacts/mockup-sandbox/src/components/ui/button-group.tsx` — 8.
- `artifacts/mockup-sandbox/src/components/ui/button.tsx` — 8.
- `artifacts/mockup-sandbox/src/components/ui/carousel.tsx` — 214, 243.
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx` — 52.
- `artifacts/mockup-sandbox/src/components/ui/checkbox.tsx` — 14.
- `artifacts/mockup-sandbox/src/components/ui/command.tsx` — 47, 112, 113, 115, 118, 125.
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx` — 9, 28, 73, 74, 78, 81, 88, 97, 104, 106, 121, 127, 129.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 9, 13, 45, 48.
- `artifacts/mockup-sandbox/src/components/ui/drawer.tsx` — 17, 21.
- `artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx` — 11, 30, 79, 80, 84, 87, 94, 103, 110, 112, 127, 133, 135.
- `artifacts/mockup-sandbox/src/components/ui/hover-card.tsx` — 8, 19.
- `artifacts/mockup-sandbox/src/components/ui/input-group.tsx` — 15, 23, 66, 134, 150.
- `artifacts/mockup-sandbox/src/components/ui/input.tsx` — 8, 11.
- `artifacts/mockup-sandbox/src/components/ui/item.tsx` — 34.
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx` — 53, 54, 56, 59, 65, 76, 129, 130, 134, 137, 144, 153, 160, 162, 176, 182, 184.
- `artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx` — 41, 44, 48, 49, 51, 61, 63.
- `artifacts/mockup-sandbox/src/components/ui/popover.tsx` — 8, 22.
- `artifacts/mockup-sandbox/src/components/ui/radio-group.tsx` — 22, 23, 26, 29, 37, 40.
- `artifacts/mockup-sandbox/src/components/ui/resizable.tsx` — 32.
- `artifacts/mockup-sandbox/src/components/ui/select.tsx` — 16, 17, 19, 22, 31, 33, 115, 116, 118, 121, 127, 129, 131, 132, 134.
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx` — 12, 14, 67, 70.
- `artifacts/mockup-sandbox/src/components/ui/sidebar.tsx` — 249, 261, 262, 277, 281, 282, 399, 420, 467, 554, 677.
- `artifacts/mockup-sandbox/src/components/ui/slider.tsx` — 21.
- `artifacts/mockup-sandbox/src/components/ui/switch.tsx` — 12.
- `artifacts/mockup-sandbox/src/components/ui/tabs.tsx` — 24, 25, 27, 30, 36, 45.
- `artifacts/mockup-sandbox/src/components/ui/textarea.tsx` — 10, 12.
- `artifacts/mockup-sandbox/src/components/ui/toast.tsx` — 63, 78.
- `artifacts/mockup-sandbox/src/components/ui/toggle-group.tsx` — 36, 37, 43, 55, 59.
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx` — 8.
- `artifacts/mockup-sandbox/src/components/ui/tooltip.tsx` — 12.

### 7. Литеральные цвета и утилиты фиксированной палитры

- `artifacts/memory-chat/public/favicon.svg` — 2.
- `artifacts/memory-chat/src/styles/tokens.css` — 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82.
- `artifacts/mockup-sandbox/src/App.tsx` — 79, 101, 103, 106, 109, 111.
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.css` — 2, 3, 4, 5, 6, 10, 17, 18, 19, 21, 22, 23, 25, 26, 27, 28, 29, 30, 33, 36, 37, 38, 40, 46, 48, 50, 51, 52, 54, 55, 56, 57, 58, 61, 62, 63, 64, 66, 67, 68, 69, 70, 73, 74, 75, 76, 82, 84, 85, 86, 87, 89, 90, 92, 94, 95, 99, 100, 102, 103, 104, 105, 106, 108, 109, 110.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css` — 2, 3, 4, 5, 6, 7, 12, 13, 22, 24, 25, 36, 42, 57, 58, 67, 79, 90, 110, 132, 134, 138, 139, 147, 167, 175, 190, 198, 200, 206, 207, 208, 228, 238, 243, 244, 253, 263, 265, 266, 275, 285, 287, 291, 296, 301, 308, 316, 323, 338, 339, 349, 353, 365, 370, 374.
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css` — 7, 8, 11, 12, 13, 14, 15, 24, 35, 37, 38, 40, 41, 42, 43, 45, 49, 52, 55, 60, 63, 64, 65, 66, 67, 70, 71, 72, 73, 74, 75, 77, 78, 79, 80, 82, 85, 88, 89, 90, 91, 92, 95, 96, 97, 98, 101, 102, 103, 137, 138, 139, 140, 141, 145, 155, 193, 198, 218, 227, 228, 243, 248, 256, 258, 259, 268, 274, 281, 285, 311, 314, 324, 333, 340, 346, 347, 360, 369, 378, 382, 400, 401, 431, 432, 441, 456, 458, 471, 479, 487, 494, 508, 515, 521, 538, 540, 541, 547, 548, 552, 557, 558, 577, 584, 606, 608, 609, 619, 620, 625, 626, 627, 640, 659, 661, 663, 675, 676, 680, 681, 694, 696, 701, 706, 711, 712, 723, 729, 730, 751, 758, 763, 778, 784, 792, 805, 820, 822, 826, 843, 849, 850, 869, 874, 889, 893, 897, 915, 917, 918, 919, 930, 937, 944, 946, 947, 965, 966, 967, 968, 980, 981, 987, 988, 989, 1005, 1007, 1008, 1014, 1015, 1016, 1022, 1026, 1030, 1035, 1037, 1038, 1043, 1062, 1075, 1077, 1078, 1086, 1097, 1099, 1100, 1111, 1117, 1124, 1134, 1147, 1149, 1150, 1156, 1157, 1161, 1173, 1321, 1326, 1529, 1533, 1537, 1545, 1552, 1560, 1562, 1563, 1570, 1589, 1591, 1613, 1633, 1635, 1636, 1648, 1650, 1651, 1663, 1664, 1668, 1673, 1682, 1684, 1685, 1698, 1699, 1707, 1724, 1734, 1735, 1744, 1754, 1758, 1759, 1763, 1775, 1796, 1802, 1812, 1814, 1815, 1826, 1834, 1844, 1849, 1865, 1874, 1900, 1914, 1915, 1918, 1919, 1925, 1935, 1936, 1937, 1946, 1950, 1951, 1955, 1956, 1962, 1976, 1978, 1979, 1984, 1996, 2004, 2012, 2017, 2021, 2037, 2039, 2040, 2047, 2062, 2063, 2067, 2078, 2079, 2093, 2103, 2104, 2109, 2117, 2121, 2125, 2165, 2381, 2382, 2383, 2390, 2391, 2407, 2409, 2410, 2415, 2421, 2422, 2423, 2427, 2431, 2436, 2437, 2441, 2460, 2465, 2472, 2476, 2488, 2492, 2493, 2494, 2495, 2499, 2500, 2501, 2507, 2513, 2515, 2516, 2521, 2526, 2527, 2554, 2620, 2622, 2623, 2636, 2643, 2662, 2664, 2671, 2672, 2676, 2677, 2694, 2696, 2700, 2710, 2721, 2728, 2739, 2741, 2747, 2774, 2793, 2827, 2829, 2830, 2839, 2840, 2844, 2845, 2846, 2869, 2871, 2872, 2879, 2880, 2881, 2890, 2900, 2905, 2906, 2907, 2923, 2935, 2955, 2957, 2979, 2980, 3002, 3008, 3024, 3043, 3051, 3052, 3059, 3169, 3173, 3174, 3175, 3176, 3196, 3208, 3220, 3250, 3256, 3267, 3268, 3272, 3273, 3295, 3304, 3305, 3310, 3321, 3323, 3324, 3325, 3335, 3337, 3338, 3346, 3363, 3365, 3366, 3367, 3392, 3394, 3395, 3402, 3411, 3424, 3426, 3427, 3433, 3434, 3435, 3439, 3449, 3451, 3456, 3462, 3485, 3504, 3506, 3514, 3516, 3517, 3530, 3537, 3545, 3557, 3559, 3563, 3572, 3579, 3581, 3582, 3653, 3658, 3673, 3682, 3692, 3736, 3745, 3749, 3768, 3769, 3770, 3771, 3779, 3784, 3785, 3789, 3790, 3804, 3815, 3824, 3828, 3837, 3839, 3840, 3854, 3856, 3857, 3870, 3871, 3872, 3878, 3879, 3884, 3889, 3890, 3907, 3909, 3910, 3921, 3922, 3923, 3928, 3975, 3976, 3990, 3991, 3992, 4002, 4011, 4015, 4029, 4031, 4032, 4044, 4045, 4056, 4069, 4076, 4089, 4093, 4098, 4188, 4209, 4211, 4212, 4241, 4245.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css` — 4, 5, 6, 7, 8, 9, 12, 22, 23, 49, 59, 62, 66, 79, 84, 106, 115, 116, 119, 134, 141, 144, 155, 157, 158, 159, 170, 172, 173, 177, 179, 199, 204, 212, 219, 229, 239, 246, 249, 260, 261, 262, 263, 280, 283, 284, 291, 292, 297, 305, 306, 320, 321, 322, 326, 327, 329, 342, 344, 345, 349, 351, 353, 356, 363, 364, 365, 410.
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/_group.css` — 5, 6, 9, 10, 11, 12, 13, 18, 22, 23, 24, 26, 27, 28, 29, 31, 35, 38, 41, 46, 49, 50, 51, 52, 53, 55, 56, 57, 58, 59, 60, 62, 63, 64, 65, 67, 70, 73, 74, 75, 76, 77, 80, 81, 82, 83, 86, 87, 88, 119, 120, 121, 122, 123, 127, 137, 175, 180, 196, 201, 209, 211, 212, 221, 227, 234, 238, 264, 267, 277, 286, 293, 299, 300, 313, 322, 331, 335, 353, 354, 377, 378, 387, 402, 404, 417, 425, 433, 440, 454, 461, 467, 484, 486, 487, 494, 495, 499, 500, 519, 526, 548, 550, 551, 561, 562, 567, 568, 569, 581, 592, 594, 596, 603, 604, 608, 609, 610, 615, 620, 624, 625, 630, 631, 642, 648, 649, 670, 677, 682, 697, 703, 711, 724, 739, 741, 745, 762, 768, 769, 788, 793, 808, 812, 816, 834, 836, 837, 838, 849, 856, 863, 865, 866, 884, 885, 886, 887, 899, 900, 906, 907, 908, 924, 926, 927, 933, 934, 935, 941, 945, 949, 954, 956, 957, 962, 981, 994, 996, 997, 1005, 1016, 1018, 1019, 1036, 1042, 1049, 1059, 1072, 1074, 1075, 1081, 1082, 1086, 1098, 1198, 1203, 1360, 1364, 1368, 1376, 1383, 1391, 1393, 1394, 1401, 1420, 1422, 1444, 1452, 1465, 1467, 1468, 1475, 1484, 1486, 1487, 1500, 1501, 1509, 1526, 1536, 1537, 1546, 1556, 1560, 1561, 1565, 1577, 1586, 1592, 1602, 1604, 1605, 1616, 1624, 1634, 1639, 1655, 1664, 1690, 1704, 1705, 1708, 1709, 1715, 1725, 1726, 1727, 1736, 1740, 1741, 1745, 1746, 1752, 1766, 1768, 1769, 1774, 1786, 1794, 1802, 1807, 1811, 1827, 1829, 1830, 1837, 1852, 1853, 1857, 1868, 1869, 1883, 1893, 1894, 1899, 1907, 1911, 1915, 1955, 2171, 2172, 2173, 2180, 2181, 2197, 2199, 2200, 2205, 2211, 2212, 2213, 2217, 2221, 2226, 2227, 2231, 2250, 2255, 2262, 2266, 2278, 2282, 2283, 2284, 2285, 2289, 2290, 2291, 2297, 2303, 2305, 2306, 2311, 2316, 2317, 2344.
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Controls.css` — 8, 23, 25, 26, 35, 36, 40, 41, 42, 73, 75, 82, 102, 104, 105, 112, 113, 114, 123, 133, 138, 139, 140, 159, 161, 169, 177, 185, 187, 188, 216, 224, 227, 235, 236, 240, 241, 245, 246.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Visual.css` — 21.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_group.css` — 7, 8, 11, 12, 13, 14, 15, 24, 35, 37, 38, 40, 41, 42, 43, 45, 49, 52, 55, 60, 63, 64, 65, 66, 67, 70, 71, 72, 73, 74, 75, 77, 78, 79, 80, 82, 85, 88, 89, 90, 91, 92, 95, 96, 97, 98, 101, 102, 103, 137, 138, 139, 140, 141, 145, 155, 193, 198, 218, 227, 228, 243, 248, 256, 258, 259, 268, 274, 281, 285, 311, 314, 324, 333, 340, 346, 347, 360, 369, 378, 382, 400, 401, 431, 432, 441, 456, 458, 471, 479, 487, 494, 508, 515, 521, 538, 540, 541, 547, 548, 552, 557, 558, 577, 584, 606, 608, 609, 619, 620, 625, 626, 627, 640, 659, 661, 663, 675, 676, 680, 681, 694, 696, 701, 706, 711, 712, 723, 729, 730, 751, 758, 763, 778, 784, 792, 805, 820, 822, 826, 843, 849, 850, 869, 874, 889, 893, 897, 915, 917, 918, 919, 930, 937, 944, 946, 947, 965, 966, 967, 968, 980, 981, 987, 988, 989, 1005, 1007, 1008, 1014, 1015, 1016, 1022, 1026, 1030, 1035, 1037, 1038, 1043, 1062, 1075, 1077, 1078, 1086, 1097, 1099, 1100, 1111, 1117, 1124, 1134, 1147, 1149, 1150, 1156, 1157, 1161, 1173, 1321, 1326, 1529, 1533, 1537, 1545, 1552, 1560, 1562, 1563, 1570, 1589, 1591, 1613, 1626, 1628, 1629, 1636, 1645, 1647, 1648, 1661, 1662, 1670, 1687, 1697, 1698, 1707, 1717, 1721, 1722, 1726, 1738, 1759, 1765, 1775, 1777, 1778, 1789, 1797, 1807, 1812, 1828, 1837, 1863, 1877, 1878, 1881, 1882, 1888, 1898, 1899, 1900, 1909, 1913, 1914, 1918, 1919, 1925, 1939, 1941, 1942, 1947, 1959, 1967, 1975, 1980, 1984, 2000, 2002, 2003, 2010, 2025, 2026, 2030, 2041, 2042, 2056, 2066, 2067, 2072, 2080, 2084, 2088, 2128, 2344, 2345, 2346, 2353, 2354, 2370, 2372, 2373, 2378, 2384, 2385, 2386, 2390, 2394, 2399, 2400, 2404, 2423, 2428, 2435, 2439, 2451, 2455, 2456, 2457, 2458, 2462, 2463, 2464, 2470, 2476, 2478, 2479, 2484, 2489, 2490, 2517, 2583, 2585, 2586, 2599, 2606, 2625, 2627, 2634, 2635, 2639, 2640, 2656, 2658, 2662, 2669, 2680, 2687, 2698, 2700, 2711, 2736, 2738, 2739, 2748, 2749, 2753, 2754, 2755, 2776, 2797, 2799, 2811, 2817, 2829, 2848, 2856, 2857, 2864.
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_preview.css` — 1, 2, 4, 5, 6, 10, 11, 14, 15, 17, 18, 19, 22, 23, 24, 25, 26, 28.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/MemberCatalog.tsx` — 90.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/PublicHome.tsx` — 80.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/_group.css` — 9, 10, 11, 12, 13, 14, 15, 16, 32, 69, 81, 83, 92, 110, 136, 142, 162, 164, 165, 175, 179, 186, 193, 195, 197, 206, 208, 221, 234, 236, 238, 249, 263, 270, 282, 288, 293, 301, 318, 320, 322, 349, 364, 366, 371, 372, 384, 393, 401, 406, 414, 416, 423, 425, 431, 446, 457, 458, 466, 476, 482, 501, 510, 512, 521, 523, 525, 539, 548, 562, 576, 582, 584, 602, 628, 630, 635.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.css` — 12, 13, 14, 15, 16, 20, 30, 63, 68, 84, 89, 97, 99, 100, 109, 115, 122, 126, 152, 155, 165, 174, 181, 187, 188, 201, 210, 219, 223, 241, 242, 265, 266, 275, 290, 292, 305, 313, 321, 328, 342, 349, 355, 372, 374, 375, 382, 383, 387, 388, 407, 414, 436, 438, 439, 449, 450, 455, 456, 457, 469, 480, 482, 484, 491, 492, 496, 497, 498, 503, 508, 512, 513, 518, 519, 530, 536, 537, 558, 565, 570, 585, 591, 599, 612, 627, 629, 633, 650, 656, 657, 676, 681, 693, 698.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/_group.css` — 5, 6, 9, 10, 11, 12, 13, 18, 22, 23, 24, 26, 27, 28, 29, 31, 35, 38, 41, 46, 49, 50, 51, 52, 53, 55, 56, 57, 58, 59, 60, 62, 63, 64, 65, 67, 70, 73, 74, 75, 76, 77, 80, 81, 82, 83, 86, 87, 88.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Focus.tsx` — 23, 24, 27, 29, 30, 32, 33, 34, 35, 36, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53, 54, 55, 56, 57, 58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 140, 148.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.css` — 5, 6, 10, 14, 22, 29, 37, 39, 40, 74, 82, 95, 97, 98, 105, 114, 116, 117, 128, 129, 136, 153, 163, 164, 173, 182, 186, 190, 202, 210, 216, 226, 228, 229, 240, 247, 257, 262, 278, 287, 306, 318, 319, 322, 323, 329, 333, 334, 335, 343, 347, 348, 352, 353, 359, 369, 371, 372, 377, 389, 397, 405, 410, 414, 429, 431, 432, 439, 454, 455, 459, 473, 483, 484, 489, 497, 501, 511, 519, 521, 522, 534, 536, 537, 543, 549, 561, 562, 569, 577, 578, 585, 626.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchConsole.tsx` — 40, 41, 42, 43, 44, 45, 49, 50, 59, 63, 66, 68, 69, 73, 74, 78, 81, 83, 87, 88, 90, 91, 92, 93, 95, 96, 100, 101, 105, 108, 109, 110, 111, 114, 115, 116, 117, 119, 120, 121, 122, 123, 124, 126, 129, 130, 135, 136, 137, 139, 140, 143, 144, 145, 147, 148, 149.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchPrototype.css` — 26, 39, 40, 57, 65, 78, 80, 81, 92, 93, 103, 124, 126, 137, 143, 156, 180, 200, 201, 214, 219, 223, 232, 239, 257, 260, 261, 269, 270, 274, 275, 280, 285, 299, 304, 315, 325, 337, 341, 362, 369, 371, 372, 383, 389, 395, 407, 408, 414, 420, 429, 430, 437.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/SessionOverview.tsx` — 153, 154, 155, 159, 161, 162, 166, 167, 168, 169, 170, 172, 174, 175, 177, 179, 180, 182, 183, 185, 186, 187, 188, 189, 190, 192, 195, 196, 197, 198, 199, 200, 202, 203.
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/_group.css` — 5, 6, 9, 10, 11, 12, 13, 31, 46, 48, 58, 62, 82, 89, 95, 97, 110, 111, 122, 142, 148, 172, 173, 174, 183, 188.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.css` — 3, 5, 6, 16, 17, 18, 22, 24, 32, 35, 36, 50, 63, 65, 66, 72, 73, 74.
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/_group.css` — 5, 25, 37, 38, 39, 42, 53, 57, 77, 97, 110, 129, 132, 133, 139, 140, 147, 148, 152, 158, 173, 182, 188, 189.
- `artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx` — 19.
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx` — 52.
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx` — 22.
- `artifacts/mockup-sandbox/src/components/ui/drawer.tsx` — 29.
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx` — 24.
- `artifacts/mockup-sandbox/src/components/ui/toast.tsx` — 78.
- `artifacts/mockup-sandbox/src/index.css` — 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 74, 75, 78, 79, 123, 124, 127, 128, 182.

### Реестр файлов artifacts/memory-chat/

- `artifacts/memory-chat/index.html`
- `artifacts/memory-chat/public/favicon.svg`
- `artifacts/memory-chat/src/App.tsx`
- `artifacts/memory-chat/src/addition-settings-refined.css`
- `artifacts/memory-chat/src/addition-workbench.css`
- `artifacts/memory-chat/src/components/error-boundary.tsx`
- `artifacts/memory-chat/src/components/fitted-equation.css`
- `artifacts/memory-chat/src/components/fitted-equation.tsx`
- `artifacts/memory-chat/src/components/practice-help-dialog.tsx`
- `artifacts/memory-chat/src/components/session-results.tsx`
- `artifacts/memory-chat/src/components/theme-toggle.tsx`
- `artifacts/memory-chat/src/components/ui/accordion.tsx`
- `artifacts/memory-chat/src/components/ui/alert-dialog.tsx`
- `artifacts/memory-chat/src/components/ui/alert.tsx`
- `artifacts/memory-chat/src/components/ui/aspect-ratio.tsx`
- `artifacts/memory-chat/src/components/ui/avatar.tsx`
- `artifacts/memory-chat/src/components/ui/badge.tsx`
- `artifacts/memory-chat/src/components/ui/breadcrumb.tsx`
- `artifacts/memory-chat/src/components/ui/button-group.tsx`
- `artifacts/memory-chat/src/components/ui/button.tsx`
- `artifacts/memory-chat/src/components/ui/calendar.tsx`
- `artifacts/memory-chat/src/components/ui/card.tsx`
- `artifacts/memory-chat/src/components/ui/carousel.tsx`
- `artifacts/memory-chat/src/components/ui/chart.tsx`
- `artifacts/memory-chat/src/components/ui/checkbox.tsx`
- `artifacts/memory-chat/src/components/ui/collapsible.tsx`
- `artifacts/memory-chat/src/components/ui/command.tsx`
- `artifacts/memory-chat/src/components/ui/context-menu.tsx`
- `artifacts/memory-chat/src/components/ui/dialog.tsx`
- `artifacts/memory-chat/src/components/ui/drawer.tsx`
- `artifacts/memory-chat/src/components/ui/dropdown-menu.tsx`
- `artifacts/memory-chat/src/components/ui/empty.tsx`
- `artifacts/memory-chat/src/components/ui/field.tsx`
- `artifacts/memory-chat/src/components/ui/form.tsx`
- `artifacts/memory-chat/src/components/ui/hover-card.tsx`
- `artifacts/memory-chat/src/components/ui/input-group.tsx`
- `artifacts/memory-chat/src/components/ui/input-otp.tsx`
- `artifacts/memory-chat/src/components/ui/input.tsx`
- `artifacts/memory-chat/src/components/ui/item.tsx`
- `artifacts/memory-chat/src/components/ui/kbd.tsx`
- `artifacts/memory-chat/src/components/ui/label.tsx`
- `artifacts/memory-chat/src/components/ui/menubar.tsx`
- `artifacts/memory-chat/src/components/ui/navigation-menu.tsx`
- `artifacts/memory-chat/src/components/ui/pagination.tsx`
- `artifacts/memory-chat/src/components/ui/popover.tsx`
- `artifacts/memory-chat/src/components/ui/progress.tsx`
- `artifacts/memory-chat/src/components/ui/radio-group.tsx`
- `artifacts/memory-chat/src/components/ui/resizable.tsx`
- `artifacts/memory-chat/src/components/ui/scroll-area.tsx`
- `artifacts/memory-chat/src/components/ui/select.tsx`
- `artifacts/memory-chat/src/components/ui/separator.tsx`
- `artifacts/memory-chat/src/components/ui/sheet.tsx`
- `artifacts/memory-chat/src/components/ui/sidebar.tsx`
- `artifacts/memory-chat/src/components/ui/skeleton.tsx`
- `artifacts/memory-chat/src/components/ui/slider.tsx`
- `artifacts/memory-chat/src/components/ui/sonner.tsx`
- `artifacts/memory-chat/src/components/ui/spinner.tsx`
- `artifacts/memory-chat/src/components/ui/switch.tsx`
- `artifacts/memory-chat/src/components/ui/table.tsx`
- `artifacts/memory-chat/src/components/ui/tabs.tsx`
- `artifacts/memory-chat/src/components/ui/textarea.tsx`
- `artifacts/memory-chat/src/components/ui/toast.tsx`
- `artifacts/memory-chat/src/components/ui/toaster.tsx`
- `artifacts/memory-chat/src/components/ui/toggle-group.tsx`
- `artifacts/memory-chat/src/components/ui/toggle.tsx`
- `artifacts/memory-chat/src/components/ui/tooltip.tsx`
- `artifacts/memory-chat/src/hooks/use-mobile.tsx`
- `artifacts/memory-chat/src/hooks/use-toast.ts`
- `artifacts/memory-chat/src/index.css`
- `artifacts/memory-chat/src/lib/adaptive-practice.ts`
- `artifacts/memory-chat/src/lib/addition-chain.ts`
- `artifacts/memory-chat/src/lib/addition-preview.ts`
- `artifacts/memory-chat/src/lib/arithmetic-generator.test.ts`
- `artifacts/memory-chat/src/lib/arithmetic-generator.ts`
- `artifacts/memory-chat/src/lib/math-problems.ts`
- `artifacts/memory-chat/src/lib/utils.ts`
- `artifacts/memory-chat/src/main.tsx`
- `artifacts/memory-chat/src/pages/home.css`
- `artifacts/memory-chat/src/pages/home.tsx`
- `artifacts/memory-chat/src/pages/math-categories.css`
- `artifacts/memory-chat/src/pages/math-categories.tsx`
- `artifacts/memory-chat/src/pages/math-problems.css`
- `artifacts/memory-chat/src/pages/math-problems.tsx`
- `artifacts/memory-chat/src/pages/not-found.tsx`
- `artifacts/memory-chat/src/practice-session.css`
- `artifacts/memory-chat/src/settings-redesign.css`
- `artifacts/memory-chat/src/styles/index.css`
- `artifacts/memory-chat/src/styles/themes.css`
- `artifacts/memory-chat/src/styles/tokens.css`
- `artifacts/memory-chat/src/theme.css`
- `artifacts/memory-chat/src/theme/ThemeProvider.tsx`
- `artifacts/memory-chat/src/theme/types.ts`
- `artifacts/memory-chat/src/theme/useTheme.ts`
- `artifacts/memory-chat/vite.config.ts`

### Реестр файлов artifacts/mockup-sandbox/

- `artifacts/mockup-sandbox/index.html`
- `artifacts/mockup-sandbox/mockupPreviewPlugin.ts`
- `artifacts/mockup-sandbox/src/App.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.css`
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/AdditionSetup.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/addition-setup/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.css`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/Refined.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_addition-preview.ts`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_arithmetic-generator.ts`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_fitted-equation.css`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_fitted-equation.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/addition-visual/_practice-help-dialog.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.css`
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/QuietPractice.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/arithmetic-practice/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Clarity.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Controls.css`
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/digit-clarity/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Visual.css`
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/Visual.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/digit-mix/_preview.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/MemberCatalog.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/PublicHome.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-home/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/Refined.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-settings/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/Focus.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/FocusPrototype.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchConsole.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchPrototype.css`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/LaunchPrototype.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/SessionOverview.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/masikov-start/_group.css`
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Current.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.css`
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/Refined.tsx`
- `artifacts/mockup-sandbox/src/components/mockups/math-categories/_group.css`
- `artifacts/mockup-sandbox/src/components/ui/accordion.tsx`
- `artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx`
- `artifacts/mockup-sandbox/src/components/ui/alert.tsx`
- `artifacts/mockup-sandbox/src/components/ui/aspect-ratio.tsx`
- `artifacts/mockup-sandbox/src/components/ui/avatar.tsx`
- `artifacts/mockup-sandbox/src/components/ui/badge.tsx`
- `artifacts/mockup-sandbox/src/components/ui/breadcrumb.tsx`
- `artifacts/mockup-sandbox/src/components/ui/button-group.tsx`
- `artifacts/mockup-sandbox/src/components/ui/button.tsx`
- `artifacts/mockup-sandbox/src/components/ui/calendar.tsx`
- `artifacts/mockup-sandbox/src/components/ui/card.tsx`
- `artifacts/mockup-sandbox/src/components/ui/carousel.tsx`
- `artifacts/mockup-sandbox/src/components/ui/chart.tsx`
- `artifacts/mockup-sandbox/src/components/ui/checkbox.tsx`
- `artifacts/mockup-sandbox/src/components/ui/collapsible.tsx`
- `artifacts/mockup-sandbox/src/components/ui/command.tsx`
- `artifacts/mockup-sandbox/src/components/ui/context-menu.tsx`
- `artifacts/mockup-sandbox/src/components/ui/dialog.tsx`
- `artifacts/mockup-sandbox/src/components/ui/drawer.tsx`
- `artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx`
- `artifacts/mockup-sandbox/src/components/ui/empty.tsx`
- `artifacts/mockup-sandbox/src/components/ui/field.tsx`
- `artifacts/mockup-sandbox/src/components/ui/form.tsx`
- `artifacts/mockup-sandbox/src/components/ui/hover-card.tsx`
- `artifacts/mockup-sandbox/src/components/ui/input-group.tsx`
- `artifacts/mockup-sandbox/src/components/ui/input-otp.tsx`
- `artifacts/mockup-sandbox/src/components/ui/input.tsx`
- `artifacts/mockup-sandbox/src/components/ui/item.tsx`
- `artifacts/mockup-sandbox/src/components/ui/kbd.tsx`
- `artifacts/mockup-sandbox/src/components/ui/label.tsx`
- `artifacts/mockup-sandbox/src/components/ui/menubar.tsx`
- `artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx`
- `artifacts/mockup-sandbox/src/components/ui/pagination.tsx`
- `artifacts/mockup-sandbox/src/components/ui/popover.tsx`
- `artifacts/mockup-sandbox/src/components/ui/progress.tsx`
- `artifacts/mockup-sandbox/src/components/ui/radio-group.tsx`
- `artifacts/mockup-sandbox/src/components/ui/resizable.tsx`
- `artifacts/mockup-sandbox/src/components/ui/scroll-area.tsx`
- `artifacts/mockup-sandbox/src/components/ui/select.tsx`
- `artifacts/mockup-sandbox/src/components/ui/separator.tsx`
- `artifacts/mockup-sandbox/src/components/ui/sheet.tsx`
- `artifacts/mockup-sandbox/src/components/ui/sidebar.tsx`
- `artifacts/mockup-sandbox/src/components/ui/skeleton.tsx`
- `artifacts/mockup-sandbox/src/components/ui/slider.tsx`
- `artifacts/mockup-sandbox/src/components/ui/sonner.tsx`
- `artifacts/mockup-sandbox/src/components/ui/spinner.tsx`
- `artifacts/mockup-sandbox/src/components/ui/switch.tsx`
- `artifacts/mockup-sandbox/src/components/ui/table.tsx`
- `artifacts/mockup-sandbox/src/components/ui/tabs.tsx`
- `artifacts/mockup-sandbox/src/components/ui/textarea.tsx`
- `artifacts/mockup-sandbox/src/components/ui/toast.tsx`
- `artifacts/mockup-sandbox/src/components/ui/toaster.tsx`
- `artifacts/mockup-sandbox/src/components/ui/toggle-group.tsx`
- `artifacts/mockup-sandbox/src/components/ui/toggle.tsx`
- `artifacts/mockup-sandbox/src/components/ui/tooltip.tsx`
- `artifacts/mockup-sandbox/src/hooks/use-mobile.tsx`
- `artifacts/mockup-sandbox/src/hooks/use-toast.ts`
- `artifacts/mockup-sandbox/src/index.css`
- `artifacts/mockup-sandbox/src/lib/utils.ts`
- `artifacts/mockup-sandbox/src/main.tsx`
- `artifacts/mockup-sandbox/vite.config.ts`
