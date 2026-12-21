> _**SDK skill · `cron` namespace** · ~7,902 tokens · hoody-sdk v1.0.7_

# `cron` — managed crontab entries per system user

## Purpose

Edit `crontab(1)` of a system user. UUID-keyed managed entries (name, comment, expiry, enabled) coexist with hand-written lines. Sweep drops expired.

## When to use

- Recurring jobs via cron daemon.
- Future commands with `expires_at` cleanup.
- Repair crontab without losing hand-written lines.

## When NOT to use

Not for: ad-hoc → `terminal`/`exec`, long-runners → `daemon`, FS triggers → `watch`.

## Prerequisites

- `crontab(1)` + cron daemon present; `user` resolvable by the system user lookup.
- `user`-scoped.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (any port, any namespace) is reached at `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; capability-token gates still apply. Bind `0.0.0.0:<port>`, which always works; a loopback-only listener is also reached on default computers.

## Common workflows

### 1. Schedule

`entries.create` takes a schedule + command (plus name/comment/expires_at/enabled) and returns the created entry with its `id`. Pass `{ schedule, command }`, plus `name`, `comment`, `expires_at` (RFC 3339, UTC) and `enabled`. An entry with `expires_at` deletes itself shortly after that time, so use it for a job that must stop on a given date.

### 2. List

`entries.list` (`page`/`limit`, max 200). The SDK also offers auto-pagination helpers over the same endpoint: `client.cron.entries.listAll` and `client.cron.entries.listIterator`.

### 3. Edit / disable / extend

`entries.update` PATCH. It is partial: a field you do not send keeps its value, and `updated_at` advances. `clear_expiration: true` overrides `expires_at` (sent together, the entry ends with no expiry). `enabled: false` keeps rule prefixed `# hoody-cron-disabled:`.

### 4. Bulk replace

For a normal bulk replace, read with `crontabs.get` (sweep), edit the returned text, then call `crontabs.set` with the body — it revalidates `# hoody-cron:` blocks, and the response has `removed_expired`. If a read or entry call fails with `409 STORED_CRONTAB_INVALID` (the stored crontab cannot be used), read `details` and repair it by calling `crontabs.set` directly with a complete, valid replacement: PUT does not parse the stored crontab (and without `If-Match` a failed read of it does not stop the replace), and anything you leave out of the replacement is removed.

### 5. Audit all users

`crontabs.list` → paginated `{ items: [{ user, crontab, etag }], total, page, limit }`, one record per account in `/etc/passwd` whose name the kit accepts; filter for a non-empty `crontab` to find who has jobs. An invalid stored crontab fails the whole page with `409 STORED_CRONTAB_INVALID` naming the user: repair it (workflow 4) and list again. The SDK also offers auto-pagination helpers over the same endpoint: `client.cron.crontabs.listAll` and `client.cron.crontabs.listIterator`.

### 6. Check whether a job ran (run history)

`client.cron.runs.list({ user, entry_id: id })` lists that entry's reported runs, newest first. The entry's own `last_run` holds only its latest reported run, or null. A scheduled run is reported only if `run_reports` was `true` when it ran, and runs reported earlier can stay listed after reporting stops (an entry disabled since, for one), within the history limits (50 ended runs per entry, 30 days); a Run now is recorded either way, so a run cron started is one whose `trigger` is `timer` (Example 1).

## Quirks & gotchas

- `user`: matches `^[A-Za-z0-9_.-]{1,32}$` for the character class, but the validator additionally rejects a **leading** `-` (trailing `-` is allowed).
- Vixie 5-field plus standard `@`-macros; Quartz rejected.
- `command`/`name`/`comment` reject CR, LF, null, VT, FF, NEL, LS and PS; an empty or whitespace-only value is refused too. `command` is capped at 4096 bytes after trimming; `name` (120 bytes) and `comment` (500 bytes) are stored as sent, so blanks around them count toward the cap.
- Send a managed entry's command exactly as a shell would run it, and do not escape `%`: the kit writes it into the crontab as `\%` so cron runs the command unchanged and reads it back the same way. A `\%` you send is escaped again and runs as `\%`, backslash included. Raw lines in a `crontabs.set` body are written as given, so a `%` there follows crontab rules: a bare `%` ends the command, and `\%` is a literal `%`.
- A managed entry's command is read back from the spool exactly as written, runs of whitespace included, so a later write for that user stores it unchanged: `echo "a  b"` stays `echo "a  b"`.
- `expires_at` RFC 3339, strictly future.
- Body cap 256 KiB by default, which the deployment can change, AND 10,000 lines; duplicate entry id rejected, and a duplicate `id=` within one metadata line is rejected.
- **`crontabs.set` replaces the whole crontab.** `crontabs.get` returns each managed entry as its `# hoody-cron:` metadata line followed by its rule line, and PUT parses those pairs back into the same managed entries with the same ids. So a read, edit, write cycle keeps every managed entry whose two lines are still in the body, except one whose `expires_at` has passed by the time of the write (it is dropped and counted in `removed_expired`); a managed entry left out of the body is deleted. Edit the text from `crontabs.get` instead of writing a fresh body, and do not re-create managed entries after a PUT: they are still there. Re-creating an identical entry answers 200 with the existing one and writes nothing; the same schedule and command with a different name, comment, `expires_at` or `enabled` is `409 ENTRY_EXISTS` (details give its id), so change it with PATCH. Comment or blank lines placed between a metadata line and its rule line are dropped.
- A PUT body may contain `# hoody-cron:` metadata lines written by the caller. The kit revalidates every managed entry it parses from them (schedule, command, name, comment) and rejects duplicate ids, but it does not check where the metadata came from: a well-formed pair written by hand is accepted as a managed entry, and a metadata line it cannot parse or pair is kept as a raw line, except one with two `id=` fields, which refuses the whole body with `400 INVALID_ID`. Every other non-comment line gets the syntax check of `crontab(1)`: a line it would refuse is `400 INVALID_CRONTAB` naming that line, and nothing is written.
- `entries.list`/`entries.get` never return an expired entry: a read removes expired entries before it answers.
- `entries.list` items have `type: "managed"` or `"raw"`; only `managed` items carry `id`.
- Expired managed entries are deleted shortly after `expires_at` passes, whether or not anything reads them.

## Common errors

Error bodies are `{ code, message, details }`, except where noted.

- `409 STORED_CRONTAB_INVALID` — the crontab already stored for the user cannot be used, for example a Unicode line break, a `# hoody-cron:` line with two id fields, a line or byte count over the cap, or a stored line that `crontab(1)` refuses when a delete or the expiry sweep writes back the remaining lines, or when a create or update finds a stored raw line it refuses; nothing in your request is wrong. Read `details` for the reason. Repair it with `crontabs.set` (workflow 4).
- `400 INVALID_EXPIRES_AT` / `EXPIRES_IN_PAST`.
- `400 INVALID_SCHEDULE / Invalid schedule` — Vixie 5-field plus `@`-macros only; Quartz / 6-field rejected.
- `400 INVALID_USER` (bad user name), `INVALID_COMMAND`, `INVALID_NAME`, `INVALID_COMMENT`: a field failed validation (see Quirks for the rules).
- `400 INVALID_ID`: the `{id}` path segment is not a UUID (`Entry id must be a UUID`), or a `crontabs.set` body holds two managed entries with the same id, or a `# hoody-cron:` line with two `id=` fields (`Invalid id`).
- `400 INVALID_PAGINATION`: `page` must be 1 or more and `limit` 1 to 200 (default 50).
- `404 USER_NOT_FOUND`: the system user lookup did not find the user. `404 ENTRY_NOT_FOUND`: no managed entry has that id (it may have expired and been swept).
- `413 PAYLOAD_TOO_LARGE`: a request body over the size cap (256 KiB by default), or a crontab over 10,000 lines (a deployment that raised the cap meets a further ceiling of about 40 MB).
- `415 UNSUPPORTED_MEDIA_TYPE`: the Content-Type is neither `application/json` nor an `application/*+json` type. `400 INVALID_JSON`: the body is not valid JSON. `400 INVALID_BODY`: the JSON does not match the request fields (a missing or mistyped field).
- `500 BACKEND_ERROR` (`Internal server error`): a `crontab(1)` subprocess or I/O operation failed or timed out (30 s for a read and for each step of a write). A recognized syntax refusal by `crontab(1)` is `400 INVALID_CRONTAB` instead, and a refused stored line is `409 STORED_CRONTAB_INVALID` (above).
- `403 Forbidden` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only. The body is the plain text `Forbidden`, not JSON.

## Related namespaces

- `terminal`, `daemon`, `exec`, `watch`, `files`.

## Examples

The examples use an authenticated `client`.

### 1. Set up a nightly DB backup

**Goal:** schedule `pg_dump` daily at 02:00 in the computer's LOCAL timezone unless a `CRON_TZ=` or `TZ=` line earlier in that user's crontab applies (the entry then reads `tz_override: true` with a warning); the kit does no TZ conversion, and only `expires_at` is UTC-anchored, set the entry to expire one year from now.

**Create the entry.** Capture the returned `id`; `schedule_human` should read `"At 02:00 every day"`.

```typescript
const r = await client.cron.entries.create('root', {
  schedule: '0 2 * * *',
  command: 'pg_dump -U postgres mydb | gzip > /backups/db-$(date +%F).sql.gz',  // write `%` as is: the kit escapes it for cron
  name: 'nightly-db-backup',
  expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(),  // must be in the future
});
const id = r.data!.id;
```

After the next scheduled time, list the entry's runs (`client.cron.runs.list({ entry_id: id })`) to confirm cron fired the job; the entry's `last_run` holds only its latest reported run, the list holds the run history. Scheduled runs are reported only while the entry's `run_reports` is `true`: the entry is enabled, its shell is POSIX, and its stored rule carries the current reporter's prefix. A run started on demand with `client.cron.entries.run` (Run now) is recorded whatever `run_reports` says, so confirm that cron fired from a run whose `trigger` is `timer`.

### 2. Maintenance window — pause every managed job, do work, resume

**Goal:** disable every managed entry of one user's crontab during a 30-min DB migration; re-enable once clean. Raw crontab lines (entries with `type` `raw`) and other users' crontabs are not touched and keep running: pause those separately, or first convert them to managed entries.

**Step 1 — capture every enabled managed id.** The listing is paginated (50 per page by default, at most 200), so read every page before filtering: a job left on a later page stays enabled through the migration. Run steps 1 and 2 as one script that exits on any listing or update failure; a partial list or a failed disable leaves jobs enabled. Even a clean run can skip a job: each page is read from the live crontab after expired entries are removed, so an entry that expires, or one another client adds or removes, between two pages shifts the rows. Keep the crontab still while you collect and disable (no other edits to it, no entry due to expire in the window), then read every page again and start the migration only when no managed entry is still enabled.

```typescript
// listAll walks every page and resolves to the typed entries; a failed page throws.
const entries = await client.cron.entries.listAll('root');
const ids = entries.flatMap(e => (e.type === 'managed' && e.enabled ? [e.id] : []));
```

**Step 2 — bulk disable.**

```typescript
// One update at a time: a failed update throws before the next is sent, so no disable
// is still in flight when you stop or start recovery, and the migration never starts.
for (const id of ids) {
  await client.cron.entries.update('root', id, { enabled: false });
}
```

**Step 3 — run your migration. Step 4 — bulk re-enable** the captured ids (same loop with `enabled: true`). After a failed step 2, re-enable the same list: the entries disabled before the failure are still disabled. Entries pick up at their next regular tick; no missed-window catch-up.

### 3. Quick-disable a misbehaving entry by name

**Goal:** stop a runaway job you know only by name (`noisy-job`).

**Step 1 — find its id by name.** Names are not unique, so read every page and require exactly one match; if several entries share the name, pick the intended id explicitly.

```typescript
// Names are not unique: require exactly one match across every page.
const matches = (await client.cron.entries.listAll('root'))
  .filter(e => e.type === 'managed' && e.name === 'noisy-job');
const [entry] = matches;
if (matches.length !== 1 || entry?.type !== 'managed') throw new Error(`expected one noisy-job, found ${matches.length}`);
const entryId = entry.id;
```

**Step 2 — disable it (entry stays in the listing for forensics; cron won't fire it).**

```typescript
await client.cron.entries.update('root', entryId, {
  enabled: false,
  comment: `disabled ${new Date().toISOString()} — investigating`,
});
```

**Step 3 — re-enable later** by calling the same update with `enabled: true`.

### 4. Atomic full-crontab replace from versioned config

**Goal:** your IaC layer keeps the canonical crontab as a string in Git; on deploy, push the whole thing. Warning: The canonical text becomes the whole crontab: raw lines not in it are removed, and so is every managed entry whose `# hoody-cron:` metadata and rule lines are not in it.

Snapshot the current state first, then push the canonical text:

```typescript
import { readFileSync } from 'fs';
const snapshot = (await client.cron.crontabs.get('root')).data;
const newCrontab = readFileSync('/etc/iac/canonical-crontab.txt', 'utf8');
await client.cron.crontabs.set('root', { crontab: newCrontab });
```

### 5. Rotate-and-replace pattern — read, edit text, write back

**Goal:** remove ONE hand-written line (it has no id) without disturbing the rest. Match the whole line exactly, but keep a matching line whose nearest line above, past blank and comment lines, is a `# hoody-cron:` metadata line: it is a managed entry's rule (the parser pairs the two across blanks and comments), and dropping it orphans the entry. First read every page of `entries.list` and stop if a raw item's `line`, after leading whitespace, starts with `# hoody-cron:`: that is malformed metadata, which the parser treats as a plain comment, so the rule under it is a raw job that this filter would still keep. Every unprotected copy of the line goes: a raw line held twice loses both copies and the job no longer runs.

**Step 1 — fetch** the multi-line string and its `etag`. **Step 2 — edit client-side** (split, drop, rejoin). **Step 3 — write back** with the `etag` as a precondition (the `ifMatch` option): a crontab changed since the read answers `412 PRECONDITION_FAILED` and nothing is written, so read again, recompute and retry; without it the write removes anything another client added since your read. Managed entries that have not expired survive with their ids (see the `crontabs.set` quirk): leave their lines untouched and re-create nothing afterwards.

```typescript
const got = (await client.cron.crontabs.get('root')).data!;
const cur = got.crontab;
let prev = '';
const next = cur.split('\n').filter((l) => {
  const keep = l !== '*/30 * * * * /old.sh' || /^\s*# hoody-cron:/.test(prev);
  if (!/^\s*($|#)/.test(l) || /^\s*# hoody-cron(-disabled)?:/.test(l)) prev = l;
  return keep;
}).join('\n');
await client.cron.crontabs.set('root', { crontab: next }, { ifMatch: got.etag });
```

## Reference

**Accessor:** `client.cron`  |  **Import:** `import * as cron from 'hoody-sdk/cron'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays. A `wsOptions` argument (WebSocket methods only) accepts just `reconnect`, `connectTimeoutMs` and `transport`; the other transport options (`timeoutMs`, `signal`, …) stay in the request options the signature shows, never in `wsOptions`.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.cron.crontabs.get()` returns `Promise<CronCrontabsGetResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper whose Returns says `by page`, `by offset` or `by cursor` reads on from the page, offset or cursor you pass (without one: the first page, offset 0, or where `x` starts with no cursor), while `x` itself fetches one page. `xAll` collects every item; `xIterator` yields the same items one per step and fetches the next page on demand. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

### `client.cron.entries` (12) — Managed entry CRUD

**Shared parameters of `client.cron.entries`:**

| Parameter | In | Description |
|---|---|---|
| `user` | path | System username |
| `id` | path | Managed entry id (UUID) |

#### `create` — Create a managed entry

```typescript
client.cron.entries.create(user: string, data: CronEntriesCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `CreateEntryRequest` under Body schemas. |

**HTTP:** `POST /api/v1/cron/users/{user}/entries`
**CLI:** `hoody cron entries create <user> --schedule <schedule> --command <command>`

---

#### `delete` — Delete a managed entry

```typescript
client.cron.entries.delete(user: string, id: string, options?: { expected_revision?: string })
```

| Parameter | In | Description |
|---|---|---|
| `expected_revision` | query | The entry's revision as last read: the entry is deleted only if it is still at it (412 otherwise) |

**HTTP:** `DELETE /api/v1/cron/users/{user}/entries/{id}`
**CLI:** `hoody cron entries delete <user> <id>`

---

#### `describeSchedule` — Check a schedule and preview its runs

```typescript
client.cron.entries.describeSchedule(data: CronEntriesDescribeScheduleRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `DescribeScheduleRequest` under Body schemas. |

**HTTP:** `POST /api/v1/cron/schedule/describe`

---

#### `get` — Get a managed entry

```typescript
client.cron.entries.get(user: string, id: string)
```

**HTTP:** `GET /api/v1/cron/users/{user}/entries/{id}`
**CLI:** `hoody cron entries get <user> <id>`

---

#### `list` — List a user's crontab entries

```typescript
client.cron.entries.list(user: string, options?: { page?: number; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `page` | query | Page number (1-based, default 1) |
| `limit` | query | Items per page (default 50, max 200) |

**HTTP:** `GET /api/v1/cron/users/{user}/entries`
**CLI:** `hoody cron entries list <user>`

---

#### `listAll` — List a user's crontab entries (collect all pages)

```typescript
client.cron.entries.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CronEntriesListResponse>[]>` — every item of `data.entries`, by page. Each item is `CrontabEntryView`.  |  **HTTP:** `GET /api/v1/cron/users/{user}/entries`
**CLI:** `hoody cron entries list <user>`

---

#### `listForAllUsers` — List entries across users

```typescript
client.cron.entries.listForAllUsers(options?: { user?: string; page?: number; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `user` | query | Only this user's entries |
| `page` | query | Page number (1-based, default 1) |
| `limit` | query | Items per page (default 50, max 200) |

**HTTP:** `GET /api/v1/cron/entries`

---

#### `listForAllUsersAll` — List entries across users (collect all pages)

```typescript
client.cron.entries.listForAllUsersAll(/* the arguments of listForAllUsers */)
```

**Returns:** `Promise<Item<CronEntriesListForAllUsersResponse>[]>` — every item of `data.entries`, by page. Each item is `AllEntriesItem`.  |  **HTTP:** `GET /api/v1/cron/entries`

---

#### `listForAllUsersIterator` — List entries across users (async iterator)

```typescript
client.cron.entries.listForAllUsersIterator(/* the arguments of listForAllUsers */)
```

**Returns:** `AsyncGenerator<Item<CronEntriesListForAllUsersResponse>, void, unknown>` — one item of `data.entries` per step, by page. Each item is `AllEntriesItem`.  |  **HTTP:** `GET /api/v1/cron/entries`

---

#### `listIterator` — List a user's crontab entries (async iterator)

```typescript
client.cron.entries.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CronEntriesListResponse>, void, unknown>` — one item of `data.entries` per step, by page. Each item is `CrontabEntryView`.  |  **HTTP:** `GET /api/v1/cron/users/{user}/entries`
**CLI:** `hoody cron entries list <user>`

---

#### `run` — Run a managed entry now

```typescript
client.cron.entries.run(user: string, id: string, data: CronEntriesRunRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `Idempotency-Key` | A key new for this operation (1 to 255 visible ASCII characters). It is saved before the command starts: the same key and body answer the receipt of that request (200, or the same 500 when the command could not start; `state` follows the run) and never run the command again for 24 hours, and the receipt is read at GET /api/v1/cron/runs?key=. Without it, every accepted request runs the command again, so a retry cannot be told from a new request Omitted: a fresh key is sent, the same on every retry. |
| `data` | body | Shape: `RunEntryRequest` under Body schemas. |

**HTTP:** `POST /api/v1/cron/users/{user}/entries/{id}/run`

---

#### `update` — Update a managed entry

```typescript
client.cron.entries.update(user: string, id: string, data: CronEntriesUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `UpdateEntryRequest` under Body schemas. |

**HTTP:** `PATCH /api/v1/cron/users/{user}/entries/{id}`
**CLI:** `hoody cron entries update <user> <id>`

---

### `client.cron.crontabs` (5) — Raw crontab management

#### `get` — Get a user's raw crontab

```typescript
client.cron.crontabs.get(user: string)
```

| Parameter | In | Description |
|---|---|---|
| `user` | path | System username |

**HTTP:** `GET /api/v1/cron/users/{user}/crontab`
**CLI:** `hoody cron crontabs get <user>`

---

#### `list` — List users' raw crontabs

```typescript
client.cron.crontabs.list(options?: { page?: number; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `page` | query | Page number (1-based, default 1) |
| `limit` | query | Items per page (default 50, max 200) |

**HTTP:** `GET /api/v1/cron/crontab`
**CLI:** `hoody cron crontabs list`

---

#### `listAll` — List users' raw crontabs (collect all pages)

```typescript
client.cron.crontabs.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CronCrontabsListResponse>[]>` — every item of `data.items`, by page. Each item is `RawCrontabResponse`.  |  **HTTP:** `GET /api/v1/cron/crontab`
**CLI:** `hoody cron crontabs list`

---

#### `listIterator` — List users' raw crontabs (async iterator)

```typescript
client.cron.crontabs.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CronCrontabsListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `RawCrontabResponse`.  |  **HTTP:** `GET /api/v1/cron/crontab`
**CLI:** `hoody cron crontabs list`

---

#### `set` — Replace a user's raw crontab

```typescript
client.cron.crontabs.set(user: string, data: CronCrontabsSetRequest, options?: { ifMatch?: string })
```

| Parameter | In | Description |
|---|---|---|
| `user` | path | System username |
| `ifMatch` | header `If-Match` | Optional precondition (RFC 9110): replace the crontab only if it is still at one of these ETags, as returned by a read of it (the ETag header or the etag field of a crontab or entries read, or of the previous replace): a quoted tag, a comma-separated list of them, or `*` for any. A weak tag never matches. Otherwise 412 PRECONDITION_FAILED and nothing is written. Without it the replace is unconditional and removes entries another client added since your read. |
| `data` | body | Shape: `RawCrontabRequest` under Body schemas. |

**HTTP:** `PUT /api/v1/cron/users/{user}/crontab`
**CLI:** `hoody cron crontabs set <user> --crontab <crontab>`

---

### `client.cron.runs` (1) — Latest runs of managed jobs

#### `list` — List recent runs of managed jobs

```typescript
client.cron.runs.list(options?: { user?: string; entry_id?: string; run_id?: string; key?: string; before?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `user` | query | Only runs of this user's jobs |
| `entry_id` | query | Only runs of this managed entry |
| `run_id` | query | Only the run with this id |
| `key` | query | Only the run started by the Run now request with this Idempotency-Key, and that request's receipt (`receipt`) |
| `before` | query | Only runs that started before this RFC 3339 time: pass the started_at of the last run received for the next page |
| `limit` | query | Runs to return, newest first (default 50, max 200) |

**HTTP:** `GET /api/v1/cron/runs`
**CLI:** `hoody cron runs list`

---

### `client.cron.events` (2) — Live events about entries, crontabs and job runs, and the latest runs

#### `connect` — Stream cron events over WebSocket

```typescript
client.cron.events.connect(options?: { since_id?: number; user?: string; entry_id?: string; types?: string }, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' })
```

| Parameter | In | Description |
|---|---|---|
| `since_id` | query | Replay the retained events after this event id, then go live. Without it the stream starts with the next event |
| `user` | query | Only events about this user's crontab and jobs |
| `entry_id` | query | Only events about this managed entry (crontab_changed when it lists the entry) |
| `types` | query | Only these event types, comma-separated: entry_created, entry_updated, entry_deleted, crontab_changed, job_started, job_finished. lag and end always arrive |

**Returns:** `Promise<CronEventsConnectWebSocket>` — an unconnected wrapper: register handlers, then `await ws.connect()`  |  **HTTP:** `GET /api/v1/cron/events/ws`

---

#### `stream` — Stream cron events over SSE

```typescript
client.cron.events.stream(options?: { since_id?: number; user?: string; entry_id?: string; types?: string })
```

| Parameter | In | Description |
|---|---|---|
| `since_id` | query | Replay the retained events after this event id, then go live. Without it the stream starts with the next event. A browser EventSource reconnecting with its Last-Event-ID header resumes the same way |

**Parameters described under `connect`:** `user`, `entry_id`, `types`.

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<CronEventsStreamFrames>>>`  |  **HTTP:** `GET /api/v1/cron/events/sse`
**CLI:** `hoody cron events stream`

---

### `client.cron.kit` (2) — System endpoints

#### `getHealth` — Check service health

```typescript
client.cron.kit.getHealth()
```

**HTTP:** `GET /api/v1/cron/health`
**CLI:** `hoody cron health`

---

#### `getInfo` — Get cron service information

```typescript
client.cron.kit.getInfo()
```

**HTTP:** `GET /api/v1/cron/info`


### Body schemas

- `RawCrontabRequest` — `{ crontab*: string }`
- `DescribeScheduleRequest` — `{ schedule*: string }`
- `CreateEntryRequest` — `{ command*: string, comment: string|null, enabled: bool|null, expires_at: string|null, name: string|null, schedule*: string }`
- `UpdateEntryRequest` — `{ clear_expiration: bool|null, command: string|null, comment: string|null, enabled: bool|null, expected_revision: string|null, expires_at: string|null, name: string|null, schedule: string|null }`
  - `expected_revision` — The entry's `revision` as last read: the update is refused with 412 `PRECONDITION_FAILED` if the entry changed since.
- `RunEntryRequest` — `{ expected_revision: string|null }`
  - `expected_revision` — The entry's `revision` as last read: the run is refused with 412 `PRECONDITION_FAILED` if the entry changed since.

