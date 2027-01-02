> _**CLI skill · `watch` namespace** · ~2,759 tokens · hoody-sdk v1.0.13_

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
- `hoody -c <computerId> watch …` acts on another computer than the session's own.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Follow a folder live

Subfolders are included, except some like `node_modules` and `dist` (see Quirks), unless `recursive` is false. The watcher stays until it is deleted, so this one is deleted when you stop.

```bash
(
WID=$(hoody watch create --paths /home/user/uploads --kinds created,modified,renamed -o json | jq -er .id) || exit 1      # leave --kinds out for every kind
trap 'hoody watch delete "$WID"' EXIT
hoody watch events stream "$WID"      # one JSON line per event: {id, event, data:{kind, path, is_dir, …}}; reconnects by itself
)
```

### 2. Run something for every new file

```bash
(
WID=$(hoody watch create --paths /home/user/in --include '**/*.csv' --kinds created,modified,renamed --coalesce-ms 2000 -o json | jq -er .id) || exit 1
trap 'hoody watch delete "$WID"' EXIT
hoody watch events stream "$WID" | jq --unbuffered -r 'select(.event == "file_event") | .data | select(.path != "" and .is_dir != true) | .path' |
while IFS= read -r f; do
  [ -s "$f" ] && ./convert.sh "$f" </dev/null      # </dev/null: or the command eats the list of files
done
)
```
This runs on the computer that has the files. To keep it running, after a restart too, save it as a script and make it a `daemon` program with `--boot --autorestart true`: when only the watch service restarts, the watcher is gone and the script ends without an error. After each start let it look once through the folder for files that came in between, and make the action safe to repeat. **"Tell me about every new file":** leave `--include` out, take `--kinds created,renamed` (a file moved in, moved out or given another name is `renamed`), and put `[ -e "$f" ] && hoody notifications send --display-id 1 --summary "New file: $f" < /dev/null` in place of the `[ -s "$f" ]` line: that leaves out files that are gone; a file with a new name still counts as new.

- **An `overflow` event means that events were lost**, for example after very many changes at once. Its path is empty, so the example above skips it. Where no file may be missed, look for it before you filter: list the folder anew and run the action for the files not done yet.
- **A folder moved in gives one `renamed` event, for the folder, and none for the files already in it;** the example above skips it too. To catch those files leave the include filter out, list each folder that was moved in and filter the files yourself.
- **One file gives several events** (`created` when it is still empty, then `modified`, also when a file was opened for writing and closed unchanged). The action must stand being run twice for a file, and should check that the file is complete. A longer coalesce window (default 100 ms) merges only repeats of the same kind.
- **An action that writes into the watched folder starts itself again, without an end:** write elsewhere, or leave the output out with `exclude`.
- A stream opened without a start point, or from 0, first sends every event still kept. On an older watcher start at the `newest_available_id` of `hoody watch events list`.

### 3. What changed since a moment, or since the last look

Needs a watcher that was there by then (workflow 4 lists them with their ids). A younger one (see its `created_at`) gives no error, only what it saw.

```bash
hoody watch events list "$WID" --since-timestamp "$(date -u -d '5 minutes ago' +%FT%TZ)" -o json | jq -c '.items[] | {id, kind, path, timestamp}'
R=$(hoody watch events list "$WID" --since-id "$LAST_ID" -o json) && jq -c '.items[]' <<<"$R"      # LAST_ID: the highest id you handled, 0 = all that is kept
```
One command walks all pages, up to 10,000 events; `has_more: true` means run it again with `--since-id` and the last id.

**`409 HISTORY_GAP` means an event after your start point is lost.** It cannot be replayed: list the folder anew, then go on from the `newest_available_id` in the error's `details` (the old id answers 409 again). If that is `null`, or the 409 comes back, make a new watcher.

### 4. See, change, delete watchers

Change a watcher in place: deleting it loses its history and cuts off its readers. **Delete one only after the person's yes**; it may be in use.

```bash
hoody watch list -o json | jq -c '.items[] | {id, paths: .config.paths, seen: .stats.events_seen, readers: .stats.active_clients}'
hoody watch update "$WID" --kinds modified,removed      # a list you give replaces the whole list; the rest stays
hoody watch delete "$WID"
```

## Quirks & gotchas

- **Folders left out by default:** `node_modules, .git, target, __pycache__, .hg, .svn, .cache, dist, .next, .nuxt, vendor, bower_components`. A list of your own replaces this one; to watch them all, give an empty list: `--ignore-dirs ''` (the text `[]` would be taken as a folder name).
- **Filters.** `include` and `exclude` are glob patterns on the whole path (`**/*.log`; a folder: `**/node_modules/**`); `exclude` wins. They look at the new path of a rename only, so a file renamed from an excluded name still shows that name in `old_path`.
- **Kinds:** `created`, `modified`, `removed`, `renamed`, `metadata`, `overflow`, `other`. `overflow` means events were lost (or the watcher had an error); it comes whatever you filter, with an empty path.
- **A rename** is one `renamed` event with `path` and `old_path`, or, for a move from or to a place that is not watched, one event per side without `old_path`.
- **The size in an event is that of the moment the kit looked**, not of the moment of the change.
- **Limits by default:** 128 watchers per computer, 32 paths per watcher, 64 readers per watcher, history of 100 000 events or 16 MiB, whichever comes first (`history_size` sets the number, at least 32; making it smaller drops the oldest).
- **Start points:** `since_id` or `since_timestamp` (RFC3339, or Unix seconds or milliseconds), not both; `after_id` for the next page wins over both. Do not walk with `page`: events dropped meanwhile shift it, and some are skipped without an error.
- There is no parameter for the end of a time span: filter on `timestamp`. `since_id` 0 never answers 409, also when older events are lost already.
- `watch get`, `update`, `delete`, `events list` and `events stream` take the watcher's UUID as an argument, not as `--id`. There is no WebSocket command.
- The kit checks no credential of its own; where the computer's proxy rules ask for one, send it.

## Common errors

- `400 INVALID_REQUEST`: no path, a missing path, a glob that does not compile, an update without a field, or a body with an unknown field. Read the message: they share the code.
- `400 INVALID_CURSOR`: both start points given, or a time it cannot read.
- `400 INVALID_PAGINATION`: `--limit` 0 or below (it is the total, and the command splits it by itself).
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

### `hoody watch` (9) — File system watchers — observe file changes and tail live events

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody watch create` | write | Create a new file system watcher. `--paths` is repeatable; `--include`/`--exclude`/`--ignore-dirs`/`--kinds` are optional repeatable filters. | `watch.watchers.create` | `hoody watch create --coalesce-ms 100 --exclude '*.ts' --paths /home/user/src` |
| `hoody watch delete` | write | Delete a watcher and tear down its inotify subscriptions | `watch.watchers.delete` | `hoody watch delete 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody watch events list` | read | List historical events for a watcher (paged). Supports cursor resume via `--since-id` or `--since-timestamp`. | `watch.events.list` | `hoody watch events list 3fa85f64-5717-4562-b3fc-2c963f66afa6 --since-id 10 --page 1` |
| `hoody watch events stream` | read | Live-tail watcher events over Server-Sent Events. Resumes from `--since-id` on reconnect. | `watch.events.stream` | `hoody watch events stream 3fa85f64-5717-4562-b3fc-2c963f66afa6 --since-id 10` |
| `hoody watch get` | read | Get a single watcher by id, including its config and stats | `watch.watchers.get` | `hoody watch get 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody watch health` | read | Health check for the watch service (status, build, start time, memory, open file descriptors, pid) | `watch.kit.getHealth` | `hoody watch health` |
| `hoody watch list` | read | List all file system watchers (paged) | `watch.watchers.list` | `hoody watch list --page 1 --limit 10` |
| `hoody watch open` | action | Open the Watch kit info page in your browser |  | `hoody watch open` |
| `hoody watch update` | write | Reconfigure a watcher in place. Omitted fields keep their current value; a repeatable filter flag replaces that whole list. The watcher keeps its id, history and connected clients | `watch.watchers.update` | `hoody watch update 3fa85f64-5717-4562-b3fc-2c963f66afa6 --coalesce-ms 100 --exclude '*.ts'` |

