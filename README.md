# Окошко

[![Checks](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/check.yml)
[![hexlet-check](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/hexlet-check.yml)

Окошко — небольшой сервис для записи на встречи.
Владелец задаёт типы встреч, а гость выбирает свободное время
и бронирует звонок без регистрации.

Учебный проект курса [«ИИ для разработчиков»](https://ru.hexlet.io/programs/ai-for-developers).
Вдохновлён базовым сценарием [Cal.com](https://cal.com).

[Пример интерфейса и сценария работы из задания](https://files.hexlet.app/a/2ipc5m).

## Демо Хекслета

Работающее демо из проекта «Календарь звонков».

- [Страница записи](https://okoshko-hexlet.duckdns.org/kiriyk)
- [Кабинет владельца](https://okoshko-hexlet.duckdns.org/kiriyk/manage)
- [Проверка API](https://okoshko-hexlet.duckdns.org/api/health)

Пароль для входа в кабинет демо — `hexlet`.
Для пробной записи используйте вымышленные имя и email.

## Первый проект

- [Исходная спецификация демо](https://github.com/kiriyk/ai-for-developers-project-386/issues/11)
- [Карта решений Wayfinder](https://github.com/kiriyk/ai-for-developers-project-386/issues/3#decisions-so-far)
- [Доменный словарь](GLOSSARY.md)
- [ADR о релизных образах демо](docs/adr/0001-demo-release-images.md)

## Возможности

Владелец календаря:

- Создаёт типы встреч с названием, описанием и длительностью.
- Настраивает список длительностей для новых типов встреч.
- Просматривает общий список предстоящих встреч всех типов
  в порядке их начала.

В списке предстоящих встреч отображаются тип встречи, дата,
время, имя и email гостя.

Гость:

- Выбирает тип встречи.
- Просматривает свободные слоты в календаре на 14 дней.
- Выбирает время, указывает имя и email.
- Получает подтверждение записи на экране.

Владелец один и задан заранее. При настроенном пароле кабинет требует входа.
Гость открывает страницу записи без регистрации и входа.

## Сценарий записи

1. Гость выбирает тип встречи, дату и свободный слот.
2. Перед подтверждением видит выбранную дату, время и длительность.
3. Вводит имя и email; при необходимости возвращается к выбору времени.
4. Подтверждает запись и видит сообщение об успешном бронировании.
5. Занятый интервал становится недоступен для новых записей.

## Правила записи

- Часовой пояс — Europe/Moscow. Все даты и часы в интерфейсе
  отображаются в этом часовом поясе.
- Окно записи — 14 календарных дней: с завтрашнего дня
  по четырнадцатый день включительно.
- Окно автоматически сдвигается при наступлении нового дня
  в часовом поясе владельца.
- Рабочее время — ежедневно, понедельник–воскресенье,
  с 08:00 до 20:00 по Москве. Выходные доступны для записи.
- Возможные старты идут каждые 15 минут от 08:00.
- Длительность встречи совпадает с длительностью выбранного типа.
- Встреча должна целиком помещаться в рабочее время.
- Все типы встреч используют общий календарь занятости.
- Любое пересечение встреч запрещено, включая частичное.
- Следующая встреча может начинаться сразу после предыдущей.

Например, запись с 10:00 до 10:45 блокирует любой пересекающийся
интервал независимо от типа встречи. Старт в 10:45 допустим.

Перед сохранением сервер повторно проверяет доступность.
Проверка и создание записи выполняются атомарно:
из двух одновременных запросов на пересекающееся время
успешен только один. Другой получает ошибку конфликта,
после чего гость может выбрать новый слот.

## API

Источником истины для API служит TypeSpec-контракт.

Цепочка генерации:

```mermaid
flowchart LR
    TypeSpec[TypeSpec-контракт] -->|@typespec/openapi3| OpenAPI[OpenAPI 3.0]
    OpenAPI -->|rust-axum| Server[Модели и маршруты Rust / Axum]
    OpenAPI -->|typescript-fetch| SDK[TypeScript SDK]
    SDK --> Frontend[React-фронтенд]
```

OpenAPI генерируется официальным emitter-пакетом
[`@typespec/openapi3`](https://typespec.io/docs/emitters/openapi3/reference/emitter/).
Далее OpenAPI Generator создаёт:

- Серверную библиотеку через
  [`rust-axum`](https://openapi-generator.tech/docs/generators/rust-axum/):
  модели, маршруты и интерфейсы обработчиков.
- Клиентский SDK через
  [`typescript-fetch`](https://openapi-generator.tech/docs/generators/typescript-fetch/).
  Фронтенд обращается к API через этот SDK.

Бизнес-логика реализуется отдельно от сгенерированного кода.
OpenAPI, серверная библиотека и SDK обновляются генерацией,
а не ручными правками.

### Проверка генерации

30 ноября 2026 года цепочка проверена на временном минимальном
контракте: список типов встреч, получение слотов с датами,
создание бронирования с ответами `201 Created` и `409 Conflict`.

Проверенный набор версий:

| Инструмент | Версия |
| --- | --- |
| Node.js | 24.22.3 |
| TypeSpec: compiler, http, openapi3 | 1.18.0 |
| OpenAPI Generator | 7.28.0 |
| Java | 21.0.6 |
| Rust | 1.93.1 |
| Axum в сгенерированной библиотеке | 0.8.9 |
| TypeScript | 7.0.2 |

Подтверждено:

- TypeSpec компилируется в OpenAPI 3.0.0.
- OpenAPI проходит проверку `openapi-generator validate`.
- Серверная библиотека `rust-axum` проходит `cargo check`.
- SDK `typescript-fetch` проходит `tsc --strict --noEmit`.
- Ручные правки сгенерированного кода не потребовались.

Генератор `rust-axum` имеет статус beta. Эти результаты относятся к
минимальному контракту. Текущий контракт и интеграционные HTTP-сценарии
проверяются командой `mise run check`.

## Хранение данных

Профиль владельца, настройки длительностей, типы встреч и бронирования
хранятся в SQLite. При локальном запуске файл базы по умолчанию находится
в `data/okoshko.sqlite3`. Путь можно задать через `OKOSHKO_DATABASE_PATH`.
На демо Compose хранит файл `/data/okoshko.sqlite3` в именованном томе
`okoshko_data`. Данные сохраняются при перезапуске и пересоздании
контейнера. После перезапуска приложения с паролем владелец входит
заново. Изменение списка доступных длительностей применяется к новым
типам встреч.

## Границы первой версии

Не предусмотрены:

- Несколько владельцев календаря.
- Отмена и перенос записей.
- Уведомления и отправка писем.
- Создание видеозвонков.
- Оплата встреч.
- Редактор рабочего расписания: часы работы заданы конфигурацией.

## Стек

| Часть приложения | Технологии |
| --- | --- |
| Фронтенд | React, TypeScript, Vite |
| Компоненты интерфейса | [shadcn/ui](https://ui.shadcn.com/docs/installation/vite) |
| Стили | Tailwind CSS |
| Бэкенд | Rust, Axum |
| Контракт API | TypeSpec |
| OpenAPI-спецификация | Генерация через @typespec/openapi3 |
| Серверная библиотека и клиентский SDK | OpenAPI Generator: rust-axum, typescript-fetch |
| Окружение разработки и запуск задач | [mise](https://mise.jdx.dev/) |

## Окружение разработки

Для локальной разработки и CI используем mise.
Версии Node.js, Rust, Java, hk, pitchfork и jactionlint зафиксированы в `mise.toml`.
Генерация API, проверки и сборка оформлены как задачи mise.
Axum и Vite работают в фоне как daemons mise под управлением pitchfork.
Зависимостями фронтенда управляет npm, бэкенда — Cargo.

## Запуск

Установите [mise](https://mise.jdx.dev/installing-mise.html), затем в корне проекта:

```bash
mise trust
mise install
mise run setup
mise exec -- hk install --mise
mise run dev
```

Если `OKOSHKO_OWNER_PASSWORD` не задана, кабинет открывается сразу.
Axum слушает все IPv4-интерфейсы. Без пароля любой, кому доступно
приложение по сети, может видеть записи гостей и менять настройки
владельца. Чтобы включить вход по паролю, перед
`mise run dev` выполните команды ниже. Пустое значение считается ошибкой.

```bash
printf 'Пароль владельца (ввод скрыт) > '
read -rs OKOSHKO_OWNER_PASSWORD
printf '\n'
export OKOSHKO_OWNER_PASSWORD
```

Хук `pre-commit` и workflow `Checks` выполняют `mise run check`.
В эту команду входит сценарий Playwright в Chromium с настоящим Axum,
собранным фронтендом и временной SQLite. На Linux для установки
системных зависимостей Chromium используйте
`mise exec -- npm exec -- playwright install-deps chromium`.
Хук `commit-msg` проверяет формат сообщений по правилам из [AGENTS.md](AGENTS.md).

- Публичная страница — http://127.0.0.1:5173/kiriyk.
- Кабинет владельца — http://127.0.0.1:5173/kiriyk/manage.

Проверка API: http://127.0.0.1:3000/api/health — ответ `{"status":"ok"}`.
Vite проксирует запросы `/api` на Axum.

```bash
mise daemons status  # Состояние Axum и Vite
mise daemons stop    # Остановить оба сервиса
```

Для отдельного сервиса укажите `backend` или `frontend`, например
`mise daemons start backend`.

```bash
mise run generate  # TypeSpec → OpenAPI → серверная библиотека и SDK
mise run check     # Контракт, код, HTTP-тесты, Chromium и GitHub Actions
mise run build     # Сборка сервера и фронтенда
```

Структура каркаса:

- `api/` — TypeSpec-контракт и сгенерированная OpenAPI-спецификация.
- `backend/` — запускаемый Axum-сервер.
- `frontend/` — React, Vite, Tailwind CSS и настройки shadcn/ui.
- `mise.toml` — версии инструментов, общие команды и daemons разработки.
- `hk.pkl` — конфигурация Git-хуков.

Серверная библиотека в `backend/generated/` и SDK в
`frontend/src/api/generated/` создаются командой `mise run generate`
и исключены из Git. Бизнес-эндпоинты добавляются через TypeSpec-контракт.

## OpenCode в GitHub

[Воркфлоу OpenCode](.github/workflows/opencode.yml) отвечает на вопросы, публикует спецификации и задачи в [GitHub Issues](https://github.com/kiriyk/ai-for-developers-project-387/issues) и по просьбе меняет код. Ответ появится в обсуждении. Изменения из issue попадут в новый PR, из PR — в его ветку. Логи доступны в [Actions → OpenCode](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/opencode.yml).

Начните новый комментарий с `/oc` или `/opencode`. Воркфлоу принимает
`created` для `issue_comment` и `pull_request_review_comment`. Команды
принимаются от владельца репозитория. Из построчного комментария агент
получает путь, строку и контекст diff. PR из форков пропускаются.

```text
/oc explain this issue
/oc Прочитай docs/agents/ и AGENTS.md. Назови репозиторий трекера, доступные скиллы и команду всех проверок.
/opencode Запусти скилл to-spec по обсуждению этой задачи.
```

В [Actions secrets](https://github.com/kiriyk/ai-for-developers-project-387/settings/secrets/actions)
укажите два секрета.

- `OPENCODE_API_KEY` — ключ для Actions из [OpenCode Console](https://opencode.ai/console).
  При доступе через Хекслет выберите пространство Hexlet Students. Если CLI
  сообщает `Reconnect OpenCode Console to continue`, выпустите новый ключ.
- `AGENT_GITHUB_TOKEN` — fine-grained PAT с коротким сроком действия для этого
  репозитория. Выдайте `Contents: Read and write` и `Pull requests: Read and write`.

Раннер ставит OpenCode CLI 2.5.1 на Node 24 и запускает `opencode run`
с моделью `opencode/gpt-6-luna`. Флаг `--share` не используется, поэтому ссылки
на сессии не публикуются. Скиллы `triage`, `to-spec`,
`to-tickets` и `implement-spec` загружаются из [.agents/skills](.agents/skills).
Они сохранены в репозитории вместе с `grilling`, `tdd` и `code-review`.
Источник — [Matt Pocock Skills](https://github.com/mattpocock/skills),
версия 1.3.2, [лицензия MIT](.agents/skills/LICENSE).

Комментарии и Issues публикуются через `GITHUB_TOKEN`. Push ветки и создание
PR идут через `AGENT_GITHUB_TOKEN` от имени владельца, поэтому проверки запускаются сами.
Вопросы агента для интерактивного терминала отключены. Для подтверждения
решения оставьте новый комментарий с командой `/oc`.

### Автотриаж новых Issues

[Автотриаж](.github/workflows/issue-triage.yml) запускается при `issues: opened`,
до вызова модели пропускает задачи от внешних авторов (не владельца репозитория)
и задачи с `ready-for-agent` или `ready-for-human`. OpenCode
выбирает одну метку из списка в [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
Воркфлоу проверяет ответ по этому списку и отдельным заданием применяет
метку к исходной задаче. Журнал в [Actions → Issue triage](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/issue-triage.yml).

### Авторевью и браузерная проверка

[OpenCode review](.github/workflows/opencode-review.yml) запускается при
открытии, обновлении, переоткрытии и готовности PR владельца из ветки
этого репозитория. Новый запуск отменяет устаревшее ревью. Ревьюер за
12 минут сверяет PR со спецификацией, согласованием, diff, предыдущими
замечаниями, доступными результатами CI и правилами из [REVIEW.md](REVIEW.md).
У него есть права на чтение. Отдельное задание публикует комментарий
с проверенным SHA. Прогоны в [Actions → OpenCode review](https://github.com/kiriyk/ai-for-developers-project-387/actions/workflows/opencode-review.yml).

В [Checks](.github/workflows/check.yml) задание `check` запускает тесты
и линтеры, а `browser` собирает и запускает приложение из точного head SHA.
Откройте артефакт `browser-<sha>-<attempt>` и сверьте SHA в `result.txt`
с текущим head PR. Рядом лежат Playwright traces, в том числе успешных сценариев.
Открыть trace локально можно командой `npm exec -- playwright show-trace <trace.zip>`.

Перед мержем владелец сверяет результаты `check` и `browser`, разбирает
замечания ревью и фиксирует решение в PR. Для обязательных проверок `main`
укажите оба задания в GitHub Rulesets. Используйте Conventional Commits
и при squash merge проверьте итоговое сообщение.

### Бюджет команд в PR

Общий и построчный комментарии используют один лимит — 3 попытки на PR.
Проверка идёт до установки и запуска модели, по истории OpenCode в Actions.
Отменённые и неуспешные прогоны, тайм-ауты и Re-run входят в счётчик.
Изменение комментария и результаты авторевью его не меняют. Если четвёртая
попытка заблокирована, в PR появится отчёт `limit_exhausted` с SHA и логом.
При сбое возможны также `timeout`, `infra` и `agent_failed`. Следующее
действие выбирает владелец. Счётчик опирается на сохранённую историю и
конфигурацию воркфлоу. Новый PR получает собственный бюджет.

Для одного номера issue или PR одновременно работает один интерактивный
агент. Вызов модели ограничен 20 минутами. Остановить запуск можно в Actions
через **Cancel workflow**, отключить новые — через **Disable workflow**.

### Самооценка

Настроил запуск агента по команде `/oc`, автоматическую разметку новых задач, ревью PR и регулярный аудит Lighthouse. Для автотриажа задал список разрешённых меток, а для ревью — критерии в `REVIEW.md`.

Агент подготовил PR с автотриажем. На авторевью он заметил, что аудит может пропустить дубль из-за ограничения поиска в тысячу задач. В первом ручном учебном прогоне Lighthouse сохранился отчёт и появился issue с замером; при повторном ручном запуске с тем же учебным отчётом агент нашёл `#24` и завершил работу без нового issue. Отчёт `report.json` сохраняется в артефакте `lighthouse-report`, а итоговый вывод публикуется в разделе **Summary** на странице прогона. [PR с автотриажем](https://github.com/kiriyk/ai-for-developers-project-387/pull/13) · [Авторевью](https://github.com/kiriyk/ai-for-developers-project-387/pull/22#issuecomment-7741692382) · [Первый учебный прогон](https://github.com/kiriyk/ai-for-developers-project-387/actions/runs/49740547878) · [Повторный учебный прогон](https://github.com/kiriyk/ai-for-developers-project-387/actions/runs/50025916861) · [Учебный issue #24](https://github.com/kiriyk/ai-for-developers-project-387/issues/24)

GitHub заблокировал push, потому что у приложения не было прав менять `.github/workflows`. Я уточнил задачу и попросил агента подготовить файл в `docs/`, чтобы перенести его при ревью. Авторевью дважды упиралось в тайм-аут, а после перехода на Luna завершилось и опубликовало комментарий. Я понял, что для таких задач стоит заранее оговаривать, что агент должен оставить после себя и как я смогу это проверить.

## Релизы

После обновления `main` workflow Release Please открывает или обновляет
release PR по Conventional Commits. GitHub Actions нужна настройка
**Allow GitHub Actions to create and approve pull requests** в репозитории.
Запуск проверок для release PR, открытого через `GITHUB_TOKEN`, нужно
одобрить в GitHub. [Правила запуска workflow](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)
Слияние release PR создаёт тег и GitHub Release.

## Развёртывание демо

Axum слушает `0.0.0.0:3000` по умолчанию. При прямом запуске через
`docker run` можно задать другой порт, например `-e PORT=8087`.

На `kadr-sync` Docker Compose запускает один процесс Axum в одном контейнере.
Axum обслуживает API и собранный React. Caddy принимает HTTPS для
`okoshko-hexlet.duckdns.org` и передаёт запросы на `127.0.0.1:8092`.

### Обновление по релизу

Выкладка демо выполняется из этого репозитория начиная с релиза `v1.1.1`.

После публикации релиза Actions ждёт успешный `Checks` для коммита тега,
собирает `ghcr.io/kiriyk/okoshko:<тег>` и передаёт серверу digest образа.
Для повторной выкладки или возврата к совместимой версии запустите
**Deploy Demo** на `main` с опубликованным тегом. После смены контейнера
workflow проверяет HTTPS `/api/health`. [Решение по релизным образам](docs/adr/0001-demo-release-images.md)

Для настройки сервера установите `deploy-release.sh` и `compose.release.yaml`
из каталога `deploy/` в одну директорию. Выделенный ключ CI в
`authorized_keys` запускает только этот скрипт с параметрами
`deploy <тег> <digest>`. GitHub Environment `demo` доступен из `main`
и содержит секрет `DEMO_SSH_KEY`, адрес `DEMO_SSH_HOST`
и проверенный ключ хоста `DEMO_SSH_KNOWN_HOSTS` в Variables.
Для публикации образов у этого репозитория должен быть доступ Write
к пакету `okoshko` в разделе Manage Actions access.

### Первичная настройка демо

В каталоге с исходниками однократно создайте файл `.env` с паролем владельца.
Файл исключён из Git и контекста сборки Docker.

```bash
(umask 077; set -C; printf '%s\n' 'OKOSHKO_OWNER_PASSWORD=hexlet' > .env)
docker compose up -d --build
curl --fail --retry 5 --retry-connrefused http://127.0.0.1:8092/api/health
```

Маршрут в Caddyfile:

```caddyfile
okoshko-hexlet.duckdns.org {
    reverse_proxy 127.0.0.1:8092
}
```

После настройки DNS и добавления маршрута проверьте конфигурацию,
перезагрузите Caddy и проверьте ответ по HTTPS.

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl --fail https://okoshko-hexlet.duckdns.org/api/health
```

Выкладка релизного образа использует этот же каталог и том `okoshko_data`.

## Проверка

Тесты должны проверять:

- Границы окна записи, рабочие часы и шаг стартов.
- Соответствие длительности слота типу встречи.
- Полные и частичные пересечения разных типов встреч.
- Возможность записаться сразу после окончания другой встречи.
- Конкурентное бронирование пересекающихся интервалов.
- Соответствие API контракту.

Пользовательский сценарий проверяется целиком:
создание типа встречи → выбор слота → бронирование →
появление записи в списке владельца.

## Автоматические тесты Хекслета

Тесты запускаются на каждый коммит через
`.github/workflows/hexlet-check.yml`.
Не удаляйте и не переименовывайте этот файл или репозиторий.
