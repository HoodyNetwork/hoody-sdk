> _**SDK skill · `watch` namespace** · ~5,553 tokens · hoody-sdk v1.0.13_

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

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Follow a folder live

Subfolders are included, except some like `node_modules` and `dist` (see Quirks), unless `recursive` is false. The watcher stays until it is deleted, so this one is deleted when you stop.

```typescript
const w = await client.watch.watchers.create({ paths: ['/home/user/uploads'], kinds: ['created', 'modified', 'renamed'] });      // leave kinds out for every kind
const wid = w.data!.id;
let lastId = 0, end = '';      // lastId: the last event you have seen; a new connection goes on after it
while (!end) {
  try {
    // idleTimeoutMs ends a connection that is silent for so long (dead); a living one gives a sign about every 10 s
    for await (const frame of await client.watch.events.stream(wid, { since_id: lastId, idleTimeoutMs: 60_000 })) {
      if (frame.event === 'end') { end = 'the watcher is gone'; break; }
      if (frame.event === 'lag') { end = 'events were lost: list the folder anew'; break; }
      if (frame.event !== 'file_event') continue;
      const ev = JSON.parse(frame.raw);      // id, kind, path, is_dir; old_path for a rename; kind overflow: some were lost
      console.log(ev.kind, ev.path);
      lastId = ev.id;
    }
  } catch (err) {
    // An error of your own code goes on up. 404: the watcher is gone, also after a restart of the kit; 409: events were lost
    if (!isApiError(err) || (err.status >= 400 && err.status < 500 && err.status !== 429)) throw err;
  }
  if (!end) await new Promise((r) => setTimeout(r, 2000));      // the stream does not reconnect by itself
}
// when done: await client.watch.watchers.delete(wid);
```
`isApiError` comes from `hoody-sdk`.
After a disconnect the loop opens the stream again: `since_id` with the last id you handled brings what was missed first.

### 2. Run something for every new file

Workflow 1 with `{ paths: ['/home/user/in'], include: ['**/*.csv'], kinds: ['created', 'modified', 'renamed'], coalesce_ms: 2000 }`; for each `file_event` with a non-empty `path` and `is_dir` false, run your action.

- **An `overflow` event means that events were lost**, for example after very many changes at once. Its path is empty, so the example above skips it. Where no file may be missed, look for it before you filter: list the folder anew and run the action for the files not done yet.
- **A folder moved in gives one `renamed` event, for the folder, and none for the files already in it;** the example above skips it too. To catch those files leave the include filter out, list each folder that was moved in and filter the files yourself.
- **One file gives several events** (`created` when it is still empty, then `modified`, also when a file was opened for writing and closed unchanged). The action must stand being run twice for a file, and should check that the file is complete. A longer coalesce window (default 100 ms) merges only repeats of the same kind.
- **An action that writes into the watched folder starts itself again, without an end:** write elsewhere, or leave the output out with `exclude`.
- A stream opened without a start point, or from 0, first sends every event still kept. On an older watcher start at the `newest_available_id` of `client.watch.events.list`.

### 3. What changed since a moment, or since the last look

Needs a watcher that was there by then (workflow 4 lists them with their ids). A younger one (see its `created_at`) gives no error, only what it saw.

```typescript
const recent = await client.watch.events.list(wid, { since_timestamp: new Date(Date.now() - 5 * 60_000).toISOString(), limit: 200 });      // one page
for await (const ev of client.watch.events.listIterator(wid, { since_id: lastId, limit: 200 })) {      // all pages
  lastId = ev.id;
  console.log(ev.kind, ev.path);
}
```
The iterator and `listAll` stop with an error after 1,000 pages (50 events each unless you pass `limit`). By hand: `after_id` takes a number, `next_after_id` is text, so `Number(page.data.next_after_id)`.

**`409 HISTORY_GAP` means an event after your start point is lost.** It cannot be replayed: list the folder anew, then go on from the `newest_available_id` in the error's `details` (the old id answers 409 again). If that is `null`, or the 409 comes back, make a new watcher.

### 4. See, change, delete watchers

Change a watcher in place: deleting it loses its history and cuts off its readers. **Delete one only after the person's yes**; it may be in use.

```typescript
for await (const w of client.watch.watchers.listIterator({ limit: 200 })) console.log(w.id, w.config.paths, w.stats.active_clients);
await client.watch.watchers.update(wid, { kinds: ['modified', 'removed'] });      // a list you give replaces the whole list; the rest stays
await client.watch.watchers.delete(wid);
```

### 5. The same over a WebSocket

```typescript
const ws = await client.watch.events.connect(wid, { since_id: lastId });
ws.onFileEvent((ev) => console.log(ev.kind, ev.path));
ws.onLag(() => { /* events were lost: list the folder anew */ });
await ws.connect();
```

## Quirks & gotchas

- **Folders left out by default:** `node_modules, .git, target, __pycache__, .hg, .svn, .cache, dist, .next, .nuxt, vendor, bower_components`. A list of your own replaces this one; to watch them all, give an empty list: `ignore_dirs: []`.
- **Filters.** `include` and `exclude` are glob patterns on the whole path (`**/*.log`; a folder: `**/node_modules/**`); `exclude` wins. They look at the new path of a rename only, so a file renamed from an excluded name still shows that name in `old_path`.
- **Kinds:** `created`, `modified`, `removed`, `renamed`, `metadata`, `overflow`, `other`. `overflow` means events were lost (or the watcher had an error); it comes whatever you filter, with an empty path.
- **A rename** is one `renamed` event with `path` and `old_path`, or, for a move from or to a place that is not watched, one event per side without `old_path`.
- **The size in an event is that of the moment the kit looked**, not of the moment of the change.
- **Limits by default:** 128 watchers per computer, 32 paths per watcher, 64 readers per watcher, history of 100 000 events or 16 MiB, whichever comes first (`history_size` sets the number, at least 32; making it smaller drops the oldest).
- **Start points:** `since_id` or `since_timestamp` (RFC3339, or Unix seconds or milliseconds), not both; `after_id` for the next page wins over both. Do not walk with `page`: events dropped meanwhile shift it, and some are skipped without an error.
- There is no parameter for the end of a time span: filter on `timestamp`. `since_id` 0 never answers 409, also when older events are lost already.
- The kit checks no credential of its own; where the computer's proxy rules ask for one, send it (`kitAuth` on `withComputer()`).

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

**Accessor:** `client.watch`  |  **Import:** `import * as watch from 'hoody-sdk/watch'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays. A `wsOptions` argument (WebSocket methods only) accepts just `reconnect`, `connectTimeoutMs` and `transport`; the other transport options (`timeoutMs`, `signal`, …) stay in the request options the signature shows, never in `wsOptions`.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.watch.events.list()` returns `Promise<WatchEventsListResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper whose Returns says `by page`, `by offset` or `by cursor` reads on from the page, offset or cursor you pass (without one: the first page, offset 0, or where `x` starts with no cursor), while `x` itself fetches one page. `xAll` collects every item; `xIterator` yields the same items one per step and fetches the next page on demand. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

### `client.watch.events` (5) — Watcher event history and live SSE feed

**Shared parameters of `client.watch.events`:**

| Parameter | In | Description |
|---|---|---|
| `id` | path | Watcher id |
| `since_id` | query | Replay events strictly after this event id. |
| `since_timestamp` | query | Replay events strictly after this timestamp. Accepted formats: RFC3339 (e.g. 2026-02-11T15:30:00Z); Unix seconds (e.g. 1739287800); Unix milliseconds (e.g. 1739287800123) |

#### `connect` — Stream a watcher's events over WebSocket

```typescript
client.watch.events.connect(id: string, options?: { since_id?: number | null; since_timestamp?: string | null }, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' })
```

**Returns:** `Promise<WatchEventsConnectWebSocket>` — an unconnected wrapper: register handlers, then `await ws.connect()`  |  **HTTP:** `GET /api/v1/watch/watchers/{id}/events/ws`

---

#### `list` — List a watcher's past events

```typescript
client.watch.events.list(id: string, options?: { since_id?: number | null; since_timestamp?: string | null; page?: number | null; limit?: number | null; after_id?: number | null })
```

| Parameter | In | Description |
|---|---|---|
| `page` | query | Page number (1-based), counted from the oldest event still retained. History is a ring buffer: if events are evicted between two page requests the offsets shift and a page walk can skip events without an error. Walk with `after_id` instead to have that reported. Without `after_id` the page must be at least 1. With `after_id` it is ignored, so 0 is accepted, but it must still be a non-negative whole number: any other value is refused with 400 `INVALID_PAGINATION`. |
| `limit` | query | Items per page (1-200). |
| `after_id` | query | Continue a walk: return the `limit` events after this event id (the previous response's `next_after_id`, a decimal event id; a typed client passes it as a number). `since_id`, `since_timestamp` and `page` are ignored when it is set. `since_timestamp` is then not checked, but `since_id` and `page` must still be non-negative whole numbers: any other value is refused with 400 (`INVALID_CURSOR` for `since_id`, `INVALID_PAGINATION` for `page`). If any event after it has been evicted from history since, the request fails with `409 HISTORY_GAP` rather than skipping it. |

**HTTP:** `GET /api/v1/watch/watchers/{id}/events`
**CLI:** `hoody watch events list <id>`

---

#### `listAll` — List a watcher's past events (collect all pages)

```typescript
client.watch.events.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<WatchEventsListResponse>[]>` — every item of `data.items`, by cursor. Each item is `FileEvent`.  |  **HTTP:** `GET /api/v1/watch/watchers/{id}/events`
**CLI:** `hoody watch events list <id>`

---

#### `listIterator` — List a watcher's past events (async iterator)

```typescript
client.watch.events.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<WatchEventsListResponse>, void, unknown>` — one item of `data.items` per step, by cursor. Each item is `FileEvent`.  |  **HTTP:** `GET /api/v1/watch/watchers/{id}/events`
**CLI:** `hoody watch events list <id>`

---

#### `stream` — Stream a watcher's events over SSE

```typescript
client.watch.events.stream(id: string, options?: { since_id?: number | null; since_timestamp?: string | null; idleTimeoutMs?: number })
```

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<WatchEventsStreamFrames>>>`  |  **HTTP:** `GET /api/v1/watch/watchers/{id}/events/sse`
**CLI:** `hoody watch events stream <id>`

---

### `client.watch.watchers` (7) — Watcher management

**Shared parameters of `client.watch.watchers`:**

| Parameter | In | Description |
|---|---|---|
| `id` | path | Watcher id |

#### `create` — Create a file watcher

```typescript
client.watch.watchers.create(data: WatchWatchersCreateRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `Idempotency-Key` | Makes the create safe to retry. A create with a key that is still kept (for 10 minutes, in memory, up to 10,000 keys: past that the oldest is dropped first, and a restart forgets all of them) and the same body returns the watcher that first create made (200) instead of a second watcher; with another body it is refused (409 `IDEMPOTENCY_KEY_REUSED`). Use a new key for each watcher, such as a random UUID. The key takes printable ASCII characters and tabs only; leading and trailing spaces and tabs are trimmed, and what remains must be 1 to 256 characters. Any other key is refused with 400 `INVALID_REQUEST`. Omitted: a fresh key is sent, the same on every retry. |
| `data` | body | Shape: `CreateWatcherRequest` under Body schemas. |

**HTTP:** `POST /api/v1/watch/watchers`
**CLI:** `hoody watch create --paths <paths>`

---

#### `delete` — Delete a watcher

```typescript
client.watch.watchers.delete(id: string)
```

**HTTP:** `DELETE /api/v1/watch/watchers/{id}`
**CLI:** `hoody watch delete <id>`

---

#### `get` — Get a watcher

```typescript
client.watch.watchers.get(id: string)
```

**HTTP:** `GET /api/v1/watch/watchers/{id}`
**CLI:** `hoody watch get <id>`

---

#### `list` — List watchers

```typescript
client.watch.watchers.list(options?: { page?: number | null; limit?: number | null })
```

| Parameter | In | Description |
|---|---|---|
| `page` | query | Page number (1-based). |
| `limit` | query | Items per page (1-200). |

**HTTP:** `GET /api/v1/watch/watchers`
**CLI:** `hoody watch list`

---

#### `listAll` — List watchers (collect all pages)

```typescript
client.watch.watchers.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<WatchWatchersListResponse>[]>` — every item of `data.items`, by page. Each item is `WatcherResponse`.  |  **HTTP:** `GET /api/v1/watch/watchers`
**CLI:** `hoody watch list`

---

#### `listIterator` — List watchers (async iterator)

```typescript
client.watch.watchers.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<WatchWatchersListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `WatcherResponse`.  |  **HTTP:** `GET /api/v1/watch/watchers`
**CLI:** `hoody watch list`

---

#### `update` — Change a watcher's paths or options

```typescript
client.watch.watchers.update(id: string, data: WatchWatchersUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `UpdateWatcherRequest` under Body schemas. |

**HTTP:** `PATCH /api/v1/watch/watchers/{id}`
**CLI:** `hoody watch update <id>`

---

### `client.watch.kit` (1) — System endpoints

#### `getHealth` — Check service health

```typescript
client.watch.kit.getHealth()
```

**HTTP:** `GET /api/v1/watch/health`
**CLI:** `hoody watch health`


### Body schemas

- `CreateWatcherRequest` — `{ coalesce_ms: int|null, exclude: string[]|null, history_size: int|null, idle_timeout_ms: int|null, ignore_dirs: string[]|null, include: string[]|null, kinds: WatchEventKind[]|null, paths*: string[], recursive: bool|null, skip_hidden: bool|null }`
  - Create a watcher. Only `paths` is required. A field the service does not know (a misspelt option such as `recursiv`) is refused with 400 `INVALID_REQUEST` naming it, as on update, rather than ignored.
  - `idle_timeout_ms` — Makes the watcher end by itself, as if deleted, once no SSE or WebSocket client has been connected to it for this many milliseconds; the time also runs from its creation. … It cannot be changed later. …
  - `include` — Optional include glob patterns. If non-empty, a path must match one include; omitted or `[]` means no include filter. `*` also matches `/`: `/srv/app/*.ts` takes the files of its subfolders too.
- `UpdateWatcherRequest` — `{ coalesce_ms: int|null, exclude: string[]|null, history_size: int|null, ignore_dirs: string[]|null, include: string[]|null, kinds: WatchEventKind[]|null, paths: string[]|null, recursive: bool|null, skip_hidden: bool|null }`
  - … Every field is optional; an omitted field keeps the watcher's current value, but at least one field must be given. … Reconfiguration preserves replay history, except that lowering `history_size` evicts retained events beyond the new capacity (minimum 32). Later replay returns 409 `HISTORY_GAP` if an event strictly after the requested cursor was evicted or could not be retained; `since_id=0` always returns retained history without a gap.
- `WatchEventKind` — `"created" | "modified" | "removed" | "renamed" | "metadata" | "overflow" | "other"`
  - What changed. … `modified` and `metadata` are reported only for a path that exists when the event is processed, so a write or close through a descriptor that outlives the file's name is not reported. …

