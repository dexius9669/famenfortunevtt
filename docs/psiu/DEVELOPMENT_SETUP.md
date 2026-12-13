# PSIU VTT — локальная разработка и эксперимент с multiplayer

Дата: 2026-12-13.
Дополнение к `docs/psiu/PLATFORM_BASELINE.md`.
Все команды рассчитаны на Linux. `$WORK` ниже — путь к рабочей копии;
в примерах он равен `$HOME/famenfortunevtt`, замените на свой.

## 1. Что понадобится

- Obsidian 1.8.7 или новее, desktop.
- Node.js 22 (проект пинит его в `.nvmrc`).
- Git и обычные инструменты сборки.
- Отдельное хранилище Obsidian для экспериментов.
- Для внешнего теста: телефон с мобильным интернетом; желательно TURN-сервер.

Не используйте production-хранилище. Не устанавливайте экспериментальные сборки
поверх рабочего Atlas.

## 2. Сборка рабочей копии Atlas

```sh
WORK="$HOME/famenfortunevtt"   # или путь к вашей копии
cd "$WORK"
git status
git log -1 --oneline
```

Ожидаемый baseline этой итерации:

```text
9f011d39f362789a1a415725aa859f07381d17d3
0.23.0-1-g9f011d39f
```

Поставьте Node.js 22. Если используется nvm:

```sh
nvm install 22
nvm use 22
node -v   # v22.x
```

Установка зависимостей:

```sh
npm ci
```

В этой рабочей копии `package-lock.json` уже приведён в соответствие с
`package.json` (`eslint` 10.17.0, `eslint-scope` 9.1.3), поэтому обычный `npm ci`
под Node 22 должен проходить. Если он снова падает на рассинхронизации lockfile,
обновите lockfile отдельным коммитом:

```sh
npm install --package-lock-only
```

Не меняйте версии в `package.json` вслепую и не обходите проблему флагом
`--legacy-peer-deps` в постоянной сборке.

Сборка без копирования в хранилища:

```sh
npm run build:ci
npx tsc --noEmit
npm run preflight
```

Артефакты плагина:

```text
dist/main.js
dist/styles.css
manifest.json      # в корне репозитория, не в dist
```

## 3. Изолированное хранилище

Создайте каталог и установите плагин:

```sh
VAULT="$WORK/networking-test-vault"
mkdir -p "$VAULT/.obsidian/plugins/atlas-vtt"
cp dist/main.js dist/styles.css "$VAULT/.obsidian/plugins/atlas-vtt/"
cp manifest.json "$VAULT/.obsidian/plugins/atlas-vtt/"
printf '["atlas-vtt"]' > "$VAULT/.obsidian/community-plugins.json"
```

Каталог `networking-test-vault/` уже исключён в `.gitignore`. Не добавляйте его в git.

Для теста нужна карта и хотя бы два токена. Можно импортировать свои изображения
через менеджер ресурсов Atlas либо использовать уже подготовленную сцену из этой
итерации:

```text
networking-test-vault/Scenes/psiu-test.atlasmap
networking-test-vault/Maps/psiu-test-map.png
networking-test-vault/Tokens/hero.png
networking-test-vault/Tokens/goblin.png
```

Сцена содержит видимого «Героя», скрытого «Скрытого гоблина», видимый текст
«ВИДНО ВСЕМ» и скрытый текст «СЕКРЕТ МАСТЕРА».

## 4. Сборка Connect

Connect живёт в отдельном checkout, не внутри Atlas.

```sh
cd /tmp
git clone https://github.com/evolJoaoBento/atlas-vtt-connect.git
cd atlas-vtt-connect
git checkout 9c4fcf27771c40f3326e06b5476b8878041c810d
npm ci
npx tsc --noEmit
npm run check:vendor
NODE_ENV=production npm run build
npm run build:page
```

Ожидаемые артефакты:

```text
dist/main.js
dist/styles.css
manifest.json
dist-page/          # статическая страница игрока
```

`npm run check:vendor` должен сказать, что вендорный Atlas соответствует
commit `ed73272`, API 1.18.0. Это API из fork-ветки Connect, а не API upstream
Atlas 0.23.0; Connect использует его как контракт, а на upstream работает через
stock shim.

Установите Connect в отдельное хранилище:

```sh
VAULT="$WORK/networking-test-vault"
mkdir -p "$VAULT/.obsidian/plugins/atlas-vtt-connect"
cp dist/main.js dist/styles.css "$VAULT/.obsidian/plugins/atlas-vtt-connect/"
cp manifest.json "$VAULT/.obsidian/plugins/atlas-vtt-connect/"
printf '["atlas-vtt","atlas-vtt-connect"]' > "$VAULT/.obsidian/community-plugins.json"
```

## 5. Запуск Obsidian с отдельным профилем

Чтобы не трогать production-профиль Obsidian, используйте отдельные
`XDG_CONFIG_HOME` и `--user-data-dir`.

```sh
PROFILE=/tmp/obsidian-test-profile
CONFIG=/tmp/obsidian-test-config
VAULT="$WORK/networking-test-vault"
mkdir -p "$PROFILE" "$CONFIG"

ID=$(openssl rand -hex 8)
python3 - "$ID" "$VAULT" <<'PY'
import json, sys, time
vault = sys.argv[2]
reg = {"vaults": {sys.argv[1]: {"path": vault, "ts": int(time.time()*1000), "open": True}}}
with open("/tmp/obsidian-test-profile/obsidian.json", "w", encoding="utf-8") as f:
    json.dump(reg, f)
PY

XDG_CONFIG_HOME="$CONFIG" obsidian \
  --user-data-dir="$PROFILE" \
  --remote-debugging-port=9224
```

`--remote-debugging-port` нужен только для автоматизации через CDP. Для обычной
ручной работы его можно не указывать.

Если профиль создаётся впервые, Obsidian может показать стартовое окно. В этом
случае закройте его и запустите снова: `obsidian.json` уже указывает на тестовое
хранилище. Не открывайте через это окно production-хранилища.

## 6. Настройка Connect

Откройте **Settings → Connect for Atlas VTT**.

Для локального теста:

- **Player page**: `http://127.0.0.1:8088/`.
- **Signaling server**: `PeerJS cloud (free)` (по умолчанию).
- **Relay (TURN) servers**: пусто.

Для внешнего теста:

- **Player page**: публичный HTTPS-адрес страницы. Самый простой вариант —
  официальная `https://evoljoaobento.github.io/atlas-vtt-connect/`; свой адрес —
  если страница опубликована самостоятельно.
- **Signaling server**: официальный PeerJS Cloud либо свой сервер (см. §10).
- **Relay (TURN) servers**: добавить, если прямой P2P не проходит (см. §11).

## 7. Локальная страница игрока

Соберите страницу и поднимите статический сервер:

```sh
cd /tmp/atlas-vtt-connect
npm run build:page
cd dist-page
python3 -m http.server 8088 --bind 127.0.0.1
```

Готовая страница из этой итерации сохранена в тестовом хранилище:

```text
networking-test-vault/player-page/
```

Её можно отдавать напрямую:

```sh
cd "$WORK/networking-test-vault/player-page"
python3 -m http.server 8088 --bind 127.0.0.1
```

Проверка:

```sh
curl -I http://127.0.0.1:8088/
```

Страница должна отдавать `200 OK`. Это обычные статические файлы; сервер не хранит
игру и не пересылает её данные.

## 8. Локальный эксперимент

### 8.1. Подготовка сцены

1. Запустите изолированный Obsidian.
2. Откройте `Scenes/psiu-test.atlasmap`.
3. Убедитесь, что видны карта, сетка и «Герой»; «Скрытый гоблин» виден только мастеру.
4. Откройте панель Atlas и закройте обучающие карточки, если они появились.

### 8.2. Запуск сессии

1. Нажмите **Online session** в тулбаре Atlas.
2. Нажмите **Start online session**.
3. Дождитесь статуса **Connected** и появления ссылки.
4. Если ссылки нет, закройте и снова откройте панель: она могла открыться до
   завершения запуска сессии.
5. Нажмите **Copy link**.

### 8.3. Презентация сцены

1. Нажмите глаз на вкладке сцены или выполните команду
   **Atlas VTT: Показать текущую карту игрокам**.
2. В панели Connect должно появиться **Players see psiu-test**.
3. Если написано, что сцена не презентуется, презентуйте её ещё раз.

### 8.4. Подключение игрока

1. Откройте ссылку в браузере (в тесте — Chromium).
2. Введите имя и нажмите **Join**.
3. В Obsidian появится запрос **Allow / Deny**; нажмите **Allow**.
4. Через несколько секунд браузер покажет карту, сетку и «Героя».

Ожидаемо:

- «Скрытый гоблин» отсутствует;
- текст «СЕКРЕТ МАСТЕРА» отсутствует;
- текст «ВИДНО ВСЕМ» виден;
- в панели Connect — `Online · 1 player`.

### 8.5. Выдача и движение токена

1. В Atlas щёлкните правой кнопкой по «Герою».
2. Выберите **Controlled by** и отметьте игрока.
3. В браузере перетащите «Героя» на другую клетку.
4. В Atlas координата токена должна измениться (в проверке `x` стал 550).
5. Сцена сохраняется в `.atlasmap`; после перезапуска координата остаётся.

### 8.6. Переподключение

1. Закройте вкладку игрока.
2. Снова откройте ту же ссылку в том же браузере.
3. Введите то же имя и нажмите **Join**.
4. Повторное подтверждение не должно запрашиваться; игрок возвращается на своё место.

Если браузер предложил **Reconnect**, нажмите его.

## 9. Внешний тест через мобильную сеть

Этот тест **обязателен**: localhost и LAN не доказывают прохождение CGNAT.

1. Оставьте сессию запущенной.
2. Установите **Player page** на публичный HTTPS-адрес.
3. Отправьте ссылку на телефон.
4. На телефоне выключите Wi-Fi и включите мобильные данные.
5. Откройте ссылку, введите имя, нажмите **Join**.
6. Нажмите **Allow** в Obsidian.
7. Проверьте карту, токены, скрытые объекты и движение токена.

Если игрок не подключается:

- проверьте, что телефон открывает саму страницу (не только ссылку) по HTTPS;
- проверьте, что сигнализация доступна (`0.peerjs.com` или свой сервер);
- добавьте TURN и повторите тест.

### 9.1. Как понять, прямой это канал или релей

На настольном Chrome/Chromium:

1. Откройте `chrome://webrtc-internals` в той же вкладке/профиле, где играет игрок.
2. Найдите активное `RTCPeerConnection`.
3. Посмотрите выбранную candidate pair.
4. `host` или `srflx` — прямой путь; `relay` — TURN.

На телефоне стабильный Chrome не показывает `chrome://webrtc-internals`. Практичные
способы:

- проверить логи TURN-сервера: есть ли `Allocate`/relay-сессия;
- подключить к той же мобильной сети ноутбук (режим модема/раздачи) и проверить
  `chrome://webrtc-internals` там;
- временно добавить в страницу игрока диагностику `getStats()` (не входит в эту
  итерацию).

Локальный тест этой итерации дал `host` ↔ `host`, UDP, без TURN. Для CGNAT это
ничего не доказывает.

## 10. Свой сигнальный сервер (опционально)

Connect поддерживает собственный PeerJS-сервер. В настройках:

- **Signaling server** → **My own server**;
- **Own server address**: host, port, path;
- **Own server key and TLS**: key и `secure`.

Пример запуска PeerJS-сервера (пакет `peer`) за HTTPS-прокси:

```sh
npx --yes --package peer peerjs --port 9000 --key peerjs --path /psiu
```

Наружу лучше отдавать через Caddy/nginx с HTTPS и WebSocket-проксированием:

```text
https://signal.example.org/psiu  →  127.0.0.1:9000/psiu
```

В Connect:

```text
host: signal.example.org
port: 443
path: /psiu
key: peerjs
secure: true
```

Ссылка игрока начнёт содержать `signal=...` в `#`-фрагменте. Все игроки должны
иметь доступ к этому хосту. Сам по себе сигнальный сервер **не** заменяет TURN.

## 11. Свой TURN (рекомендуется для CGNAT)

Минимальный пример coturn (не готовый production-конфиг):

```text
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech
realm=psiu.example.org
user=psiu:change-me
external-ip=203.0.113.10
min-port=49160
max-port=49200
cert=/etc/letsencrypt/live/turn.example.org/fullchain.pem
pkey=/etc/letsencrypt/live/turn.example.org/privkey.pem
```

В Connect → **Relay (TURN) servers**:

```text
turn:203.0.113.10:3478 psiu change-me
turns:203.0.113.10:5349 psiu change-me
```

Требования:

- публичный IPv4 у TURN-сервера;
- открытые 3478/UDP, 3478/TCP, 5349/TCP (и диапазон relay-портов);
- TLS-сертификат для `turns:`;
- для публичного сервиса — краткоживущие учётные данные, а не статическая пара;
- трафик и пропускная способность: релей пройдёт через VPS.

Помните: TURN видит IP и объём, но не содержимое игры; трафик WebRTC зашифрован.
TURN нельзя размещать за тем же CGNAT, иначе он не поможет внешним игрокам.

## 12. Своя страница игрока (опционально)

```sh
cd /tmp/atlas-vtt-connect
npm run build:page
```

Содержимое `dist-page/` можно опубликовать на любом статическом HTTPS-хостинге:
GitHub Pages, Caddy, nginx, объектное хранилище. Игровые данные туда не попадают;
в `#`-фрагменте ссылки передаются только параметры подключения.

В Connect → **Player page** укажите полный HTTPS-адрес страницы. После публикации
проверьте, что ссылка открывается с телефона в мобильной сети.

## 13. Остановка и очистка

1. В панели Connect нажмите **Stop online session**.
2. Закройте окно изолированного Obsidian.
3. Остановите статический сервер (Ctrl+C).
4. Не удаляйте `networking-test-vault`, если он нужен для следующей итерации.

Временный профиль Obsidian можно удалить:

```sh
rm -rf /tmp/obsidian-test-profile /tmp/obsidian-test-config
```

## 14. CI в новой копии

В скопированном репозитории остаются upstream-workflow, в том числе **Plugin CI**.
Он запускается на push в `main`. Шаг `npm ci` исправлен обновлением lockfile,
поэтому CI должен проходить без флага `--legacy-peer-deps`.

Если запуск всё ещё падает, смотрите конкретный job и лог. Отключайте Actions
только если они мешают работе; не смешивайте починку CI с PSIU-функциями:
сначала зелёный baseline, потом изменения игры.

## 15. Диагностика

| Симптом | Что проверить |
| --- | --- |
| `npm ci` падает на eslint | Проверить соответствие `package-lock.json` и `package.json`; обновить lockfile отдельным коммитом |
| Connect пишет, что нет Atlas | Atlas включён, версия 0.15+, подождите 3–10 секунд |
| Сессия запущена, но ссылки нет | Перезапустите панель Online session; проверьте Player page |
| Игрок подключился, но карты нет | Презентуйте сцену; в панели должно быть «Players see …» |
| Токен не двигается | Выдан ли он через **Controlled by**; не включено ли «только в свой ход» |
| Игрок не подключается из мобильной сети | TURN; проверьте страницу и сигнализацию |
| Игрок видит лишнее | Проверьте скрытость токена/текста/пина и туман; сообщите как баг |
| Connect сломался после обновления Atlas | Stock shim читает приватные поля; вернуть совместимую версию Atlas |

## 16. Обновления Atlas (только чтение)

В рабочей копии есть remote `upstream`, но пуш в него отключён:

```sh
git remote -v
# upstream  https://github.com/atlas-vtt/atlas-vtt.git (fetch)
# upstream  DISABLED (push)
```

Обновления только читаются:

```sh
git fetch upstream
git log --oneline -10 upstream/main
git diff main upstream/main -- src/
```

Это снимок без общей истории с Atlas. Не делайте `git merge upstream/main`
вслепую: сначала смотрите diff и переносите нужные изменения вручную или
отдельным коммитом. Автоматического обновления нет.

## 17. Ограничения этой инструкции

- Проверена только связка Atlas 0.23.0 + Connect 0.15.0.
- Обмен картами и часть sharing-функций на upstream Atlas недоступны.
- Внешний тест через CGNAT в итерации 0.1 не выполнялся. В 0.2 он проверялся:
  без VPN телефон не доходит до сигнализации, с VPN не присылает ICE-кандидатов;
  соединение не подтверждено. См. `docs/psiu/NETWORKING_BASELINE.md`.
- Не публикуйте сборку и не раздавайте её как официальный Atlas или Connect:
  это сторонние AGPL-проекты со своими правилами распространения.
