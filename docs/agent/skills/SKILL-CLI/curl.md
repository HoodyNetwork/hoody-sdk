> _**CLI skill · `curl` namespace** · ~4,391 tokens · hoody-sdk v1.0.13_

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

- `hoody curl schedules *` answers 404 where scheduling is switched off.
- `hoody -c <computerId> curl …` acts on another computer than the session's own.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. One request

```bash
hoody curl run --url https://api.example.com/items                                  # the body, as it came
hoody curl run --url https://api.example.com/items --method POST --json '{"name":"x"}' \
  --header 'X-Request-Id=evt-1' --bearer-token "$API_TOKEN" --response json -o json | jq '{status_code, body}'
```
`--header NAME=VALUE` and `--form NAME=VALUE` repeat, one per header or field; `--form` encodes the values. `--json` takes `@file` too. Basic login: `--auth-user "$U" --auth-password "$PW" --auth-method basic`.

- **Without `response` `json` you get only the target's body, not its status.** With it: `{ success, job_id, status_code, headers, body, is_binary, timing, metadata }`, where `body` is text, or base64 when `is_binary` is true.
- **The CLI gives up after 30 s, or 5 s after the request's own `--timeout <seconds>` when that is later, but the request can go on to its end:** do not send a POST a second time. Send anything slow with `--timeout` or as a job (workflow 3).

### 2. Log in, then go on with the same login

The session id is a name you choose. The first call makes its cookie jar, and every call with the same id uses it.

```bash
SID="app-$(openssl rand -hex 4)"
hoody curl run --url https://app.example.com/login --method POST --form user="$APP_USER" --form pass="$APP_PASS" \
  --session-id "$SID" --response json -o json | jq .status_code
hoody curl run --url https://app.example.com/orders --session-id "$SID" --response json -o json | jq -r '.status_code, .body'
hoody curl sessions delete "$SID" -y      # when done: the jar holds the live login (`hoody curl sessions cookies list "$SID"` shows it)
```

The login page again instead of the data means that the login failed. If the form has a hidden field (CSRF token), fetch the page first with the same session id, take the value out of `body` and send it as one more form field. A deleted id answers `404 … (tombstoned)` for about 24 hours: take a new one.

### 3. A long request or download in the background

```bash
S=; JID=$(hoody curl run --url https://example.com/big.iso --mode async --save --save-path big.iso --timeout 7200 -o json | jq -er .job_id) &&
while S=$(hoody curl jobs list -o json | jq -r --arg id "$JID" '.items[] | select(.id == $id) | .status'); do
  case "$S" in completed) break ;; failed|cancelled|'') echo "job: ${S:-unknown}" >&2; break ;; esac; sleep 5
done
[ "$S" = completed ] && CODE=$(hoody curl jobs list -o json | jq -r --arg id "$JID" '.items[] | select(.id == $id) | .status_code // empty') &&
{ [ -n "$CODE" ] || CODE=$(hoody curl jobs get "$JID" -o json | jq -r '.response.status_code // empty'); } &&      # only where the list has no status_code: this reads the whole file
{ [ "$CODE" = 200 ] || { echo "the target answered HTTP ${CODE:-status unknown, the saved file can still be whole}" >&2; false; }; } &&      # completed can also be a saved error page
hoody curl storage get "by-job/$JID/big.iso" --out-file ./big.iso      # the stored copy stays until you delete its job or run: hoody curl storage delete "by-job/$JID/big.iso" -y
```
Without `--save`, `hoody curl jobs result get "$JID" --out-file ./result` gives the body. `hoody curl jobs cancel "$JID"` stops a job; `hoody curl jobs stream --job-id "$JID" --since 0` follows it, but does not end with the job: to wait, use the loop above.

A POST goes the same way, with the method and JSON body of workflow 1. Retries after a transfer error, only for a request that may arrive twice: `--retry-count` (at most 5) and `--retry-delay` (seconds, at most 60; the nth retry waits n times that, all waits together at most 300 s). A job that ends `completed` can still hold an HTTP error of the target: its status is `status_code` in `hoody curl jobs list` or, where that is missing, `response.status_code` in `hoody curl jobs get`. Finished jobs are kept 7 days, saved files until you delete them or their job.

### 4. A request on a schedule

**Six fields, seconds first, in UTC:** second, minute, hour, day, month, weekday. The five-field form is refused. A fixed UTC hour moves by one hour for the person when their clocks change: for the same local hour all year use `cron`, Example 1, with the computer's own `curl` as the command. It runs without you, also after a restart; runs missed while the computer was off are not made up, and a copy of the computer runs them too.

```bash
SID=$(hoody curl schedules create --cron '0 0 7 * * *' --request-url https://example.com/ping --request-job-name morning-ping -o json \
  | jq -er 'select(.message == "Schedule created") | .schedule_id') &&      # every day at 07:00 UTC; ends here when the same one was there before: leave that alone
hoody curl schedules get "$SID" &&               # next_run
hoody curl jobs list -o json | jq -c --arg s "$SID" '.items[] | select(.schedule_id == $s) | {id, status, created_at}'      # what ran
# pause (--enabled goes on): hoody curl schedules update "$SID" --no-enabled
# for good: hoody curl schedules delete "$SID" -y
```
The request's flags are those of `curl run` with `--request-` in front (`--request-method`, `--request-json`, `--request-bearer-token`), and `--request-headers NAME=VALUE`.

The same schedule created twice stays one: the second answer says `Schedule already exists` with the id of the first, so do not pause or delete that one if you did not make it. A run is left out while the one before it is still going.

### 5. Any request as one URL that can be opened

`GET /api/v1/curl/request?url=<target, URL-encoded>&method=<verb>` on the kit URL runs the request and answers the JSON envelope. Body and headers go into the query, each value URL-encoded (a bare `&`, `+` or `#` changes it): `json=`, `data=` or `data_base64=` (URL-safe base64, wins over both), and `header=Name: Value`, repeatable. A body without a `method` makes it a POST: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https%3A%2F%2Fapi.example.com%2Fevents&json=%7B%22event%22%3A%22X%22%7D&header=X-Request-Id:%20evt-1`

- **Whoever has such a URL can change it and send any request from this computer, and can read the tokens in it.** Use it for your own callers only, never in a chat or an email. Every opening runs the request again, a link preview too.
- To give it to an outside service: only on the person's explicit yes to this exposure, and only after a password group for `curl` is set and a call without the password was refused (`SKILL-CLI.md § Proxy URLs`, "How to gate"). Example 1 pins one request behind an alias.
- These work in the URL: `url`, `method`, `response`, `mode`, `session_id`, `follow_redirects`, `timeout`, `user_agent`, `referer`, `bearer_token`, `save`, `save_path`, `insecure`, `compressed`, `job_name`, `data` (= `body`), `json`, `data_base64` (= `body_base64`), `header`. **Any other field (`form`, `cookie`, `auth_user`, `retry_count`, `range`, …) is dropped without an error:** use workflow 1 for those.
- `hoody curl run` does not print such a URL, it runs the request.

## Quirks & gotchas

- **Defaults:** `mode` is `sync`. `response` is `transparent` (the target's own answer) for `curl run`, `json` for the GET URL. Redirects are followed in the GET URL unless `follow_redirects=false`.
- **Cron:** a seventh field (year) and `@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly` work; `@every 15m` does not. Every 15 minutes is `0 */15 * * * *`. The `cron` namespace uses the usual five fields instead.
- **Schedules:** an update changes `cron`, `request` or `enabled`; what you do not send keeps its value, but `request` is replaced as a whole, so send all of its fields. One created paused has no `next_run` and does not run until enabled. Any other field is `400 INVALID_PARAMETER`.
- **The computer itself is blocked as a target:** `localhost`, loopback and link-local addresses answer `400 destination blocked`. For a program on this computer use its Hoody URL.
- **Not possible:** client certificates, an own CA file, an outbound proxy (use `egress`), multipart uploads, a body from a file on the computer.
- An `Authorization` entry among the headers wins over the bearer token, which is then not sent.
- **`hoody curl jobs result get` answers 200 for every stored answer**, whatever the target said: its status is in the header `X-Curl-Status`.
- **Saved files** lie at `by-job/<job id>/<save_path>` (without a save path: the last part of the URL, or `download`). Links under `by-date/<day>/<job id>` and, for a host name, `by-domain/<host>/<job id>` show the same file, so a list can name it three times, and deleting one deletes the file. For a body over 64 KiB the job's result goes with it: `hoody curl jobs result get` then answers 404 `FILE_NOT_FOUND`. A request that saves without `async` returns no job id: find the file with `hoody curl storage list`. The save path is relative, without `..`.
- **Old downloads:** list all pages first, by date (`by-date/<day>/…`), show the person the list, then delete the agreed ones; nothing brings them back. A few files have no date link.
- **Lists return everything when `limit` is left out.** The CLI stops at 10,000. `hoody curl jobs list` is newest first; read the status there, because `hoody curl jobs get` of a finished job carries the whole body.
- **Cancelling only asks for it:** the job becomes `cancelled` a little later, and one that finished first stays as it is.
- **An event stream (`text/event-stream`) comes through as a stream, also with `response` `json`.** `hoody curl run` shows it only at its end; `--out-file -` writes the bytes as they come.
- **`--out-file <path>` saves a body byte for byte** (`-` = to the pipe). Without it `curl run` and `curl jobs result get` print text and JSON prettily; `curl storage get` writes raw bytes. `-o json` is refused for raw bytes without a file.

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
# hoody proxy aliases create --computer-id "$C" --alias "build-$(openssl rand -hex 8)" --no-allow-path-override \
#   --program curl --target-path '/api/v1/curl/request?url=https://ci.example.com/build&method=POST&data_base64=eyJyZWYiOiJtYWluIn0&header=Content-Type:application/json&bearer_token=XYZ'
```

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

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
| `hoody curl schedules delete` | destructive | Delete a schedule | `curl.schedules.delete` | `hoody curl schedules delete 770e8400-e29b-41d4-a716-446655440000` |
| `hoody curl schedules get` | read | Get schedule details | `curl.schedules.get` | `hoody curl schedules get 770e8400-e29b-41d4-a716-446655440000` |
| `hoody curl schedules list` | read | List all scheduled jobs | `curl.schedules.list` | `hoody curl schedules list --page 1 --limit 50` |
| `hoody curl schedules update` | write | Change a schedule's cron expression, enabled state or request. Omitted fields keep their stored value; passing any request flag, such as --request-url, replaces the whole stored request | `curl.schedules.update` | `hoody curl schedules update 770e8400-e29b-41d4-a716-446655440000 --cron '0 */5 * * * *'` |
| `hoody curl sessions cookies list` | read | Get session cookies only | `curl.sessions.listCookies` | `hoody curl sessions cookies list user-session-123` |
| `hoody curl sessions delete` | destructive | Delete a session | `curl.sessions.delete` | `hoody curl sessions delete user-session-123` |
| `hoody curl sessions get` | read | Get session details | `curl.sessions.get` | `hoody curl sessions get user-session-123` |
| `hoody curl sessions list` | read | List all cookie sessions | `curl.sessions.list` | `hoody curl sessions list --page 1 --limit 50` |
| `hoody curl storage delete` | destructive | Delete a saved file | `curl.storage.delete` | `hoody curl storage delete by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf` |
| `hoody curl storage get` | read | Download a saved file | `curl.storage.get` | `hoody curl storage get by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf --out-file <out-file>` |
| `hoody curl storage list` | read | List all saved downloads | `curl.storage.list` | `hoody curl storage list --page 1 --limit 50` |

