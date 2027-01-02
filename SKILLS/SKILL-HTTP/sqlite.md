> _**HTTP skill · `sqlite` namespace** · ~10,003 tokens · hoody-sdk v1.0.13_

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

- Absolute paths outside `/hoody/databases` are accepted on a standard computer, and the kit runs as root, so whoever has the kit URL can read and change every database on the computer, unless the computer's proxy rules ask for a credential. A login inside your app does not change that: before real people's data goes in, close the tools (`SKILL-HTTP.md`, "How to gate", "Close the tools, open nothing wider").

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

All blocks use these variables (`P`, `C`, `N`: project id, computer id, server name):

```bash
KIT="https://${P}-${C}-sqlite-1.${N}.computers.hoody.com/api/v1/sqlite"
DB=/hoody/databases/app.db
DBQ=$(jq -rn --arg s "$DB" '$s|@uri')      # the path URL-encoded, for every ?db=
```

The blocks below overwrite and delete keys and rows: try them in a new database of your own, never in one already in use.

### 1. SQL: create, write, read

**The database is for an app that runs as `user`?** Let the app create the file itself, then use its full path here: a database created here belongs to root, and that app cannot open it.

A bare name (`app`) means `/hoody/databases/app.db`. The items of one call are one transaction: one fails, none is kept. Use `query` for reads and `statement` for everything else, and give values apart from the SQL (`?`), never pasted into it.

```bash
curl -sSf -X POST "$KIT/db?db=$DBQ&create_db_if_missing=true" -H 'Content-Type: application/json' --data '{"transaction":[
  {"statement":"CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT)"},
  {"statement":"INSERT INTO customers (name, phone) VALUES (?, ?)","values":["Ada","0171 000"]}]}'
curl -sSf -G "$KIT/query" --data-urlencode "db=$DB" --data-urlencode 'sql=SELECT id, name, phone FROM customers ORDER BY name' | jq '.resultSet'      # one SELECT, no semicolon
curl -sSf -X POST "$KIT/db?db=$DBQ" -H 'Content-Type: application/json' \
  --data '{"transaction":[{"query":"SELECT * FROM customers WHERE name = ?","values":["Ada"]}]}' | jq '.results[0].resultSet'      # a read with values
```

**A read returns at most 10 000 rows** (`truncated: true` when there were more): page with `LIMIT` and `OFFSET`. Many rows with one statement: an item with `"valuesBatch":[["Bob","1"],["Eve","2"]]` instead of `values`.

### 2. Keep a value under a key

An app that runs as `user` cannot open a database created here (workflow 1, first line).

```bash
curl -sSf -X PUT "$KIT/kv/profile?db=$DBQ&create_db_if_missing=true" -H 'Content-Type: application/json' --data '{"name":"Ada","prefs":{"theme":"dark"}}'
curl -sSf "$KIT/kv/profile?db=$DBQ"
curl -sSf "$KIT/kv/profile?db=$DBQ&path=prefs.theme"      # one field: "dark"
curl -sSf -X PUT "$KIT/kv/profile?db=$DBQ&path=prefs.theme" -H 'Content-Type: application/json' --data '"light"'      # changes only that field
curl -sSf -X PUT "$KIT/kv/session:alex?db=$DBQ&ttl=60" -H 'Content-Type: application/json' --data '{"user":"alex"}'      # gone after 60 seconds
curl -sSf "$KIT/kv?db=$DBQ&prefix=session:"
curl -sSf -X DELETE "$KIT/kv/session:alex?db=$DBQ"      # a missing key is 404
```
Send `Content-Type: application/json` with JSON: without it the value is stored as `application/octet-stream`.

A set without a `ttl` removes the expiry the key had; setting one field keeps it.

### 3. Counters and lists that many writers change

One call reads and writes in one step, so no count is lost. Never read, add and set.

```bash
curl -sSf -X POST "$KIT/kv/visits/incr?db=$DBQ&create_db_if_missing=true&delta=1"      # makes the key on the first call; /decr goes down
curl -sSf "$KIT/kv/visits?db=$DBQ"
curl -sSf -X POST "$KIT/kv/queue/push?db=$DBQ" -H 'Content-Type: application/json' --data '{"job":7}'
curl -sSf -X POST "$KIT/kv/queue/pop?db=$DBQ"      # takes the last element, the newest one
```

The delta is a positive integer (else `400`). A call you repeat after a lost answer counts twice, unless both carry the same `Idempotency-Key` header (remembered for 24 hours by default, sometimes less). To let a key that exists vanish after a day: `POST $KIT/kv/visits/expire?db=$DBQ&ttl=86400`.

### 4. Change a value only if nobody else did

The expected value goes along; if the key holds another one by then, the answer is `412` and nothing changes: read again.

```bash
CUR=$(curl -sSf "$KIT/kv/config?db=$DBQ") &&
curl -sSf -X PUT "$KIT/kv/config?db=$DBQ&if_match=$(jq -rn --arg s "$CUR" '$s|@uri')" -H 'Content-Type: application/json' --data '{"version":2}'
curl -sSf -X PUT "$KIT/kv/config?db=$DBQ" -H 'If-None-Match: *' -H 'Content-Type: application/json' --data '{"version":1}'      # instead of the lines above, for a key that does not exist yet
```
The query `if_match` compares the value, the header `If-Match` the ETag.

JSON is compared as a value (spacing and key order do not matter), but numbers as written: a stored `1.0` that comes back as `1` is refused.

### 5. Undo the last changes of a key

**The undone writes leave the history too, with no way back.** Look first, then send along what you saw: if the key was written meanwhile, the answer is `412` and nothing changes; look again.

```bash
H=$(curl -sSf "$KIT/kv/config/history?db=$DBQ&limit=10") &&      # newest first
jq -c '.operations[] | {n: .op_number, op: .operation.op, new: (.operation.raw_new_value // "" | @base64d)}' <<<"$H" &&
HEAD=$(jq -r '.operations[0].op_number' <<<"$H") && TOKEN=$(jq -r '.preview_token // empty | @uri' <<<"$H")
# Only after the person's yes to what gets lost, from the list. Here the last 2 changes:
# curl -sSf -X POST "$KIT/kv/config/rollback?db=$DBQ&steps=2&expected_head=$HEAD${TOKEN:+&preview_token=$TOKEN}" && curl -sSf "$KIT/kv/config?db=$DBQ"
```

The list shows 50 changes unless you ask for more (at most 1000). Without a guard the rollback is refused with `428`. The head compares only the newest number, and numbers are used again after a rollback; the token catches that too.

### 6. Set all keys back to a time, or see the past

**Every later write to these keys is undone and leaves the history, with no way back.** Preview first; times are Unix seconds.

```bash
T=$(date -d '2026-12-24 18:00 UTC' +%s)
curl -sSf "$KIT/kv/config?db=$DBQ&at_timestamp=$T"                                           # one key at that time
curl -sSf "$KIT/kv/diff?db=$DBQ&from=$T&to=$(date +%s)" | jq '.stats, .changes'              # what changed since
PV=$(curl -sSf -X POST "$KIT/kv/rollback?db=$DBQ&to_timestamp=$T&dry_run=true") && echo "$PV"      # body {"keys":[...]} or {"exclude_keys":[...]} for a part
# Only after the person's yes to that preview, with the same time and keys (the token goes into the body, confirm into the query):
# curl -sSf -X POST "$KIT/kv/rollback?db=$DBQ&to_timestamp=$T&confirm=yes" -H 'Content-Type: application/json' --data "$(jq '{preview_token}' <<<"$PV")"
```

A `412` means the run would now differ from the preview: preview again. Without the token it is refused with `428`.

### 7. Many keys in one call

At most 100 per call, each call one transaction. **Every `value` is a string:** write an object as JSON text and give its `content_type`, or it comes back as bytes.

```bash
curl -sSf -X POST "$KIT/kv/batch/set?db=$DBQ" -H 'Content-Type: application/json' --data '{"items":[
  {"key":"u:1","value":"{\"name\":\"alice\"}","content_type":"application/json"},
  {"key":"u:2","value":"{\"name\":\"bob\"}","content_type":"application/json","ttl":3600}]}'
curl -sSf -X POST "$KIT/kv/batch/get?db=$DBQ" -H 'Content-Type: application/json' --data '{"keys":["u:1","u:2"]}'
curl -sSf -X POST "$KIT/kv/batch/delete?db=$DBQ" -H 'Content-Type: application/json' --data '{"keys":["u:1","u:2"]}'      # missing keys are no error
```

In the answer of the read, `results` holds `null` for a missing key, `{content_type, value}` for JSON, else `{content_type, value_base64}`; a key that could not be read is `{error}`.

### 8. Back up, check, restore or delete a database

On a standard computer the copy made here belongs to root, and `user` cannot read it. Opening a database through this kit, for a backup too, can also switch it to WAL for good and put `-wal` and `-shm` files beside it. For an app's own database that should stay as it is, or a copy that `user` can read, run this as `user` in a terminal instead, with the full path of the file the app really uses and a new name for the copy: `sqlite3 -readonly <file> "VACUUM INTO '/home/user/app-backup.db'"` (without `-readonly` a wrong path makes an empty database and copies that).

```bash
curl -sS --fail-with-body -X POST "$KIT/maintenance?db=$DBQ" -H 'Content-Type: application/json' \
  -d '{"op":"vacuum_into","dest_path":"/hoody/databases/app-backup.db"}'      # a copy; 409: that file exists already, take another name
curl -sS --fail-with-body -X POST "$KIT/maintenance?db=$DBQ" -H 'Content-Type: application/json' -d '{"op":"quick_check"}'      # result "ok": not damaged
# Back up first, say what came since the copy, and wait for the yes. Replaces ALL that is in the database with the copy:
# curl -sS --fail-with-body -X POST "$KIT/maintenance?db=$DBQ" -H 'Content-Type: application/json' -d '{"op":"restore","src_path":"/hoody/databases/app-backup.db"}'
# No undo:
# curl -sSf -X DELETE "$KIT/db?db=$DBQ"
```

- **The delete has no undo.** It removes the file and its `-wal`, `-shm` and `-journal` files: show its name, size and age and wait for the yes, also for a database you made.
- **A restore loses everything written since the copy was made.** "Go back to my last backup": name what came since then and would disappear, wait for the yes, and keep the present database as a copy under another name. Several backups: let the person choose. "Check my backup": create a new, empty database beside the live one (`POST /api/v1/sqlite/db/create`; a restore into a missing one is a 404), restore the copy into that and compare the two. Do not copy a file over a database in use instead: it is not read consistently.
- **A big database takes longer than the usual 30 seconds.** Add `&timeout=300` (seconds, the most the service takes) and let your client wait longer than that. No answer does not mean not done: look for the copy and check it before you make another, and **never repeat a restore before you know that the first one did nothing**: a second one throws away what was written since.
- Check with `quick_check` as above, not with a `PRAGMA` sent as SQL: on a database with a full-text index that one can report damage where there is none.

## Quirks & gotchas

- **Never give a person a URL of this kit, also not a `/query` one:** whoever has it can read and change every database on the computer. Write the rows into your reply or hand over a file. The kit checks no credential of its own; the computer's proxy rules do (401 or 403 without the credential they ask for, see `SKILL-HTTP.md § Kit URLs as credentials`).
- **Paths.** A bare name (also `./app`) is `/hoody/databases/app.db`. Any other relative path (`data/app.db`) is refused. `~` means `/root`, not `/home/user`. `:memory:` and a symlink as the file itself are refused.
- **An absolute folder instead of a file** makes the key-value calls keep each key as a file in it (directory mode); only get, set, delete, exists and list work there, without expiry, idempotency key or compare-and-swap (a set takes only `If-None-Match: *`). Its own `.hoody_sqlite/cache.db` can be neither created nor deleted as a database (`400 INVALID_DB_PATH`).
- **Transaction items carry exactly one of `"query"` or `statement`** (`sql` is another name for `statement`). A `statement` answers `rowsUpdated`, or rows when its SQL produces them (`RETURNING`); with `valuesBatch` only `rowsUpdatedBatch`, one count per row. `values` and `valuesBatch` exclude each other, and a `"query"` takes no `valuesBatch`. Limits: 10k items, 100k rows per `valuesBatch`, 1M rows in all.
- **`"noFail": true` on an item goes on after it fails:** the call answers `200` and that item `{ "success": false, "error", "code" }`. With `valuesBatch`, rows whose values do not fit are left out and listed in `rowErrors` while `success` stays `true`, so look at it. A conflict that rolls back the transaction itself (`INSERT OR ROLLBACK`, `RAISE(ROLLBACK)`) still ends the call with `409` and nothing kept.
- **The read-only query takes one SELECT, or a WITH without a write word.** Any PRAGMA, VACUUM, ATTACH and any `;` are refused, a trailing one or one inside a text included. The SQL may also be URL-safe base64. It stops at 10 000 rows, like a `"query"` item.
- A value is stored as the bytes you send, with the request's `Content-Type`. A change of one field (`path`) must be valid JSON (`400 Invalid JSON value`) and is refused on a key that holds something other than JSON (`400 Nested SET requires JSON content-type`); a missing or mistyped key is created with only that field.
- `POST …/kv/{key}/remove` takes the body `{"value": <any>}` (the first element equal to it) or the query `index`.
- `auto_create` is another name for `create_db_if_missing`; both with different values are `400 conflicting flags: create_db_if_missing and auto_create must match`.
- **History is on by default.** A write with `history=false` records only that it happened: it shows as `UNRECORDED`, and reads of the past or rollbacks that need it answer `409 TIME_TRAVEL_CHAIN_GAP`; the reads of a whole table leave such keys out and name them in `gap_keys`. `candidate_truncated: true` means the scan stopped at its cap, so keys may be missing. At most 50 000 changes per key can be replayed.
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

**Param notes for every section** (a parameter named here means this wherever a row lists it, unless its own section says otherwise):

- `timeout` — Deadline for this request, in whole seconds, clamped to [1, 300]. Once it passes, a long operation stops at its next checkpoint rather than being cut off mid-step; a step already running, such as a filesystem scan or a wait for another writer, finishes first. A request that has not finished by then answers 503 REQUEST_TIMEOUT, except that a write which has already committed still returns its success. A value that is not a whole number is ignored and the default applies. This is a server-side deadline, not a client transport timeout. Omitted, the server default applies (30 seconds unless the deployment overrides it).
- `db` — Database file path
- `table` — Custom table name
- `Idempotency-Key` — Replays the stored response for a repeat of the same key. By default a receipt is kept for at most 24 h; the oldest are evicted early when the per-database receipt count or size budget is exceeded. The time and both budgets are configurable. After eviction a retry with the same key is applied again.
- `create_db_if_missing` — Create database file if it is missing. The legacy alias `auto_create` is still accepted and means the same thing; the two must agree when both are sent.

### `databases` (4) — Database file lifecycle: create a database, list the databases in a directory, run maintenance

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/sqlite/db/create` | Create new SQLite database | `?path*` `?init_kv` `?kv_table` `?timeout` |
| `DELETE /api/v1/sqlite/db` | Delete SQLite database | `?db*` `?timeout` |
| `GET /api/v1/sqlite/db/list` | List databases in a directory | `?dir` `?timeout` |
| `POST /api/v1/sqlite/maintenance` | Run a database maintenance operation | `?db*` `?timeout` `body*:sqlite_main.maintenanceRequest` |

**Param notes:**

- `path` / `db` — Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db)
- `init_kv` — Initialize KV store tables
- `kv_table` — Custom KV table name
- `dir` — Absolute path of the directory to list

### `history` (4) — Query execution history and statistics

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/sqlite/history` | Clear query history | `?db*` `?timeout` |
| `DELETE /api/v1/sqlite/history/{index}` | Delete history entry | `?db*` `?timeout` |
| `GET /api/v1/sqlite/history/stats` | Get history statistics | `?db*` `?timeout` |
| `GET /api/v1/sqlite/history` | Get query history | `?db*` `?limit` `?offset` `?timeout` |

**Param notes:**

- `limit` — Maximum number of entries to return (0 means the default; capped at 1000)
- `offset` — Number of newest entries to skip

### `kit` (2) — Liveness and observability snapshots

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/sqlite/health/cache` | Cache health snapshot |  |
| `GET /api/v1/sqlite/health` | Health check | `?verbose` |

**Param notes:**

- `verbose` — Return the full snapshot. Without it the response carries the status field alone; with it, service identity, the features list, process memory and file-descriptor counters, and the cache and counter snapshots are included

### `kv` (18) — Key-value store

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/sqlite/kv/{key}/persist` | Remove a key's TTL | `?db*` `?table` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `POST /api/v1/sqlite/kv/{key}/decr` | Atomic decrement | `?db*` `?table` `?delta` `?path` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `DELETE /api/v1/sqlite/kv/{key}` | Delete key | `?db*` `?table` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `POST /api/v1/sqlite/kv/batch/delete` | Batch delete multiple keys | `?db*` `?table` `?history` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` `body*:sqlite_main.kvBatchDeleteRequest` |
| `HEAD /api/v1/sqlite/kv/{key}` | Check if key exists | `?db*` `?table` `H:If-None-Match` `?timeout` |
| `GET /api/v1/sqlite/kv/{key}` | Get value by key | `?db*` `?table` `?path` `?at_timestamp` `?rebuild` `H:If-None-Match` `H:X-Hoody-History` `?timeout` |
| `GET /api/v1/sqlite/kv/{key}/entry` | Get a key's entry | `?db*` `?table` `H:If-None-Match` `H:X-Hoody-History` `?timeout` |
| `POST /api/v1/sqlite/kv/batch/get` | Batch get multiple keys | `?db*` `?table` `?timeout` `body*:sqlite_main.kvBatchGetRequest` |
| `GET /api/v1/sqlite/kv/{key}/snapshot` | Get key snapshot at operation | `?db*` `?table` `?op_number*` `?timeout` |
| `POST /api/v1/sqlite/kv/{key}/incr` | Atomic increment | `?db*` `?table` `?delta` `?path` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `GET /api/v1/sqlite/kv` | List keys | `?db*` `?table` `?prefix` `?limit` `?offset` `?after` `?at_timestamp` `H:X-Hoody-History` `?timeout` |
| `GET /api/v1/sqlite/changes` | List the changes of a KV table | `?db*` `?table` `?since` `?prefix` `?limit` `?wait` `?include_values` `?timeout` |
| `GET /api/v1/sqlite/kv/{key}/history` | Get key operation history | `?db*` `?table` `?limit` `?timeout` |
| `POST /api/v1/sqlite/kv/{key}/rollback` | Rollback key operations | `?db*` `?table` `?steps` `?expected_head` `?preview_token` `?force` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `PUT /api/v1/sqlite/kv/{key}` | Set value for key | `?db*` `?table` `?path` `?ttl` `?if_match` `?history` `?create_db_if_missing` `H:If-Match` `H:If-None-Match` `H:Idempotency-Key` `?timeout` `body*:application/json,application/octet-stream,text/plain` |
| `POST /api/v1/sqlite/kv/batch/set` | Batch set multiple keys | `?db*` `?table` `?history` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` `body*:sqlite_main.kvBatchSetRequest` |
| `POST /api/v1/sqlite/kv/{key}/expire` | Set a key's TTL | `?db*` `?table` `?ttl*` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `GET /api/v1/sqlite/changes/stream` | Stream the changes of a KV table | `?db*` `?table` `?since` `?prefix` `?include_values` `H:Last-Event-ID` |

**Param notes:**

- `key` — Key name. A / in it stands as %2F in the address
- `history` — Store this write's value in history; false records only that the write happened, not what it wrote
- `If-Match` — Applies the write only if the key's current ETag matches.
- `delta` — Amount to decrement: a positive integer; the operation sets the direction _(on `POST /api/v1/sqlite/kv/{key}/decr`)_
- `path` — JSON path to nested numeric value _(on `POST /api/v1/sqlite/kv/{key}/decr`, `POST /api/v1/sqlite/kv/{key}/incr`)_
- `db` — Database file path or directory _(on `DELETE /api/v1/sqlite/kv/{key}`, `HEAD /api/v1/sqlite/kv/{key}`, `GET /api/v1/sqlite/kv/{key}` +2 more)_
- `If-None-Match` — Answers 304 while the key's current ETag matches. _(on `HEAD /api/v1/sqlite/kv/{key}`, `GET /api/v1/sqlite/kv/{key}`, `GET /api/v1/sqlite/kv/{key}/entry`)_
- `path` — JSON path for nested value extraction. The extracted value is returned as JSON with an X-JSON-Path header; a path that does not exist in the value answers 404. Ignored with at_timestamp. _(on `GET /api/v1/sqlite/kv/{key}`)_
- `at_timestamp` — Unix timestamp. Returns the value the key held at that moment, in a JSON envelope instead of the current value. The value is reconstructed from the key's recorded history. When no recorded write establishes it, the current value is returned if it was already in place at that moment: with op_number 0 when the key has recorded history, and without op_number or op_timestamp when it has none (for example, a key written through SQL). A write made with history=false that leaves the value at that moment unknown answers 409 TIME_TRAVEL_CHAIN_GAP. 0 or omitted reads the current value; a time in the future is rejected with 400. A directory (directory mode) is rejected with 400 in this mode. _(on `GET /api/v1/sqlite/kv/{key}`)_
- `rebuild` — Directory mode only: clear the directory's cached file information (this directory only, not its subdirectories), then read the key. Ignored with at_timestamp.
- `X-Hoody-History` — skip: leave this read out of the query history. Writes are always recorded.
- `op_number` — Operation number to reconstruct from
- `delta` — Amount to increment: a positive integer; the operation sets the direction _(on `POST /api/v1/sqlite/kv/{key}/incr`)_
- `prefix` — Filter keys by prefix _(on `GET /api/v1/sqlite/kv`)_
- `limit` — Maximum number of results. Values above 1000 are treated as 1000; a negative value is rejected with 400. 0 returns an empty page, except with at_timestamp, where it means no limit _(on `GET /api/v1/sqlite/kv`)_
- `offset` — Skip N results for pagination. Honoured for both the regular listing and the at_timestamp listing; results are ordered by key in both cases. A negative value is rejected with 400. Keys written or deleted between two requests shift later pages; use after to page without skipping or repeating keys (not available with at_timestamp)
- `after` — Cursor: list only keys that sort after this one (byte order, exclusive). Pass the previous page's next_after; a key written or deleted elsewhere between two pages never makes another key be skipped or repeated. The value is used as given, so any string works, including a key that no longer exists. Combined with offset greater than 0 or with at_timestamp it is rejected with 400
- `at_timestamp` — Unix timestamp for time-travel LIST: returns the keys as they stood at that moment, in a different response envelope. 0 or omitted lists the current keys; a time in the future is rejected with 400. This listing pages by offset only: after is rejected with 400 and the response carries no next_after or has_more, so request limit and offset until an empty page, and check has_gaps and candidate_truncated. A directory (directory mode) is rejected with 400 in this mode _(on `GET /api/v1/sqlite/kv`)_
- `db` — Database path _(on `GET /api/v1/sqlite/changes`, `GET /api/v1/sqlite/changes/stream`)_
- `table` — KV table name (default: kv_store) _(on `GET /api/v1/sqlite/changes`, `GET /api/v1/sqlite/changes/stream`)_
- `since` — Cursor to continue after (next_cursor of the previous page, or the cursor of an event). Omit to get the current cursor. _(on `GET /api/v1/sqlite/changes`)_
- `prefix` — Only keys starting with this prefix _(on `GET /api/v1/sqlite/changes`, `GET /api/v1/sqlite/changes/stream`)_
- `limit` — Maximum events in the page (1-1000, default 100) _(on `GET /api/v1/sqlite/changes`)_
- `wait` — Seconds to wait for the first event when there is none yet (0-60, default 0)
- `include_values` — Attach the value to set/ttl events when it is still current, not expired and at most 256 KiB (otherwise value_omitted says why) _(on `GET /api/v1/sqlite/changes`)_
- `limit` — Maximum number of operations to return (0 → default 50, clamped to maximum 1000) _(on `GET /api/v1/sqlite/kv/{key}/history`)_
- `steps` — Number of operations to undo, 1 to 50000
- `expected_head` — The op_number the caller saw as the key's newest history operation (GET /kv/{key}/history). When the newest operation is another one by the time the rollback runs, or the key has no history left, nothing is changed and the answer is 412 with the newest op_number in current_head (null when there is none). Op numbers are reused once a rollback removes the newest operations, so on its own this does not detect a rollback followed by the same number of new writes; preview_token does
- `preview_token` — The preview_token of the key's history (GET /kv/{key}/history). When the key was written, or its history changed, after that read, nothing is changed and the answer is 412. It can be combined with expected_head
- `force` — true runs the rollback without expected_head or preview_token, undoing whatever the newest operations are when it runs, including writes made after the caller's last read. Without it, a rollback that carries neither is refused with 428. A guard sent with force=true is still checked. Send it at most once
- `path` — JSON path for nested value update _(on `PUT /api/v1/sqlite/kv/{key}`)_
- `ttl` — Time-to-live in seconds (SQLite mode only; a non-zero ttl against a directory-mode store is rejected with 400) _(on `PUT /api/v1/sqlite/kv/{key}`)_
- `if_match` — Compare-and-swap: write only if the key's current value equals this. Against a JSON value it is read as one JSON value and compared as a value: any spacing and key order, numbers as written (1 and 1.0 differ). Text that is not valid JSON is the string with that text, so v1 matches the stored string v1; a string whose text is itself JSON (such as 5 or true) is sent JSON-quoted. Against a text or binary value it compares byte for byte. SQLite mode only; rejected with 400 against a directory-mode store. Cannot be combined with an If-Match or If-None-Match header (400)
- `If-None-Match` — Set to * to write only if the key does not exist yet (an expired key does not exist). Also honoured by a directory-mode store: the write is refused when the key's directory already holds a value file, and never replaces one, even one created by a concurrent KV writer. Any other value is refused with 400. _(on `PUT /api/v1/sqlite/kv/{key}`)_
- `ttl` — Seconds from now until the key expires; at least 1 _(on `POST /api/v1/sqlite/kv/{key}/expire`)_
- `since` — Cursor to continue after; Last-Event-ID wins when both are sent _(on `GET /api/v1/sqlite/changes/stream`)_
- `include_values` — Attach small current values to set/ttl events (see GET /api/v1/sqlite/changes) _(on `GET /api/v1/sqlite/changes/stream`)_
- `Last-Event-ID` — Resumes the stream after this event id.

**Body shapes:**

- `PUT /api/v1/sqlite/kv/{key}` body — `any` — … With Content-Type application/json (or any +json type) the body must be one complete JSON document, serialised exactly once: an object, array, number, boolean, null, or a string sent QUOTED ("hello", not hello). A string like "123" must be sent quoted too, or it is stored and read back as the number 123. A body that is not valid JSON is refused with 400 INVALID_JSON_VALUE. …

### `kv.arrays` (3) — Array value operations

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/sqlite/kv/{key}/pop` | Remove from array end | `?db*` `?table` `?path` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` |
| `POST /api/v1/sqlite/kv/{key}/push` | Append to array | `?db*` `?table` `?path` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` `body*` |
| `POST /api/v1/sqlite/kv/{key}/remove` | Remove array element | `?db*` `?table` `?path` `?index` `?history` `H:If-Match` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` `body:sqlite_main.kvRemoveRequest` |

**Param notes:**

- `key` — Key name. A / in it stands as %2F in the address
- `path` — JSON path to nested array
- `history` — Store this write's value in history; false records only that the write happened, not what it wrote
- `If-Match` — Applies the write only if the key's current ETag matches.
- `index` — Array index to remove. Send this or a body value; with neither the request is a 400

**Body shapes:**

- `POST /api/v1/sqlite/kv/{key}/push` body — `any` — The value to append: one JSON value of any type (object, array, string, number, boolean or null). An array is appended as a single element, not spread. A body that is not valid JSON is refused with 400.

### `kv.table` (3) — Whole-table operations

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/sqlite/kv/diff` | Compare table snapshots | `?db*` `?table` `?from*` `?to*` `?keys` `?timeout` |
| `GET /api/v1/sqlite/kv/snapshot` | Get table snapshot at timestamp | `?db*` `?table` `?timestamp*` `?limit` `?prefix` `?timeout` |
| `POST /api/v1/sqlite/kv/rollback` | Rollback entire table | `?db*` `?table` `?to_timestamp*` `?dry_run` `?confirm` `?force` `H:Idempotency-Key` `?create_db_if_missing` `?timeout` `body:sqlite_main.kvTableRollbackRequest` |

**Param notes:**

- `from` — Starting timestamp (Unix seconds), at least 1 and earlier than to
- `to` — Ending timestamp (Unix seconds), later than from and not in the future
- `keys` — Comma-separated list of keys to compare (optional). When given, exactly these keys are reconstructed (duplicates collapsed)
- `timestamp` — Unix timestamp (seconds) to reconstruct, at least 1 and not in the future
- `limit` — Maximum number of keys to return. Values above 1000 are treated as 1000; 0 returns every key found. Either way key discovery is bounded: when it stops early, candidate_truncated is true and keys may be missing; narrow with prefix
- `prefix` — Filter keys by prefix
- `to_timestamp` — Target timestamp (Unix seconds), at least 1 and not in the future
- `dry_run` — Preview changes without applying
- `confirm` — Must be 'yes' to execute actual rollback
- `force` — true runs a real rollback without the preview_token of a dry run, rolling back whatever the covered keys hold when it runs, including writes made after any preview. Without it, a real run that carries no preview_token is refused with 428. A preview_token sent with force=true is still checked. A dry run never needs it. Send it at most once

### `sql` (2) — Shareable read-only queries executed from a GET URL

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/sqlite/query` | Execute shareable SQL query | `?db*` `?sql*` `H:X-Hoody-History` `?timeout` |
| `POST /api/v1/sqlite/db` | Execute SQL transaction | `?db*` `?create_db_if_missing` `H:X-Hoody-History` `?timeout` `body*:sqlite_main.request` |

**Param notes:**

- `sql` — The SQL query, base64url-encoded (with or without = padding). Plain SQL text is also accepted
- `X-Hoody-History` — skip: leave this query out of the query history. _(on `GET /api/v1/sqlite/query`)_
- `db` — Database path (absolute path, bare name, or ./name shorthand resolved to /hoody/databases/*.db) _(on `POST /api/v1/sqlite/db`)_
- `X-Hoody-History` — skip: leave this transaction out of the query history when every item is a single read (SELECT, WITH, VALUES or EXPLAIN without a write keyword, or a pragma read with no value). Any other transaction is recorded. _(on `POST /api/v1/sqlite/db`)_


### Body schemas

- `sqlite_main.kvBatchDeleteRequest` — `{ items: sqlite_main.kvBatchDeleteItem[], keys: string[] }`
  - `items` — Keys to delete, each with an optional if_match condition. 1-100 entries. Send keys or items, not both.
  - `keys` — Keys to delete. 1-100 entries; no entry may be empty or whitespace-only. Send keys or items, not both.
- `sqlite_main.kvBatchGetRequest` — `{ keys*: string[] }`
- `sqlite_main.kvBatchSetRequest` — `{ items*: sqlite_main.kvBatchSetItem[] }`
- `sqlite_main.request` — `{ blobFormat: string, resultFormat: string, transaction*: sqlite_main.requestItem[] }`
  - `blobFormat` — How BLOB values in result rows are written: "object" (any case) writes each BLOB as an object {"value_base64": "<standard base64>"}, so it cannot be mistaken for TEXT; any other value, or none, writes it as a plain base64 string. NULL stays null in both.
- `sqlite_main.maintenanceRequest` — `{ dest_path: string, op*: "wal_checkpoint_truncate" | "vacuum_into" | "quick_check" | "reset_changes" | "restore", src_path: string }`
  - `dest_path` — Destination file for vacuum_into. Required for that operation and ignored by the others. Jailed like the db parameter, and it must not already exist.
  - `src_path` — Source file for restore: an existing SQLite database, such as a vacuum_into copy. Required for that operation and ignored by the others. Jailed like the db parameter, and it must not be the database itself. It is only read.
- `sqlite_main.kvRemoveRequest` — `{ value: any }`
  - `value` — Remove the first element equal to this value. Any JSON value; an explicit null removes the first null element, which is not the same as leaving value out. Ignored when the index parameter is set. Without index, value is required.
- `sqlite_main.kvTableRollbackRequest` — `{ exclude_keys: string[], keys: string[], preview_token: string }`
  - `exclude_keys` — Keys to leave untouched. Applied after keys. At most 10000 entries; more is rejected with 413.
  - `keys` — Keys to roll back. Omit or leave empty to roll back the whole table. At most 10000 entries; more is rejected with 413.
  - `preview_token` — The preview_token of an earlier dry run, with the same to_timestamp, keys and exclude_keys. … A real run without it is refused with 428 unless force=true is sent. null or an empty string is a 400.
- `sqlite_main.kvBatchDeleteItem` — `{ if_match: string, key*: string }`
  - `if_match` — Delete this key only if its current ETag is one of these (a comma-separated list of strong entity-tags, as in the If-Match header), or "*" for "the key exists". Checked for every item before any key is deleted; one failure fails the whole batch with 412.
  - `key` — Key to delete. Must not be empty or whitespace-only.
- `sqlite_main.kvBatchSetItem` — `{ content_type: string, if_match: string, if_none_match: string, key*: string, ttl: int, value*: string }`
  - `if_match` — Write this item only if the key exists and its current ETag is one of these (a comma-separated list of strong entity-tags, as in the If-Match header), or "*" for "the key exists". Checked for every item before any is written; one failure fails the whole batch with 412.
  - `if_none_match` — "*" to write this item only if the key does not exist (or has expired). Any other value is rejected with 400. Checked for every item before any is written; one failure fails the whole batch with 412.
  - `key` — Key to write. Must not be empty or whitespace-only.
  - `ttl` — Lifetime in seconds from now. 0 or omitted stores without expiry; negative is rejected.
  - `value` — Value to store. An item without it (or with null) is refused with 400 and nothing of the batch is written; send "" to store an empty value.
- `sqlite_main.requestItem` — `{ noFail: bool, query: string, statement: string, values: (string|null | number | bool)[]|null | object, valuesBatch: ((string|null | number | bool)[]|null | object)[]|null, sql: string, params: (string|null | number | bool)[]|null | object }`
  - One transaction item: SQL in `query` or `statement` (alias `sql`), exactly one of them; bind values in `values` (alias `params`) or `valuesBatch`; and `noFail`. Any other key is refused with 400 UNKNOWN_FIELD.
  - `values` — … Elements must be JSON scalars (string, number, boolean, null); numbers must fit int64/float64 (else 400). A nested array or object cannot be bound: the request fails with 400 SQL_BIND_ERROR, or, for an item with noFail, that item reports the error and the rest of the request goes on. The values must fit the statement: an array holds one entry per positional slot (each ? takes the next slot, ?NNN and $NNN name slot NNN), an object one key per distinct name. …
  - `params` — Alias for `values`. Sending both is accepted when they hold the same value; different contents are refused with 400 VALUES_CONFLICT, and an explicit null counts as a value.
