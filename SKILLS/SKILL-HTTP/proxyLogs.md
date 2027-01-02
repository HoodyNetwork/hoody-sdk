> _**HTTP skill · `proxyLogs` namespace** · ~6,640 tokens · hoody-sdk v1.0.13_

# `proxyLogs` — Per-computer request/response/event log query, stats, and SSE tail

## Purpose

Read-only access to the computer reverse-proxy log store: query, stats, SSE tail.

## When to use

- Debug 4xx/5xx on a kit subdomain.
- Live-tail during deploys.
- Status-code mix; filter by `kind`/`level`/`method`/`serviceName`.

## When NOT to use

App stdout/stderr → `exec`/`daemon`, file events → `watch`, user SQLite → `sqlite`, shell → `terminal`; clearing logs not exposed.

## Prerequisites

- Project + computer (it need not be running); logging automatic.
- Access: with no proxy policy, or under a default-allow policy, the kit URL alone reads the logs unless a rule refuses them. A computer that has been deleted keeps its retained logs, but those are served only under a computer or project policy that allows them: with no policy the kit URL answers 403. A group grant for logs must be an explicit `"logs": true`; `"*"` does not grant logs. To restrict access, ask the person first, then add a password group with access to `logs` (`computers.proxy` in `api`; take a group name that is not in use): without its password everybody then gets 401, your own reads too, and the computer's other addresses stay as they are. Never replace the whole permissions document for this: every rule you leave out is lost, and an omitted `default` is stored as `deny`, which closes all of the computer's addresses.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. List recent

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
curl -sSf "$KIT/_logs?last=50&source=edge&kind=request" | jq -r '.entries[] | "\(.tsIso) \(.status // "-") \(.method) \(.url)"'
```

The newest 50 requests of this computer, the oldest of them first. Keep `source=edge&kind=request` whenever you list or count visits, in the statistics too: without them one visit is several entries. Older ones: `limit` with `offset`. Who opened the person's own website on port 3000: add `&path=-http-3000.` and print `.clientIp` too. Visitors who came through an alias, a hoody.link name or an own domain are not in it: read once more for each, with `&path=<host name>`, and for each earlier port that the site had in that time (only for the hours when it had it: another site may have used that port before or after). A certain day: `sinceMs` and `untilMs`, in Unix milliseconds.

### 2. Failed requests, with what the server answered

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
curl -sSf "$KIT/_logs?minStatus=500&maxStatus=599&last=20&includeResponseBody=true" \
  | jq '.entries[] | {time: .tsIso, method, url, status, answer: (.responseBody // .data)}'
```

Only the person's own website on port 3000: add `path=-http-3000.`. Only one kit: `serviceName=<name>`. What was sent: `includeRequestBody=true`.

- An answer the proxy gave itself stands in `data`. The filters apply before paging. 5xx entries also carry the level `error`, 4xx entries `warn`.
- Known secrets are blanked by field name and pattern; any other one, such as a password typed into a free text field, is stored as sent. So look before you pass a body on.
- **How far back:** `retention` in the answer (normally 7 days, at most 50,000 entries or 100 MB; the oldest go first). For a time before `retained.oldestTsMs`, ask for that time all the same (a few entries arrive out of order); if nothing comes, say that the log no longer has it, not that nobody came.

### 3. Live-tail with resume

- `GET /_logs/stream` — SSE; live frames carry an `id:` line holding an opaque increasing integer cursor (a fresh connection first gets a data-only array of recent matching entries with no `id:` line, only when there are some; otherwise its first frame is a live one).
- Reconnect with `Last-Event-ID`; the server replays the buffered frames after it. `event: gap` (no `id:`) means it no longer reaches back that far: backfill the missing entries from `GET /_logs`.
- `event: reset` → drop cursor, reconnect. `event: scope-destroyed` → close.

### 4. Stats snapshot

- `GET /_logs/stats` — with no filter: `total` plus `byLevel`, `byProject`, `byComputer`, `byService` and `timeRange`. With a read filter (`serviceName`, `level`, `status`/`minStatus`/`maxStatus`, `path`, `sinceMs`/`untilMs`, …) it counts the matching rows (with `incomplete: true` the counts cover the newest entries only) and adds `byStatusClass` (`1xx` through `5xx`, `none`). To get a `buckets[]` time series of `byLevel` and `byStatusClass`, pass `sinceMs` and `bucketMs` (at least 60000); `untilMs` defaults to now, and the window may contain at most 240 buckets. It refuses `afterId`, `beforeId`, `last`, `offset` and `limit`.

## Quirks & gotchas

- Kit slug `logs`; only `/`, `/_logs`, `/_logs/stream`, `/_logs/stats` reachable.
- `projectId`/`computerId` on `GET /_logs` are ignored: the URL decides.
- On the stream the kit URL also determines the scope. A `projectId` or `computerId` you send is ignored.
- `traceId` is per log source: an entry of Hoody's proxy carries the proxy's hex request ID, and the `request`/`response` pair of a kit shares a UUID of its own. Entries from the proxy and from a kit, or from different kits, never share one.
- `level` takes one or more of `debug`, `info`, `warn`, `error` as ONE comma-separated value on the kit URL (`level=warn,error`). A repeated `level` key, an empty item in a list (`warn,`) or an unknown level is refused with 400 `INVALID_QUERY_PARAMETER`; a bare `level=` is treated as no `level` filter.
- `serviceName` and `traceId` are applied by `GET /_logs` on the kit URL before `last`, `limit` and `offset`, so a page holds only matching entries and `total` counts only those (so do the other filters listed in the intro to Examples). `serviceName` also filters `GET /_logs/stream`. Public Bot calls are logged under `serviceName=bots`; a request to a port of your own (`http-3000`) has no `serviceName`: find it with `path` and the text `-http-3000.`
- Every `GET /_logs` read returns `{entries,total,limit,offset}`. `last=N` returns the newest N entries (N is at most 1000; a smaller `limit` caps it further only on a read with no `afterId`, time filter or body option, otherwise `last` alone sets the count), oldest first, in one response (`total` is the number returned, `offset` does not apply, and `last` wins over `afterId`); it returns fewer only when fewer matching entries are retained, or when a text search ended early (`incomplete: true`). Every entry carries its row `id`, so pass the greatest one as `afterId` to follow on. `afterId` always reads the full retained history: oldest first, `total` counts every entry after the cursor and `offset` pages through them.
- A search by `path` or `botUrl` can end early: `incomplete: true` means that a short or empty page is not the end, and `total` is then only the most there can be. Send its `continueId` as `beforeId` (as `afterId` on an `afterId` read without `last`), with the same filters and without `last` or `offset`. `dataOmitted: true` means that later entries came without their `data`: ask for a smaller page.
- `includeRequestBody`/`includeResponseBody` default `false`.
- The resume buffer holds at most 2,000 frames and 8 MiB, sometimes less; past it you get `event: gap`.
- A server restart ends the stream with no event and empties the buffer, so a pre-restart `Last-Event-ID` gets `event: gap`. On `event: reset` drop your saved id and reconnect without it.
- `logs` strict-boolean; `"*"` does NOT grant.
- `kind` = `request`/`response`/`event`.

## Common errors

- 403 — no such computer here (check the project and computer id in the address first), or the computer's proxy policy refuses logs to this caller: a default-deny policy with no group grant of `logs: true` that the caller meets, or a rule that refuses them (permission / blocked-path gate). Do not open the logs for yourself: tell the person.
- 429 — rate limit on log reads (list, getStats, stream), counted per computer, 30 per minute by default → `{error:"rate_limited"}` with `Retry-After: 2`; back off. A 429 `{error:"audit_quota_exceeded"}` with `Retry-After: 60` means too many log reads for now: wait at least that long. 503 `audit_write_blocked` or `audit_write_failed`: retry later.
- Anything under `/_logs/` other than the three reads above is not part of the kit surface (404).
- The kit-URL log paths accept `GET` and `HEAD` for reads. `OPTIONS` is answered separately as a CORS preflight (200, no log data) while the computer's proxy permissions allow requests (with the proxy switched off or an invalid permission file it is refused like any other request); any other method gets `405` with `Allow: GET, HEAD`.
- Desync if `event:` lines unparsed; reset on `reset`.

## Related namespaces

- `exec`/`daemon` — app logs.
- `terminal` — reproduce.
- `watch` — fs events.
- `api` — lifecycle.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first.

`proxyLogs` is read-only (no destructive writes — clear/reset/repair are not exposed via the kit URL). The list endpoint filters on the server by `serviceName`, `traceId`, `level` (comma list), `excludeService` (comma list, up to 8), `kind`, `method`, `source`, `status` or a `minStatus`/`maxStatus` range (100-599, not both), `path` (a substring of the entry's URL), `botUrl` (a Bot URL id, `bu_…`) and a `sinceMs`/`untilMs` window; all apply before `last`, `limit` and `offset`. It does not filter by program or source IP (`clientIp`); a host name, an alias too, goes into `path`.

### 1. Tail the last N requests across every kit

The command is in workflow 1; to read on from there: §3. `kind`, `level` and `serviceName` say what sort of entry it is and which kit it belongs to.

### 2. Triage 4xx/5xx with a server-side status range

**Goal:** find the failed requests. `minStatus`/`maxStatus` select a status range on the server, before `limit`, so the page holds only 4xx/5xx entries and `total` counts only those; an entry without a status never matches a range. (The edge also promotes **5xx** to `level: error` and **4xx** to `level: warn`, except a Bot call the client closed (499), which is `info`; so `level=warn,error` is a coarser alternative that misses it.)

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
curl -sSf "$KIT/_logs?minStatus=400&maxStatus=599&limit=200" | jq '.entries | sort_by(.id) | reverse'
```

### 3. Walk the full window with an `afterId` cursor (oldest → newest)

**Goal:** sweep every entry without skipping or double-reading rows. Page by row id: start at `afterId=0`, then pass the last `id` of each page as the next `afterId`; new traffic lands after your cursor, so nothing shifts under you. Plain `limit`/`offset` without `afterId` counts from the **newest** entry, so arriving entries move every page during a walk. To start from the present instead of the oldest entry, take the cursor from the last entry of a `last=N` read. Walk until `entries` is empty.

**Rate limit:** kit-URL reads are limited per scope: by default a burst of 10, then 30 per minute (one every 2 s), and some deployments differ (see Common errors). A rapid walk longer than about 10 pages can therefore get `429 {"error":"rate_limited"}`. That reply has no `entries`, so a loop that reads it as an empty page stops early and looks finished. A read the kit could not complete answers `503` with `errorCode: "LOGS_SCOPE_UNAVAILABLE"` and has no `entries` either: it is not an empty log. The loops below treat any failed call, any reply without an `entries` array and any reply with `failed: true` as a failure. After each failure they wait (2 s, then 4, 8, 16 and 32 s) and retry. The walk stops with an error and exit status 1 on the 6th failed call in a row, after 5 retries and about 62 s of waiting, so an `audit_quota_exceeded` refusal (`Retry-After: 60`) can stop it early: wait, then resume from the `afterId` it reports.

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
walk_logs() {
  local after=0 tries=0 page count
  while :; do
    # -f: an HTTP error (429, 403) fails here instead of reading as an empty page.
    if page=$(curl -sSf "$KIT/_logs?afterId=${after}&limit=500") \
       && count=$(printf '%s' "$page" | jq -e 'select(.failed != true) | .entries | arrays | length'); then
      tries=0
    else
      tries=$((tries + 1))
      if [ "$tries" -gt 5 ]; then echo "log walk stopped at afterId=${after}" >&2; return 1; fi
      sleep $((1 << tries)); continue   # 2, 4, 8, 16, 32 s
    fi
    [ "$count" -eq 0 ] && return 0
    printf '%s' "$page" | jq -c '.entries[] | {id,tsIso,serviceName,status}'
    after=$(printf '%s' "$page" | jq '.entries[-1].id')
  done
}
walk_logs
```

### 4. Status snapshot — total, level mix, per-service breakdown

**Goal:** one call to summarise log volume and where errors are clustering. `/_logs/stats` returns `{ total, byLevel, byProject, byComputer, byService }` — perfect for a dashboard tile. Filtered results also include `byStatusClass`; a valid `sinceMs` and `bucketMs` request includes `buckets`.

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
curl -sSf "$KIT/_logs/stats" | jq '{
  total,
  warn_pct: (if .total > 0 then ((.byLevel.warn // 0) / .total * 100 | floor) else 0 end),
  noisiest: (.byService | to_entries | sort_by(-.value) | .[:3])
}'
```

### 5. Look up the entries of one `traceId`

**Goal:** find every entry recorded under one `traceId`. The ID is assigned per log source, not per end-to-end request: an edge entry carries the edge's own 32-character hex request ID, and a backend `request`/`response` pair shares a separately generated UUID. A `traceId` therefore does not link an edge entry to a backend entry, or a request to calls it makes to other kits; correlate those by `tsMs`, `serviceName` and `url` instead. Pass `traceId` and the kit returns only that ID's entries; the request ID a public Bot URL answers with (`X-Request-Id`) is the `traceId` of its `bots` entry.

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
TID=354a5a0222e7107c46ae2851ded57fa6      # the traceId of an entry; an empty one filters nothing
curl -sSf "$KIT/_logs?traceId=$TID&includeRequestBody=true&includeResponseBody=true" \
  | jq '.entries | sort_by(.tsMs)'
```

### 6. Live-tail with SSE and resume after disconnect

**Goal:** stream new log entries as they happen, and resume after a network blip. Live frames carry an `id:` line holding an increasing integer cursor; the initial replay frame may be `data: [...]` with no `id:` line, so seed your cursor only after you see the first `id:` line. Resume by sending `Last-Event-ID: <last>` on reconnect. The resume is complete only while your cursor is still in the server's replay buffer: when it is not, the first frame is `event: gap` (no `id:`; its data holds `after` and, when there is one, `resumedFrom`), and the entries in between are NOT replayed. Treat `gap` as a control event, not a log entry: backfill with `GET /_logs` (`afterId` = the greatest entry row `id` you already processed, with the stream's filters kept; read every page and deduplicate by row `id`, because producer timestamps can arrive out of order, so a `sinceMs` window can miss rows), then carry on with the stream. `event: purged` carries an `id:` and `data: {}`: advance the cursor past it, but it is not an entry. On `event: reset` clear your cursor and reconnect fresh; on `event: scope-destroyed` exit cleanly — this log scope was destroyed (the computer may still exist).

A live or replayed frame (one entry) larger than 256 KiB is replaced by a stub that keeps the entry's row `id` and carries `truncated: true` and `originalFrameBytes`. The initial replay array has its own byte budget instead, so it can exceed 256 KiB as a whole. To get the full entry, read that row with the list call, `limit` 1 and `afterId` set to the stub's `id` minus 1 (`afterId` is exclusive, so passing `id` itself skips the row) (add `includeRequestBody` / `includeResponseBody` for its stored bodies, which the list leaves out by default) and check that the returned entry's `id` matches; the SSE `id:` line is a different cursor from this row id. If the row cannot be read, report the missing entry instead of treating the stub as complete.

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
# Send Last-Event-ID only once you hold a real cursor. Any non-empty value, "0"
# included, is parsed as a cursor: it replays the buffered frames after it and can
# raise a spurious `event: gap`. Leave LAST unset on a first connect or after a reset.
# -m 300: five minutes at most. The server can cut the connection earlier (after 4 MiB by default):
# connect again with LAST set to the last `id:` you got.
curl -sSfN -m 300 -H 'Accept: text/event-stream' \
  ${LAST:+-H "Last-Event-ID: $LAST"} \
  "$KIT/_logs/stream?level=warn"
# First frame may be `data: [...]\n\n` with no `id:` line; later live frames are `id: 12345\ndata: {...}\n\n`.
# Heartbeat every 5s: ": keepalive\n\n". One ": open\n\n" follows any initial batch, replay or gap event (ignore both comments)
# A resume whose cursor fell out of the buffer starts with `event: gap` (no id:):
# backfill from "$KIT/_logs?level=warn&afterId=$LAST_ROW" (LAST_ROW = the greatest row id you processed; oldest first; read every page, `offset` pages through them) and skip entries you already have.
```

### 7. Read request + response bodies for a debug slice

**Goal:** inspect what the upstream actually sent or received for a narrow slice of entries (e.g. recent warns). Request and response bodies are captured by default, but query results leave them out. Pass `includeRequestBody` and `includeResponseBody` to get the bodies already stored with the entries you query. One query returns about 4 MiB of stored bodies at most (the first entry with a body always keeps its stored bodies, even over that, still subject to the reader-side cap below): once that is spent, the remaining entries come back without bodies and the result carries `bodiesOmitted: true`. Read those entries again with a smaller `limit` (a page of one always carries its body). These options change what a query returns, not what gets captured: a body that was never captured cannot be brought back. The live stream leaves out `requestBody` and `responseBody`, but keeps `data`: for a reply the proxy answered itself, `data` holds what it answered, redacted (for example `{error, errorCode}`; an inline reply puts its body, or a short summary of it, under `data.body`). By default a response body is stored up to its first 64 KB (65 536 bytes), and a request body is stored only when it declares a `Content-Length` of 64 KB or less (a larger or chunked request body is not stored at all). Bodies whose content type matches `image/`, `video/`, `audio/`, `application/octet-stream` or `font/` are not captured by default. The deployment's log configuration sets whether bodies are captured, the cap and the excluded types; this API cannot change any of them. A body the reader-side cap shortens (by default it counts 65 536 UTF-16 code units of each returned `requestBody`, `responseBody` and `data.body` string, not bytes; the deployment's log configuration sets the limit) ends in `...[TRUNCATED]`; one already cut upstream carries no marker, so do not test for that suffix to detect truncation. `bodyTruncated` can be `true`, `false` or absent, so test it for truthiness and never compare it to `false`.

```bash
KIT="https://${P}-${C}-logs-1.${N}.computers.hoody.com"
curl -sSf "$KIT/_logs?level=warn&limit=20&includeRequestBody=true&includeResponseBody=true" \
  | jq '.entries[] | select(.bodyTruncated != true) | {
      id, tsIso, status, url,
      reqBody: (.requestBody // null),
      resBody: (.responseBody // null)
    }'
```

## Reference

### `proxyLogs` (3) — logs

| Method | Summary | Params |
|--------|---------|--------|
| `GET /_logs/stats` | Get log statistics | `?serviceName` `?excludeService` `?traceId` `?level` `?path` `?status` `?minStatus` `?maxStatus` `?botUrl` `?kind` `?method` `?source` `?sinceMs` `?untilMs` `?bucketMs` |
| `GET /_logs` | Query centralized logs | `?limit` `?offset` `?projectId` `?computerId` `?serviceName` `?traceId` `?level` `?excludeService` `?path` `?status` `?minStatus` `?maxStatus` `?botUrl` `?includeRequestBody` `?includeResponseBody` `?last` `?afterId` `?beforeId` `?kind` `?method` `?source` `?sinceMs` `?untilMs` |
| `GET /_logs/stream` | Live-tail logs over Server-Sent Events | `?projectId` `?computerId` `?serviceName` `?kind` `?level` `?excludeService` `?source` `?afterId` `H:Last-Event-ID` |

**Param notes:**

- `serviceName` — Only entries of this service. _(on `GET /_logs/stats`)_
- `excludeService` — Leave out the entries of these services: up to 8 service names as ONE comma-separated value (for example `bots,exec`). Entries without a service name are kept. Applied before paging. _(on `GET /_logs/stats`, `GET /_logs`)_
- `traceId` — Only the entries with this request ID. _(on `GET /_logs/stats`)_
- `level` — Only entries at one of these levels: one or more of debug, info, warn and error, as ONE comma-separated value (for example `warn,error`). Applied before `limit`, `offset` and `last`. On the per-computer logs URL an unknown level, an empty item or a repeated `level` is refused with 400. _(on `GET /_logs/stats`, `GET /_logs`)_
- `path` — Only entries whose address contains this text, matched literally (`%` and `_` are ordinary characters) and ignoring the case of A-Z. At most 200 characters, with no control characters. Applied before paging.
- `status` — Only entries with this HTTP status. Not allowed with `minStatus` or `maxStatus`.
- `minStatus` — Only entries with an HTTP status of at least this. Entries without a status never match a status range.
- `maxStatus` — Only entries with an HTTP status of at most this. Must not be below `minStatus`.
- `botUrl` — Only the Bot calls of this Bot URL (`bu_` followed by 24 lowercase hex digits). Use with `serviceName=bots`.
- `kind` — One of: `request`, `response`, `event`.
- `source` — One of: `backend`, `edge`.
- `sinceMs` — Only entries whose `tsMs` is at least this (Unix milliseconds). Required with `bucketMs`, where it is also the start of the first bucket. _(on `GET /_logs/stats`)_
- `untilMs` — Only entries whose `tsMs` is at most this (Unix milliseconds). With `bucketMs` it defaults to the time of the request. _(on `GET /_logs/stats`)_
- `bucketMs` — Also count the entries per bucket of this many milliseconds (at least 60000). Bucket i starts at `sinceMs + i × bucketMs`; the last bucket holds `untilMs`, so a window gives floor((untilMs − sinceMs) / bucketMs) + 1 buckets, at most 240. Every bucket is returned, empty ones included.
- `limit` — Page size. A value above 1000 is treated as 1000.
- `offset` — Entries to skip: counted from the newest match, or with `afterId` from the oldest entry after the cursor. Ignored with `last`. Not allowed with `beforeId`.
- `projectId` / `computerId` — Not needed on a computer's logs URL: the URL fixes the project and computer, and this argument cannot select another computer's logs. _(on `GET /_logs`)_
- `serviceName` — Only entries of this service (for example `exec` or `bots`). Applied before `limit`, `offset` and `last`, so `total` counts only matching entries. _(on `GET /_logs`)_
- `traceId` — Only the entries with this request ID (`traceId`). Applied before `limit`, `offset` and `last`. _(on `GET /_logs`)_
- `includeRequestBody` — Include each entry's stored request body (redacted as described above).
- `includeResponseBody` — Include each entry's stored response body (redacted as described above).
- `last` — Return only the newest N matching entries, oldest first, in one response: `total` is the number returned and `offset` does not apply. Takes precedence over `afterId`. To follow on, pass the `id` of the last entry as `afterId`. At most 1000: a larger value is treated as 1000.
- `afterId` — Return the entries whose row id (`id`) is greater than this, oldest first. `total` counts every such entry and `offset` pages through them. _(on `GET /_logs`)_
- `beforeId` — Return the entries whose row id (`id`) is less than this, newest first: pass the `id` of the oldest entry a newest-first page showed to get the page before it. `total` counts every matching entry below the cursor. Not allowed with `afterId`, `last` or `offset`.
- `sinceMs` — Only entries whose `tsMs` is at least this (Unix milliseconds). _(on `GET /_logs`)_
- `untilMs` — Only entries whose `tsMs` is at most this (Unix milliseconds). _(on `GET /_logs`)_
- `projectId` — Not needed on a computer's logs URL: the URL fixes the stream's project, and a value you send is discarded. _(on `GET /_logs/stream`)_
- `computerId` — Not needed on a computer's logs URL: the URL fixes the stream's computer, and a value you send is discarded. _(on `GET /_logs/stream`)_
- `serviceName` — Only entries of this service (for example `tunnel` or `bots`). _(on `GET /_logs/stream`)_
- `level` — Only entries at one of these levels: one or more of debug, info, warn and error, as ONE comma-separated value (for example `warn,error`). Applies to the initial batch, live frames and a resume. An unknown level, an empty item or a repeated `level` is refused with 400. _(on `GET /_logs/stream`)_
- `excludeService` — Leave out the entries of these services: up to 8 service names as ONE comma-separated value (for example `bots`). Entries without a service name are kept. Applies to the initial batch, live frames and a resume. _(on `GET /_logs/stream`)_
- `afterId` — Limits the initial batch of a fresh connection to entries whose row id (`id`) is greater than this: the same `id` that GET /_logs returns and takes as `afterId`. Live frames are unaffected. _(on `GET /_logs/stream`)_
- `Last-Event-ID` — The numeric `id` of the last event received. On reconnect the server skips buffered entries whose `id` is at most this value.

