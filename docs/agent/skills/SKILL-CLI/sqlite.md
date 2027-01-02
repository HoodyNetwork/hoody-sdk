> _**CLI skill · `sqlite` namespace** · ~5,739 tokens · hoody-sdk v1.0.13_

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

- Absolute paths outside `/hoody/databases` are accepted on a standard computer, and the kit runs as root, so whoever has the kit URL can read and change every database on the computer, unless the computer's proxy rules ask for a credential. A login inside your app does not change that: before real people's data goes in, close the tools (`SKILL-CLI.md`, "How to gate", "Close the tools, open nothing wider").

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`hoody -c <computerId> db …` acts on another computer than the session's own. SQL is `hoody db`, key-value is `hoody kv`. In all blocks `DB=/hoody/databases/app.db`. `--help` after a command lists all its flags; the Reference table does not.

The blocks below overwrite and delete keys and rows: try them in a new database of your own, never in one already in use.

### 1. SQL: create, write, read

**The database is for an app that runs as `user`?** Let the app create the file itself, then use its full path here: a database created here belongs to root, and that app cannot open it.

A bare name (`app`) means `/hoody/databases/app.db`. The items of one call are one transaction: one fails, none is kept. Use `query` for reads and `statement` for everything else, and give values apart from the SQL (`?`), never pasted into it.

```bash
hoody db transactions run --db "$DB" --create-db-if-missing --transaction '[
  {"statement":"CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT)"},
  {"statement":"INSERT INTO customers (name, phone) VALUES (?, ?)","values":["Ada","0171 000"]}]'
hoody db readonly query --db "$DB" --sql 'SELECT id, name, phone FROM customers ORDER BY name'      # one SELECT, no semicolon
hoody db transactions run --db "$DB" --transaction '[{"query":"SELECT * FROM customers WHERE name = ?","values":["Ada"]}]' -o json      # a read with values
```
`--transaction` also takes `@file.json` or `@-` (standard input).

**A read returns at most 10 000 rows** (`truncated: true` when there were more): page with `LIMIT` and `OFFSET`. Many rows with one statement: an item with `"valuesBatch":[["Bob","1"],["Eve","2"]]` instead of `values`.

### 2. Keep a value under a key

An app that runs as `user` cannot open a database created here (workflow 1, first line).

```bash
hoody kv set profile --db "$DB" --create-db-if-missing --body '{"name":"Ada","prefs":{"theme":"dark"}}'
hoody kv get profile --db "$DB"
hoody kv get profile --db "$DB" --path prefs.theme                      # one field
hoody kv set profile --db "$DB" --path prefs.theme --body '"light"'     # changes only that field
hoody kv set session:alex --db "$DB" --ttl 60 --body '{"user":"alex"}'  # gone after 60 seconds
hoody kv list --db "$DB" --prefix session:
hoody kv delete session:alex --db "$DB" -y                              # asks without -y; a missing key is 404
```

A set without a `ttl` removes the expiry the key had; setting one field keeps it.

### 3. Counters and lists that many writers change

One call reads and writes in one step, so no count is lost. Never read, add and set.

```bash
hoody kv increment visits --db "$DB" --create-db-if-missing --delta 1      # makes the key on the first call; kv decrement goes down
hoody kv get visits --db "$DB"
hoody kv arrays push queue --db "$DB" --value '{"job":7}'
hoody kv arrays pop queue --db "$DB"      # takes the last element, the newest one
```

The delta is a positive integer (else `400`). A call you repeat after a lost answer counts twice, unless both carry the same `--idempotency-key <text>` (remembered for 24 hours by default, sometimes less). To let a key that exists vanish after a day: `hoody kv ttl set visits --db "$DB" --ttl 86400`.

### 4. Change a value only if nobody else did

The expected value goes along; if the key holds another one by then, the answer is `412` and nothing changes: read again.

```bash
CUR=$(hoody kv get config --db "$DB" -o json) &&
hoody kv set config --db "$DB" --if-value "$CUR" --body '{"version":2}'
hoody kv set config --db "$DB" --if-none-match '*' --body '{"version":1}'      # instead of the lines above, for a key that does not exist yet
```
`--if-value` compares the value, `--if-match` the ETag.

JSON is compared as a value (spacing and key order do not matter), but numbers as written: a stored `1.0` that comes back as `1` is refused.

### 5. Undo the last changes of a key

**The undone writes leave the history too, with no way back.** Look first, then send along what you saw: if the key was written meanwhile, the answer is `412` and nothing changes; look again.

```bash
H=$(hoody kv history list config --db "$DB" --limit 10 -o json) &&      # newest first
jq -c '.operations[] | {n: .op_number, op: .operation.op, new: (.operation.raw_new_value // "" | @base64d)}' <<<"$H" &&
HEAD=$(jq -r '.operations[0].op_number' <<<"$H") && TOKEN=$(jq -r '.preview_token // empty' <<<"$H")
# Only after the person's yes to what gets lost, from the list. Here the last 2 changes:
# hoody kv rollback config --db "$DB" --steps 2 --expected-head "$HEAD" ${TOKEN:+--preview-token "$TOKEN"} && hoody kv get config --db "$DB"
```

The list shows 50 changes unless you ask for more (at most 1000). Without a guard the rollback is refused with `428`. The head compares only the newest number, and numbers are used again after a rollback; the token catches that too.

### 6. Set all keys back to a time, or see the past

**Every later write to these keys is undone and leaves the history, with no way back.** Preview first; times are Unix seconds.

```bash
T=$(date -d '2026-12-24 18:00 UTC' +%s)
hoody kv get config --db "$DB" --at-timestamp "$T"                                          # one key at that time
hoody kv table snapshots compare --db "$DB" --from "$T" --to "$(date +%s)"                  # what changed since
PV=$(hoody kv table rollback --preview --db "$DB" --to-timestamp "$T" -o json) && echo "$PV"      # --keys a,b or --exclude-keys a,b for a part
# Only after the person's yes to that preview, with the same time and keys:
# hoody kv table rollback --db "$DB" --to-timestamp "$T" --preview-token "$(jq -r .preview_token <<<"$PV")" -y
```

A `412` means the run would now differ from the preview: preview again. Without the token it is refused with `428`.

### 7. Many keys in one call

At most 100 per call, each call one transaction. **Every `value` is a string:** write an object as JSON text and give its `content_type`, or it comes back as bytes.

```bash
hoody kv batch set --db "$DB" --items '[{"key":"u:1","value":"{\"name\":\"alice\"}","content_type":"application/json"},{"key":"u:2","value":"{\"name\":\"bob\"}","content_type":"application/json","ttl":3600}]'
hoody kv batch get --db "$DB" --keys u:1,u:2
hoody kv batch delete --db "$DB" --keys u:1,u:2 -y      # missing keys are no error
```

In the answer of the read, `results` holds `null` for a missing key, `{content_type, value}` for JSON, else `{content_type, value_base64}`; a key that could not be read is `{error}`.

### 8. Back up, check, restore or delete a database

On a standard computer the copy made here belongs to root, and `user` cannot read it. Opening a database through this kit, for a backup too, can also switch it to WAL for good and put `-wal` and `-shm` files beside it. For an app's own database that should stay as it is, or a copy that `user` can read, run this as `user` in a terminal instead, with the full path of the file the app really uses and a new name for the copy: `sqlite3 -readonly <file> "VACUUM INTO '/home/user/app-backup.db'"` (without `-readonly` a wrong path makes an empty database and copies that).

```bash
hoody db maintenance run --db "$DB" --op vacuum_into --dest-path /hoody/databases/app-backup.db -o json      # a copy; 409: that file exists already, take another name
hoody db maintenance run --db "$DB" --op quick_check -o json      # result "ok": not damaged
hoody db list --dir /hoody/databases      # which ones there are
# Back up first, say what came since the copy, and wait for the yes. Replaces ALL that is in the database with the copy:
# hoody db maintenance run --db "$DB" --op restore --src-path /hoody/databases/app-backup.db -y -o json
# No undo:
# hoody db delete --db "$DB" -y
```

- **The delete has no undo.** It removes the file and its `-wal`, `-shm` and `-journal` files: show its name, size and age and wait for the yes, also for a database you made.
- **A restore loses everything written since the copy was made.** "Go back to my last backup": name what came since then and would disappear, wait for the yes, and keep the present database as a copy under another name. Several backups: let the person choose. "Check my backup": create a new, empty database beside the live one (`hoody db create`; a restore into a missing one is a 404), restore the copy into that and compare the two. Do not copy a file over a database in use instead: it is not read consistently.
- **A big database takes longer than the usual 30 seconds.** Add `--timeout 300` (seconds, the most the service takes); the command waits as long, unless a `timeout` in the CLI's config file is shorter. No answer does not mean not done: look for the copy and check it before you make another, and **never repeat a restore before you know that the first one did nothing**: a second one throws away what was written since.
- Check with `quick_check` as above, not with a `PRAGMA` sent as SQL: on a database with a full-text index that one can report damage where there is none.

## Quirks & gotchas

- **Never give a person a URL of this kit, also not a `/query` one:** whoever has it can read and change every database on the computer. Write the rows into your reply or hand over a file. The kit checks no credential of its own; the computer's proxy rules do (401 or 403 without the credential they ask for, see `SKILL-CLI.md § Kit URLs as credentials`).
- **Paths.** A bare name (also `./app`) is `/hoody/databases/app.db`. Any other relative path (`data/app.db`) is refused. `~` means `/root`, not `/home/user`. `:memory:` and a symlink as the file itself are refused.
- **An absolute folder instead of a file** makes the key-value calls keep each key as a file in it (directory mode); only get, set, delete, exists and list work there, without expiry, idempotency key or compare-and-swap (a set takes only `If-None-Match: *`). Its own `.hoody_sqlite/cache.db` can be neither created nor deleted as a database (`400 INVALID_DB_PATH`).
- **Transaction items carry exactly one of `"query"` or `statement`** (`sql` is another name for `statement`). A `statement` answers `rowsUpdated`, or rows when its SQL produces them (`RETURNING`); with `valuesBatch` only `rowsUpdatedBatch`, one count per row. `values` and `valuesBatch` exclude each other, and a `"query"` takes no `valuesBatch`. Limits: 10k items, 100k rows per `valuesBatch`, 1M rows in all.
- **`"noFail": true` on an item goes on after it fails:** the call answers `200` and that item `{ "success": false, "error", "code" }`. With `valuesBatch`, rows whose values do not fit are left out and listed in `rowErrors` while `success` stays `true`, so look at it. A conflict that rolls back the transaction itself (`INSERT OR ROLLBACK`, `RAISE(ROLLBACK)`) still ends the call with `409` and nothing kept.
- **The read-only query takes one SELECT, or a WITH without a write word.** Any PRAGMA, VACUUM, ATTACH and any `;` are refused, a trailing one or one inside a text included. The SQL may also be URL-safe base64. It stops at 10 000 rows, like a `"query"` item.
- `hoody kv set --body` is read as JSON; text that is not JSON is stored as a JSON string. `--body @file.json` and `--body @-` work too. A change of one field (`--path`) is refused on a key that holds something other than JSON (`400 Nested SET requires JSON content-type`); a missing or mistyped key is created with only that field.
- `hoody kv arrays remove` takes `--value <json>` (the first element equal to it) or `--index <n>`, which wins when both are given; it asks first, so pass `-y` when no one is at the terminal.
- **History is on by default.** A write with `--no-history` records only that it happened: it shows as `UNRECORDED`, and reads of the past or rollbacks that need it answer `409 TIME_TRAVEL_CHAIN_GAP`; the reads of a whole table leave such keys out and name them in `gap_keys`. `candidate_truncated: true` means the scan stopped at its cap, so keys may be missing. At most 50 000 changes per key can be replayed.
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

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody db` (13) — SQLite database operations

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody db cache stats` | read | Database connection cache snapshot | `sqlite.kit.getCacheStats` | `hoody db cache stats` |
| `hoody db create` | write | Create new SQLite database | `sqlite.databases.create` | `hoody db create --db /hoody/databases/app.db` |
| `hoody db delete` | destructive | Permanently delete a SQLite database and its -wal, -shm and -journal files | `sqlite.databases.delete` | `hoody db delete --db /hoody/databases/app.db --timeout 30` |
| `hoody db health` | read | Service health check | `sqlite.kit.getHealth` | `hoody db health --full` |
| `hoody db history clear` | destructive | Clear query history | `sqlite.history.clear` | `hoody db history clear --db <db> --timeout 30` |
| `hoody db history delete` | destructive | Delete history entry | `sqlite.history.delete` | `hoody db history delete 10 --db <db> --timeout 30` |
| `hoody db history list` | read | Get query history | `sqlite.history.list` | `hoody db history list --db <db> --limit 100 --offset 0` |
| `hoody db history stats` | read | Get history statistics | `sqlite.history.getStats` | `hoody db history stats --db <db> --timeout 30` |
| `hoody db list` | read | List the databases in a directory | `sqlite.databases.list` | `hoody db list --dir /hoody/databases --timeout 30` |
| `hoody db maintenance run` | write | Run a maintenance operation on a database | `sqlite.databases.runMaintenance` | `hoody db maintenance run --db /hoody/databases/app.db --timeout 30 --dest-path /hoody/databases/backup.db --op vacuum_into` |
| `hoody db open` | action | Open the SQLite kit studio in your browser |  | `hoody db open` |
| `hoody db readonly query` | read | Execute shareable SQL query | `sqlite.sql.queryReadOnly` | `hoody db readonly query --db <db> --sql 'SELECT 1' --timeout 30` |
| `hoody db transactions run` | action | Execute SQL transaction | `sqlite.sql.runTransaction` | `hoody db transactions run --db /hoody/databases/app.db --create-db-if-missing --timeout 30 --transaction @transaction.json` |

### `hoody kv` (26) — Key-value store

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody kv arrays pop` | write | Remove from array end | `sqlite.kv.arrays.pop` | `hoody kv arrays pop <key> --db <db> --table kv_store --path .items` |
| `hoody kv arrays push` | write | Append to array | `sqlite.kv.arrays.push` | `hoody kv arrays push tags --db /hoody/databases/app.db --table kv_store --path .user.achievements --value @value.json` |
| `hoody kv arrays remove` | destructive | Remove array element | `sqlite.kv.arrays.remove` | `hoody kv arrays remove <key> --db <db> --table kv_store --path .items --index 10` |
| `hoody kv batch delete` | destructive | Batch delete multiple keys | `sqlite.kv.deleteMany` | `hoody kv batch delete --db <db> --table kv_store --history --keys <keys>` |
| `hoody kv batch get` | read | Batch get multiple keys | `sqlite.kv.getMany` | `hoody kv batch get --db /hoody/databases/app.db --table kv_store --timeout 30 --keys <keys>` |
| `hoody kv batch set` | write | Set several keys, one --items for each. An item needs `key` and `value`: without `value` it is refused (a service from before January 2, 2027 empties the key) | `sqlite.kv.setMany` | `hoody kv batch set --db <db> --table kv_store --history --items 'key=<key>,value=<value>'` |
| `hoody kv changes list` | read | List the changes made to a KV table since a cursor; the first call, without --since, gives only the cursor | `sqlite.kv.listChanges` | `hoody kv changes list --db <db> --table kv_store --limit 10` |
| `hoody kv changes stream` | read | Stream the changes made to a KV table live | `sqlite.kv.streamChanges` | `hoody kv changes stream --db <db> --table kv_store --include-values` |
| `hoody kv decrement` | write | Atomic decrement | `sqlite.kv.decrement` | `hoody kv decrement <key> --db <db> --table kv_store --delta 1` |
| `hoody kv delete` | destructive | Delete key | `sqlite.kv.delete` | `hoody kv delete <key> --db <db> --table kv_store --history` |
| `hoody kv entry get` | read | Show a key's value with its metadata (content type, ETag, timestamps, expiry) | `sqlite.kv.getEntry` | `hoody kv entry get user:123 --db /hoody/databases/app.db --table kv_store --timeout 30` |
| `hoody kv exists` | read | Check if key exists | `sqlite.kv.exists` | `hoody kv exists <key> --db <db> --table kv_store --timeout 30` |
| `hoody kv get` | read | Get value by key | `sqlite.kv.get` | `hoody kv get user:123 --db /hoody/databases/app.db` |
| `hoody kv history list` | read | Get key operation history | `sqlite.kv.listHistory` | `hoody kv history list <key> --db <db> --table kv_store --limit 50` |
| `hoody kv increment` | write | Atomic increment | `sqlite.kv.increment` | `hoody kv increment counter --db /hoody/databases/app.db --table kv_store --delta 1` |
| `hoody kv list` | read | List keys | `sqlite.kv.list` | `hoody kv list --db /hoody/databases/app.db --table kv_store --prefix user:` |
| `hoody kv open` | action | Open the SQLite kit studio in your browser (key-value store: --view kvStore) |  | `hoody kv open` |
| `hoody kv rollback` | write | Rollback key operations | `sqlite.kv.rollback` | `hoody kv rollback <key> --db <db> --table kv_store --steps 1 --preview-token <preview_token>` |
| `hoody kv set` | write | Set value for key | `sqlite.kv.set` | `hoody kv set user:123 --db /hoody/databases/app.db --table kv_store --path .profile.theme --body '"dark"'` |
| `hoody kv snapshots get` | read | Get key snapshot at operation | `sqlite.kv.getSnapshot` | `hoody kv snapshots get <key> --db <db> --table kv_store --op-number 10 --timeout 30` |
| `hoody kv table rollback` | write | Rollback entire table | `sqlite.kv.table.rollback` | `hoody kv table rollback --db <db> --table kv_store --to-timestamp 1750000000 --preview-token <preview_token>` |
| `hoody kv table rollback` | read | Preview a table rollback: the changes it would make, applied to nothing | `sqlite.kv.table.rollback` | `hoody kv table rollback --preview --db <db> --table kv_store --to-timestamp 1750000000` |
| `hoody kv table snapshots compare` | read | Compare table snapshots | `sqlite.kv.table.compareSnapshots` | `hoody kv table snapshots compare --db <db> --table kv_store --from 1750000000 --to 1750003600 --timeout 30` |
| `hoody kv table snapshots get` | read | Get table snapshot at timestamp | `sqlite.kv.table.getSnapshot` | `hoody kv table snapshots get --db <db> --table kv_store --timestamp 1750000000 --limit 100` |
| `hoody kv ttl clear` | write | Remove a key's time to live so it never expires | `sqlite.kv.clearTtl` | `hoody kv ttl clear session:abc --db /hoody/databases/app.db --table kv_store --history` |
| `hoody kv ttl set` | write | Set a key's time to live | `sqlite.kv.setTtl` | `hoody kv ttl set session:abc --db /hoody/databases/app.db --table kv_store --ttl 3600 --history` |

