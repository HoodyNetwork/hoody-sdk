> _**HTTP skill · `curl` namespace** · ~5,750 tokens · hoody-sdk v1.0.13_

# `curl` — full HTTP client gateway + REST-as-GET-URL bridge

## Purpose

HTTP requests that leave from the Hoody computer: with a cookie jar that stays between calls, as background jobs, into storage, or on a schedule that runs without you. It can also pack any request, a POST with body and headers too, into one URL for callers that can only open a link.

## When to use

- A login that several requests share (cookie jar on the computer).
- Requests on a schedule (pings, webhooks), long downloads in the background.
- A caller that can only do GET but must cause a POST (workflow 5).

## When NOT to use

One plain request from a shell on the computer → its own `curl`. JavaScript pages or a login with a captcha → `browser`, a URL into a folder → `files`, shell → `exec`/`terminal`, timers for anything but HTTP → `cron`.

## Prerequisites

- `* /api/v1/curl/schedule*` answers 404 where scheduling is switched off.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

All blocks use `KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com/api/v1/curl"` (`P`, `C`, `N`: project id, computer id, server name).

### 1. One request

```bash
curl -sSf -X POST "$KIT/request" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg t "$API_TOKEN" '{url:"https://api.example.com/items", method:"POST", json:{name:"x"}, headers:{"X-Request-Id":"evt-1"}, bearer_token:$t, response:"json"}')" \
  | jq '{status_code, body}'
```
`form` (an object) is sent as an encoded form, `data` as written. Basic login: `auth_user`, `auth_password`, `auth_method: "basic"`.

- **Without `response` `json` you get the target's own status and body.** With it: `{ success, job_id, status_code, headers, body, is_binary, timing, metadata }`, where `body` is text, or base64 when `is_binary` is true.

### 2. Log in, then go on with the same login

The session id is a name you choose. The first call makes its cookie jar, and every call with the same id uses it.

```bash
SID="app-$(openssl rand -hex 4)"
curl -sSf -X POST "$KIT/request" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg s "$SID" --arg u "$APP_USER" --arg p "$APP_PASS" '{url:"https://app.example.com/login", method:"POST", form:{user:$u, pass:$p}, session_id:$s, response:"json"}')" | jq .status_code
curl -sSf -X POST "$KIT/request" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg s "$SID" '{url:"https://app.example.com/orders", session_id:$s, response:"json"}')" | jq -r '.status_code, .body'
curl -sSf -X DELETE "$KIT/sessions/$SID"      # when done: the jar holds the live login (GET …/sessions/$SID/cookies shows it)
```

The login page again instead of the data means that the login failed. If the form has a hidden field (CSRF token), fetch the page first with the same session id, take the value out of `body` and send it as one more form field. A deleted id answers `404 … (tombstoned)` for about 24 hours: take a new one.

### 3. A long request or download in the background

```bash
S=; JID=$(curl -sSf -X POST "$KIT/request" -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com/big.iso","mode":"async","save":true,"save_path":"big.iso","timeout":7200}' | jq -er .job_id) &&
while S=$(curl -sSf --max-time 10 "$KIT/jobs" | jq -r --arg id "$JID" '.items[] | select(.id == $id) | .status'); do
  case "$S" in completed) break ;; failed|cancelled|'') echo "job: ${S:-unknown}" >&2; break ;; esac; sleep 5
done
[ "$S" = completed ] && CODE=$(curl -sSf "$KIT/jobs" | jq -r --arg id "$JID" '.items[] | select(.id == $id) | .status_code // empty') &&
{ [ -n "$CODE" ] || CODE=$(curl -sSf "$KIT/jobs/$JID" | jq -r '.response.status_code // empty'); } &&      # only where the list has no status_code: this reads the whole file
{ [ "$CODE" = 200 ] || { echo "the target answered HTTP ${CODE:-status unknown, the saved file can still be whole}" >&2; false; }; } &&      # completed can also be a saved error page
curl -sSf "$KIT/storage/by-job/$JID/big.iso" -o big.iso      # the stored copy stays until you DELETE the same address, or the job with ?purge=true
```
Without `save`, `GET …/jobs/$JID/result` gives the body. `DELETE …/jobs/$JID` cancels a job; `/api/v1/curl/ws` (WebSocket) follows jobs, filtered by `job_id`.

A POST goes the same way, with the method and JSON body of workflow 1. Retries after a transfer error, only for a request that may arrive twice: `retry_count` (at most 5) and `retry_delay` (seconds, at most 60; the nth retry waits n times that, all waits together at most 300 s). A job that ends `completed` can still hold an HTTP error of the target: its status is `status_code` in `GET /api/v1/curl/jobs` or, where that is missing, `response.status_code` in `GET /api/v1/curl/jobs/{id}`. Finished jobs are kept 7 days, saved files until you delete them or their job.

### 4. A request on a schedule

**Six fields, seconds first, in UTC:** second, minute, hour, day, month, weekday. The five-field form is refused. A fixed UTC hour moves by one hour for the person when their clocks change: for the same local hour all year use `cron`, Example 1, with the computer's own `curl` as the command. It runs without you, also after a restart; runs missed while the computer was off are not made up, and a copy of the computer runs them too.

```bash
SID=$(curl -sSf -X POST "$KIT/schedule" -H 'Content-Type: application/json' \
  -d '{"cron":"0 0 7 * * *","request":{"url":"https://example.com/ping","method":"GET","job_name":"morning-ping"}}' \
  | jq -er 'select(.message == "Schedule created") | .schedule_id') &&      # every day at 07:00 UTC; ends here when the same one was there before: leave that alone
curl -sSf "$KIT/schedule/$SID" | jq .next_run &&
curl -sSf "$KIT/jobs?schedule_id=$SID" | jq -c --arg s "$SID" '.items[] | select(.schedule_id == $s) | {id, status, created_at}'      # what ran
# pause (true goes on): curl -sSf -X PATCH "$KIT/schedule/$SID/toggle" -H 'Content-Type: application/json' -d '{"enabled":false}'
# for good: curl -sSf -X DELETE "$KIT/schedule/$SID"
```

The same schedule created twice stays one: the second answer says `Schedule already exists` with the id of the first, so do not pause or delete that one if you did not make it. A run is left out while the one before it is still going.

### 5. Any request as one URL that can be opened

`GET /api/v1/curl/request?url=<target, URL-encoded>&method=<verb>` on the kit URL runs the request and answers the JSON envelope. Body and headers go into the query, each value URL-encoded (a bare `&`, `+` or `#` changes it): `json=`, `data=` or `data_base64=` (URL-safe base64, wins over both), and `header=Name: Value`, repeatable. A body without a `method` makes it a POST: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https%3A%2F%2Fapi.example.com%2Fevents&json=%7B%22event%22%3A%22X%22%7D&header=X-Request-Id:%20evt-1`

- **Whoever has such a URL can change it and send any request from this computer, and can read the tokens in it.** Use it for your own callers only, never in a chat or an email. Every opening runs the request again, a link preview too.
- To give it to an outside service: only on the person's explicit yes to this exposure, and only after a password group for `curl` is set and a call without the password was refused (`SKILL-HTTP.md § Proxy URLs`, "How to gate"). Example 1 pins one request behind an alias.
- These work in the URL: `url`, `method`, `response`, `mode`, `session_id`, `follow_redirects`, `timeout`, `user_agent`, `referer`, `bearer_token`, `save`, `save_path`, `insecure`, `compressed`, `job_name`, `data` (= `body`), `json`, `data_base64` (= `body_base64`), `header`. **Any other field (`form`, `cookie`, `auth_user`, `retry_count`, `range`, …) is dropped without an error:** use workflow 1 for those.

## Quirks & gotchas

- **Defaults:** `mode` is `sync`. `response` is `transparent` (the target's own answer) for `curl run`, `json` for the GET URL. Redirects are followed in the GET URL unless `follow_redirects=false`.
- **Cron:** a seventh field (year) and `@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly` work; `@every 15m` does not. Every 15 minutes is `0 */15 * * * *`. The `cron` namespace uses the usual five fields instead.
- **Schedules:** an update changes `cron`, `request` or `enabled`; what you do not send keeps its value, but `request` is replaced as a whole, so send all of its fields. One created paused has no `next_run` and does not run until enabled. Any other field is `400 INVALID_PARAMETER`.
- **The computer itself is blocked as a target:** `localhost`, loopback and link-local addresses answer `400 destination blocked`. For a program on this computer use its Hoody URL.
- **Not possible:** client certificates, an own CA file, an outbound proxy (use `egress`), multipart uploads, a body from a file on the computer.
- An `Authorization` entry among the headers wins over the bearer token, which is then not sent.
- **`GET /api/v1/curl/jobs/{id}/result` answers 200 for every stored answer**, whatever the target said: its status is in the header `X-Curl-Status`.
- **Saved files** lie at `by-job/<job id>/<save_path>` (without a save path: the last part of the URL, or `download`). Links under `by-date/<day>/<job id>` and, for a host name, `by-domain/<host>/<job id>` show the same file, so a list can name it three times, and deleting one deletes the file. For a body over 64 KiB the job's result goes with it: `GET /api/v1/curl/jobs/{id}/result` then answers 404 `FILE_NOT_FOUND`. A request that saves without `async` returns no job id: find the file with `GET /api/v1/curl/storage`. The save path is relative, without `..`.
- **Old downloads:** list all pages first, by date (`by-date/<day>/…`), show the person the list, then delete the agreed ones; nothing brings them back. A few files have no date link.
- **Lists return everything when `limit` is left out.** `GET /api/v1/curl/jobs` is newest first; read the status there, because `GET /api/v1/curl/jobs/{id}` of a finished job carries the whole body.
- **Cancelling only asks for it:** the job becomes `cancelled` a little later, and one that finished first stays as it is.
- **An event stream (`text/event-stream`) comes through as a stream, also with `response` `json`.**

## Common errors

- `504` with the code `UPSTREAM_TIMEOUT`: the target took too long; raise `timeout` (seconds, 1 to 7200). It holds for background jobs too. `502` with `DNS_RESOLUTION_FAILED` or `UPSTREAM_ERROR`: the target was not reached or broke off.
- Without such a `code` of this kit, the status of a transparent answer is the target's own (a `408`, `410`, `502` or `504` too).
- `404 JOB_RESULT_NOT_READY`: still running, or finished without an answer of the target; look at the job's `status` and `error`.
- `400 Invalid cron expression`: workflow 4, six fields.
- `503 queue full`: too much at once; wait and try again.
- `404 ALIAS_PATH_PINNED`: the alias serves only its own path.

## Related namespaces

`browser` (JS/DOM), `exec` (shell), `cron` (timers), `files` (general IO), `egress` (another way out), `sqlite` (parsed data).

## Examples

### 1. One fixed request behind a short address

**Goal:** an outside caller can open one address that starts, say, a build. **Whoever may use the alias can send any request from this computer, not only the pinned one.** So give access only to callers you would trust with that, make it only on the person's explicit yes, and set the password group (or an IP group and default `deny`, which closes every other link of the computer without a rule of its own) for `curl` first. Create the alias only after a call from outside was refused. Keep it pinned (`allow_path_override` off): an open alias also serves job results, session cookies and saved files.

`target_path` takes no `%`, space, quote, brace or `#`, so the JSON body goes in as URL-safe base64 (`eyJyZWYiOiJtYWluIn0` is `{"ref":"main"}`), and the target URL must have no `&` or `+` of its own. Pinned keys win over the visitor's; keys you do not pin pass from the visitor, so pin `data_base64` (it beats `data` and `json`) and a `header`.

```bash
# Only after the rule stands and a call from outside was refused:
# TARGET='/api/v1/curl/request?url=https://ci.example.com/build&method=POST&data_base64=eyJyZWYiOiJtYWluIn0&header=Content-Type:application/json&bearer_token=XYZ'
# curl -sSf -X POST "https://api.hoody.com/api/v1/proxy/aliases" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
#   -d "$(jq -nc --arg cid "$C" --arg p "$TARGET" --arg a "build-$(openssl rand -hex 8)" '{computer_id:$cid, alias:$a, program:"curl", target_path:$p, allow_path_override:false}')"
```

## Reference

**Param notes for every section** (a parameter named here means this wherever a row lists it, unless its own section says otherwise):

- `page` — 1-based page number (optional)
- `limit` — Items per page (optional; current handler returns all items when omitted)

### `channel` (1) — WebSocket event endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/curl/channel` | Execute cURL requests over a WebSocket channel | `?max_concurrent` `?max_concurrent_streams` `?max_pool` `?max_queue` `?max_frame_bytes` `?max_request_bytes` `?chunk_bytes` `?stream_timeout_secs` `?idle_timeout_secs` `?max_outbound_messages` `?binary` |

**Param notes:**

- `max_concurrent` — Alias for max concurrent streams on this channel connection
- `max_concurrent_streams` — Maximum concurrently executing streams on this channel connection
- `max_pool` — Alias for max_concurrent; does not configure outbound libcurl connection pooling
- `max_queue` — Maximum queued streams waiting for a per-connection execution slot
- `max_frame_bytes` — Maximum inbound WebSocket text frame size in bytes
- `max_request_bytes` — Maximum assembled request JSON size in bytes
- `chunk_bytes` — Maximum upstream response bytes encoded into one channel body frame
- `stream_timeout_secs` — Per-stream execution timeout in seconds
- `idle_timeout_secs` — Idle channel timeout in seconds
- `max_outbound_messages` — Maximum queued outbound channel messages
- `binary` — `true` negotiates binary frames: response bodies arrive as binary BODY frames and `request.start` may set `binary_body` to send its body as binary REQUEST_BODY frames. Every binary frame starts with a 16-byte little-endian header: version, kind, flags (bit 0 marks the last chunk) and the stream id. Default false

### `curl` (2) — cURL execution endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/curl/request` | Execute HTTP request with full cURL capabilities | `body*:curl_CurlRequest` |
| `GET /api/v1/curl/request` | Execute simple HTTP request via query parameters | `?url*` `?method` `?response` `?mode` `?session_id` `?follow_redirects` `?timeout` `?user_agent` `?referer` `?bearer_token` `?save` `?save_path` `?insecure` `?compressed` `?job_name` `?data` `?body` `?json` `?header` `?data_base64` `?body_base64` |

**Param notes:**

- `url` — Target URL (required)
- `method` — HTTP method (default: GET)
- `response` — Response mode: transparent or json (default: json). `json` wraps a buffered response in the JSON document. A body-bearing `2xx` upstream response with `Content-Type: text/event-stream` streams its events directly even when `json` is requested, unless the service runs with `--no-sse` or the event stream stays compressed
- `mode` — Execution mode: sync or async (default: sync)
- `session_id` — Session ID for cookie persistence
- `follow_redirects` — Follow redirects (default: true)
- `timeout` — Timeout in seconds
- `user_agent` — User-Agent header
- `referer` — Referer header
- `bearer_token` — Bearer token, sent as `Authorization: Bearer <token>`. An `Authorization` header given with `header` wins: the token is then not sent.
- `save` — Save to storage
- `save_path` — Custom save path, relative to downloads/by-job/{job_id} (no absolute paths or `..`)
- `insecure` — Allow insecure SSL
- `compressed` — Request compressed
- `job_name` — Job name for async
- `data` — Raw request body (curl --data); alias `body`; presence upgrades default method to POST
- `body` — Alias of data; data wins when both are sent _(on `GET /api/v1/curl/request`)_
- `json` — JSON request body, sent with Content-Type: application/json (curl --json); upgrades default method to POST
- `header` — Custom header as `Name: Value`. Repeatable: supply once per header
- `data_base64` — Base64 request body (binary-safe; standard or URL-safe); alias `body_base64`. Takes precedence over data/json; upgrades default method to POST
- `body_base64` — Alias of data_base64; data_base64 wins when both are sent

### `jobs` (6) — Job management endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/curl/jobs/{id}` | Cancel a pending or running job, or delete a finished one | `?purge` |
| `GET /api/v1/curl/ws` | Subscribe to job events over WebSocket | `?job_id` `?since` `?incarnation` |
| `GET /api/v1/curl/jobs/{id}` | Get detailed job information |  |
| `GET /api/v1/curl/jobs/{id}/result` | Get job response body |  |
| `GET /api/v1/curl/jobs` | List all async jobs | `?page` `?limit` `?schedule_id` |
| `GET /api/v1/curl/sse` | Subscribe to job events over Server-Sent Events | `?job_id` `?since` `?incarnation` `H:Last-Event-ID` |

**Param notes:**

- `purge` — `true` deletes a finished job and its saved downloads instead of cancelling it (default false)
- `job_id` — Optional job ID filter
- `since` — Resume cursor: the last `seq` (or `replay_boundary.max_seq`) received; `0` for everything still kept. The lifecycle events after it are replayed first, then a `replay_boundary` frame _(on `GET /api/v1/curl/ws`)_
- `incarnation` — The `incarnation` of the last control frame received; a different one means the server restarted since _(on `GET /api/v1/curl/ws`)_
- `schedule_id` — Only the jobs made by this schedule (optional)
- `since` — Resume cursor: the last `seq` (SSE `id:`) received; `0` for everything still kept. Wins over `Last-Event-ID` _(on `GET /api/v1/curl/sse`)_
- `incarnation` — The `incarnation` of the last `lagged` event received; a different one means the server restarted since _(on `GET /api/v1/curl/sse`)_
- `Last-Event-ID` — Resume cursor as sent by an EventSource reconnect: the last `id:` received. Ignored when it is not a number or when `since` is given

### `kit` (2) — Operational endpoints (health and metrics)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/curl/health` | Service health check |  |
| `GET /metrics` | Prometheus metrics |  |

### `schedules` (6) — Schedule management endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/curl/schedule` | Create a recurring scheduled job | `body*:curl_CreateScheduleRequest` |
| `DELETE /api/v1/curl/schedule/{id}` | Delete a schedule |  |
| `GET /api/v1/curl/schedule/{id}` | Get schedule details |  |
| `GET /api/v1/curl/schedule` | List all scheduled jobs | `?page` `?limit` |
| `PATCH /api/v1/curl/schedule/{id}` | Update a schedule's cron expression, request or enabled state | `body*:curl_UpdateScheduleRequest` |
| `PATCH /api/v1/curl/schedule/{id}/toggle` | Enable or disable a schedule | `body*:curl_ToggleScheduleRequest` |

### `sessions` (4) — Session management endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/curl/sessions/{id}` | Delete a session |  |
| `GET /api/v1/curl/sessions/{id}` | Get session details |  |
| `GET /api/v1/curl/sessions` | List all cookie sessions | `?page` `?limit` |
| `GET /api/v1/curl/sessions/{id}/cookies` | Get session cookies only |  |

### `storage` (3) — Storage management endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/curl/storage/{path}` | Delete a saved file or directory | `?recursive` |
| `GET /api/v1/curl/storage/{path}` | Download a saved file |  |
| `GET /api/v1/curl/storage` | List all saved downloads | `?page` `?limit` |

**Param notes:**

- `path` — Relative path to a file or directory in storage _(on `DELETE /api/v1/curl/storage/{path}`)_
- `recursive` — `true` deletes a directory and everything in it (default false)
- `path` — Relative path to file in storage (supports nested paths) _(on `GET /api/v1/curl/storage/{path}`)_


### Body schemas

- `curl_CreateScheduleRequest` — `{ cron*: string, enabled: bool|null, request*: curl_CurlRequest }`
- `curl_UpdateScheduleRequest` — `{ cron: string|null, enabled: bool|null, request: curl_CurlRequest|null }`
  - Partial update of a schedule. Every field is optional, at least one is required; absent fields keep their current value.
- `curl_CurlRequest` — `{ auth_method: string|null, auth_password: string|null, auth_user: string|null, bearer_token: string|null, compressed: bool|null, connect_timeout: int|null, cookie: string|null, data: string|null, follow_redirects: bool|null, form: { [key: string]: string }|null, headers: { [key: string]: string }|null, insecure: bool|null, job_name: string|null, json: any, keepalive: bool|null, keepalive_time: int|null, max_filesize: int|null, max_redirects: int|null, method: string|null, mode: curl_ExecutionMode|null, range: string|null, referer: string|null, response: curl_ResponseMode|null, retry_count: int|null, retry_delay: int|null, save: bool|null, save_path: string|null, session_id: string|null, speed_limit: int|null, speed_time: int|null, tcp_nodelay: bool|null, timeout: int|null, url*: string, user_agent: string|null }`
  - cURL request parameters A JSON body carrying any field not listed here is rejected with `400`. This protects against silently sending a removed or not-yet-released field that would otherwise slip past validation unnoticed.
  - `max_redirects` — Maximum number of redirects to follow (at most 50).
  - `retry_count` — Number of retries after a failed attempt (at most 5).
  - `retry_delay` — Retry delay, in seconds (at most 60; default 1). The nth retry waits n times this value. Requires `retry_count` greater than 0. The total backoff must not exceed the server's cap, 300 seconds by default.
  - `save_path` — Relative path under this job's download directory (downloads/by-job/{job_id}). Must not be absolute or contain `..`.
- `curl_ToggleScheduleRequest` — `{ enabled*: bool }`
- `curl_ExecutionMode` — `"sync" | "async"`
- `curl_ResponseMode` — `"transparent" | "json"`
