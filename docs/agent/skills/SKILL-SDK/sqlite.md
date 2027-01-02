> _**SDK skill · `sqlite` namespace** · ~14,481 tokens · hoody-sdk v1.0.13_

# `sqlite` — SQLite HTTP API

## Purpose

Small databases on a computer, used over HTTP: SQL in transactions, and a key-value store (JSON values, expiry, counters, history with undo). Every call names its database file.

## When to use

- Durable structured state without Postgres.
- Key-value data: expiry, counters safe for many writers, compare-and-swap, one field inside a JSON value.
- Taking back wrong writes to a key, or setting a whole key table back to a time.

## When NOT to use

Blobs → `files`, supervisors → `daemon`, notebooks → `notes`, control-plane → `api`.

## Prerequisites

- Absolute paths outside `/hoody/databases` are accepted on a standard computer, and the kit runs as root, so whoever has the kit URL can read and change every database on the computer, unless the computer's proxy rules ask for a credential. A login inside your app does not change that: before real people's data goes in, close the tools (`SKILL-SDK.md`, "How to gate", "Close the tools, open nothing wider").

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`client` is the computer client: `const client = await hoody.withComputer(computerId)`. In all blocks `const db = '/hoody/databases/app.db'`.

The blocks below overwrite and delete keys and rows: try them in a new database of your own, never in one already in use.

### 1. SQL: create, write, read

**The database is for an app that runs as `user`?** Let the app create the file itself, then use its full path here: a database created here belongs to root, and that app cannot open it.

A bare name (`app`) means `/hoody/databases/app.db`. The items of one call are one transaction: one fails, none is kept. Use `query` for reads and `statement` for everything else, and give values apart from the SQL (`?`), never pasted into it.

```typescript
await client.sqlite.sql.runTransaction({ transaction: [
  { statement: 'CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT)' },
  { statement: 'INSERT INTO customers (name, phone) VALUES (?, ?)', values: ['Ada', '0171 000'] },
] }, { db, create_db_if_missing: true });
// One statement each, without the envelope:
const { rows, truncated } = await client.sqlite.sql.query({ db, sql: 'SELECT * FROM customers WHERE name = ?', params: ['Ada'] });
const { rowsUpdated } = await client.sqlite.sql.run({ db, sql: 'UPDATE customers SET phone = :p WHERE name = :n', params: { p: '0171 001', n: 'Ada' } });
```
`params` is an array for `?` or an object for `:name`; each value is a string, finite number, signed 64-bit `bigint`, boolean or null (anything else throws before sending). In `runTransaction` the rows stand in `(r.data as any).results[0].resultSet`.

**A read returns at most 10 000 rows** (`truncated: true` when there were more): page with `LIMIT` and `OFFSET`. Many rows with one statement: an item with `"valuesBatch":[["Bob","1"],["Eve","2"]]` instead of `values`.

### 2. Keep a value under a key

An app that runs as `user` cannot open a database created here (workflow 1, first line).

```typescript
await client.sqlite.kv.set('profile', { name: 'Ada', prefs: { theme: 'dark' } }, { db, create_db_if_missing: true });      // the value itself, no JSON.stringify
const profile = await client.sqlite.kv.read('profile', { db });      // the value; kv.get gives it in .data
const { data: theme } = await client.sqlite.kv.get('profile', { db, path: 'prefs.theme' });      // one field
await client.sqlite.kv.set('profile', 'light', { db, path: 'prefs.theme' });      // changes only that field
await client.sqlite.kv.set('session:alex', { user: 'alex' }, { db, ttl: 60 });      // gone after 60 seconds
const live = await client.sqlite.kv.exists('session:alex', { db });      // boolean
await client.sqlite.kv.delete('session:alex', { db });      // a missing key throws (404)
```

A set without a `ttl` removes the expiry the key had; setting one field keeps it.

### 3. Counters and lists that many writers change

One call reads and writes in one step, so no count is lost. Never read, add and set.

```typescript
const { data: r } = await client.sqlite.kv.increment('visits', { db, create_db_if_missing: true, delta: 1 });      // r.value; kv.decrement goes down
await client.sqlite.kv.arrays.push('queue', { job: 7 }, { db });
const { data: { value: job } } = await client.sqlite.kv.arrays.pop('queue', { db });      // takes the last element, the newest one
```

The delta is a positive integer (else `400`). A call you repeat after a lost answer counts twice, unless both carry the same `idempotencyKey` option (remembered for 24 hours by default, sometimes less). To let a key that exists vanish after a day: `client.sqlite.kv.setTtl('visits', { db, ttl: 86400 })`.

### 4. Change a value only if nobody else did

The expected value goes along; if the key holds another one by then, the answer is `412` and nothing changes: read again.

```typescript
const cur = await client.sqlite.kv.get('config', { db });
await client.sqlite.kv.set('config', { version: 2 }, { db, ifValue: JSON.stringify(cur.data) });
await client.sqlite.kv.set('config', { version: 1 }, { db, ifNoneMatch: '*' });      // instead of the lines above, for a key that does not exist yet
```
`ifValue` compares the value, `ifMatch` the ETag.

JSON is compared as a value (spacing and key order do not matter), but numbers as written: a stored `1.0` that comes back as `1` is refused.

### 5. Undo the last changes of a key

**The undone writes leave the history too, with no way back.** Look first, then send along what you saw: if the key was written meanwhile, the answer is `412` and nothing changes; look again.

```typescript
const { data: h } = await client.sqlite.kv.listHistory('config', { db, limit: 10 });      // newest first; operation.raw_new_value is base64
// Only after the person's yes to what gets lost, from the list. Here the last 2 changes:
// await client.sqlite.kv.rollback('config', { db, steps: 2, expected_head: h.operations[0]?.op_number, preview_token: h.preview_token ?? undefined });
```

The list shows 50 changes unless you ask for more (at most 1000). Without a guard the rollback is refused with `428`. The head compares only the newest number, and numbers are used again after a rollback; the token catches that too.

### 6. Set all keys back to a time, or see the past

**Every later write to these keys is undone and leaves the history, with no way back.** Preview first; times are Unix seconds.

```typescript
const t = Math.floor(Date.parse('2026-12-24T18:00:00Z') / 1000);
const { data: was } = await client.sqlite.kv.get('config', { db, at_timestamp: t });      // one key at that time
const { data: diff } = await client.sqlite.kv.table.compareSnapshots({ db, from: t, to: Math.floor(Date.now() / 1000) });      // what changed since
const { data: pv } = await client.sqlite.kv.table.rollback(undefined, { db, to_timestamp: t, dry_run: true });      // { keys: [...] } or { exclude_keys: [...] } for a part
// Only after the person's yes to that preview, with the same time and keys:
// await client.sqlite.kv.table.rollback({ preview_token: pv.preview_token }, { db, to_timestamp: t, confirm: 'yes' });
```

A `412` means the run would now differ from the preview: preview again. Without the token it is refused with `428`.

### 7. Many keys in one call

At most 100 per call, each call one transaction. **Every `value` is a string:** write an object as JSON text and give its `content_type`, or it comes back as bytes.

```typescript
await client.sqlite.kv.setMany({ items: [
  { key: 'u:1', value: JSON.stringify({ name: 'alice' }), content_type: 'application/json' },
  { key: 'u:2', value: JSON.stringify({ name: 'bob' }), content_type: 'application/json', ttl: 3600 },
] }, { db });
const { data: got } = await client.sqlite.kv.getMany({ keys: ['u:1', 'u:2'] }, { db });
await client.sqlite.kv.deleteMany({ keys: ['u:1', 'u:2'] }, { db });      // missing keys are no error
```

In the answer of the read, `results` holds `null` for a missing key, `{content_type, value}` for JSON, else `{content_type, value_base64}`; a key that could not be read is `{error}`.

### 8. Back up, check, restore or delete a database

On a standard computer the copy made here belongs to root, and `user` cannot read it. Opening a database through this kit, for a backup too, can also switch it to WAL for good and put `-wal` and `-shm` files beside it. For an app's own database that should stay as it is, or a copy that `user` can read, run this as `user` in a terminal instead, with the full path of the file the app really uses and a new name for the copy: `sqlite3 -readonly <file> "VACUUM INTO '/home/user/app-backup.db'"` (without `-readonly` a wrong path makes an empty database and copies that).

```typescript
await client.sqlite.databases.runMaintenance({ op: 'vacuum_into', dest_path: '/hoody/databases/app-backup.db' }, { db });      // a copy; 409: that file exists already, take another name
const check = await client.sqlite.databases.runMaintenance({ op: 'quick_check' }, { db });      // check.data.result 'ok': not damaged
// Back up first, say what came since the copy, and wait for the yes. Replaces ALL that is in the database with the copy:
// await client.sqlite.databases.runMaintenance({ op: 'restore', src_path: '/hoody/databases/app-backup.db' }, { db });
// No undo:
// await client.sqlite.databases.delete({ db });
```

- **The delete has no undo.** It removes the file and its `-wal`, `-shm` and `-journal` files: show its name, size and age and wait for the yes, also for a database you made.
- **A restore loses everything written since the copy was made.** "Go back to my last backup": name what came since then and would disappear, wait for the yes, and keep the present database as a copy under another name. Several backups: let the person choose. "Check my backup": create a new, empty database beside the live one (`client.sqlite.databases.create`; a restore into a missing one is a 404), restore the copy into that and compare the two. Do not copy a file over a database in use instead: it is not read consistently.
- **A big database takes longer than the usual 30 seconds.** Pass `{ db, timeout: 300, timeoutMs: 330_000 }` as the second argument of `runMaintenance` (seconds for the service, at most 300; milliseconds for the client). No answer does not mean not done: look for the copy and check it before you make another, and **never repeat a restore before you know that the first one did nothing**: a second one throws away what was written since.
- Check with `quick_check` as above, not with a `PRAGMA` sent as SQL: on a database with a full-text index that one can report damage where there is none.

## Quirks & gotchas

- **Never give a person a URL of this kit, also not a `/query` one:** whoever has it can read and change every database on the computer. Write the rows into your reply or hand over a file. The kit checks no credential of its own; the computer's proxy rules do (401 or 403 without the credential they ask for, see `SKILL-SDK.md § Kit URLs as credentials`).
- **Paths.** A bare name (also `./app`) is `/hoody/databases/app.db`. Any other relative path (`data/app.db`) is refused. `~` means `/root`, not `/home/user`. `:memory:` and a symlink as the file itself are refused.
- **An absolute folder instead of a file** makes the key-value calls keep each key as a file in it (directory mode); only get, set, delete, exists and list work there, without expiry, idempotency key or compare-and-swap (a set takes only `If-None-Match: *`). Its own `.hoody_sqlite/cache.db` can be neither created nor deleted as a database (`400 INVALID_DB_PATH`).
- **Transaction items carry exactly one of `"query"` or `statement`** (`sql` is another name for `statement`). A `statement` answers `rowsUpdated`, or rows when its SQL produces them (`RETURNING`); with `valuesBatch` only `rowsUpdatedBatch`, one count per row. `values` and `valuesBatch` exclude each other, and a `"query"` takes no `valuesBatch`. Limits: 10k items, 100k rows per `valuesBatch`, 1M rows in all.
- **`"noFail": true` on an item goes on after it fails:** the call answers `200` and that item `{ "success": false, "error", "code" }`. With `valuesBatch`, rows whose values do not fit are left out and listed in `rowErrors` while `success` stays `true`, so look at it. A conflict that rolls back the transaction itself (`INSERT OR ROLLBACK`, `RAISE(ROLLBACK)`) still ends the call with `409` and nothing kept.
- **The read-only query takes one SELECT, or a WITH without a write word.** Any PRAGMA, VACUUM, ATTACH and any `;` are refused, a trailing one or one inside a text included. The SQL may also be URL-safe base64. It stops at 10 000 rows, like a `"query"` item.
- **`sql.query` and `sql.run`** resolve without the envelope. `run` with SQL that gives rows answers `{ rowsUpdated, rows, truncated? }`, where `rowsUpdated` counts the returned rows. They take `create_db_if_missing` and the usual request options, not `rawResponse`, `responseType` or `cache`.
- **`kv.set` stores the JavaScript value as JSON**, a string included, so `'123'` stays a string. Do not `JSON.stringify` first: that stores text, not the object. For raw text pass `contentType: 'text/plain'` (`'application/octet-stream'` for bytes); at a `path` the raw text must itself be JSON (`400 Invalid JSON value`), and a key that holds something other than JSON is refused (`400 Nested SET requires JSON content-type`), while a missing or mistyped key is created with only that field.
- The SDK checks values before it sends: a fractional `timeout`, a history `limit` above 1000 or a `delta` below 1 throws `ValidationError`.
- **History is on by default.** A write with `history: false` records only that it happened: it shows as `UNRECORDED`, and reads of the past or rollbacks that need it answer `409 TIME_TRAVEL_CHAIN_GAP`; the reads of a whole table leave such keys out and name them in `gap_keys`. `candidate_truncated: true` means the scan stopped at its cap, so keys may be missing. At most 50 000 changes per key can be replayed.
- **A failed delete of a database.** `503 DATABASE_BUSY`: others still use it, repeat it. `500 DELETE_INCOMPLETE` lists `files_removed` and leaves the database file: repeat it once the cause is gone (a companion file that is not a regular file has to be removed first). `404 DATABASE_NOT_FOUND`: no such file. A folder or another kind of file is `400` and stays.

## Common errors

- `412 Value mismatch for CAS` / `412 Key does not exist for CAS`: the key holds another value, or none.
- `428 PRECONDITION_REQUIRED` on a rollback: send the guard you read before (workflows 5 and 6). `force` skips it and undoes whatever is newest by then.
- `400 directory-mode: invalid path input: path must be absolute`: a relative path, or `:memory:`, on a key-value call.
- `400 absolute database paths outside /hoody/databases are disallowed`: this computer allows only that folder.
- `400 invalid database name; allowed: letters, numbers, dot, dash, underscore`; `400 in-memory databases are not supported`.
- `400 GET /query only accepts read-only SELECT/WITH queries …`: also for text that is no SELECT at all, and for one with a `;` in it, at the end too.
- `400 items[0].value must be a string`: workflow 7.
- `409 TIME_TRAVEL_CHAIN_GAP`: a change that was not recorded, or was pruned, lies in between.
- A failed transaction item answers `{ "reqIdx": <index>, "error", "code" }` and nothing is kept: `400 SQL_ERROR` (syntax, unknown table or column), `400 SQL_BIND_ERROR` (values that do not fit), `409 SQL_CONSTRAINT`, `409 DATABASE_READONLY`, `409 CONFLICT` (the SQL names or reads the kit's own `hoody:kv_*` tables or SQLite's table of row numbers, or the file is open under another path), `413 RESPONSE_TOO_LARGE` (read less with `LIMIT`), `400 INVALID_PARAMETERS` (a change to the kit's own tables), `503 DATABASE_BUSY` or `REQUEST_TIMEOUT` (try again). `500 DATABASE_ERROR`: do not repeat it blindly.

## Related namespaces

`files` `.db` in `/hoody/databases/` · `exec` in-computer · `notes` notebooks · `cron` schedule maintenance.

## Reference

**Accessor:** `client.sqlite`  |  **Import:** `import * as sqlite from 'hoody-sdk/sqlite'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.sqlite.databases.create()` returns `Promise<SqliteDatabasesCreateResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper whose Returns says `by page`, `by offset` or `by cursor` reads on from the page, offset or cursor you pass (without one: the first page, offset 0, or where `x` starts with no cursor), while `x` itself fetches one page. `xAll` collects every item; `xIterator` yields the same items one per step and fetches the next page on demand. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.sqlite.kv`: clearTtl, decrement, delete, deleteMany, exists, get, getEntry, getMany, getSnapshot, increment, list, listAll, listChanges, listChangesAll, listChangesIterator, listHistory, listIterator, rollback, set, setMany, setTtl, streamChanges, read
- `client.sqlite.databases`: create, delete, list, runMaintenance
- `client.sqlite.kv.table`: compareSnapshots, getSnapshot, rollback
- `client.sqlite.sql`: queryReadOnly, runTransaction, query, run
- `client.sqlite.kv.arrays`: pop, push, remove
- `client.sqlite.history`: clear, delete, getStats, list, listAll, listIterator
- `client.sqlite.kit`: getCacheStats, getHealth

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section when the name is there, else in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database file path |
| `table` | query | Custom table name |
| `idempotencyKey` | header `Idempotency-Key` | Replays the stored response for a repeat of the same key. By default a receipt is kept for at most 24 h; the oldest are evicted early when the per-database receipt count or size budget is exceeded. The time and both budgets are configurable. After eviction a retry with the same key is applied again. |
| `create_db_if_missing` | query | Create database file if it is missing. The legacy alias `auto_create` is still accepted and means the same thing; the two must agree when both are sent. |
| `timeout` | query | Deadline for this request, in whole seconds, clamped to [1, 300]. Once it passes, a long operation stops at its next checkpoint rather than being cut off mid-step; a step already running, such as a filesystem scan or a wait for another writer, finishes first. A request that has not finished by then answers 503 REQUEST_TIMEOUT, except that a write which has already committed still returns its success. A value that is not a whole number is ignored and the default applies. This is a server-side deadline, not a client transport timeout. Omitted, the server default applies (30 seconds unless the deployment overrides it). |

### `client.sqlite.kv` (24) — Key-value store

**Shared parameters of `client.sqlite.kv`:**

| Parameter | In | Description |
|---|---|---|
| `key` | path | Key name. A / in it stands as %2F in the address |
| `history` | query | Store this write's value in history; false records only that the write happened, not what it wrote |
| `ifMatch` | header `If-Match` | Applies the write only if the key's current ETag matches. |
| `queryHistory` | header `X-Hoody-History` | skip: leave this read out of the query history. Writes are always recorded. |

#### `clearTtl` — Remove a key's TTL

```typescript
client.sqlite.kv.clearTtl(key: string, options: { db: string; table?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

**HTTP:** `POST /api/v1/sqlite/kv/{key}/persist`
**CLI:** `hoody kv ttl clear <key> --db <db>`

---

#### `decrement` — Atomic decrement

```typescript
client.sqlite.kv.decrement(key: string, options: { db: string; table?: string; delta?: number; path?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `delta` | query | Amount to decrement: a positive integer; the operation sets the direction |
| `path` | query | JSON path to nested numeric value |

**HTTP:** `POST /api/v1/sqlite/kv/{key}/decr`
**CLI:** `hoody kv decrement <key> --db <db>`

---

#### `delete` — Delete key

```typescript
client.sqlite.kv.delete(key: string, options: { db: string; table?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database file path or directory |

**HTTP:** `DELETE /api/v1/sqlite/kv/{key}`
**CLI:** `hoody kv delete <key> --db <db>`

---

#### `deleteMany` — Batch delete multiple keys

```typescript
client.sqlite.kv.deleteMany(data: SqliteKvDeleteManyRequest, options: { db: string; table?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `kvBatchDeleteRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/kv/batch/delete`
**CLI:** `hoody kv batch delete --db <db>`

---

#### `exists` — Whether `key` exists: true, or false when the kit answers 404.

```typescript
client.sqlite.kv.exists(key: string, options: KvExistsOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<boolean>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `get` — Get value by key

```typescript
client.sqlite.kv.get(key: string, options: { db: string; table?: string; path?: string; at_timestamp?: number; rebuild?: boolean; timeout?: number; ifNoneMatch?: string; queryHistory?: string })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database file path or directory |
| `path` | query | JSON path for nested value extraction. The extracted value is returned as JSON with an X-JSON-Path header; a path that does not exist in the value answers 404. Ignored with at_timestamp. |
| `at_timestamp` | query | Unix timestamp. Returns the value the key held at that moment, in a JSON envelope instead of the current value. The value is reconstructed from the key's recorded history. When no recorded write establishes it, the current value is returned if it was already in place at that moment: with op_number 0 when the key has recorded history, and without op_number or op_timestamp when it has none (for example, a key written through SQL). A write made with history=false that leaves the value at that moment unknown answers 409 TIME_TRAVEL_CHAIN_GAP. 0 or omitted reads the current value; a time in the future is rejected with 400. A directory (directory mode) is rejected with 400 in this mode. |
| `rebuild` | query | Directory mode only: clear the directory's cached file information (this directory only, not its subdirectories), then read the key. Ignored with at_timestamp. |
| `ifNoneMatch` | header `If-None-Match` | Answers 304 while the key's current ETag matches. |

**Returns:** `Promise<(ApiResponse<ArrayBuffer> | SqliteKvGetResponse) & { etag?: string }>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/sqlite/kv/{key}`
**CLI:** `hoody kv get <key> --db <db>`

---

#### `getEntry` — Get a key's entry

```typescript
client.sqlite.kv.getEntry(key: string, options: { db: string; table?: string; timeout?: number; ifNoneMatch?: string; queryHistory?: string })
```

| Parameter | In | Description |
|---|---|---|
| `ifNoneMatch` | header `If-None-Match` | Answers 304 while the key's current ETag matches. |

**HTTP:** `GET /api/v1/sqlite/kv/{key}/entry`
**CLI:** `hoody kv entry get <key> --db <db>`

---

#### `getMany` — Batch get multiple keys

```typescript
client.sqlite.kv.getMany(data: SqliteKvGetManyRequest, options: { db: string; table?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `kvBatchGetRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/kv/batch/get`
**CLI:** `hoody kv batch get --db <db> --keys <keys>`

---

#### `getSnapshot` — Get key snapshot at operation

```typescript
client.sqlite.kv.getSnapshot(key: string, options: { db: string; op_number: number; table?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `op_number` | query | Operation number to reconstruct from |

**HTTP:** `GET /api/v1/sqlite/kv/{key}/snapshot`
**CLI:** `hoody kv snapshots get <key> --db <db> --op-number <op-number>`

---

#### `increment` — Atomic increment

```typescript
client.sqlite.kv.increment(key: string, options: { db: string; table?: string; delta?: number; path?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `delta` | query | Amount to increment: a positive integer; the operation sets the direction |
| `path` | query | JSON path to nested numeric value |

**HTTP:** `POST /api/v1/sqlite/kv/{key}/incr`
**CLI:** `hoody kv increment <key> --db <db>`

---

#### `list` — List keys

```typescript
client.sqlite.kv.list(options: { db: string; table?: string; prefix?: string; limit?: number; offset?: number; after?: string; at_timestamp?: number; timeout?: number; queryHistory?: string })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database file path or directory |
| `prefix` | query | Filter keys by prefix |
| `limit` | query | Maximum number of results. Values above 1000 are treated as 1000; a negative value is rejected with 400. 0 returns an empty page, except with at_timestamp, where it means no limit |
| `offset` | query | Skip N results for pagination. Honoured for both the regular listing and the at_timestamp listing; results are ordered by key in both cases. A negative value is rejected with 400. Keys written or deleted between two requests shift later pages; use after to page without skipping or repeating keys (not available with at_timestamp) |
| `after` | query | Cursor: list only keys that sort after this one (byte order, exclusive). Pass the previous page's next_after; a key written or deleted elsewhere between two pages never makes another key be skipped or repeated. The value is used as given, so any string works, including a key that no longer exists. Combined with offset greater than 0 or with at_timestamp it is rejected with 400 |
| `at_timestamp` | query | Unix timestamp for time-travel LIST: returns the keys as they stood at that moment, in a different response envelope. 0 or omitted lists the current keys; a time in the future is rejected with 400. This listing pages by offset only: after is rejected with 400 and the response carries no next_after or has_more, so request limit and offset until an empty page, and check has_gaps and candidate_truncated. A directory (directory mode) is rejected with 400 in this mode |

**HTTP:** `GET /api/v1/sqlite/kv`
**CLI:** `hoody kv list --db <db>`

---

#### `listAll` — List keys (collect all pages)

```typescript
client.sqlite.kv.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<SqliteKvListResponse>[]>` — every item of `data.items`, by cursor. Each item is `KVListItem`. Leave out `at_timestamp` or set it to 0: a non-zero value selects the listing that pages by `offset` only, with no cursor, so the helper would return just the first page; page `list()` with `offset` instead.  |  **HTTP:** `GET /api/v1/sqlite/kv`
**CLI:** `hoody kv list --db <db>`

---

#### `listChanges` — List the changes of a KV table

```typescript
client.sqlite.kv.listChanges(options: { db: string; table?: string; since?: string; prefix?: string; limit?: number; wait?: number; include_values?: boolean; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database path |
| `table` | query | KV table name (default: kv_store) |
| `since` | query | Cursor to continue after (next_cursor of the previous page, or the cursor of an event). Omit to get the current cursor. |
| `prefix` | query | Only keys starting with this prefix |
| `limit` | query | Maximum events in the page (1-1000, default 100) |
| `wait` | query | Seconds to wait for the first event when there is none yet (0-60, default 0) |
| `include_values` | query | Attach the value to set/ttl events when it is still current, not expired and at most 256 KiB (otherwise value_omitted says why) |

**HTTP:** `GET /api/v1/sqlite/changes`
**CLI:** `hoody kv changes list --db <db>`

---

#### `listChangesAll` — List the changes of a KV table (collect all pages)

```typescript
client.sqlite.kv.listChangesAll(/* the arguments of listChanges */)
```

**Returns:** `Promise<Item<SqliteKvListChangesResponse>[]>` — every item of `data.events`, by cursor. Each item is `KVChangeEvent`.  |  **HTTP:** `GET /api/v1/sqlite/changes`
**CLI:** `hoody kv changes list --db <db>`

---

#### `listChangesIterator` — List the changes of a KV table (async iterator)

```typescript
client.sqlite.kv.listChangesIterator(/* the arguments of listChanges */)
```

**Returns:** `AsyncGenerator<Item<SqliteKvListChangesResponse>, void, unknown>` — one item of `data.events` per step, by cursor. Each item is `KVChangeEvent`.  |  **HTTP:** `GET /api/v1/sqlite/changes`
**CLI:** `hoody kv changes list --db <db>`

---

#### `listHistory` — Get key operation history

```typescript
client.sqlite.kv.listHistory(key: string, options: { db: string; table?: string; limit?: number; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `limit` | query | Maximum number of operations to return (0 → default 50, clamped to maximum 1000) |

**HTTP:** `GET /api/v1/sqlite/kv/{key}/history`
**CLI:** `hoody kv history list <key> --db <db>`

---

#### `listIterator` — List keys (async iterator)

```typescript
client.sqlite.kv.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<SqliteKvListResponse>, void, unknown>` — one item of `data.items` per step, by cursor. Each item is `KVListItem`. Leave out `at_timestamp` or set it to 0: a non-zero value selects the listing that pages by `offset` only, with no cursor, so the helper would return just the first page; page `list()` with `offset` instead.  |  **HTTP:** `GET /api/v1/sqlite/kv`
**CLI:** `hoody kv list --db <db>`

---

#### `rollback` — Rollback key operations

```typescript
client.sqlite.kv.rollback(key: string, options: { db: string; table?: string; steps?: number; expected_head?: number; preview_token?: string; force?: boolean; create_db_if_missing?: boolean; timeout?: number; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `steps` | query | Number of operations to undo, 1 to 50000 |
| `expected_head` | query | The op_number the caller saw as the key's newest history operation (GET /kv/{key}/history). When the newest operation is another one by the time the rollback runs, or the key has no history left, nothing is changed and the answer is 412 with the newest op_number in current_head (null when there is none). Op numbers are reused once a rollback removes the newest operations, so on its own this does not detect a rollback followed by the same number of new writes; preview_token does |
| `preview_token` | query | The preview_token of the key's history (GET /kv/{key}/history). When the key was written, or its history changed, after that read, nothing is changed and the answer is 412. It can be combined with expected_head |
| `force` | query | true runs the rollback without expected_head or preview_token, undoing whatever the newest operations are when it runs, including writes made after the caller's last read. Without it, a rollback that carries neither is refused with 428. A guard sent with force=true is still checked. Send it at most once |

**HTTP:** `POST /api/v1/sqlite/kv/{key}/rollback`
**CLI:** `hoody kv rollback <key> --db <db> --preview-token <preview-token>` (or `--expected-head <expected-head>` instead of `--preview-token`: one of them is required)

---

#### `set` — Set value for key

```typescript
client.sqlite.kv.set(key: string, data: SqliteKvSetRequest, options: { db: string; table?: string; path?: string; ttl?: number; ifValue?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; ifNoneMatch?: string; idempotencyKey?: string; contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database file path or directory |
| `path` | query | JSON path for nested value update |
| `ttl` | query | Time-to-live in seconds (SQLite mode only; a non-zero ttl against a directory-mode store is rejected with 400) |
| `ifValue` | query `if_match` | Compare-and-swap: write only if the key's current value equals this. Against a JSON value it is read as one JSON value and compared as a value: any spacing and key order, numbers as written (1 and 1.0 differ). Text that is not valid JSON is the string with that text, so v1 matches the stored string v1; a string whose text is itself JSON (such as 5 or true) is sent JSON-quoted. Against a text or binary value it compares byte for byte. SQLite mode only; rejected with 400 against a directory-mode store. Cannot be combined with an If-Match or If-None-Match header (400) |
| `ifNoneMatch` | header `If-None-Match` | Set to * to write only if the key does not exist yet (an expired key does not exist). Also honoured by a directory-mode store: the write is refused when the key's directory already holds a value file, and never replaces one, even one created by a concurrent KV writer. Any other value is refused with 400. |

**Body:** `any`

- … With Content-Type application/json (or any +json type) the body must be one complete JSON document, serialised exactly once: an object, array, number, boolean, null, or a string sent QUOTED ("hello", not hello). A string like "123" must be sent quoted too, or it is stored and read back as the number 123. A body that is not valid JSON is refused with 400 INVALID_JSON_VALUE. …

**HTTP:** `PUT /api/v1/sqlite/kv/{key}`
**CLI:** `hoody kv set <key> --db <db> --body <body>`

---

#### `setMany` — Batch set multiple keys

```typescript
client.sqlite.kv.setMany(data: SqliteKvSetManyRequest, options: { db: string; table?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `kvBatchSetRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/kv/batch/set`
**CLI:** `hoody kv batch set --db <db> --items <items>`

---

#### `setTtl` — Set a key's TTL

```typescript
client.sqlite.kv.setTtl(key: string, options: { db: string; ttl: number; table?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `ttl` | query | Seconds from now until the key expires; at least 1 |

**HTTP:** `POST /api/v1/sqlite/kv/{key}/expire`
**CLI:** `hoody kv ttl set <key> --db <db> --ttl <ttl>`

---

#### `streamChanges` — Stream the changes of a KV table

```typescript
client.sqlite.kv.streamChanges(options: { db: string; table?: string; since?: string; prefix?: string; include_values?: boolean; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database path |
| `table` | query | KV table name (default: kv_store) |
| `since` | query | Cursor to continue after; Last-Event-ID wins when both are sent |
| `prefix` | query | Only keys starting with this prefix |
| `include_values` | query | Attach small current values to set/ttl events (see GET /api/v1/sqlite/changes) |

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<SqliteKvStreamChangesFrames>>>`  |  **HTTP:** `GET /api/v1/sqlite/changes/stream`
**CLI:** `hoody kv changes stream --db <db>`

---

#### `read` — The value stored under `key`, as stored: parsed JSON, a string, or an ArrayBuffer for bytes.

```typescript
client.sqlite.kv.read<T = unknown>(key: string, options: KvReadOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<T>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `read` — `read({ db, key, ...options })`: the object form of `read(key, { db, ...options })`.

```typescript
client.sqlite.kv.read<T = unknown>(args: KvReadArgs, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<T>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.sqlite.databases` (4) — Database file lifecycle: create a database, list the databases in a directory, run maintenance

#### `create` — Create new SQLite database

```typescript
client.sqlite.databases.create(options: { path: string; init_kv?: boolean; kv_table?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db) |
| `init_kv` | query | Initialize KV store tables |
| `kv_table` | query | Custom KV table name |

**HTTP:** `POST /api/v1/sqlite/db/create`
**CLI:** `hoody db create --db <db>`

---

#### `delete` — Delete SQLite database

```typescript
client.sqlite.databases.delete(options: { db: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db) |

**HTTP:** `DELETE /api/v1/sqlite/db`
**CLI:** `hoody db delete --db <db>`

---

#### `list` — List databases in a directory

```typescript
client.sqlite.databases.list(options?: { dir?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `dir` | query | Absolute path of the directory to list |

**HTTP:** `GET /api/v1/sqlite/db/list`
**CLI:** `hoody db list`

---

#### `runMaintenance` — Run a database maintenance operation

```typescript
client.sqlite.databases.runMaintenance(data: SqliteDatabasesRunMaintenanceRequest, options: { db: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db) |
| `data` | body | Shape: `maintenanceRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/maintenance`
**CLI:** `hoody db maintenance run --db <db> --op <op>`

---

### `client.sqlite.kv.table` (3) — Whole-table operations

#### `compareSnapshots` — Compare table snapshots

```typescript
client.sqlite.kv.table.compareSnapshots(options: { db: string; from: number; to: number; table?: string; keys?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `from` | query | Starting timestamp (Unix seconds), at least 1 and earlier than to |
| `to` | query | Ending timestamp (Unix seconds), later than from and not in the future |
| `keys` | query | Comma-separated list of keys to compare (optional). When given, exactly these keys are reconstructed (duplicates collapsed) |

**HTTP:** `GET /api/v1/sqlite/kv/diff`
**CLI:** `hoody kv table snapshots compare --db <db> --from <from> --to <to>`

---

#### `getSnapshot` — Get table snapshot at timestamp

```typescript
client.sqlite.kv.table.getSnapshot(options: { db: string; timestamp: number; table?: string; limit?: number; prefix?: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `timestamp` | query | Unix timestamp (seconds) to reconstruct, at least 1 and not in the future |
| `limit` | query | Maximum number of keys to return. Values above 1000 are treated as 1000; 0 returns every key found. Either way key discovery is bounded: when it stops early, candidate_truncated is true and keys may be missing; narrow with prefix |
| `prefix` | query | Filter keys by prefix |

**HTTP:** `GET /api/v1/sqlite/kv/snapshot`
**CLI:** `hoody kv table snapshots get --db <db> --timestamp <timestamp>`

---

#### `rollback` — Rollback entire table

```typescript
client.sqlite.kv.table.rollback(data: SqliteKvTableRollbackRequest | undefined, options: { db: string; to_timestamp: number; table?: string; dry_run?: boolean; confirm?: string; force?: boolean; create_db_if_missing?: boolean; timeout?: number; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `to_timestamp` | query | Target timestamp (Unix seconds), at least 1 and not in the future |
| `dry_run` | query | Preview changes without applying |
| `confirm` | query | Must be 'yes' to execute actual rollback |
| `force` | query | true runs a real rollback without the preview_token of a dry run, rolling back whatever the covered keys hold when it runs, including writes made after any preview. Without it, a real run that carries no preview_token is refused with 428. A preview_token sent with force=true is still checked. A dry run never needs it. Send it at most once |
| `data` | body | Required: No (pass `undefined`). Shape: `kvTableRollbackRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/kv/rollback`
**CLI:** `hoody kv table rollback --db <db> --to-timestamp <to-timestamp> --preview-token <preview-token>`

---

### `client.sqlite.sql` (4) — Shareable read-only queries executed from a GET URL

#### `queryReadOnly` — Execute shareable SQL query

```typescript
client.sqlite.sql.queryReadOnly(options: { db: string; sql: string; timeout?: number; queryHistory?: string })
```

| Parameter | In | Description |
|---|---|---|
| `sql` | query | The SQL query, base64url-encoded (with or without = padding). Plain SQL text is also accepted |
| `queryHistory` | header `X-Hoody-History` | skip: leave this query out of the query history. |

**HTTP:** `GET /api/v1/sqlite/query`
**CLI:** `hoody db readonly query --db <db> --sql <sql>`

---

#### `runTransaction` — Execute SQL transaction

```typescript
client.sqlite.sql.runTransaction(data: SqliteSqlRunTransactionRequest, options: { db: string; create_db_if_missing?: boolean; timeout?: number; queryHistory?: string })
```

| Parameter | In | Description |
|---|---|---|
| `db` | query | Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db) |
| `queryHistory` | header `X-Hoody-History` | skip: leave this transaction out of the query history when every item is a single read (SELECT, WITH, VALUES or EXPLAIN without a write keyword, or a pragma read with no value). Any other transaction is recorded. |
| `data` | body | Shape: `request` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/db`
**CLI:** `hoody db transactions run --db <db> --transaction <transaction>`

---

#### `query` — Run one SQL statement that answers rows (a SELECT, or a write with RETURNING) and resolve to `{ rows, columns, truncated }`, no envelope.

```typescript
client.sqlite.sql.query<Row = Record<string, unknown>>(request: SqliteSqlRequest, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<SqliteQueryResult<Row>>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `run` — Run one SQL statement for its effect (CREATE, INSERT, UPDATE, DELETE) and resolve to `{ rowsUpdated }`, no envelope.

```typescript
client.sqlite.sql.run<Row = Record<string, unknown>>(request: SqliteSqlRequest, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<SqliteRunResult<Row>>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.sqlite.kv.arrays` (3) — Array value operations

**Shared parameters of `client.sqlite.kv.arrays`:**

| Parameter | In | Description |
|---|---|---|
| `key` | path | Key name. A / in it stands as %2F in the address |
| `history` | query | Store this write's value in history; false records only that the write happened, not what it wrote |
| `ifMatch` | header `If-Match` | Applies the write only if the key's current ETag matches. |
| `path` | query | JSON path to nested array |

#### `pop` — Remove from array end

```typescript
client.sqlite.kv.arrays.pop(key: string, options: { db: string; table?: string; path?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

**HTTP:** `POST /api/v1/sqlite/kv/{key}/pop`
**CLI:** `hoody kv arrays pop <key> --db <db>`

---

#### `push` — Append to array

```typescript
client.sqlite.kv.arrays.push(key: string, data: SqliteKvArraysPushRequest, options: { db: string; table?: string; path?: string; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

**Body:** `any`

- The value to append: one JSON value of any type (object, array, string, number, boolean or null). An array is appended as a single element, not spread. A body that is not valid JSON is refused with 400.

**HTTP:** `POST /api/v1/sqlite/kv/{key}/push`
**CLI:** `hoody kv arrays push <key> --db <db> --value <value>`

---

#### `remove` — Remove array element

```typescript
client.sqlite.kv.arrays.remove(key: string, data: SqliteKvArraysRemoveRequest | undefined, options: { db: string; table?: string; path?: string; index?: number; history?: boolean; create_db_if_missing?: boolean; timeout?: number; ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `index` | query | Array index to remove. Send this or a body value; with neither the request is a 400 |
| `data` | body | Required: No (pass `undefined`). Shape: `kvRemoveRequest` under Body schemas. |

**HTTP:** `POST /api/v1/sqlite/kv/{key}/remove`
**CLI:** `hoody kv arrays remove <key> --db <db> --index <index>` (or `--value <value>` instead of `--index`: one of them is required)

---

### `client.sqlite.history` (6) — Query execution history and statistics

#### `clear` — Clear query history

```typescript
client.sqlite.history.clear(options: { db: string; timeout?: number })
```

**HTTP:** `DELETE /api/v1/sqlite/history`
**CLI:** `hoody db history clear --db <db>`

---

#### `delete` — Delete history entry

```typescript
client.sqlite.history.delete(index: number, options: { db: string; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `index` | path | History entry ID |

**HTTP:** `DELETE /api/v1/sqlite/history/{index}`
**CLI:** `hoody db history delete <index> --db <db>`

---

#### `getStats` — Get history statistics

```typescript
client.sqlite.history.getStats(options: { db: string; timeout?: number })
```

**HTTP:** `GET /api/v1/sqlite/history/stats`
**CLI:** `hoody db history stats --db <db>`

---

#### `list` — Get query history

```typescript
client.sqlite.history.list(options: { db: string; limit?: number; offset?: number; timeout?: number })
```

| Parameter | In | Description |
|---|---|---|
| `limit` | query | Maximum number of entries to return (0 means the default; capped at 1000) |
| `offset` | query | Number of newest entries to skip |

**HTTP:** `GET /api/v1/sqlite/history`
**CLI:** `hoody db history list --db <db>`

---

#### `listAll` — Get query history (collect all pages)

```typescript
client.sqlite.history.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<SqliteHistoryListResponse>[]>` — every item of `data.history`, by offset. Each item is `QueryHistoryEntry`.  |  **HTTP:** `GET /api/v1/sqlite/history`
**CLI:** `hoody db history list --db <db>`

---

#### `listIterator` — Get query history (async iterator)

```typescript
client.sqlite.history.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<SqliteHistoryListResponse>, void, unknown>` — one item of `data.history` per step, by offset. Each item is `QueryHistoryEntry`.  |  **HTTP:** `GET /api/v1/sqlite/history`
**CLI:** `hoody db history list --db <db>`

---

### `client.sqlite.kit` (2) — Liveness and observability snapshots

#### `getCacheStats` — Cache health snapshot

```typescript
client.sqlite.kit.getCacheStats()
```

**HTTP:** `GET /api/v1/sqlite/health/cache`
**CLI:** `hoody db cache stats`

---

#### `getHealth` — Health check

```typescript
client.sqlite.kit.getHealth(options?: { verbose?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `verbose` | query | Return the full snapshot. Without it the response carries the status field alone; with it, service identity, the features list, process memory and file-descriptor counters, and the cache and counter snapshots are included |

**HTTP:** `GET /api/v1/sqlite/health`
**CLI:** `hoody db health`


### Body schemas

- `kvBatchDeleteRequest` — `{ items: kvBatchDeleteItem[], keys: string[] }`
  - `items` — Keys to delete, each with an optional if_match condition. 1-100 entries. Send keys or items, not both.
  - `keys` — Keys to delete. 1-100 entries; no entry may be empty or whitespace-only. Send keys or items, not both.
- `kvBatchGetRequest` — `{ keys*: string[] }`
- `kvBatchSetRequest` — `{ items*: kvBatchSetItem[] }`
- `request` — `{ blobFormat: string, resultFormat: string, transaction*: requestItem[] }`
  - `blobFormat` — How BLOB values in result rows are written: "object" (any case) writes each BLOB as an object {"value_base64": "<standard base64>"}, so it cannot be mistaken for TEXT; any other value, or none, writes it as a plain base64 string. NULL stays null in both.
- `maintenanceRequest` — `{ dest_path: string, op*: "wal_checkpoint_truncate" | "vacuum_into" | "quick_check" | "reset_changes" | "restore", src_path: string }`
  - `dest_path` — Destination file for vacuum_into. Required for that operation and ignored by the others. Jailed like the db parameter, and it must not already exist.
  - `src_path` — Source file for restore: an existing SQLite database, such as a vacuum_into copy. Required for that operation and ignored by the others. Jailed like the db parameter, and it must not be the database itself. It is only read.
- `kvRemoveRequest` — `{ value: any }`
  - `value` — Remove the first element equal to this value. Any JSON value; an explicit null removes the first null element, which is not the same as leaving value out. Ignored when the index parameter is set. Without index, value is required.
- `kvTableRollbackRequest` — `{ exclude_keys: string[], keys: string[], preview_token: string }`
  - `exclude_keys` — Keys to leave untouched. Applied after keys. At most 10000 entries; more is rejected with 413.
  - `keys` — Keys to roll back. Omit or leave empty to roll back the whole table. At most 10000 entries; more is rejected with 413.
  - `preview_token` — The preview_token of an earlier dry run, with the same to_timestamp, keys and exclude_keys. … A real run without it is refused with 428 unless force=true is sent. null or an empty string is a 400. In the SDK, null or '' throws ValidationError before any request; leave it out to send no guard.
- `kvBatchDeleteItem` — `{ if_match: string, key*: string }`
  - `if_match` — Delete this key only if its current ETag is one of these (a comma-separated list of strong entity-tags, as in the If-Match header), or "*" for "the key exists". Checked for every item before any key is deleted; one failure fails the whole batch with 412.
  - `key` — Key to delete. Must not be empty or whitespace-only.
- `kvBatchSetItem` — `{ content_type: string, if_match: string, if_none_match: string, key*: string, ttl: int, value*: string }`
  - `if_match` — Write this item only if the key exists and its current ETag is one of these (a comma-separated list of strong entity-tags, as in the If-Match header), or "*" for "the key exists". Checked for every item before any is written; one failure fails the whole batch with 412.
  - `if_none_match` — "*" to write this item only if the key does not exist (or has expired). Any other value is rejected with 400. Checked for every item before any is written; one failure fails the whole batch with 412.
  - `key` — Key to write. Must not be empty or whitespace-only.
  - `ttl` — Lifetime in seconds from now. 0 or omitted stores without expiry; negative is rejected.
  - `value` — Value to store. An item without it (or with null) is refused with 400 and nothing of the batch is written; send "" to store an empty value.
- `requestItem` — `{ noFail: bool, query: string, statement: string, values: (string|null | number | bool)[]|null | object, valuesBatch: ((string|null | number | bool)[]|null | object)[]|null, sql: string, params: (string|null | number | bool)[]|null | object }`
  - One transaction item: SQL in `query` or `statement` (alias `sql`), exactly one of them; bind values in `values` (alias `params`) or `valuesBatch`; and `noFail`. Any other key is refused with 400 UNKNOWN_FIELD.
  - `values` — … Elements must be JSON scalars (string, number, boolean, null); numbers must fit int64/float64 (else 400). A nested array or object cannot be bound: the request fails with 400 SQL_BIND_ERROR, or, for an item with noFail, that item reports the error and the rest of the request goes on. The values must fit the statement: an array holds one entry per positional slot (each ? takes the next slot, ?NNN and $NNN name slot NNN), an object one key per distinct name. …
  - `params` — Alias for `values`. Sending both is accepted when they hold the same value; different contents are refused with 400 VALUES_CONFLICT, and an explicit null counts as a value.

