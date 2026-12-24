> _**HTTP skill · `sqlite` namespace** · ~14,151 tokens · hoody-sdk v1.0.8_

# `sqlite` — SQLite HTTP API

## Purpose

hoody-sqlite: SQL tx, JSON KV, history, time-travel. Keyed by `db` query param.

## When to use

- Durable structured state without Postgres.
- KV: TTL, CAS, atomic incr/decr/push/pop, JSON-path, per-key history.
- Multi-statement SQL tx over HTTP; time-travel rollback by N ops or timestamp.

## When NOT to use

Blobs → `files`, supervisors → `daemon`, notebooks → `notes`, control-plane → `api`.

## Prerequisites

- Absolute paths outside `/hoody/databases` are accepted on a standard computer, and the kit runs as root, so whoever has the kit URL can read and change every database on the computer, unless the computer's proxy rules ask for a credential. A database created here belongs to root: a program that runs as `user` cannot open it, so let that program create the file itself and name that file's full path here.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### DB + SQL tx

`POST /api/v1/sqlite/db/create?path=<p>&init_kv=true` (`path`: bare name, `./name`, or an absolute path; `init_kv` creates the KV table) → `POST /api/v1/sqlite/db?db=<p>` with `{ "transaction": [{ "statement", "values"?|"valuesBatch"? }] }` (add `&create_db_if_missing=true` to make the create step optional) → `GET /api/v1/sqlite/history?db=<p>`.

### KV CRUD + CAS + counters

- `PUT /api/v1/sqlite/kv/{key}` — `ttl`, `if_match` (CAS on the value), `path`, `history`. A set without `ttl` removes the expiry the key had; setting one field with `path` keeps it.
- `GET /api/v1/sqlite/kv/{key}` — `path`, `at_timestamp`. `HEAD /api/v1/sqlite/kv/{key}` takes `db`, plus optional `table` and `timeout`; `DELETE /api/v1/sqlite/kv/{key}` takes `db`/`table`/`history` (`history`, default true, records the deleted value; `false` records only that a delete happened) plus `create_db_if_missing` (alias `auto_create`) and `timeout`.
- `POST /api/v1/sqlite/kv/{key}/incr` / `POST /api/v1/sqlite/kv/{key}/decr` / `POST /api/v1/sqlite/kv/{key}/push` / `POST /api/v1/sqlite/kv/{key}/pop` / `POST /api/v1/sqlite/kv/{key}/remove` — atomic, `path`-aware (`path` is a JSON path inside the value, such as `.user.tags`). The push body is any JSON value, appended as one element; the remove body is `{"value": <any>}` (matches by value), or pass the `index` query parameter instead. 

### Time-travel (needs recorded history, the default)

- `GET /api/v1/sqlite/kv/{key}/history` (default 50, max 1000); `GET /api/v1/sqlite/kv/{key}/snapshot` at `op_number`.
- `GET /api/v1/sqlite/kv/snapshot` / `GET /api/v1/sqlite/kv/diff` — Unix `timestamp` in seconds (milliseconds are rejected as "in the future") / diff.
- `POST /api/v1/sqlite/kv/{key}/rollback` last N: the undone writes also leave the history, with no way back. It is guarded by what the history read showed: send the newest `op_number` of `GET /api/v1/sqlite/kv/{key}/history` as `expected_head` (query), or its `preview_token` (query) when that is not null; both may be sent. Without either the rollback is refused with 428 (`PRECONDITION_REQUIRED`) and nothing changes, unless `force=true`. A 412 means the guard is stale: the key was written, or its history changed (a database restore or history reset included), after that read, or, for `expected_head`, the key has no history left (`current_head` null): read the history again. `expected_head` alone compares only the newest number, and numbers are reused after a rollback, so a history rolled back and rewritten up to the same number passes it; `preview_token` catches that. A key that never had history answers 404. `POST /api/v1/sqlite/kv/rollback` sets a whole KV table back to a time (all its keys, or only the ones you name): every later write to them is undone and leaves the history, with no way back. `dry_run=true` (query) first; its answer carries `preview_token`. Then the real run: `confirm=yes` (query — NOT body field) with that `preview_token` in the body and the same `to_timestamp`, `keys` and `exclude_keys`. Without the token the run is refused with 428 unless `force=true`. Send `{"keys":[...]}` / `{"exclude_keys":[...]}` in the body to scope it; leave them out for a full-table rollback. A 412 means the run would now differ from the preview (a covered key was written since, another `to_timestamp`, `keys` or `exclude_keys`, or a value expired): preview again.

### Bulk + read-only SQL

- `POST /api/v1/sqlite/kv/batch/set`/`POST /api/v1/sqlite/kv/batch/delete` — one SQLite transaction each. `POST /api/v1/sqlite/kv/batch/get` — one HTTP request that reads every key in one read-only SQLite transaction, with one expiry check time, so the result is one consistent snapshot.
- `GET /api/v1/sqlite/query` — GET, `sql` as plain text or URL-safe base64, read-only. `GET /api/v1/sqlite/health`/`GET /api/v1/sqlite/health/cache`.

## Quirks & gotchas

- **Bare-URL auth.** The `sqlite` kit checks no credential of its own; access through the kit URL is governed by the computer proxy's permission policy. Under the default policy (no rules configured) the bare kit URL works with no extra headers and is itself the bearer; where the owner has configured auth groups, send the credential the group expects, or the proxy answers 401 or 403. → See `SKILL-HTTP.md § Kit URLs as credentials`.
- **Tx item keys: `"query"` and `statement`.** Each `transaction[i]` MUST carry exactly one of `"query"` or `statement`. A `statement` returns rows (`resultHeaders`/`resultSet`) when its SQL produces columns (a SELECT, or a write with `RETURNING`), and `rowsUpdated` otherwise. Use `"query"` for reads anyway; `valuesBatch` keeps its own restrictions. The `sql` alias maps to `statement`.
- Path resolution: bare names auto-resolve under `/hoody/databases/` (with `.db` appended if no extension). Leading `./` and `.\` prefixes are stripped, so `./app` and `.\app` are the same bare name (`/hoody/databases/app.db`). A leading `~` is expanded to `/root` (the kit runs as root), not `/home/user`, before the path checks. Any relative path that still contains `/` or `\` after that (e.g. `data/app.db`, `./dir/app.db`) is **rejected**, NOT auto-absoluted; absolute paths (e.g. `/hoody/databases/app.db`, an expanded `~/...` included) are treated as absolute. Absolute paths outside `/hoody/databases` are accepted on a standard computer; only a computer that allows that folder alone refuses them. A database filename must be a regular file: a symlink at the filename itself is rejected. Symlinked parent directories are resolved to their real path. `:memory:` databases are rejected.
- Directory mode takes an absolute directory path, a `~/...` path expanded to `/root/...` included. Any other relative path (`sub/dir`) is refused with `directory-mode: invalid path input: path must be absolute`; a bare database name (`app`) is not treated as a directory and is opened as a database instead.
- Tx items: `statement` or alias `sql`. `POST /api/v1/sqlite/db` caps: 10k items, 100k rows/`valuesBatch`, 1M total rows. `values` and `valuesBatch` are mutually exclusive on a single item; `"query"` items cannot use `valuesBatch`.
- **GET `/query` rejects mutations**: INSERT/UPDATE/DELETE, `RETURNING` on writes, any PRAGMA, VACUUM, ATTACH/DETACH, and any SQL that contains a `;` (a trailing one, or one inside a string literal, included: send `SELECT 1`, not `SELECT 1;`) — only a single statement leading with SELECT, or a WITH that contains no write keyword, is accepted. Use `POST /api/v1/sqlite/db` with `statement:` items for writes.
- **SELECT result-row cap is 10 000** (responses set `truncated: true` when more than 10 000 rows matched) on both transaction `"query"` items and GET `/query`; the rows past the cap are not returned. Paginate explicitly (`LIMIT`/`OFFSET`) for larger result sets.
- **`PUT /api/v1/sqlite/kv/{key}` body is any JSON value** (object, array, string, number, boolean, null), stored verbatim. **`POST /api/v1/sqlite/kv/batch/set` differs:** each item's `value` is a string, so JSON-encode objects yourself.
- Time-travel **history is opt-out, not opt-in**: write handlers default `history: true`. Pass `history: false` to record only that the write happened, not what it wrote — but later reads show the gap: `GET /api/v1/sqlite/kv/{key}/history` lists an `UNRECORDED` entry, `GET /api/v1/sqlite/kv/{key}/snapshot` at it and timestamp reads that need it answer `409 TIME_TRAVEL_CHAIN_GAP`, and the table reads (`GET /api/v1/sqlite/kv/snapshot`, `GET /api/v1/sqlite/kv/diff`, `GET /api/v1/sqlite/kv` with `at_timestamp`) leave such keys out and list them in `gap_keys` (`has_gaps: true`). `candidate_truncated: true` means the key scan stopped at its cap, so keys may be missing without a gap. Per-key history reconstruction is capped at 50 000 ops.
- Over HTTP, `auto_create` is an alias of `create_db_if_missing`; sending both with different values is refused with `conflicting flags`. The CLI has only `--create-db-if-missing`.
- `GET /api/v1/sqlite/kv` w/ `at_timestamp` → time-travel handler (different envelope; `offset` and `limit` still apply, ordered by key as in the regular listing). The history `limit`: 0→50, >1000→1000.
- `GET /api/v1/sqlite/query` `sql` accepts URL-safe base64 (`+`→`-`, `/`→`_`); both padded and unpadded forms are accepted. Inputs that do not decode to a SELECT/WITH query are treated as raw SQL. Under the default proxy policy the kit URL alone is the credential, and a `/query` URL carries it: never give one to a person.
- `DELETE /api/v1/sqlite/db?db=<path>` removes a database file and its `-wal`, `-shm` and `-journal` companions, companions first. A missing file is `404 DATABASE_NOT_FOUND`; a directory or a non-SQLite file is `400` and stays untouched; a database other requests still hold past the deadline is `503 DATABASE_BUSY` with nothing removed (when the message says that side files were removed, the database file is still there: repeat the delete). `500 DELETE_INCOMPLETE` lists `files_removed` and leaves the database file in place; retrying finishes it once the cause is gone, but a `-wal`, `-shm` or `-journal` companion that is not a regular file (a directory, say) or cannot be examined makes every retry fail the same way until you remove or fix it. A delete and a create of the same path wait for each other.
- A directory-mode KV store keeps a `.hoody_sqlite/cache.db` in each directory it uses and holds it open, so that file and its `-wal`, `-shm` and `-journal` companions can be neither created nor deleted as a database (`400 INVALID_DB_PATH`). Any other database inside a `.hoody_sqlite` directory is an ordinary database.

## Common errors

- `412 Value mismatch for CAS` (`if_match` mismatch) / `412 Key does not exist for CAS` (both CAS failures are 412).
- `400 directory-mode: invalid path input: path must be absolute` (directory mode given a relative path).
- `400 absolute database paths outside /hoody/databases are disallowed`.
- `:memory:` is refused on every route, with a different `400` by route. With otherwise valid request parameters, the KV routes that serve directory-mode stores or check for one first (`GET /api/v1/sqlite/kv/{key}`, `PUT /api/v1/sqlite/kv/{key}`, `DELETE /api/v1/sqlite/kv/{key}`, `HEAD /api/v1/sqlite/kv/{key}`, `GET /api/v1/sqlite/kv`, `GET /api/v1/sqlite/kv/{key}/entry`, `POST /api/v1/sqlite/kv/{key}/expire`, `POST /api/v1/sqlite/kv/{key}/persist`, `GET /api/v1/sqlite/changes`, `GET /api/v1/sqlite/changes/stream`) refuse a bare `:memory:` as a relative path, with `400 directory-mode: invalid path input: path must be absolute` (`HEAD /api/v1/sqlite/kv/{key}` with a bare `400`: a HEAD answer has no body). Historical `GET /api/v1/sqlite/kv/{key}` and `GET /api/v1/sqlite/kv` requests with a valid, nonzero `at_timestamp`, and the other routes, answer a different `400`, usually `invalid database name; allowed: letters, numbers, dot, dash, underscore` (also for any other bare name with characters outside that set). An absolute path containing `:memory:` that passes the earlier path checks gets `400 in-memory databases are not supported` instead.
- `400 conflicting flags: create_db_if_missing and auto_create must match`.
- `400 GET /query only accepts read-only SELECT/WITH queries; use POST /db for mutating SQL` (returned for non-SELECT input; a non-base64 `sql` value is not an error — it is interpreted as raw SQL).
- `400 Invalid JSON body` on `POST /api/v1/sqlite/kv/batch/set` — wire shape requires each `value` to be a JSON-encoded string, not an object.
- `409` with `"error": "TIME_TRAVEL_CHAIN_GAP"` (message `time-travel: chain gap straddles target timestamp`) when the history needed for the answer has an unrecorded (`history: false`) or pruned gap. Per-key timestamp reads (`GET /api/v1/sqlite/kv/{key}` with `at_timestamp`), `GET /api/v1/sqlite/kv/{key}/snapshot` at an `op_number`, and the rollbacks (`POST /api/v1/sqlite/kv/{key}/rollback`, `POST /api/v1/sqlite/kv/rollback`) all return it; the table reads (`GET /api/v1/sqlite/kv/snapshot`, `GET /api/v1/sqlite/kv/diff`, `GET /api/v1/sqlite/kv` with `at_timestamp`) answer 200 and list the affected keys in `gap_keys`. Per-key rollback puts the detail in `error` after the code (`"TIME_TRAVEL_CHAIN_GAP: ..."`); table rollback returns `error: "TIME_TRAVEL_CHAIN_GAP"` and puts the detail in `message`.
- A failing transaction item aborts and rolls back the whole transaction by default: the response is that item's HTTP status (4xx or 5xx) with `{ "reqIdx": <index>, "error": "...", "code": "..." }`. A failure of your own SQL is classified: `400 SQL_ERROR` (syntax, unknown table or column) or `400 SQL_BIND_ERROR` (parameters that do not fit the statement), `409 SQL_CONSTRAINT` or `409 DATABASE_READONLY`, which carry SQLite's message, and `503 DATABASE_BUSY` or `503 REQUEST_TIMEOUT`, which carry the generic `internal database error` (a deadline that passes before any item runs says `request timeout` with `reqIdx: -1`; no 5xx body carries SQLite's text). A result past the response size limit is `413 RESPONSE_TOO_LARGE` (nothing is committed: narrow the query or page through it with `LIMIT`/`OFFSET`), and a change to the server's own KV bookkeeping tables (history, op counters, change capture, idempotency receipts) is `400 INVALID_PARAMETERS`. A KV change-capture refusal, such as an unsupported table shape or a database using a newer capture format, is `409 CONFLICT`. Anything else is `500 DATABASE_ERROR` with the same generic message, so do not retry it blindly. Set `"noFail": true` on an item to keep going after a failure that leaves the transaction active: the call returns `200`, and that item's result is `{ "success": false, "error": "...", "code": "..." }` (no `reqIdx`). A conflict that rolls back the transaction itself (`INSERT OR ROLLBACK`, or `RAISE(ROLLBACK)` in a trigger) still ends the request with `409 SQL_CONSTRAINT` even under `noFail`, and nothing is committed. A `valuesBatch` item under `noFail` can instead succeed in part: rows with bad parameters are skipped and listed in `rowErrors` while `success` is `true` (`false`, with no `code`, when every row is refused), so inspect `rowErrors` too.

## Related namespaces

`files` `.db` in `/hoody/databases/` · `exec` in-computer · `notes` notebooks · `cron` schedule maintenance.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first. All examples work in one new database that Example 1 makes and Example 10 deletes: they overwrite keys and roll back, so never run them on a database already in use. If the create fails, stop there. Bare names (`./mydb`) auto-resolve under `/hoody/databases/`; an absolute path outside that tree is accepted on a standard computer.

**Two SQL field names:** in a transaction item, use the `"query":"..."` key for SELECT (returns `resultSet`/`resultHeaders`) and the `"statement":"..."` key for DDL/DML (returns `rowsUpdated`, or rows when the SQL produces columns, such as a write with `RETURNING`). The `"sql"` alias maps to `"statement"`, not `"query"`.

### 1. Schema setup with idempotent multi-statement transaction

**Goal:** create a fresh database under `/hoody/databases/`, install a 3-statement schema (table + index + seed row) atomically, then read it back. Every statement is `IF NOT EXISTS` / parameterised so the whole step is replay-safe.

**Step 1 — create the db file** with the kv table pre-seeded so KV ops on the same db don't have to bootstrap separately.

```bash
KIT="https://${P}-${C}-sqlite-1.${N}.computers.hoody.com"
DB="/hoody/databases/sqlite-examples-$RANDOM.db"
DBQ=$(jq -rn --arg s "$DB" '$s|@uri')   # the path URL-encoded, for every ?db= below
curl -sf -X POST "$KIT/api/v1/sqlite/db/create?path=$DBQ&init_kv=true" || exit 1   # refused: stop, the name may belong to other data
```

**Step 2 — install schema** in a single transaction. Returns `{results:[...]}` with one entry per statement; `rowsUpdated:1` on the final INSERT confirms the seed landed.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/db?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"transaction":[
    {"statement":"CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, created_at INTEGER)"},
    {"statement":"CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)"},
    {"statement":"INSERT OR IGNORE INTO users (name, email, created_at) VALUES (?, ?, ?)","values":["Ada","ada@example.com",1778191500]}
  ]}'
```

**Step 3 — read back using a SELECT under a transaction item with the `"query":"..."` key (the read key; a `statement` that produces columns also returns them).** The response carries `resultHeaders` + `resultSet` of column→value objects.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/db?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"transaction":[{"query":"SELECT id, name, email FROM users"}]}' | jq '.results[0].resultSet'
```

### 2. KV CRUD with TTL — short-lived session token

**Goal:** store a per-user session blob with a 60-second TTL, check it with `HEAD /api/v1/sqlite/kv/{key}` (200 while live; 404 once the TTL has passed), then delete it explicitly before it expires. Deleting an already expired key answers 404 like any missing key.

**Step 1 — set with TTL.** The PUT body is the value; the kit records the request's `Content-Type` as the key's `content_type` (default `application/octet-stream`), so send JSON with `Content-Type: application/json`. Query params carry `ttl` in seconds.

```bash
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/session:alex?db=$DBQ&ttl=60" \
  -H 'Content-Type: application/json' \
  --data '{"user_id":"d6ec...","scopes":["read","write"]}'
```

**Step 2 — `HEAD` for existence** (zero-body, cheap). Returns `200` while live, `404` once TTL elapses. A HEAD answer has no body, so the 404 names its reason in the `X-Hoody-Error-Code` header: `KEY_NOT_FOUND` or `KEY_EXPIRED`.

```bash
curl -sf -I "$KIT/api/v1/sqlite/kv/session:alex?db=$DBQ" -o /dev/null -w '%{http_code}\n'
```

**Step 3 — explicit delete** (don't wait for TTL). `DELETE /api/v1/sqlite/kv/{key}` is NOT idempotent: deleting a missing key returns `404 Key not found`; on a hit it returns `{success:true,deleted:true}`. Wrap with try/catch or pre-check via `GET /api/v1/sqlite/kv/{key}`.

```bash
curl -sf -X DELETE "$KIT/api/v1/sqlite/kv/session:alex?db=$DBQ"
```

### 3. Compare-and-swap on a versioned config blob

**Goal:** roll a config doc forward only when the current value matches what we last read. CAS uses `if_match` carrying the expected value (URL-encoded), not a hash — wrong value → `412 Value mismatch for CAS`.

**Step 1 — initial set** (no `if_match` needed; CAS only protects subsequent updates).

```bash
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/config?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"version":1,"feature_x":false}'
```

**Step 2 — read current**, then send the next version with `if_match` set to the value you just read. For a JSON value, `if_match` is compared as a decoded JSON value, ignoring whitespace and object key order; numbers compare as written (`1` and `1.0` differ). Text and binary values compare byte for byte. Mismatched expected → `412`, request body is rejected.

```bash
CUR=$(curl -sf "$KIT/api/v1/sqlite/kv/config?db=$DBQ")
ENC=$(jq -rn --arg s "$CUR" '$s|@uri')
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/config?db=$DBQ&if_match=$ENC" \
  -H 'Content-Type: application/json' \
  --data '{"version":2,"feature_x":true}'
```

**Step 3 — observe a conflict** by sending stale `if_match`. Expect `HTTP 412 {"error":"Value mismatch for CAS"}` — the write is rejected without modifying the stored value.

```bash
curl -s -o /dev/null -w '%{http_code}\n' \
  -X PUT "$KIT/api/v1/sqlite/kv/config?db=$DBQ&if_match=stale" \
  -H 'Content-Type: application/json' --data '{"version":99}'
# → 412
```

### 4. Atomic counter for per-user rate limiting

**Goal:** hot-path increment/decrement without a transaction round-trip. `POST /api/v1/sqlite/kv/{key}/incr` / `POST /api/v1/sqlite/kv/{key}/decr` are server-side atomic and create the key on first hit; `delta` must be a POSITIVE integer (`delta <= 0` → `400 delta must be a positive integer`) — use `POST /api/v1/sqlite/kv/{key}/decr` for the negative direction. Useful for request quotas, login-attempt counters, work-queue depth.

**Step 1 — increment by 1** on each request. First call materialises the key as `text/plain` integer.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/rate:alex:hour/incr?db=$DBQ&delta=1"
```

**Step 2 — bulk-add 10** in one shot (e.g. credit refund). `delta` must be a positive integer; use `POST /api/v1/sqlite/kv/{key}/decr` to go the other way — a negative `delta` is rejected with `400`.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/rate:alex:hour/incr?db=$DBQ&delta=10"
```

**Step 3 — burn down by 3** (e.g. consume 3 quota units). The HTTP body of the final read is the plain integer. 

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/rate:alex:hour/decr?db=$DBQ&delta=3"
curl -sf "$KIT/api/v1/sqlite/kv/rate:alex:hour?db=$DBQ"   # → 8
```

### 5. JSON-path read & partial update on a nested doc

**Goal:** stash a user-prefs document, read **one** field with `path=`, then mutate **only** that field by sending just its new value, not the whole document again. The path applies to both reads and writes.

**Step 1 — seed full document.**

```bash
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/profile?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"name":"Ada","prefs":{"theme":"dark","lang":"en"}}'
```

**Step 2 — read just `prefs.theme`**: returns the leaf value (`"dark"`), not the parent object.

```bash
curl -sf "$KIT/api/v1/sqlite/kv/profile?db=$DBQ&path=prefs.theme"
# → "dark"
```

**Step 3 — patch one leaf**. The PUT body is the **new leaf value** (here `"light"`), not the full document. `lang` and `name` are untouched.

```bash
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/profile?db=$DBQ&path=prefs.theme" \
  -H 'Content-Type: application/json' --data '"light"'
curl -sf "$KIT/api/v1/sqlite/kv/profile?db=$DBQ"
# → {"name":"Ada","prefs":{"lang":"en","theme":"light"}}
```

### 6. Time-travel — record three states of a feature flag, roll back two

**Goal:** undo the last two writes on a key without losing earlier history. The two undone writes also leave the history, with no way back. Every write you want to be reversible must record history, which is the default (`history=true`); the steps below spell it out.

**Step 1 — three sequential states** with history recording.

```bash
for v in '{"chat":false,"voice":false}' '{"chat":true,"voice":false}' '{"chat":true,"voice":true}'; do
  curl -sf -X PUT "$KIT/api/v1/sqlite/kv/feature-flags?db=$DBQ&history=true" \
    -H 'Content-Type: application/json' --data "$v"
done
```

**Step 2 — inspect history** (`GET /api/v1/sqlite/kv/{key}/history` returns newest first; each entry has `op_number` and `operation` — `operation.raw_old_value` / `operation.raw_new_value` carry the value bytes in base64 for every content type, JSON included).

```bash
H=$(curl -sf "$KIT/api/v1/sqlite/kv/feature-flags/history?db=$DBQ&limit=10")
jq '.operations | map({op_number, op: .operation.op})' <<<"$H"
```

**Step 3 — roll back the last two ops** so `feature-flags` returns to `{chat:false,voice:false}`. Only the chosen key is affected. The rollback carries what the Step 2 read showed: its newest `op_number` as `expected_head`, and its `preview_token` when that is not null. If the key was written after that read, the rollback is refused with 412 and nothing changes: read and inspect the history again. `expected_head` alone compares only the newest number: a history rolled back and rewritten up to the same number passes it. The `preview_token` also catches that; when the read showed it as null, read a key in the table, then read and inspect the history again to get one. A rollback with neither guard is refused with 428.

```bash
HEAD=$(jq -r '.operations[0].op_number' <<<"$H")
TOKEN=$(jq -r '.preview_token // empty | @uri' <<<"$H")
curl -sf -X POST "$KIT/api/v1/sqlite/kv/feature-flags/rollback?db=$DBQ&steps=2&expected_head=$HEAD${TOKEN:+&preview_token=$TOKEN}"
curl -sf "$KIT/api/v1/sqlite/kv/feature-flags?db=$DBQ"
# → {"chat":false,"voice":false}
```

### 7. Snapshot at op-number, then diff against current

**Goal:** prove what a key looked like right after creation, then summarise keys whose reconstructed states differ at the two timestamps; inspect `gap_keys` and `candidate_truncated` for potentially omitted keys. Uses `GET /api/v1/sqlite/kv/{key}/snapshot` (per-key, by `op_number`) and `GET /api/v1/sqlite/kv/diff` (whole table, by Unix timestamps).

**Step 1 — fetch the per-key snapshot at `op_number=1`** (= the first state).

```bash
curl -sf "$KIT/api/v1/sqlite/kv/feature-flags/snapshot?db=$DBQ&op_number=1"
# → {"value":{"chat":false,"voice":false},"op_number":1,"content_type":"application/json","success":true}
```

**Step 2 — record `from` and `to` timestamps** around a write window, then mutate so there is something to diff.

```bash
FROM=$(date +%s); sleep 1
curl -sf -X PUT "$KIT/api/v1/sqlite/kv/cmp-test?db=$DBQ&history=true" \
  -H 'Content-Type: application/json' --data '{"v":1}'
sleep 1; TO=$(date +%s)
```

**Step 3 — diff the table** between the two timestamps. `stats.created/modified/deleted` summarises; `changes[]` enumerates per-key.

```bash
curl -sf "$KIT/api/v1/sqlite/kv/diff?db=$DBQ&from=$FROM&to=$TO" | jq '.stats, .changes'
```

### 8. Bulk batch — set / get / delete in single round-trips

**Goal:** seed three KV pairs, fetch them in one request (with one missing key to see the null payload), then drop them all. `POST /api/v1/sqlite/kv/batch/set` and `POST /api/v1/sqlite/kv/batch/delete` each run in one SQLite transaction; `POST /api/v1/sqlite/kv/batch/get` reads every key in one read transaction, so the result is one consistent snapshot. Cap is 100 items per batch.

**Important wire-format detail:** in `POST /api/v1/sqlite/kv/batch/set`, every `value` must be a **string** (a JSON-encoded scalar/object). Sending a raw object → `400 Invalid JSON body`.

**Step 1 — bulk set with TTL on one item.**

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/batch/set?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"items":[
    {"key":"u:1","value":"{\"name\":\"alice\"}","content_type":"application/json"},
    {"key":"u:2","value":"{\"name\":\"bob\"}","content_type":"application/json"},
    {"key":"u:3","value":"{\"name\":\"carol\"}","content_type":"application/json","ttl":3600}
  ]}'
```

**Step 2 — bulk get** (the answer is `{ success, results }`; `results` has an entry for each distinct requested key: `null` for a missing or expired key, otherwise `{content_type, value}` when `content_type` is JSON and the stored bytes parse as JSON, or `{content_type, value_base64}` otherwise. Present entries also include `etag` when the server could verify the table's versions; a key that could not be read is `{error}`). A `POST /api/v1/sqlite/kv/batch/set` item written without `content_type` is stored as `application/octet-stream` and so comes back base64-encoded; set `content_type: application/json`, as step 1 does, to get parsed JSON back; `POST /api/v1/sqlite/kv/batch/set` does not check that the bytes are JSON, so an item typed `application/json` whose bytes are not valid JSON still comes back as `value_base64`.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/batch/get?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"keys":["u:1","u:2","u:3","u:404"]}'
```

**Step 3 — bulk delete.** Returns `{deleted: <count>, success: true}`. Missing keys silently no-op.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/kv/batch/delete?db=$DBQ" \
  -H 'Content-Type: application/json' --data '{"keys":["u:1","u:2","u:3"]}'
```

### 9. Read-only SQL via base64-encoded GET

**Goal:** build a reusable GET URL that runs a SELECT. The `/query` route itself rejects writes, but the URL is not a restricted credential: it carries the kit URL, which also reaches every other route of this kit (including mutating `POST /api/v1/sqlite/db`) and has no expiry of its own. Never give this URL to a person as a link. `sql` is plain SQL or **URL-safe base64** (`+`→`-`, `/`→`_`); padding is optional — both padded and unpadded forms are accepted.

**Step 1 — encode** the query.

```bash
SQL='SELECT id, name, email FROM users LIMIT 10'
SQL_B64=$(printf '%s' "$SQL" | base64 -w0 | tr '+/' '-_')   # URL-safe base64; padding optional
echo "$SQL_B64"
```

**Step 2 — issue the GET.** Response includes `columns`, `resultSet`, `rowCount`, `truncated`. A non-base64 `sql` value is not an error — it is interpreted as raw SQL; a non-SELECT query → `400 GET /query only accepts read-only SELECT/WITH queries; use POST /db for mutating SQL`.

```bash
curl -sfG "$KIT/api/v1/sqlite/query" \
  --data-urlencode "db=$DB" \
  --data-urlencode "sql=$SQL_B64"
```

**Step 3 — the URL itself** (not a link to hand out). Under the default proxy policy the kit URL itself is the auth grant: whoever has this URL can read and change every database on the computer. To give a person the data, write the rows into your reply or hand over a file (`files`). Where the owner has configured auth groups, the link also needs the credential the proxy expects, and the query URL grants nothing beyond that policy.

```bash
# for your own calls only: whoever has it can read and change every database on the computer
# echo "$KIT/api/v1/sqlite/query?db=$(printf '%s' "$DB" | jq -sRr @uri)&sql=$SQL_B64"
```

### 10. Bulk insert via `valuesBatch` — one statement, many rows

**Goal:** load 3 rows (or 100k) with one transaction item that repeats a single SQL statement once per parameter row, instead of one tx item per row. Without `noFail: true` the rows of an item commit or fail together. With `noFail: true`, a row whose parameters do not parse or do not fit the placeholders is skipped and the valid rows still commit: the item answers `success: true` with a `rowErrors` list, so check it (if every row is refused, the item is `success: false`, `error: "batch parse failed for all N rows"`, with the same `rowErrors`; a row that fails when it runs, such as a constraint, still fails the whole item). `valuesBatch` is an array of parameter sets: use value arrays aligned with positional placeholders, as in this example, or objects keyed by name for named placeholders. Caps: 100k rows per `valuesBatch`, 1M rows per tx.

**Step 1 — bulk insert.** Response carries `rowsUpdatedBatch:[1,1,1]` — one entry per row.

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/db?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"transaction":[{
    "statement":"INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)",
    "valuesBatch":[
      ["Bob","bob@example.com",1778000000],
      ["Carol","carol@example.com",1778000100],
      ["Dan","dan@example.com",1778000200]
    ]
  }]}'
```

**Step 2 — verify count** by sending a SELECT inside a transaction item with the `"query":"..."` key (a `"statement":"..."` item that produces columns returns rows too).

```bash
curl -sf -X POST "$KIT/api/v1/sqlite/db?db=$DBQ" \
  -H 'Content-Type: application/json' \
  --data '{"transaction":[{"query":"SELECT COUNT(*) AS n FROM users"}]}' | jq '.results[0].resultSet'
```

**Step 3 — clean up** (delete the throwaway database through the kit, which also removes its `-wal`, `-shm` and `-journal` files, or leave it in place). It has no undo, so the line stops unless `DB` is the database of these examples.

```bash
case "$DB" in
  /hoody/databases/sqlite-examples-*) curl -sf -X DELETE "$KIT/api/v1/sqlite/db?db=$(jq -rn --arg s "$DB" '$s|@uri')" ;;
  *) echo "not an example database: $DB" ;;
esac
```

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

- `key` — Key name (supports / for hierarchical keys) _(on `POST /api/v1/sqlite/kv/{key}/persist`, `GET /api/v1/sqlite/kv/{key}`, `GET /api/v1/sqlite/kv/{key}/entry` +1 more)_
- `history` — Store this write's value in history; false records only that the write happened, not what it wrote
- `If-Match` — Applies the write only if the key's current ETag matches.
- `key` — Key name _(on `POST /api/v1/sqlite/kv/{key}/decr`, `DELETE /api/v1/sqlite/kv/{key}`, `HEAD /api/v1/sqlite/kv/{key}` +5 more)_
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

- `key` — Key name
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
- `sqlite_main.kvBatchSetItem` — `{ content_type: string, if_match: string, if_none_match: string, key*: string, ttl: int, value: string }`
  - `if_match` — Write this item only if the key exists and its current ETag is one of these (a comma-separated list of strong entity-tags, as in the If-Match header), or "*" for "the key exists". Checked for every item before any is written; one failure fails the whole batch with 412.
  - `if_none_match` — "*" to write this item only if the key does not exist (or has expired). Any other value is rejected with 400. Checked for every item before any is written; one failure fails the whole batch with 412.
  - `key` — Key to write. Must not be empty or whitespace-only.
  - `ttl` — Lifetime in seconds from now. 0 or omitted stores without expiry; negative is rejected.
- `sqlite_main.requestItem` — `{ noFail: bool, query: string, statement: string, values: (string|null | number | bool)[]|null | object, valuesBatch: ((string|null | number | bool)[]|null | object)[]|null, sql: string, params: (string|null | number | bool)[]|null | object }`
  - One transaction item: SQL in `query` or `statement` (alias `sql`), exactly one of them; bind values in `values` (alias `params`) or `valuesBatch`; and `noFail`. Any other key is refused with 400 UNKNOWN_FIELD.
  - `values` — … Elements must be JSON scalars (string, number, boolean, null); numbers must fit int64/float64 (else 400). A nested array or object cannot be bound: the request fails with 400 SQL_BIND_ERROR, or, for an item with noFail, that item reports the error and the rest of the request goes on. The values must fit the statement: an array holds one entry per positional slot (each ? takes the next slot, ?NNN and $NNN name slot NNN), an object one key per distinct name. …
  - `params` — Alias for `values`. Sending both is accepted when they hold the same value; different contents are refused with 400 VALUES_CONFLICT, and an explicit null counts as a value.
