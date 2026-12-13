# PSIU VTT — self-hosting для Connect

Дата: 2026-12-13.
Статус: **проектная документация, не развёрнута и не проверена на публичном
хосте.** В итерации 0.2 не покупались VPS/домены, не менялись firewall и
роутер, не публиковались страницы и не запускался coturn.

Документ описывает минимальную схему, которая заменяет внешние сервисы Connect:

- PeerJS Cloud → свой PeerJS-сервер;
- GitHub Pages → своя статическая HTTPS-страница;
- TURN → coturn, если прямой ICE не проходит;
- собственный STUN: coturn умеет STUN, но Connect 0.15.0 не принимает
  отдельный `stun:`-адрес — Google STUN остаётся для `srflx`, пока это не
  изменено в коде.

Atlas и Connect остаются локальными. Кампания, карты и персонажи хранятся
только в хранилище мастера. VPS — только сетевой шлюз, без хранения кампании.

## 1. Разделение ответственности

| Компонент | Что делает | Что видит | Что хранит |
| --- | --- | --- | --- |
| Статическая страница | отдаёт HTML/JS/CSS игроку | IP посетителя | ничего |
| PeerJS-сервер | передаёт SDP/ICE | IP, идентификаторы сессии | ничего |
| coturn | STUN и релей WebRTC | IP, объём, шифрованный трафик | ничего |
| reverse proxy | TLS и маршрутизация | IP, HTTP-заголовки | сертификаты |
| Atlas + Connect | игра и данные | всё игровое | vault мастера |

Сигнализация не является релеем. TURN не заменяет сигнализацию. Страница не
хранит игру.

## 2. Что понадобится

- Домен или поддомен, указывающий на публичный IP.
- Публичный IPv4 у точки входа (VPS или домашний IP).
- TLS-сертификат (Let's Encrypt через Caddy).
- Docker и Docker Compose — опционально; можно запускать сервисы вручную.
- Открытые порты:
  - `80/tcp` — ACME HTTP-01 (можно закрыть после выпуска, но продление
    упрощается, если оставить);
  - `443/tcp` — HTTPS страницы и WebSocket сигнализации;
  - `3478/udp`, `3478/tcp` — STUN/TURN;
  - `5349/tcp`, `5349/udp` — TURNS;
  - диапазон relay-портов, например `49160–49200/udp`.
- Для домашнего хоста: публичный IPv4 **или** VPS, который принимает
  подключения; CGNAT на домашнем канале сам по себе не даёт входящих
  соединений.

Не ставьте coturn за тот же CGNAT, который должен обходить: внешние игроки не
смогут до него достучаться.

## 3. Страница игрока

Страница должна быть собрана из того же коммита Connect, что и плагин.

```sh
cd atlas-vtt-connect
npm ci
npm run build:page
```

Содержимое `dist-page/` — обычные статические файлы. Игровые данные туда не
попадают. Опубликуйте каталог на своём HTTPS-хосте.

Проверка совпадения сборок:

```sh
md5sum dist-page/index.html
md5sum dist-page/assets/index-*.js
md5sum dist-page/assets/index-*.css
```

Сверьте с теми же файлами на опубликованной странице. Если хэши не совпали —
страница и плагин разошлись, игроки могут получить несовместимый протокол.

В Connect → **Player page** укажите полный HTTPS-адрес страницы, например
`https://vtt.example.org/`.

## 4. PeerJS-сервер

Минимальный запуск `peerjs-server` 1.0.2:

```sh
docker run -d --name psiu-peerjs \
  -p 127.0.0.1:9000:9000 \
  peerjs/peerjs-server:1.0.2 \
  --port 9000 --path /peerjs --key psiu --proxied true
```

Параметры:

- `--path /peerjs` — путь, который должен совпадать с настройкой Connect;
- `--key psiu` — ключ; не является секретом, но должен совпадать;
- `--proxied true` — сервер стоит за reverse proxy и читает
  `X-Forwarded-For`;
- `allow_discovery` не включать: список пиров не нужен.

Наружу PeerJS отдаётся только через HTTPS reverse proxy:

```text
https://vtt.example.org/peerjs  →  127.0.0.1:9000
```

В Connect → **Signaling server** → **My own server**:

```text
Host: vtt.example.org
Port: 443
Path: /peerjs
Key: psiu
Secure: true
```

Ссылка игрока начнёт содержать `signal=...` в `#`-фрагменте. Игрок должен
иметь доступ к этому хосту; сигнализация видит IP и идентификаторы сессии, но
не содержимое игры.

## 5. Reverse proxy и TLS

Caddy автоматически получает сертификат Let's Encrypt. Пример `Caddyfile`:

```caddyfile
{
  email admin@example.org
  acme_ca https://acme-v02.api.letsencrypt.org/directory
  storage file_system /certs
}

vtt.example.org {
  encode zstd gzip
  root * /srv/player-page
  file_server

  handle /peerjs/* {
    reverse_proxy 127.0.0.1:9000
  }

  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "no-referrer"
  }
}
```

`handle` сохраняет префикс `/peerjs`, а PeerJS-сервер запущен с `--path /peerjs`
и ждёт путь `/peerjs/<key>/...`. Если хотите срезать префикс через
`handle_path`, запускайте PeerJS с `--path /`. Проверьте выбранный вариант на
своём стенде.

Для coturn нужен тот же TLS-сертификат. Caddy складывает его в
`/certs/certificates/acme-v02.api.letsencrypt.org-directory/vtt.example.org/`.
Смонтируйте этот каталог в контейнер coturn только для чтения и укажите пути
`cert`/`pkey`. Если права не позволяют прочитать ключ, используйте отдельный
`certbot` с общим томом сертификатов; не копируйте ключи в git.

## 6. coturn

Пример конфигурации для controlled test со статической учётной записью:

```conf
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech
realm=vtt.example.org
user=psiu:CHANGE_ME
external-ip=203.0.113.10
min-port=49160
max-port=49200
cert=/certs/vtt.example.org/fullchain.pem
pkey=/certs/vtt.example.org/privkey.pem
no-multicast-peers
no-loopback-peers
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
```

`203.0.113.10` — пример из документации, не реальный адрес.
`CHANGE_ME` — пример, не коммитить.

Запуск:

```sh
docker run -d --name psiu-coturn --network host \
  -v "$PWD/turnserver.conf:/etc/coturn/turnserver.conf:ro" \
  -v /path/to/certs:/certs:ro \
  coturn/coturn:4.19.2 \
  -c /etc/coturn/turnserver.conf
```

`--network host` нужен для relay-портов; на некоторых системах его можно
заменить явным пробросом диапазона UDP.

### 6.1. Статические и краткоживущие учётные данные

Connect 0.15.0 принимает только готовые `turn:`/`turns:` строки с логином и
паролем. Автоматического обновления TURN-учётных данных в нём нет.

Для controlled test допустима статическая пара, но:

- она попадает в ссылку каждому игроку;
- её нельзя публиковать;
- при утечке ссылки релей можно использовать;
- менять пароль нужно вручную и перевыпускать ссылку.

Для публичного сервиса используйте `use-auth-secret` в coturn и выдавайте
краткоживущие учётные данные вручную на сессию:

```sh
TURN_SECRET='...'
EXPIRY="$(( $(date +%s) + 3600 ))"
USERNAME="${EXPIRY}:psiu"
PASSWORD="$(printf '%s' "$USERNAME" | openssl dgst -sha1 -hmac "$TURN_SECRET" -binary | base64)"
printf 'turns:vtt.example.org:5349 %s %s\n' "$USERNAME" "$PASSWORD"
```

Полученную строку вставьте в Connect → **Relay (TURN) servers** перед сессией.
Это **не** автоматическое обновление: Connect не умеет запрашивать новые
учётные данные. Для каждого периода/сессии строку нужно выпускать заново.

В `turnserver.conf` для этого режима:

```conf
use-auth-secret
static-auth-secret=CHANGE_ME
```

Не используйте одновременно `user=` и `use-auth-secret` без понимания
приоритетов; для production оставьте один режим.

### 6.2. Ограничения relay

- Не делайте анонимный публичный TURN.
- Запрещайте релей в приватные, loopback, link-local и CGNAT-диапазоны.
- Ограничьте `min-port`/`max-port` и откройте ровно этот диапазон.
- Следите за трафиком: релей расходует bandwidth VPS.
- TURN видит IP и объём, но не содержимое: WebRTC шифруется DTLS.

## 7. Публичный IP и CGNAT

Варианты:

1. **Домашний публичный IPv4.** Подходит, если провайдер даёт входящий адрес и
   разрешает порты. Reverse proxy и coturn — на домашнем хосте.
2. **VPS как сетевой шлюз.** PeerJS, Caddy и coturn на VPS; кампания остаётся
   в домашнем vault. VPS не хранит карты и персонажей.
3. **VPN-оверлей (Tailscale/ZeroTier/WireGuard).** Все игроки ставят клиент;
   это не «просто ссылка», но обходит NAT. Сигнализация всё равно нужна.
4. **Шаринг экрана.** Временный fallback, если внешняя сеть не нужна.

Нельзя:

- ставить coturn за тот же CGNAT;
- считать, что обратный HTTP-туннель (ngrok/Cloudflare Tunnel) заменяет TURN:
  он публикует страницу, но не релеит WebRTC;
- считать, что STUN пересылает трафик: он только сообщает адрес.

## 8. Проверка развёртывания

Локально, без публикации:

```sh
# Синтаксис Compose, если используется
docker compose config -q

# Страница отвечает
curl -I https://vtt.example.org/

# Сертификат и TLS
openssl s_client -connect vtt.example.org:443 -servername vtt.example.org </dev/null

# Сигнализация: WebSocket отвечает (нужен websocat или аналог)
websocat -v wss://vtt.example.org/peerjs/peers

# TURN: проверка allocate (turnutils_uclient входит в coturn)
turnutils_uclient -u "$USERNAME" -w "$PASSWORD" -p 5349 -t vtt.example.org
```

Проверка с телефона:

1. Wi-Fi выключен, мобильные данные.
2. Открыть свою страницу, войти, получить `Allow`.
3. Проверить сцену, скрытые объекты, движение токена.
4. По `chrome://webrtc-internals` или логам coturn определить выбранную пару:
   `host`, `srflx` или `relay`.
5. Повторить без VPN. Если без VPN не работает — сначала чинить доступность
   страницы/сигнализации, а не TURN.

## 9. Остановка и обслуживание

1. В Connect — **Stop online session**.
2. Остановить контейнеры:

```sh
docker stop psiu-peerjs psiu-coturn caddy
```

3. Обновлять страницу и плагин вместе, из одного коммита Connect.
4. Ротировать TURN-секрет/пароль и перевыпускать ссылки.
5. Проверять срок сертификата и логи coturn.
6. Не хранить на VPS карты, персонажей и заметки; бэкапить только конфиги.

## 10. Что в этой итерации не сделано

- VPS, домен и публичный IP не приобретались.
- Firewall и роутер не менялись.
- PeerJS, Caddy и coturn не разворачивались.
- TURN-релей не проверялся.
- Автоматическая выдача TURN-учётных данных не реализована: Connect её не
  поддерживает.
- Полноценные compose-файлы не добавлялись, потому что внешняя доступность
  отложена; документ фиксирует минимальную схему и ограничения.
