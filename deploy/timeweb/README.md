# Masikov на одном VPS Timeweb Cloud

Схема для Debian или Ubuntu с systemd. Nginx принимает HTTPS, один процесс Node.js слушает 127.0.0.1:3100, PostgreSQL доступна только локально. Почта уходит через msmtp. Параметры тарифа, SMTP и DNS уточните в панели провайдера. Шаблоны рассчитаны на прямой трафик без CDN.

1. Настройте DNS домена и вход по SSH с ключом, сохраните доступ к консоли. Разрешите извне только 80, 443 и SSH с административных адресов. Установите Nginx, certbot, PostgreSQL, ca-certificates, msmtp и Node.js 24.22 или совместимый 24.x с crypto.argon2. Проверьте путь /usr/bin/node. Получите сертификат до подключения nginx.conf, настройте автопродление с перезагрузкой Nginx.
2. Создайте системного пользователя и группу masikov без входа. Отдельным пользователем сборки подготовьте версионный каталог из проверенного коммита с pnpm 10.26.1. Из корня выполните

```sh
pnpm install --frozen-lockfile
pnpm run typecheck:libs
PORT=3100 BASE_PATH=/ pnpm -C artifacts/memory-chat exec vite build
pnpm -C artifacts/api-server run build
```

3. Создайте базу masikov под отдельным владельцем и роль masikov_runtime с LOGIN без членства в других ролях и административных прав. Задайте пароль через интерактивную команду psql `\password masikov_runtime`. Сделайте резервную копию перед обновлением. Из корня под владельцем схемы выполните

```sh
psql -X -v ON_ERROR_STOP=1 -d masikov -f lib/db/migrations/001_accounts.sql
psql -X -v ON_ERROR_STOP=1 -v app_role=masikov_runtime -d masikov -f lib/db/runtime-grants.sql
```

4. Создайте /etc/masikov с владельцем root:masikov и режимом 0750. Скопируйте server.env.example как server.env с правами root:root 0600. Замените домен, MAIL_FROM, задайте независимый BETTER_AUTH_SECRET из `openssl rand -hex 48` и DATABASE_URL вида `postgresql://masikov_runtime:ПАРОЛЬ@127.0.0.1:5432/masikov`. Кодируйте спецсимволы пароля для URL. Не включайте PREVIEW_ORIGIN. Файл passwords.sha256 должен содержать проверенный список распространённых и скомпрометированных паролей в формате одного SHA-256 hex на строку. Учитывайте объём памяти процесса при загрузке списка.
5. Скопируйте msmtprc.example как /etc/masikov/msmtprc. Для него и списка паролей задайте root:masikov 0640. Укажите SMTP-сервер своего ящика, логин и пароль приложения. Шаблон использует TLS с момента подключения на 465. Для 587 с STARTTLS включите tls_starttls on. Проверьте исходящий порт, SPF, DKIM и DMARC. Адрес from должен совпадать с MAIL_FROM. Не включайте отладочный вывод SMTP. Секреты храните вне репозитория.
6. Назначьте /opt/masikov/current ссылкой на каталог релиза, доступный сервису только для чтения. Установите masikov.service в /etc/systemd/system, выполните `systemctl daemon-reload` и `systemctl enable --now masikov`. Проверьте локальный ответ `curl -fsS -H 'X-Math-App: 1' http://127.0.0.1:3100/api/account/me` — без сессии ожидается null.
7. Во всём nginx.conf замените math.example.org своим доменом. Подключите файл в /etc/nginx/conf.d/masikov.conf. Проверьте `nginx -t`, затем `systemctl reload nginx`. До открытия регистрации проверьте HTTPS, HSTS, CSP, Secure и HttpOnly, доставку и однократное использование ссылок, выход со всех устройств, повторение ошибок и недоступность портов базы и API извне.
8. Включите мониторинг 5xx, отказов SMTP, места на диске и срока сертификата. Настройте ежедневную зашифрованную резервную копию PostgreSQL вне VPS и проверьте восстановление в отдельную базу. Для отката верните current на предыдущую версию и перезапустите masikov, предварительно сверив совместимость схемы. Восстановление данных выполняйте отдельно с учётом записей после копии.

Не запускайте локальные сценарии Compose и Mailpit на публичном домене. Перед масштабированием перенесите счётчики запросов в общее хранилище. Проверьте требования к обработке персональных данных и заполните правила сайта до запуска.
