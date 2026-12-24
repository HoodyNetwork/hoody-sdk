> _**CLI skill · `curl` namespace** · ~9,741 tokens · hoody-sdk v1.0.8_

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
- `hoody curl schedules *` 404s if disabled.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Convert any REST call into a single GET-able URL (HTTP only)

`GET /api/v1/curl/request?url=<TARGET>&method=<VERB>` on the curl kit URL. The kit executes the upstream request and by default returns a JSON envelope `{ success, job_id, status_code, headers, body, is_binary, timing, metadata }` for a buffered response (`response=transparent` returns the upstream response as is; `mode=async` returns a `202` job acceptance) (an eligible `text/event-stream` response is streamed instead, see section 2). Useful when the caller can only emit a GET (browser, webhook, sandboxed agent, RSS-ish puller, link in an email).

Note: the GET bridge accepts `url` + `method` + the 13 timing/follow/session/response/save flags (`response`, `mode`, `session_id`, `follow_redirects`, `timeout`, `user_agent`, `referer`, `bearer_token`, `save`, `save_path`, `insecure`, `compressed`, `job_name`) **AND a full request body + headers right in the query string**: `data` (raw body, curl `--data`), `json` (parsed JSON; sets `Content-Type: application/json`), `data_base64` (binary-safe; URL-safe base64 (standard base64 also decodes, but percent-encode each `+` as `%2B`, or the query turns it into a space and the kit answers 400), padding optional; takes precedence over `data`/`json`), the aliases `body` and `body_base64` (for `data` and `data_base64`; the canonical name wins when both are given), and repeatable `header=Name: Value`. **Supplying a body auto-upgrades the default method GET→POST** — so a body-bearing POST/PUT/PATCH (with headers) is expressible as a single GET URL. Every other request field is POST-only: a headers map, `form` (URL-encoded fields), `cookie`, `auth_user` / `auth_password` / `auth_method`, `connect_timeout`, `max_redirects`, `max_filesize`, `tcp_nodelay`, `keepalive`, `keepalive_time`, `range`, `speed_limit`, `speed_time`, `retry_count` and `retry_delay`. The GET bridge ignores any of them in the query string without an error, so the request is sent without it. Neither form sends a multipart upload or reads a file from disk (`--data-binary @file`). To send arbitrary binary bytes, use `data_base64` on the GET bridge; the POST JSON form rejects a `data_base64` field with 400 (it refuses any unknown field).

Live examples (verified — replace the kit URL with your computer's):

- Plain GET upstream: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https://httpbin.org/get`
- HEAD upstream: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https://httpbin.org/get&method=HEAD`

Combine with `hoody proxy aliases create --computer-id <computer_id> --program curl --alias api-bridge --target-path /api/v1/curl/request`, where `C` is the target computer's id, to give the bridge a brandable hostname like `https://api-bridge.{server_name}.computers.hoody.com/api/v1/curl/request?url={url}` and hide the `computerId`. Whoever knows or guesses that name can send any request from the computer: only on the person's explicit yes to this exposure and its scope, and with a password group for `curl` set first. Without `alias` the hostname is a generated 48-character hex name.

`hoody curl run` **executes** the request and prints the response (a text body as text, with a newline added and control characters escaped, so use `--out-file -` for the exact bytes; a JSON object as labelled fields on a terminal and pretty-printed JSON in a pipe; a JSON array one element per line; JSON `null` nothing; `-o json` prints any of them as one JSON document; with `--response json` that is the `{status_code, headers, body}` envelope); it does NOT just compose a URL string. The CLI has no command for the GET route: `curl run` sends the POST form. When the deployment enables the kit's response cache (it is off by default), an eligible request can be answered from the cache instead. To compose a URL without firing it, build it client-side or create a proxy alias with `program: 'curl'`: an alias created with `allow_path_override: true` forwards a request that carries its own path, such as `/api/v1/curl/request?...`, as sent, while `target_path` only sets what the bare root URL serves. On a pinned alias (`allow_path_override: false`) any path other than its root and target path is refused with `404 ALIAS_PATH_PINNED`.

For the imperative full-cURL surface (a headers map, `form` fields sent URL-encoded, cookies, auth, follow-redirects, `insecure`, etc.) use the POST form below — though note the kit refuses client-certificate files and an upstream proxy (an SSRF guard; the request schema does not list them), and accepts every other body, auth and connection field.

### 2. Sync request

`hoody curl run` with `mode:"sync"` (default), `response:"json"` (envelope) or `"transparent"` (raw). The envelope applies to buffered responses. While SSE support is on (the default), a body-bearing 2xx `text/event-stream` response is streamed through as SSE even with `response:"json"`; non-2xx responses, HEAD/204/205 responses and SSE whose content stays encoded remain buffered. `hoody curl run` reads a text answer to the end and does not show response headers, so an event stream arrives only when it ends. To receive the bytes as they come, add `--out-file -` (stdout) or `--out-file <path>`, or read the stream with a streaming HTTP client against the kit URL. The CLI itself gives up after 30 s, but the request goes on to its end: do not send a POST a second time, and send anything slower as an async job (section 3).

### 3. Async job

1. `hoody curl run` with `mode:"async"` → `job_id`.
2. Poll `hoody curl jobs get` or subscribe `hoody curl jobs stream` (SSE) filtered by `job_id` (`hoody --computer "$C" curl jobs stream --job-id "$JID"`, with `$JID` holding the job id; the CLI has no WebSocket form).
3. `hoody curl jobs result get`; `hoody curl jobs cancel` aborts. `hoody curl jobs get` reports `retry_attempts`: 1 for a job that ran once, plus one per retry after a transfer error.

### 4. Cookie-jar session

1. `hoody curl run` with `session_id:"<id>"` auto-creates jar.
2. Reuse same `session_id` on follow-ups.
3. `hoody curl sessions cookies list` / `hoody curl sessions delete`.

### 5. Save download

1. `hoody curl run` with `save:true`, `mode:"async"` and an optional relative `save_path` returns a `job_id`. Wait for the job to complete successfully before retrieving the file. It is stored at `downloads/by-job/{job_id}/<save_path>`; if `save_path` is omitted, the filename is the URL's last path segment or `download`.
2. Use `hoody curl storage list`/`hoody curl storage get`/`hoody curl storage delete` with a relative path such as `by-job/<job_id>/x.pdf`.

A synchronous save, the default mode, uses a storage-only UUID that is not returned in the response (a buffered JSON envelope has `job_id: null`); use `hoody curl storage list` to find the saved path.

### 6. Scheduled request

1. `hoody curl schedules create` with `{cron,request}` → `schedule_id`. Add `--no-enabled` to create it paused: it never fires until `hoody curl schedules update` is run with `--enabled`.
2. `hoody curl schedules list`/`hoody curl schedules get`/`hoody curl schedules update` (`--no-enabled` pauses, `--enabled` resumes)/`hoody curl schedules delete`.
3. Each admitted occurrence creates a job; inspect via `hoody curl jobs list`. An occurrence is skipped, with no job, while the previous run is still in flight or when the job queue rejects it. After a restart of the computer no schedule here runs until some request reaches this program, and missed runs are not made up; when runs must not be missed, use `cron`.

## Quirks & gotchas

- Default `response`: POST→`transparent`, GET→`json`.
- Default `mode:"sync"`; pass `"async"` for `job_id`.
- `save_path` rejected if empty, absolute, rooted, or has `..`.
- Saved files are at `downloads/by-job/{id}/...`, where `id` is the async job ID or, for a synchronous save, a storage-only UUID discoverable through `hoody curl storage list`; pass a relative path.
- **Save downloads with `--out-file`.** With `--out-file <path>`, `curl storage get`, `curl jobs result get` and `curl run` save the body byte for byte. For `curl run` the saved body is the kit's answer: the upstream body in the default `transparent` mode, the JSON envelope with `--response json`. Without it, `curl storage get` always streams the raw bytes to stdout, while `curl run` and `curl jobs result get` parse a JSON body and print it like any other output, and stream only a binary body. With `-o raw` and no `--out-file`, a terminal refuses streamed output when its first 4096 bytes contain a NUL byte; `--out-file -` bypasses that check, but a streamed body is still refused under `-o json` or `-o yaml`. For a streamed body, `-o json` prints `{ saved_to, bytes, content_type }` with `--out-file <path>` and is refused without a file path.
- **A saved download is stored under `by-job/{job_id}/<save_path>`, with best-effort index links** `by-date/<YYYY-MM-DD>/<job_id>` and `by-domain/<host>/<job_id>`. A URL whose host is an IP literal gets no `by-domain` link, and a symlink that cannot be created is skipped silently (failing to create an index directory fails the save), so expect one to three entries. `hoody curl storage list` returns one item per path; the bytes are the same file.
- `*.list` returns ALL when `limit` omitted; always pass `limit`. CLI list commands fetch successive pages, capped at 10,000 items.
- `hoody curl schedules *` 404s if disabled.
- `hoody curl schedules update` changes any of `cron`, `request` and `enabled`; omitted fields keep their current value, so pause or resume by sending `enabled: false` or `enabled: true` alone.
- `hoody curl schedules create` takes `enabled` (default `true`). A schedule created with `enabled: false` has no `next_run` and does not fire; its `cron` must still parse but need not have a future occurrence yet. Any field other than `cron`, `request` and `enabled` is refused with 400 `INVALID_PARAMETER`.
- `bearer_token` sends `Authorization: Bearer <token>`, but an `Authorization` entry in `headers` wins: the token is then not sent, so the request carries one `Authorization` header.
- `hoody curl jobs result get` always answers `200` with the target's body and headers, whatever the target answered; the target's status code is in the `X-Curl-Status` header (and in `response.status_code` from `hoody curl jobs get`). A stored `429` or `503` is therefore not retried as a kit failure.
- **`schedules.create.cron` is 6-field (with seconds; an optional seventh `year` field is also accepted), in UTC, NOT the standard 5-field crontab.** `*/15 * * * *` is rejected as `Invalid cron expression`; use `0 */15 * * * *` (at second 0 every 15 min). The standard @-nicknames (`@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`) ARE accepted (expanded internally to 6-field), but Go-style `@every 15m` is NOT — for anything else use explicit 6-field expressions. Different syntax from the `cron` namespace, which uses Vixie 5-field.
- `localhost`, `127.*`, `0.0.0.0` and `169.254.*` are refused with 400 `destination blocked`; for a program on this computer use its Hoody URL.
- `session_id` is caller-provided.
- Job events stream over a WebSocket at `/api/v1/curl/ws`; filter by `job_id`. SDK `client.curl.jobs.connect`.

## Common errors

- `504` — the upstream request timed out (libcurl timeout); raise `timeout`. An async job does not wait on the caller's connection, but the same `timeout` still applies to the upstream request. The kit itself does not answer `408`; a transparent `run` response passes the upstream's own status through (`hoody curl jobs result get` does not: it answers 200 with `X-Curl-Status`), so an upstream `408` arrives as `408`.
- Cancelling a job answers `200`; the kit itself never answers `410` (a transparent `run` passes an upstream `410` through, like any upstream status). Read `hoody curl jobs get` for `status: "cancelled"`, and stop waiting once a job is `failed` or `cancelled`. `hoody curl jobs result get` answers `404 JOB_RESULT_NOT_READY` when the job has no response body (still pending or running, or finished without an upstream response).
- `503 queue full` (also SSE capacity exhausted) — back off.

## Related namespaces

`browser` (JS/DOM), `exec` (shell), `cron` (timers), `files` (general IO), `sqlite` (parsed data).

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `hoody computers get` first.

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
# `hoody curl run` fires the request (it does not print a clickable URL). `--header NAME=VALUE`
# sets a request header and repeats once per header (the value may itself contain `=`);
# --json already sets Content-Type, and --bearer-token adds the Authorization header.
# --json takes any JSON value: inline, from a file (@path) or from standard input (@-).
printf '%s' '{"event":"X"}' > event.json
hoody --computer "$C" curl run \
  --url 'https://my-api/events' --method POST \
  --json @event.json \
  --header 'X-Request-Id=evt-1' \
  --bearer-token "$API_TOKEN"
```

**Step 2 — hide the `computerId` behind a proxy alias.** Now `https://webhook-bridge-<random>.{server_name}.computers.hoody.com/api/v1/curl/request?url={url}` becomes the public URL. Whoever has it can send any request from this computer: create it only on the person's explicit yes to this exposure and its scope, with a password group for `curl` set first (`hoody computers proxy groups password set` under a new group name, then `hoody computers proxy groups permissions set`), and share it only after a call without the password was refused with 401 (the rule takes about 10 to 20 seconds to act). Keep it pinned: an open alias also serves job results, session cookies and saved files.

```bash
hoody proxy aliases create --computer-id "$C" --alias "webhook-bridge-$(openssl rand -hex 8)" \
  --program curl --target-path /api/v1/curl/request --no-allow-path-override
```

### 2. Multi-step OAuth login — cookie jar reuse across hits

**Goal:** authenticate against an API that uses a CSRF token + session cookie, then issue an authorized call. Pick a unique `session_id` per flow — once deleted, the same id returns `404 Session not found: <id> (tombstoned)` until the tombstone is garbage-collected (~24 h), after which the id is reusable again.

**Step 1 — fetch CSRF.** The Set-Cookie / response cookies are stored in the kit's jar.

```bash
SID="oauth-$(date +%s)"
TOKEN=$(hoody --computer "$C" curl run \
  --url https://api.example.com/csrf --method GET --response json \
  --session-id "$SID" -o json | jq -r '.body | fromjson | .csrf_token')   # --response json is REQUIRED for a .body envelope
```

**Step 2 — submit login.** The session cookie returned by the upstream is auto-stored in the same jar. Encode the token: `data` is sent as written, so a token holding `+`, `&` or `=` would be altered. The `form` field encodes each value and sets the form content type.

```bash
# --form NAME=VALUE repeats once per field and sends the body's `form` map; --session-id keeps the cookie jar.
hoody --computer "$C" curl run \
  --url 'https://api.example.com/login' --method POST \
  --form username=alex --form password=secret --form csrf="$TOKEN" \
  --session-id "$SID"
```

**Step 3 — authorized call.** Stored cookie is auto-attached.

```bash
hoody --computer "$C" curl run --url https://api.example.com/me \
  --method GET --response json --session-id "$SID" -o json | jq -r .body
hoody --computer "$C" curl sessions cookies list "$SID"
hoody --computer "$C" curl sessions delete "$SID" -y
```

### 3. Fan-out — submit 3 async jobs, await all, collect results

**Goal:** fetch from 3 upstreams in parallel, combine the results.

**Step 1 — submit each, capture `job_id`s.**

```bash
JOBS=()
for URL in https://httpbin.org/delay/1 https://httpbin.org/delay/2 https://httpbin.org/get; do
  JID=$(hoody --computer "$C" curl run --url "$URL" --method GET --mode async -o json | jq -r .job_id)
  JOBS+=("$JID")
done
```

**Step 2 — poll until every job is terminal.** A job ends `completed`, `failed` or `cancelled`; stop on the last two, on a failed status request, and at a deadline. The deadline is checked between polls, so each status request is also capped (10 s here) to keep one stalled request from outliving it.

```bash
DEADLINE=$((SECONDS + 300))
while :; do
  pending=0
  for JID in "${JOBS[@]}"; do
    R=$(timeout 10 hoody --computer "$C" curl jobs get "$JID" -o json) || { echo "status check failed: $JID" >&2; exit 1; }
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

**Step 3 — collect bodies.** `hoody curl jobs result get` returns just the upstream body, always with status 200; the upstream's status is in `X-Curl-Status`.

```bash
# --out-file saves each body as received: JSON, text or binary.
for JID in "${JOBS[@]}"; do
  hoody --computer "$C" curl jobs result get "$JID" --out-file "/tmp/$JID.json"
done
```

### 4. Cancel a runaway long-poll mid-flight

**Goal:** kill a hung async request, free the queue slot. Cancel only requests it: the worker notices the request and finalises the job later, and a job that already finished is left as it is. Poll until the job reaches a terminal state, with a deadline. When the cancel wins, `status` becomes `cancelled` and `error` is `Cancelled`; `completed` and `failed` are the other possible ends.

```bash
JID=$(hoody --computer "$C" curl run --url https://httpbin.org/delay/30 \
  --method GET --mode async --timeout 60 -o json | jq -r .job_id)
sleep 1
hoody --computer "$C" curl jobs cancel "$JID"
DEADLINE=$((SECONDS + 60))
while :; do
  J=$(timeout 10 hoody --computer "$C" curl jobs get "$JID" -o json) || { echo "status check failed" >&2; exit 1; }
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
SID=$(hoody --computer "$C" curl schedules create \
  --cron '0 */15 * * * *' \
  --request-url 'https://prod.example.com/health' \
  --request-method GET \
  --request-job-name prod-health \
  -o json | jq -er 'select(.message == "Schedule created") | .schedule_id')   # empty: it was there before, leave it alone
```

**Step 2 — audit failures.** A job is `failed` when the request could not be completed (DNS, connect, timeout) or when processing after the response failed, such as saving a download. An upstream HTTP error status alone does not fail the job: an upstream that answers `500` still yields a `completed` job, so also read the `response.status_code` of completed runs (from `hoody curl jobs get`; the listing does not carry it).

```bash
hoody --computer "$C" curl jobs list --limit 200 -o json \
  | jq -r '.items[] | select(.name=="prod-health") | "\(.id) \(.status)"' \
  | while read -r JID ST; do
      if [ "$ST" = failed ]; then echo "$JID failed"; continue; fi
      [ "$ST" = completed ] || continue
      CODE=$(hoody --computer "$C" curl jobs get "$JID" -o json | jq -r '.response.status_code // empty')
      [ -n "$CODE" ] && [ "$CODE" -lt 400 ] || echo "$JID HTTP ${CODE:-?}"
    done
```

**Step 3 — pause during deploy** (set `enabled: false` and back, or `delete` to drop entirely):

```bash
[ -n "$SID" ] && hoody --computer "$C" curl schedules update "$SID" --no-enabled
# Resume: update "$SID" --enabled. Drop entirely (the schedule of step 1, gone for good):
# hoody --computer "$C" curl schedules delete "$SID" -y
```

### 6. Background download → kit storage → fetch later

**Goal:** pull a 1 GB ISO without blocking the caller; access bytes from elsewhere later.

**Step 1 — submit async + save.**

```bash
JID=$(hoody --computer "$C" curl run --url https://example.com/big.iso \
  --method GET --mode async --save --save-path iso/ubuntu.iso --timeout 600 \
  -o json | jq -r .job_id)
```

**Step 2 — wait + inspect storage.** Stop on `failed` or `cancelled` and at a deadline instead of waiting for `completed` forever; the deadline is checked between polls, and each status request is capped at 10 s. Read the status from the job list: the record of a finished job (`hoody curl jobs get`) holds the whole body, too much to load for a large file. Up to three entries point at the SAME bytes: `by-job/`, plus the best-effort `by-date/` and `by-domain/` links (no `by-domain/` for an IP-literal host).

```bash
DEADLINE=$((SECONDS + 1800))
while :; do
  S=$(timeout 10 hoody --computer "$C" curl jobs list -o json | jq -r --arg id "$JID" '.items[] | select(.id==$id) | .status') && [ -n "$S" ] || { echo "status check failed" >&2; exit 1; }
  case "$S" in completed) break ;; failed|cancelled) echo "job $S" >&2; exit 1 ;; esac
  [ "$SECONDS" -lt "$DEADLINE" ] || { echo "still downloading after 30 min" >&2; exit 1; }
  sleep 2
done
hoody --computer "$C" curl storage list --limit 10
```

**Step 3 — fetch & delete.** A delete through ANY of the paths removes the shared file, so every entry stops serving it (the others return `404` afterwards); the remaining index links may be left behind, dangling.

```bash
hoody --computer "$C" curl storage get "by-job/$JID/iso/ubuntu.iso" --out-file /tmp/ubuntu.iso &&
hoody --computer "$C" curl storage delete "by-job/$JID/iso/ubuntu.iso" -y   # removes the stored copy, only after yours is written
```

### 7. Bearer-authenticated upstream — header auto-injection

**Goal:** call the GitHub API with a token without composing the Authorization header. Against `httpbin.org/bearer` it returns `{"authenticated":true,"token":"…"}`.

```bash
hoody --computer "$C" curl run --url https://api.github.com/user --method GET \
  --bearer-token ghp_xxxxxxxxxxxx --response json -o json \
  | jq '{status_code, headers, body}'
```

**HTTP Basic alternative** — swap the auth fields. Replace `--bearer-token` with `--auth-user alex --auth-password secret --auth-method basic`. Against `httpbin.org/basic-auth/alex/secret` it returns `{"authenticated":true,"user":"alex"}`.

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
# hoody proxy aliases create --computer-id "$C" --alias rebuild-main --no-allow-path-override \
#   --program curl --target-path '/api/v1/curl/request?url=https://ci.example.com/build&method=POST&data_base64=eyJyZWYiOiJtYWluIn0&header=Content-Type:application/json&bearer_token=XYZ'
```

**Step 3 — gate it** so only your office IPs can fire it: the link carries the upstream token. An IP group alone admits and refuses nothing (a new group has no permissions, and a call no group cell decides goes to the default, which may be allow). Define the office ranges with `hoody computers proxy groups ip set` under a new group name (writing an existing group replaces it), grant that group `curl` with `hoody computers proxy groups permissions set` (`<group-name> curl --access true --if-match file:v<N>`), set the default to `deny` with `hoody computers proxy default set` (`--default deny --if-match file:v<N>`, reading the current version again after each write), and check that a call from outside the office is refused before you share the link (see the `api` namespace). The default applies computer-wide, so setting it to `deny` also blocks access to other programs when no group grants access. Before changing it, grant the programs you still use to appropriate groups, or run the bridge on a computer that serves nothing else. Review existing group permissions, including wildcard grants: another group may still grant access to curl outside the office. Office-group callers can reach the whole curl kit, not only this alias.

### 9. Recover a result from yesterday's scheduled job

**Goal:** a scheduled scrape ran 18 hours ago; you want the body now. Finished job records, response bodies included, are deleted once they are older than the retention period (7 days by default). Saved downloads are kept.

**Step 1 — find the right job** (the schedule was created with `request.job_name: 'prod-health'`). The listing is ordered by creation time, newest first, and runs do not necessarily complete in that order; a schedule firing every 15 minutes also leaves many runs with the same name. So read every page and select by completion time: here, the completed run with the latest `completed_at` at or before 18 hours ago. `completed_at` carries fractional seconds, which jq's `fromdate` rejects; strip them first.

```bash
CUTOFF=$(( $(date +%s) - 18 * 3600 ))
body=$(hoody --computer "$C" curl jobs list -o json) || exit 1   # every page
[ "$(jq '.items | length' <<<"$body")" -eq "$(jq .meta.total <<<"$body")" ] || { echo "listing incomplete" >&2; exit 1; }
# One "<completed epoch> <id>" line per completed prod-health run.
jq -r '.items[] | select(.status=="completed" and .name=="prod-health" and .completed_at != null)
    | "\(.completed_at | sub("\\.[0-9]+Z$"; "Z") | fromdate) \(.id)"' <<<"$body" > /tmp/curl-runs.txt || exit 1
JID=$(awk -v c="$CUTOFF" '$1 <= c' /tmp/curl-runs.txt | sort -n | tail -1 | cut -d' ' -f2)
[ -n "$JID" ] || { echo "no completed prod-health run 18 h ago" >&2; exit 1; }
```

**Step 2 — fetch.** `hoody curl jobs result get` returns just the upstream body; `hoody curl jobs get` returns the full record (timing, headers, and the request as run, with credentials shown as `[REDACTED]`).

```bash
hoody --computer "$C" curl jobs result get "$JID"
hoody --computer "$C" curl jobs get "$JID"
```

### 10. Storage triage — purge files older than N days

**Goal:** keep storage tidy by deleting old downloads. These examples purge date-indexed downloads older than the cutoff, read from the `by-date/` index because the date is in the path, and can leave downloads without a date link (the link is best-effort). Also review `by-job/` entries before deletion. Their `created_at` values come from filesystem creation time and fall back to the current listing time when unavailable, so those values alone cannot guarantee a complete age-based purge. The listing is newest first, so the old entries are on the last pages: collect every page before deleting anything, because each delete shifts the pages after it.

```bash
CUTOFF=$(date -u -d '30 days ago' +%Y-%m-%d)
body=$(hoody --computer "$C" curl storage list -o json) || exit 1   # every page
[ "$(jq '.items | length' <<<"$body")" -eq "$(jq .meta.total <<<"$body")" ] || { echo "listing incomplete" >&2; exit 1; }
jq -r --arg c "$CUTOFF" '.items[] | select(.path | startswith("by-date/")) | select((.path | split("/")[1]) < $c) | .path' \
  <<<"$body" > /tmp/curl-purge.txt || exit 1
cat /tmp/curl-purge.txt   # show it to the person; nothing brings a deleted file back
# Then, for each agreed one:  hoody --computer "$C" curl storage delete "by-date/<day>/<job_id>" -y
```

## Reference

### `hoody curl` (21) — cURL jobs and schedules

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody curl health` | read | Service health check | `curl.kit.getHealth` | `hoody curl health` |
| `hoody curl jobs cancel` | destructive | Cancel a pending or running job; the record stays | `curl.jobs.cancel` | `hoody curl jobs cancel 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs delete` | destructive | Permanently delete a finished job's record and its saved downloads (a running job must be cancelled first) | `curl.jobs.delete` | `hoody curl jobs delete 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs get` | read | Get detailed job information | `curl.jobs.get` | `hoody curl jobs get 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs list` | read | List all async jobs | `curl.jobs.list` | `hoody curl jobs list --page 1 --limit 50` |
| `hoody curl jobs result get` | read | Get job response body | `curl.jobs.getResult` | `hoody curl jobs result get 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs stream` | read | Stream job lifecycle events live | `curl.jobs.stream` | `hoody curl jobs stream --job-id 550e8400-e29b-41d4-a716-446655440000 --since 0` |
| `hoody curl metrics` | read | Prometheus metrics | `curl.kit.getMetrics` | `hoody curl metrics` |
| `hoody curl run` | action | Execute HTTP request with full cURL capabilities | `curl.run` | `hoody curl run --compressed --connect-timeout 10 --url https://example.com` |
| `hoody curl schedules create` | write | Create a recurring scheduled job | `curl.schedules.create` | `hoody curl schedules create --cron '0 0 * * * *' --enabled --request-compressed --request-url https://example.com` |
| `hoody curl schedules delete` | destructive | Delete a schedule | `curl.schedules.delete` | `hoody curl schedules delete 770e8400-e29b-41d4-a716-446655440000 -y` |
| `hoody curl schedules get` | read | Get schedule details | `curl.schedules.get` | `hoody curl schedules get 770e8400-e29b-41d4-a716-446655440000` |
| `hoody curl schedules list` | read | List all scheduled jobs | `curl.schedules.list` | `hoody curl schedules list --page 1 --limit 50` |
| `hoody curl schedules update` | write | Change a schedule's cron expression, enabled state or request. Omitted fields keep their stored value; passing any request flag, such as --request-url, replaces the whole stored request | `curl.schedules.update` | `hoody curl schedules update 770e8400-e29b-41d4-a716-446655440000 --cron '0 */5 * * * *' --enabled` |
| `hoody curl sessions cookies list` | read | Get session cookies only | `curl.sessions.listCookies` | `hoody curl sessions cookies list user-session-123` |
| `hoody curl sessions delete` | destructive | Delete a session | `curl.sessions.delete` | `hoody curl sessions delete user-session-123 -y` |
| `hoody curl sessions get` | read | Get session details | `curl.sessions.get` | `hoody curl sessions get user-session-123` |
| `hoody curl sessions list` | read | List all cookie sessions | `curl.sessions.list` | `hoody curl sessions list --page 1 --limit 50` |
| `hoody curl storage delete` | destructive | Delete a saved file | `curl.storage.delete` | `hoody curl storage delete by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf -y` |
| `hoody curl storage get` | read | Download a saved file | `curl.storage.get` | `hoody curl storage get by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf` |
| `hoody curl storage list` | read | List all saved downloads | `curl.storage.list` | `hoody curl storage list --page 1 --limit 50` |

