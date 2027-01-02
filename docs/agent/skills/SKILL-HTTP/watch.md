> _**HTTP skill · `watch` namespace** · ~3,890 tokens · hoody-sdk v1.0.13_

# `watch` — Linux inotify file-change streams with replay history

## Purpose

Tells you when files on a computer are created, changed, removed or renamed, whoever did it. You make a watcher for one or more folders, then read its events live or from its history. The history is kept in memory only: a restart of the kit loses the watchers and their events.

## When to use

- React to a new or changed file: rebuild, convert, reload.
- Follow a folder live, or ask what changed in the last minutes.

## When NOT to use

- Listing files or reading them (`files`), who changed what over days (the history in `files`), processes (`daemon`).

## Prerequisites

- The folder must exist, or the create is refused with `400 INVALID_REQUEST`. A watcher sees only what happens after it was made.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Follow a folder live

Subfolders are included, except some like `node_modules` and `dist` (see Quirks), unless `recursive` is false. The watcher stays until it is deleted, so this one is deleted when you stop.

```bash
KIT="https://${P}-${C}-watch-1.${N}.computers.hoody.com/api/v1/watch"      # P, C, N: project id, computer id, server name
(
WID=$(curl -sSf -X POST "$KIT/watchers" -H 'Content-Type: application/json' \
  -d '{"paths":["/home/user/uploads"],"kinds":["created","modified","renamed"]}' | jq -er .id) || exit 1      # leave kinds out for every kind
trap 'curl -sSf -X DELETE "$KIT/watchers/$WID"' EXIT
LAST=0; END=      # LAST: the last event you have seen; a new connection goes on after it
while [ -z "$END" ]; do
  while IFS= read -r L; do case "$L" in
    'event: '*) EV=${L#event: } ;;
    'data: '*) D=${L#data: }; case "$EV" in
      file_event) jq -r '"\(.kind) \(.path)"' <<<"$D"; LAST=$(jq -r .id <<<"$D") ;;
      lag) END='events were lost: list the folder anew' ;;
      end) END='the watcher is gone' ;; esac ;;
  esac; done < <(curl -sfN --speed-limit 1 --speed-time 60 -H 'Accept: text/event-stream' "$KIT/watchers/$WID/events/sse?since_id=$LAST")      # --speed-…: ends a dead connection
  case $(curl -s -o /dev/null -w '%{http_code}' "$KIT/watchers/$WID/events?since_id=$LAST&limit=1") in
    404) END=${END:-the watcher is gone} ;; 409) END=${END:-events were lost: list the folder anew} ;; esac
  sleep 2
done; echo "$END"
)
# the stream: id: 519 / event: file_event / data: {"id":519,"kind":"created","path":"/home/user/uploads/a.csv","is_dir":false,"new_size_bytes":0,"timestamp":"…"}
```
A rename has `old_path` too; kind `overflow` means that some events were lost. In another language do the same: read line by line and keep `id` from each `file_event`. Lines that begin with `:` are only signs of life, about every 10 s: set a read timeout of 60 s, not a limit for the whole request (Python: `requests.get(url, stream=True, timeout=(10, 60))` and `iter_lines()`).
After a disconnect open the stream again with `?since_id=<the last id you handled>`: what was missed comes first. An `event: lag` or a 409 means that events were lost (workflow 3); after `event: end` the watcher is gone, so do not reconnect.

### 2. Run something for every new file

```bash
(
WID=$(curl -sSf -X POST "$KIT/watchers" -H 'Content-Type: application/json' \
  -d '{"paths":["/home/user/in"],"include":["**/*.csv"],"kinds":["created","modified","renamed"],"coalesce_ms":2000}' | jq -er .id) || exit 1      # KIT as in workflow 1
trap 'curl -sSf -X DELETE "$KIT/watchers/$WID"' EXIT
curl -sSfN "$KIT/watchers/$WID/events/sse" | sed -un 's/^data: //p' | jq --unbuffered -r 'select((.path? // "") != "" and .is_dir != true) | .path' |
while IFS= read -r f; do
  [ -s "$f" ] && ./convert.sh "$f" </dev/null      # runs where the files are; </dev/null: or the command eats the list of files
done
)
```

- **An `overflow` event means that events were lost**, for example after very many changes at once. Its path is empty, so the example above skips it. Where no file may be missed, look for it before you filter: list the folder anew and run the action for the files not done yet.
- **A folder moved in gives one `renamed` event, for the folder, and none for the files already in it;** the example above skips it too. To catch those files leave the include filter out, list each folder that was moved in and filter the files yourself.
- **One file gives several events** (`created` when it is still empty, then `modified`, also when a file was opened for writing and closed unchanged). The action must stand being run twice for a file, and should check that the file is complete. A longer coalesce window (default 100 ms) merges only repeats of the same kind.
- **An action that writes into the watched folder starts itself again, without an end:** write elsewhere, or leave the output out with `exclude`.
- A stream opened without a start point, or from 0, first sends every event still kept. On an older watcher start at the `newest_available_id` of `GET /api/v1/watch/watchers/{id}/events`.

### 3. What changed since a moment, or since the last look

Needs a watcher that was there by then (workflow 4 lists them with their ids). A younger one (see its `created_at`) gives no error, only what it saw.

```bash
(      # ends with 1 when the list is not complete
Q="since_id=${LAST_ID:-0}"      # the highest id you handled; or since_timestamp=$(date -u -d '5 minutes ago' +%FT%TZ)
while :; do
  R=$(curl -sS --fail-with-body "$KIT/watchers/$WID/events?$Q&limit=200") || { echo "$R" >&2; exit 1; }      # 409: events were lost
  jq -c '.items[]' <<<"$R" || exit 1
  [ "$(jq -r .has_more <<<"$R")" = true ] || break
  Q="after_id=$(jq -er .next_after_id <<<"$R")" || exit 1
done
)
```

**`409 HISTORY_GAP` means an event after your start point is lost.** It cannot be replayed: list the folder anew, then go on from the `newest_available_id` in the error's `details` (JSON as text: `jq -r '.details | fromjson | .newest_available_id'`) (the old id answers 409 again). If that is `null`, or the 409 comes back, make a new watcher.

### 4. See, change, delete watchers

Change a watcher in place: deleting it loses its history and cuts off its readers. **Delete one only after the person's yes**; it may be in use.

```bash
curl -sSf "$KIT/watchers?limit=200" | jq -c '.items[] | {id, paths: .config.paths, seen: .stats.events_seen, readers: .stats.active_clients}'
curl -sSf -X PATCH "$KIT/watchers/$WID" -H 'Content-Type: application/json' -d '{"kinds":["modified","removed"]}'      # a list you give replaces the whole list; the rest stays
curl -sSf -X DELETE "$KIT/watchers/$WID"
```

### 5. The same over a WebSocket

`wss://${P}-${C}-watch-1.${N}.computers.hoody.com/api/v1/watch/watchers/$WID/events/ws?since_id=$LAST_ID`: every event is a JSON text frame with `"type":"file_event"`; `{"type":"lag",…}` is the last frame before it closes. The server pings every 20 s and closes when no pong comes; what you send is ignored.

## Quirks & gotchas

- **Folders left out by default:** `node_modules, .git, target, __pycache__, .hg, .svn, .cache, dist, .next, .nuxt, vendor, bower_components`. A list of your own replaces this one; to watch them all, give an empty list: `"ignore_dirs":[]`.
- **Filters.** `include` and `exclude` are glob patterns on the whole path (`**/*.log`; a folder: `**/node_modules/**`); `exclude` wins. They look at the new path of a rename only, so a file renamed from an excluded name still shows that name in `old_path`.
- **Kinds:** `created`, `modified`, `removed`, `renamed`, `metadata`, `overflow`, `other`. `overflow` means events were lost (or the watcher had an error); it comes whatever you filter, with an empty path.
- **A rename** is one `renamed` event with `path` and `old_path`, or, for a move from or to a place that is not watched, one event per side without `old_path`.
- **The size in an event is that of the moment the kit looked**, not of the moment of the change.
- **Limits by default:** 128 watchers per computer, 32 paths per watcher, 64 readers per watcher, history of 100 000 events or 16 MiB, whichever comes first (`history_size` sets the number, at least 32; making it smaller drops the oldest).
- **Start points:** `since_id` or `since_timestamp` (RFC3339, or Unix seconds or milliseconds), not both; `after_id` for the next page wins over both. Do not walk with `page`: events dropped meanwhile shift it, and some are skipped without an error.
- There is no parameter for the end of a time span: filter on `timestamp`. `since_id` 0 never answers 409, also when older events are lost already.
- The kit checks no credential of its own; where the computer's proxy rules ask for one, send it.

## Common errors

- `400 INVALID_REQUEST`: no path, a missing path, a glob that does not compile, an update without a field, or a body with an unknown field. Read the message: they share the code.
- `400 INVALID_CURSOR`: both start points given, or a time it cannot read.
- `400 INVALID_PAGINATION`: `limit` is 1 to 200 (default 50), `page` starts at 1.
- `400 Invalid watcher id`: not a UUID. `404 WATCHER_NOT_FOUND`: no such watcher, also after a restart of the kit.
- `409 LIMIT_EXCEEDED`: too many paths or watchers. Which ones you may delete: workflow 4.
- `409 HISTORY_GAP`: workflow 3. In a running stream the same is told by `lag`, then the connection closes.
- `429 MAX_CLIENTS_REACHED`: more than 64 readers on one watcher.
- `500 WATCHER_START_FAILED`: the watch could not be set up; an update that fails like this keeps the old settings. `503 SHUTTING_DOWN`: the kit is stopping. `501 UNSUPPORTED_PLATFORM`: not Linux.

## Related namespaces

- `files` — read and write the files
- `exec` — run code on a request
- `daemon` — keep the consumer running
- `pipe` — send the stream to another computer

## Reference

### `events` (3) — Watcher event history and live SSE feed

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/watch/watchers/{id}/events/ws` | Stream a watcher's events over WebSocket | `?since_id` `?since_timestamp` |
| `GET /api/v1/watch/watchers/{id}/events` | List a watcher's past events | `?since_id` `?since_timestamp` `?page` `?limit` `?after_id` |
| `GET /api/v1/watch/watchers/{id}/events/sse` | Stream a watcher's events over SSE | `?since_id` `?since_timestamp` |

**Param notes:**

- `since_id` — Replay events strictly after this event id.
- `since_timestamp` — Replay events strictly after this timestamp. Accepted formats: RFC3339 (e.g. 2026-02-11T15:30:00Z); Unix seconds (e.g. 1739287800); Unix milliseconds (e.g. 1739287800123)
- `page` — Page number (1-based), counted from the oldest event still retained. History is a ring buffer: if events are evicted between two page requests the offsets shift and a page walk can skip events without an error. Walk with `after_id` instead to have that reported. Without `after_id` the page must be at least 1. With `after_id` it is ignored, so 0 is accepted, but it must still be a non-negative whole number: any other value is refused with 400 `INVALID_PAGINATION`.
- `limit` — Items per page (1-200).
- `after_id` — Continue a walk: return the `limit` events after this event id (the previous response's `next_after_id`, a decimal event id; a typed client passes it as a number). `since_id`, `since_timestamp` and `page` are ignored when it is set. `since_timestamp` is then not checked, but `since_id` and `page` must still be non-negative whole numbers: any other value is refused with 400 (`INVALID_CURSOR` for `since_id`, `INVALID_PAGINATION` for `page`). If any event after it has been evicted from history since, the request fails with `409 HISTORY_GAP` rather than skipping it.

### `kit` (1) — System endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/watch/health` | Check service health |  |

### `watchers` (5) — Watcher management

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/watch/watchers` | Create a file watcher | `H:Idempotency-Key` `body*:watch_CreateWatcherRequest` |
| `DELETE /api/v1/watch/watchers/{id}` | Delete a watcher |  |
| `GET /api/v1/watch/watchers/{id}` | Get a watcher |  |
| `GET /api/v1/watch/watchers` | List watchers | `?page` `?limit` |
| `PATCH /api/v1/watch/watchers/{id}` | Change a watcher's paths or options | `body*:watch_UpdateWatcherRequest` |

**Param notes:**

- `Idempotency-Key` — Makes the create safe to retry. A create with a key that is still kept (for 10 minutes, in memory, up to 10,000 keys: past that the oldest is dropped first, and a restart forgets all of them) and the same body returns the watcher that first create made (200) instead of a second watcher; with another body it is refused (409 `IDEMPOTENCY_KEY_REUSED`). Use a new key for each watcher, such as a random UUID. The key takes printable ASCII characters and tabs only; leading and trailing spaces and tabs are trimmed, and what remains must be 1 to 256 characters. Any other key is refused with 400 `INVALID_REQUEST`.
- `page` — Page number (1-based).
- `limit` — Items per page (1-200).


### Body schemas

- `watch_CreateWatcherRequest` — `{ coalesce_ms: int|null, exclude: string[]|null, history_size: int|null, idle_timeout_ms: int|null, ignore_dirs: string[]|null, include: string[]|null, kinds: watch_WatchEventKind[]|null, paths*: string[], recursive: bool|null, skip_hidden: bool|null }`
  - Create a watcher. Only `paths` is required. A field the service does not know (a misspelt option such as `recursiv`) is refused with 400 `INVALID_REQUEST` naming it, as on update, rather than ignored.
  - `idle_timeout_ms` — Makes the watcher end by itself, as if deleted, once no SSE or WebSocket client has been connected to it for this many milliseconds; the time also runs from its creation. … It cannot be changed later. …
  - `include` — Optional include glob patterns. If non-empty, a path must match one include; omitted or `[]` means no include filter. `*` also matches `/`: `/srv/app/*.ts` takes the files of its subfolders too.
- `watch_UpdateWatcherRequest` — `{ coalesce_ms: int|null, exclude: string[]|null, history_size: int|null, ignore_dirs: string[]|null, include: string[]|null, kinds: watch_WatchEventKind[]|null, paths: string[]|null, recursive: bool|null, skip_hidden: bool|null }`
  - … Every field is optional; an omitted field keeps the watcher's current value, but at least one field must be given. … Reconfiguration preserves replay history, except that lowering `history_size` evicts retained events beyond the new capacity (minimum 32). Later replay returns 409 `HISTORY_GAP` if an event strictly after the requested cursor was evicted or could not be retained; `since_id=0` always returns retained history without a gap.
- `watch_WatchEventKind` — `"created" | "modified" | "removed" | "renamed" | "metadata" | "overflow" | "other"`
  - What changed. … `modified` and `metadata` are reported only for a path that exists when the event is processed, so a write or close through a descriptor that outlives the file's name is not reported. …
