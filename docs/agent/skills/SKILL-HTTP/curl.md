> _**HTTP skill · `curl` namespace** · ~11,204 tokens · hoody-sdk v1.0.8_

# `curl` — full HTTP client gateway + REST-as-GET-URL bridge

## Purpose

Full HTTP client gateway. Sync/async jobs, cookie jars, bodies to storage, cron schedules. **Killer use case: turn any REST request — POST / PUT / PATCH / DELETE with bodies and headers — into a single GET-able URL** that works in a browser tab, a webhook field that only takes a URL, an LLM tool with web-search-only access, an `<img src>` / `<a href>`, or any environment that can't issue a non-GET request. The kit takes care of the actual HTTP call; the caller just hits a query-string URL.

## When to use

- **REST-as-GET bridge** — any environment that can only do GET (browsers, restricted webhooks, agents with only "fetch URL" capability, RSS-style schedulers, copy-pasteable links). See workflow #1 for the URL recipe.
- A server-side HTTP client (redirect following, TLS verification control, retries, cookie sessions) when you can't / don't want to use `fetch()`. Client certificates, custom CA files and outbound proxies are rejected over the API, and there is no HTTP-version option.
- Long downloads as background jobs.
- Multi-step auth with cookie jars (server-side session reused across hits).
- Recurring HTTP (pings, scrapes, webhooks) on a cron.

## When NOT to use

Not for: browser → `browser`, shell → `exec`/`terminal`, KV/SQL → `sqlite`, files → `files`, non-HTTP timers → `cron`.

## Prerequisites

- The default instance is `1` (`curl-1`).
- `* /api/v1/curl/schedule*` 404s if disabled.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Convert any REST call into a single GET-able URL (HTTP only)

`GET /api/v1/curl/request?url=<TARGET>&method=<VERB>` on the curl kit URL. The kit executes the upstream request and by default returns a JSON envelope `{ success, job_id, status_code, headers, body, is_binary, timing, metadata }` for a buffered response (`response=transparent` returns the upstream response as is; `mode=async` returns a `202` job acceptance) (an eligible `text/event-stream` response is streamed instead, see section 2). Useful when the caller can only emit a GET (browser, webhook, sandboxed agent, RSS-ish puller, link in an email).

Note: the GET bridge accepts `url` + `method` + the 13 timing/follow/session/response/save flags (`response`, `mode`, `session_id`, `follow_redirects`, `timeout`, `user_agent`, `referer`, `bearer_token`, `save`, `save_path`, `insecure`, `compressed`, `job_name`) **AND a full request body + headers right in the query string**: `data` (raw body, curl `--data`), `json` (parsed JSON; sets `Content-Type: application/json`), `data_base64` (binary-safe; URL-safe base64 (standard base64 also decodes, but percent-encode each `+` as `%2B`, or the query turns it into a space and the kit answers 400), padding optional; takes precedence over `data`/`json`), the aliases `body` and `body_base64` (for `data` and `data_base64`; the canonical name wins when both are given), and repeatable `header=Name: Value`. **Supplying a body auto-upgrades the default method GET→POST** — so a body-bearing POST/PUT/PATCH (with headers) is expressible as a single GET URL. Every other request field is POST-only: a headers map, `form` (URL-encoded fields), `cookie`, `auth_user` / `auth_password` / `auth_method`, `connect_timeout`, `max_redirects`, `max_filesize`, `tcp_nodelay`, `keepalive`, `keepalive_time`, `range`, `speed_limit`, `speed_time`, `retry_count` and `retry_delay`. The GET bridge ignores any of them in the query string without an error, so the request is sent without it. Neither form sends a multipart upload or reads a file from disk (`--data-binary @file`). To send arbitrary binary bytes, use `data_base64` on the GET bridge; the POST JSON form rejects a `data_base64` field with 400 (it refuses any unknown field).

Live examples (verified — replace the kit URL with your computer's):

- Plain GET upstream: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https://httpbin.org/get`
- HEAD upstream: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https://httpbin.org/get&method=HEAD`

Combine with `POST /api/v1/proxy/aliases` with `{ computer_id: C, program: 'curl', alias: 'api-bridge', target_path: '/api/v1/curl/request' }`, where `C` is the target computer's id, to give the bridge a brandable hostname like `https://api-bridge.{server_name}.computers.hoody.com/api/v1/curl/request?url={url}` and hide the `computerId`. Whoever knows or guesses that name can send any request from the computer: only on the person's explicit yes to this exposure and its scope, and with a password group for `curl` set first. Without `alias` the hostname is a generated 48-character hex name.

Every hit on `GET /api/v1/curl/request` **executes** the upstream request. When the deployment enables the kit's response cache (it is off by default), an eligible request can be answered from the cache instead. To compose a URL without firing it, build it client-side or create a proxy alias with `program: 'curl'`: an alias created with `allow_path_override: true` forwards a request that carries its own path, such as `/api/v1/curl/request?...`, as sent, while `target_path` only sets what the bare root URL serves. On a pinned alias (`allow_path_override: false`) any path other than its root and target path is refused with `404 ALIAS_PATH_PINNED`.

For the imperative full-cURL surface (a headers map, `form` fields sent URL-encoded, cookies, auth, follow-redirects, `insecure`, etc.) use the POST form below — though note the kit refuses client-certificate files and an upstream proxy (an SSRF guard; the request schema does not list them), and accepts every other body, auth and connection field.

### 2. Sync request

`POST /api/v1/curl/request` with `mode:"sync"` (default), `response:"json"` (envelope) or `"transparent"` (raw). The envelope applies to buffered responses. While SSE support is on (the default), a body-bearing 2xx `text/event-stream` response is streamed through as SSE even with `response:"json"`; non-2xx responses, HEAD/204/205 responses and SSE whose content stays encoded remain buffered. Check the response `Content-Type` before decoding.

### 3. Async job

1. `POST /api/v1/curl/request` with `mode:"async"` → `job_id`.
2. Poll `GET /api/v1/curl/jobs/{id}` or subscribe `GET /api/v1/curl/sse` (SSE) filtered by `job_id`.
3. `GET /api/v1/curl/jobs/{id}/result`; `DELETE /api/v1/curl/jobs/{id}` aborts. `GET /api/v1/curl/jobs/{id}` reports `retry_attempts`: 1 for a job that ran once, plus one per retry after a transfer error.

### 4. Cookie-jar session

1. `POST /api/v1/curl/request` with `session_id:"<id>"` auto-creates jar.
2. Reuse same `session_id` on follow-ups.
3. `GET /api/v1/curl/sessions/{id}/cookies` / `DELETE /api/v1/curl/sessions/{id}`.

### 5. Save download

1. `POST /api/v1/curl/request` with `save:true`, `mode:"async"` and an optional relative `save_path` returns a `job_id`. Wait for the job to complete successfully before retrieving the file. It is stored at `downloads/by-job/{job_id}/<save_path>`; if `save_path` is omitted, the filename is the URL's last path segment or `download`.
2. Use `GET /api/v1/curl/storage`/`GET /api/v1/curl/storage/{path}`/`DELETE /api/v1/curl/storage/{path}` with a relative path such as `by-job/<job_id>/x.pdf`.

A synchronous save, the default mode, uses a storage-only UUID that is not returned in the response (a buffered JSON envelope has `job_id: null`); use `GET /api/v1/curl/storage` to find the saved path.

### 6. Scheduled request

1. `POST /api/v1/curl/schedule` with `{cron,request}` → `schedule_id`. Add `enabled: false` to create it paused: it never fires until `PATCH /api/v1/curl/schedule/{id}` sets `enabled: true`.
2. `GET /api/v1/curl/schedule`/`GET /api/v1/curl/schedule/{id}`/`PATCH /api/v1/curl/schedule/{id}` (`{"enabled":bool}` pauses or resumes)/`DELETE /api/v1/curl/schedule/{id}`.
3. Each admitted occurrence creates a job; inspect via `GET /api/v1/curl/jobs`. An occurrence is skipped, with no job, while the previous run is still in flight or when the job queue rejects it. After a restart of the computer no schedule here runs until some request reaches this program, and missed runs are not made up; when runs must not be missed, use `cron`.

## Quirks & gotchas

- Default `response`: POST→`transparent`, GET→`json`.
- Default `mode:"sync"`; pass `"async"` for `job_id`.
- `save_path` rejected if empty, absolute, rooted, or has `..`.
- Saved files are at `downloads/by-job/{id}/...`, where `id` is the async job ID or, for a synchronous save, a storage-only UUID discoverable through `GET /api/v1/curl/storage`; pass a relative path.
- **A saved download is stored under `by-job/{job_id}/<save_path>`, with best-effort index links** `by-date/<YYYY-MM-DD>/<job_id>` and `by-domain/<host>/<job_id>`. A URL whose host is an IP literal gets no `by-domain` link, and a symlink that cannot be created is skipped silently (failing to create an index directory fails the save), so expect one to three entries. `GET /api/v1/curl/storage` returns one item per path; the bytes are the same file.
- `*.list` returns ALL when `limit` omitted; always pass `limit`.
- `* /api/v1/curl/schedule*` 404s if disabled.
- `PATCH /api/v1/curl/schedule/{id}` changes any of `cron`, `request` and `enabled`; omitted fields keep their current value, so pause or resume by sending `enabled: false` or `enabled: true` alone. The `PATCH /api/v1/curl/schedule/{id}/toggle` route instead requires an explicit boolean `enabled`; else 400.
- `POST /api/v1/curl/schedule` takes `enabled` (default `true`). A schedule created with `enabled: false` has no `next_run` and does not fire; its `cron` must still parse but need not have a future occurrence yet. Any field other than `cron`, `request` and `enabled` is refused with 400 `INVALID_PARAMETER`.
- `bearer_token` sends `Authorization: Bearer <token>`, but an `Authorization` entry in `headers` (or `header=Authorization: …` on the GET bridge) wins: the token is then not sent, so the request carries one `Authorization` header.
- `GET /api/v1/curl/jobs/{id}/result` always answers `200` with the target's body and headers, whatever the target answered; the target's status code is in the `X-Curl-Status` header (and in `response.status_code` from `GET /api/v1/curl/jobs/{id}`). A stored `429` or `503` is therefore not retried as a kit failure.
- **`schedules.create.cron` is 6-field (with seconds; an optional seventh `year` field is also accepted), in UTC, NOT the standard 5-field crontab.** `*/15 * * * *` is rejected as `Invalid cron expression`; use `0 */15 * * * *` (at second 0 every 15 min). The standard @-nicknames (`@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`) ARE accepted (expanded internally to 6-field), but Go-style `@every 15m` is NOT — for anything else use explicit 6-field expressions. Different syntax from the `cron` namespace, which uses Vixie 5-field.
- `localhost`, `127.*`, `0.0.0.0` and `169.254.*` are refused with 400 `destination blocked`; for a program on this computer use its Hoody URL.
- `session_id` is caller-provided.
- Job events stream over a WebSocket at `/api/v1/curl/ws`; filter by `job_id`. SDK `client.curl.jobs.connect`.

## Common errors

- `504` — the upstream request timed out (libcurl timeout); raise `timeout`. An async job does not wait on the caller's connection, but the same `timeout` still applies to the upstream request. The kit itself does not answer `408`; a transparent `run` response passes the upstream's own status through (`GET /api/v1/curl/jobs/{id}/result` does not: it answers 200 with `X-Curl-Status`), so an upstream `408` arrives as `408`.
- Cancelling a job answers `200`; the kit itself never answers `410` (a transparent `run` passes an upstream `410` through, like any upstream status). Read `GET /api/v1/curl/jobs/{id}` for `status: "cancelled"`, and stop waiting once a job is `failed` or `cancelled`. `GET /api/v1/curl/jobs/{id}/result` answers `404 JOB_RESULT_NOT_READY` when the job has no response body (still pending or running, or finished without an upstream response).
- `503 queue full` (also SSE capacity exhausted) — back off.

## Related namespaces

`browser` (JS/DOM), `exec` (shell), `cron` (timers), `files` (general IO), `sqlite` (parsed data).

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first.

### 1. Webhook receiver bridge — outbound system can only fire GETs

**Goal:** your CRM can fire URLs but not POST. Translate a click → real upstream POST with JSON body + bearer.

**Step 1 — compose the bridge URL — body and headers go right in the query string.** The GET bridge takes `url`, `method`, the timing/session/response flags (`response`, `mode`, `session_id`, `timeout`, `bearer_token`, …), **plus the request body + headers**: `data` (raw body), `json` (JSON body; sets `Content-Type: application/json`), `data_base64` (binary-safe; URL-safe base64 (standard base64 also decodes, but percent-encode each `+` as `%2B`, or the query turns it into a space and the kit answers 400), precedence over `data`/`json`), and repeatable `header=Name: Value`. **When `method` is omitted, supplying a body changes the default method from GET to POST. An explicit method is preserved.** So a real `POST … {json} + headers` becomes one GET-able link a CRM/webhook can fire:

```
# Full POST as ONE GET URL (json body + header; method auto-upgrades to POST):
https://${P}-${C}-curl-1.${N}.computers.hoody.com/api/v1/curl/request?url=<urlencoded-target>&json=%7B%22event%22%3A%22X%22%7D&header=Authorization:%20Bearer%20XYZ
# For payloads with &, quotes, newlines, or binary, prefer data_base64 (URL-safe base64) to dodge escaping:
https://${P}-${C}-curl-1.${N}.computers.hoody.com/api/v1/curl/request?url=<target>&data_base64=eyJldmVudCI6IlgifQ&header=Content-Type:%20application/json&bearer_token=<token>
```

Whoever sees such a link reads the token in it and can change it to send any other request from this computer: give it only to your own callers.

(`form` fields, sent URL-encoded, cookies, Basic auth, retries, ranges and the connection limits are POST-only, and the GET bridge drops them without an error — use the POST form below for those. Neither form sends multipart uploads.)

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
# Drive the upstream POST directly from the kit (server-to-server, no clickable URL):
curl -sf -X POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://my-api/events","method":"POST","data":"{\"event\":\"X\"}","headers":{"Content-Type":"application/json"},"bearer_token":"<token>"}'
```

**Step 2 — hide the `computerId` behind a proxy alias.** Now `https://webhook-bridge-<random>.{server_name}.computers.hoody.com/api/v1/curl/request?url={url}` becomes the public URL. Whoever has it can send any request from this computer: create it only on the person's explicit yes to this exposure and its scope, with a password group for `curl` set first (`PUT /api/v1/computers/{id}/proxy/permissions/groups/{groupName}/password` under a new group name, then `PUT /api/v1/computers/{id}/proxy/permissions/permissions/{groupName}`), and share it only after a call without the password was refused with 401 (the rule takes about 10 to 20 seconds to act). Keep it pinned: an open alias also serves job results, session cookies and saved files.

```bash
curl -sX POST "https://api.hoody.com/api/v1/proxy/aliases" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg cid "$C" --arg a "webhook-bridge-$(openssl rand -hex 8)" '{computer_id:$cid, alias:$a, program:"curl", target_path:"/api/v1/curl/request", allow_path_override:false}')"
```

### 2. Multi-step OAuth login — cookie jar reuse across hits

**Goal:** authenticate against an API that uses a CSRF token + session cookie, then issue an authorized call. Pick a unique `session_id` per flow — once deleted, the same id returns `404 Session not found: <id> (tombstoned)` until the tombstone is garbage-collected (~24 h), after which the id is reusable again.

**Step 1 — fetch CSRF.** The Set-Cookie / response cookies are stored in the kit's jar.

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
SID="oauth-$(date +%s)"
TOKEN=$(curl -sf -X POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg sid "$SID" '{url:"https://api.example.com/csrf", method:"GET", session_id:$sid, response:"json"}')" \
  | jq -r '.body | fromjson | .csrf_token')
echo "csrf=$TOKEN  session=$SID"
```

**Step 2 — submit login.** The session cookie returned by the upstream is auto-stored in the same jar. Encode the token: `data` is sent as written, so a token holding `+`, `&` or `=` would be altered. The `form` field encodes each value and sets the form content type.

```bash
curl -sX POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg sid "$SID" --arg t "$TOKEN" '{
    url:"https://api.example.com/login", method:"POST",
    form:{username:"alex", password:"secret", csrf:$t},
    session_id:$sid
  }')"
```

**Step 3 — authorized call.** Stored cookie is auto-attached.

```bash
curl -sX POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg sid "$SID" '{url:"https://api.example.com/me", method:"GET", session_id:$sid, response:"json"}')" \
  | jq -r .body
# Inspect the jar:
curl -sf "$KIT/api/v1/curl/sessions/$SID/cookies"
# Drop when done:
curl -sX DELETE "$KIT/api/v1/curl/sessions/$SID"
```

### 3. Fan-out — submit 3 async jobs, await all, collect results

**Goal:** fetch from 3 upstreams in parallel, combine the results.

**Step 1 — submit each, capture `job_id`s.**

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
JOBS=()
for URL in https://httpbin.org/delay/1 https://httpbin.org/delay/2 https://httpbin.org/get; do
  JID=$(curl -sf -X POST "$KIT/api/v1/curl/request" \
    -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$URL" '{url:$u, method:"GET", mode:"async"}')" \
    | jq -r .job_id)
  JOBS+=("$JID")
done
echo "${JOBS[@]}"
```

**Step 2 — poll until every job is terminal.** A job ends `completed`, `failed` or `cancelled`; stop on the last two, on a failed status request, and at a deadline. The deadline is checked between polls, so each status request is also capped (10 s here) to keep one stalled request from outliving it.

```bash
DEADLINE=$((SECONDS + 300))
while :; do
  pending=0
  for JID in "${JOBS[@]}"; do
    R=$(curl -sf --max-time 10 "$KIT/api/v1/curl/jobs/$JID") || { echo "status check failed: $JID" >&2; exit 1; }
    case "$(jq -r .status <<<"$R")" in
      completed) ;;
      failed|cancelled) echo "job $JID: $(jq -r '.status + " " + (.error // "")' <<<"$R")" >&2; exit 1 ;;
      *) pending=1 ;;
    esac
  done
  [ "$pending" = 0 ] && break
  [ "$SECONDS" -lt "$DEADLINE" ] || { echo "jobs still running after 300 s" >&2; exit 1; }
  sleep 1
done
```

**Step 3 — collect bodies.** `GET /api/v1/curl/jobs/{id}/result` returns just the upstream body, always with status 200; the upstream's status is in `X-Curl-Status`.

```bash
for JID in "${JOBS[@]}"; do
  curl -sf "$KIT/api/v1/curl/jobs/$JID/result" > "/tmp/$JID.json"
done
```

### 4. Cancel a runaway long-poll mid-flight

**Goal:** kill a hung async request, free the queue slot. Cancel only requests it: the worker notices the request and finalises the job later, and a job that already finished is left as it is. Poll until the job reaches a terminal state, with a deadline. When the cancel wins, `status` becomes `cancelled` and `error` is `Cancelled`; `completed` and `failed` are the other possible ends.

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
JID=$(curl -sf -X POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://httpbin.org/delay/30","method":"GET","mode":"async","timeout":60}' \
  | jq -r .job_id)
sleep 1
curl -sX DELETE "$KIT/api/v1/curl/jobs/$JID"
DEADLINE=$((SECONDS + 60))
while :; do
  J=$(curl -sf --max-time 10 "$KIT/api/v1/curl/jobs/$JID") || { echo "status check failed" >&2; exit 1; }
  case "$(jq -r .status <<<"$J")" in completed|failed|cancelled) break ;; esac
  [ "$SECONDS" -lt "$DEADLINE" ] || { echo "job not finished after 60 s" >&2; exit 1; }
  sleep 1
done
jq '{status, error}' <<<"$J"   # cancelled + "Cancelled" when the cancel won
```

### 5. Schedule + drift detection — fire every 15 min, audit history

**Goal:** ping a health endpoint every 15 min, fast-find failures. Warning: Scheduler uses **6-field** cron syntax (with seconds; an optional seventh `year` field is accepted) — `*/15 * * * *` (5-field) is rejected as `Invalid cron expression`.

**Step 1 — create.**

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
SID=$(curl -sf -X POST "$KIT/api/v1/curl/schedule" \
  -H 'Content-Type: application/json' \
  -d '{
    "cron":"0 */15 * * * *",
    "request":{"url":"https://prod.example.com/health","method":"GET","job_name":"prod-health"}
  }' | jq -er 'select(.message == "Schedule created") | .schedule_id')   # empty: it was there before, leave it alone
echo "schedule=$SID"
```

**Step 2 — audit failures.** A job is `failed` when the request could not be completed (DNS, connect, timeout) or when processing after the response failed, such as saving a download. An upstream HTTP error status alone does not fail the job: an upstream that answers `500` still yields a `completed` job, so also read the `response.status_code` of completed runs (from `GET /api/v1/curl/jobs/{id}`; the listing does not carry it).

```bash
curl -sf "$KIT/api/v1/curl/jobs?limit=200" \
  | jq -r '.items[] | select(.name=="prod-health") | "\(.id) \(.status)"' \
  | while read -r JID ST; do
      if [ "$ST" = failed ]; then echo "$JID failed"; continue; fi
      [ "$ST" = completed ] || continue
      CODE=$(curl -sf "$KIT/api/v1/curl/jobs/$JID" | jq -r '.response.status_code // empty')
      [ -n "$CODE" ] && [ "$CODE" -lt 400 ] || echo "$JID HTTP ${CODE:-?}"
    done
```

**Step 3 — pause during deploy** (set `enabled: false` and back, or `delete` to drop entirely):

```bash
[ -n "$SID" ] && curl -sX PATCH "$KIT/api/v1/curl/schedule/$SID/toggle" \
  -H 'Content-Type: application/json' -d '{"enabled":false}'
# Resume: same call with {"enabled":true}. Drop entirely (the schedule of step 1, gone for good):
# curl -sX DELETE "$KIT/api/v1/curl/schedule/$SID"
```

### 6. Background download → kit storage → fetch later

**Goal:** pull a 1 GB ISO without blocking the caller; access bytes from elsewhere later.

**Step 1 — submit async + save.**

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
JID=$(curl -sf -X POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d '{
    "url":"https://example.com/big.iso","method":"GET","mode":"async",
    "save":true,"save_path":"iso/ubuntu.iso","timeout":600
  }' | jq -r .job_id)
```

**Step 2 — wait + inspect storage.** Stop on `failed` or `cancelled` and at a deadline instead of waiting for `completed` forever; the deadline is checked between polls, and each status request is capped at 10 s. Read the status from the job list: the record of a finished job (`GET /api/v1/curl/jobs/{id}`) holds the whole body, too much to load for a large file. Up to three entries point at the SAME bytes: `by-job/`, plus the best-effort `by-date/` and `by-domain/` links (no `by-domain/` for an IP-literal host).

```bash
DEADLINE=$((SECONDS + 1800))
while :; do
  S=$(curl -sf --max-time 10 "$KIT/api/v1/curl/jobs" | jq -r --arg id "$JID" '.items[] | select(.id==$id) | .status') && [ -n "$S" ] || { echo "status check failed" >&2; exit 1; }
  case "$S" in completed) break ;; failed|cancelled) echo "job $S" >&2; exit 1 ;; esac
  [ "$SECONDS" -lt "$DEADLINE" ] || { echo "still downloading after 30 min" >&2; exit 1; }
  sleep 2
done
curl -sf "$KIT/api/v1/curl/storage?limit=10" | jq '.items[] | .path'
```

**Step 3 — fetch & delete.** A delete through ANY of the paths removes the shared file, so every entry stops serving it (the others return `404` afterwards); the remaining index links may be left behind, dangling.

```bash
curl -sf "$KIT/api/v1/curl/storage/by-job/$JID/iso/ubuntu.iso" > /tmp/ubuntu.iso &&
curl -sX DELETE "$KIT/api/v1/curl/storage/by-job/$JID/iso/ubuntu.iso"   # removes the stored copy, only after yours is written
```

### 7. Bearer-authenticated upstream — header auto-injection

**Goal:** call the GitHub API with a token without composing the Authorization header. Against `httpbin.org/bearer` it returns `{"authenticated":true,"token":"…"}`.

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
curl -sX POST "$KIT/api/v1/curl/request" \
  -H 'Content-Type: application/json' \
  -d '{
    "url":"https://api.github.com/user","method":"GET",
    "bearer_token":"ghp_xxxxxxxxxxxx","response":"json"
  }' | jq '{status_code, headers: .headers | {x_ratelimit_remaining: .["x-ratelimit-remaining"], x_ratelimit_reset: .["x-ratelimit-reset"]}, body}'
```

**HTTP Basic alternative** — swap the auth fields. Body `{ url, method, auth_user, auth_password, auth_method: 'basic' }`. Against `httpbin.org/basic-auth/alex/secret` it returns `{"authenticated":true,"user":"alex"}`.

### 8. REST→GET bridge for chat-channel embedding

**Goal:** drop a one-liner URL into Slack so a teammate can re-trigger a build by clicking. URL pattern + alias + IP gate.

**Step 1 — compose** (no kit call — URL pattern). The GET bridge carries the full request in the query string — `url`, `method`, body via `data`/`json`/`data_base64`, and repeatable `header=Name: Value` (when `method` is omitted, supplying a body changes the default method from GET to POST; an explicit method is preserved). So a build-trigger that needs a JSON body + auth header is still one clickable link.

```
# GET-bridge URL — a real POST (json body + bearer header) as a single clickable link:
https://${P}-${C}-curl-1.${N}.computers.hoody.com/api/v1/curl/request?url=<url-encoded-build-trigger>&json=%7B%22ref%22%3A%22main%22%7D&header=Authorization:%20Bearer%20XYZ
```

Do not put this link itself into the chat: whoever sees it reads the token in it and can change it to send any other request from this computer.

**Step 2 — wrap with an alias** so the public URL hides `computerId`. Do step 3 first, and create the alias only on the person's explicit yes to this exposure and its scope: until the gate stands, anyone who guesses the name (and any link preview of the chat) starts the build. The alias target must carry the whole request, body and auth included: the bridge reads the body and headers only from the query string, so an alias carrying just `url` and `method` sends an empty, unauthenticated POST. `target_path` refuses percent escapes (and spaces, double quotes, braces and `#`), so the step 1 query cannot be pasted as is: write the target URL unescaped (a pinned target URL can contain a simple query, but the bridge splits the query on `&` and reads `+` as a space, so an unescaped `&` starts another bridge parameter: `https://ci.example.com/build?a=1&b=2` reaches the kit as `url=https://ci.example.com/build?a=1`, with `b=2` as a separate bridge key; because `target_path` rejects percent escapes, use a query-free target or another approach when its query needs `&` or `+`), send the JSON body (here `{"ref":"main"}`) as URL-safe base64 in `data_base64` (`eyJyZWYiOiJtYWluIn0` below, the encoding of that body) with a `Content-Type:application/json` header, and pass the token as `bearer_token`. The token then lives in the alias configuration, so gate the alias (step 3). Keep `allow_path_override: false`: the alias then serves only this `target_path`, at its root and at `/api/v1/curl/request` (both with the target's query), and any other path is refused with `404 ALIAS_PATH_PINNED`. For a GET, a query key written in `target_path` wins over the visitor's value for that key, so a visitor's value for a key the target pins (`url`, `method`, `data_base64`, `bearer_token`, `header`) cannot replace the pinned one. The protection is per key, and several keys feed one request field: the body can come from `data_base64` (alias `body_base64`), `data` (alias `body`) or `json`, and `data_base64` beats `data`, which beats `json`; the bearer token is dropped when a `header=Authorization: ...` is present. Keys the target does not set (for example `timeout`, `save`, `json`, `data`, `body_base64`) still pass from the visitor. Pin every key that can change what you want fixed: pinning `data` or `json` alone does not fix the body (a visitor's `data_base64` wins), and pinning `bearer_token` alone does not fix authorization (a visitor's `header=Authorization: ...` wins), so pin the highest-precedence body key (`data_base64`) and a `header` key too, as the recipe below does. The pin does NOT constrain a POST: the alias forwards the visitor's HTTP method and body as on an open alias, and the kit's POST handler executes the JSON body it receives instead of the pinned query, so an admitted visitor can send a request of their own through the alias. Grant alias access (step 3) only to callers you would trust with arbitrary curl requests.

```bash
# Only after step 3 stands and a call from outside was refused; before that this opens the build to everybody:
# TARGET='/api/v1/curl/request?url=https://ci.example.com/build&method=POST&data_base64=eyJyZWYiOiJtYWluIn0&header=Content-Type:application/json&bearer_token=XYZ'
# curl -sX POST "https://api.hoody.com/api/v1/proxy/aliases" \
#   -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
#   -d "$(jq -nc --arg cid "$C" --arg p "$TARGET" \
#     '{computer_id:$cid, alias:"rebuild-main", program:"curl", target_path:$p, allow_path_override:false}')"
```

**Step 3 — gate it** so only your office IPs can fire it: the link carries the upstream token. An IP group alone admits and refuses nothing (a new group has no permissions, and a call no group cell decides goes to the default, which may be allow). Define the office ranges with `PUT /api/v1/computers/{id}/proxy/permissions/groups/{groupName}/ip` under a new group name (writing an existing group replaces it), grant that group `curl` with `PUT /api/v1/computers/{id}/proxy/permissions/permissions/{groupName}`, set the default to `deny` with `PATCH /api/v1/computers/{id}/proxy/permissions/default` (each write carries the required `If-Match: file:v<N>` header), and check that a call from outside the office is refused before you share the link (see the `api` namespace). The default applies computer-wide, so setting it to `deny` also blocks access to other programs when no group grants access. Before changing it, grant the programs you still use to appropriate groups, or run the bridge on a computer that serves nothing else. Review existing group permissions, including wildcard grants: another group may still grant access to curl outside the office. Office-group callers can reach the whole curl kit, not only this alias.

### 9. Recover a result from yesterday's scheduled job

**Goal:** a scheduled scrape ran 18 hours ago; you want the body now. Finished job records, response bodies included, are deleted once they are older than the retention period (7 days by default). Saved downloads are kept.

**Step 1 — find the right job** (the schedule was created with `request.job_name: 'prod-health'`). The listing is ordered by creation time, newest first, and runs do not necessarily complete in that order; a schedule firing every 15 minutes also leaves many runs with the same name. So read every page and select by completion time: here, the completed run with the latest `completed_at` at or before 18 hours ago. `completed_at` carries fractional seconds, which jq's `fromdate` rejects; strip them first.

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
CUTOFF=$(( $(date +%s) - 18 * 3600 )); : > /tmp/curl-runs.txt; page=1
while :; do
  body=$(curl -sf "$KIT/api/v1/curl/jobs?page=$page&limit=200") || exit 1
  # One "<completed epoch> <id>" line per completed prod-health run on this page.
  jq -r '.items[] | select(.status=="completed" and .name=="prod-health" and .completed_at != null)
      | "\(.completed_at | sub("\\.[0-9]+Z$"; "Z") | fromdate) \(.id)"' <<<"$body" >> /tmp/curl-runs.txt || exit 1
  [ $((page * 200)) -lt "$(jq -r .meta.total <<<"$body")" ] || break
  page=$((page + 1))
done
JID=$(awk -v c="$CUTOFF" '$1 <= c' /tmp/curl-runs.txt | sort -n | tail -1 | cut -d' ' -f2)
[ -n "$JID" ] || { echo "no completed prod-health run 18 h ago" >&2; exit 1; }
```

**Step 2 — fetch.** `GET /api/v1/curl/jobs/{id}/result` returns just the upstream body; `GET /api/v1/curl/jobs/{id}` returns the full record (timing, headers, and the request as run, with credentials shown as `[REDACTED]`).

```bash
curl -sf "$KIT/api/v1/curl/jobs/$JID/result"   # body only
curl -sf "$KIT/api/v1/curl/jobs/$JID" | jq '.' # full record
```

### 10. Storage triage — purge files older than N days

**Goal:** keep storage tidy by deleting old downloads. These examples purge date-indexed downloads older than the cutoff, read from the `by-date/` index because the date is in the path, and can leave downloads without a date link (the link is best-effort). Also review `by-job/` entries before deletion. Their `created_at` values come from filesystem creation time and fall back to the current listing time when unavailable, so those values alone cannot guarantee a complete age-based purge. The listing is newest first, so the old entries are on the last pages: collect every page before deleting anything, because each delete shifts the pages after it.

```bash
KIT="https://${P}-${C}-curl-1.${N}.computers.hoody.com"
CUTOFF=$(date -u -d '30 days ago' +%Y-%m-%d)
: > /tmp/curl-purge.txt; page=1
while :; do
  body=$(curl -sf "$KIT/api/v1/curl/storage?page=$page&limit=200") || exit 1
  jq -r --arg c "$CUTOFF" '.items[] | select(.path | startswith("by-date/")) | select((.path | split("/")[1]) < $c) | .path' \
    <<<"$body" >> /tmp/curl-purge.txt
  [ $((page * 200)) -lt "$(jq -r .meta.total <<<"$body")" ] || break
  page=$((page + 1))
done
cat /tmp/curl-purge.txt   # show it to the person; nothing brings a deleted file back
# Then, for each agreed one:  curl -sX DELETE "$KIT/api/v1/curl/storage/by-date/<day>/<job_id>"
# Deleting one mirror path removes the shared file; the other 2 paths stop serving it.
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
| `GET /api/v1/curl/jobs` | List all async jobs | `?page` `?limit` |
| `GET /api/v1/curl/sse` | Subscribe to job events over Server-Sent Events | `?job_id` `?since` `?incarnation` `H:Last-Event-ID` |

**Param notes:**

- `purge` — `true` deletes a finished job and its saved downloads instead of cancelling it (default false)
- `job_id` — Optional job ID filter
- `since` — Resume cursor: the last `seq` (or `replay_boundary.max_seq`) received; `0` for everything still kept. The lifecycle events after it are replayed first, then a `replay_boundary` frame _(on `GET /api/v1/curl/ws`)_
- `incarnation` — The `incarnation` of the last control frame received; a different one means the server restarted since _(on `GET /api/v1/curl/ws`)_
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
