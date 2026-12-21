> _**CLI skill · `cron` namespace** · ~4,801 tokens · hoody-sdk v1.0.7_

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

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (any port, any namespace) is reached at `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; capability-token gates still apply. Bind `0.0.0.0:<port>`, which always works; a loopback-only listener is also reached on default computers.

## Common workflows

### 1. Schedule

`hoody cron entries create` takes a schedule + command (plus name/comment/expires_at/enabled) and returns the created entry with its `id`. The form: `hoody cron entries create <user> --schedule '<5 fields or @macro>' --command '<command>'`, plus `--name`, `--comment` and `--expires-at <RFC 3339, UTC>`. An entry with `expires_at` deletes itself shortly after that time, so use it for a job that must stop on a given date.

### 2. List

`hoody cron entries list` (fetches every page itself; `--limit N` caps the total, up to 10,000 items or 1,000 requests).

### 3. Edit / disable / extend

`hoody cron entries update` PATCH. It is partial: a field you do not send keeps its value, and `updated_at` advances. `clear_expiration: true` overrides `expires_at` (sent together, the entry ends with no expiry). `enabled: false` keeps rule prefixed `# hoody-cron-disabled:`. The forms: `hoody cron entries update <user> <id>` with `--schedule '*/5 * * * *'`, `--no-enabled` (pause) or `--enabled` (resume), `--expires-at <RFC 3339>`, `--clear-expiration` (keep forever), `--comment <text>`.

### 4. Bulk replace

For a normal bulk replace, read with `hoody cron crontabs get` (sweep), edit the returned text, then call `hoody cron crontabs set` with the body — it revalidates `# hoody-cron:` blocks, and the response has `removed_expired`. If a read or entry call fails with `409 STORED_CRONTAB_INVALID` (the stored crontab cannot be used), read `details` and repair it by calling `hoody cron crontabs set` directly with a complete, valid replacement: PUT does not parse the stored crontab (and without `If-Match` a failed read of it does not stop the replace), and anything you leave out of the replacement is removed.

### 5. Audit all users

`hoody cron crontabs list` → paginated `{ items: [{ user, crontab, etag }], total, page, limit }`, one record per account in `/etc/passwd` whose name the kit accepts; filter for a non-empty `crontab` to find who has jobs. An invalid stored crontab fails the whole page with `409 STORED_CRONTAB_INVALID` naming the user: repair it (workflow 4) and list again; the CLI fetches every page itself, and `--limit N` caps the total (up to 10,000 items or 1,000 requests).

### 6. Check whether a job ran (run history)

`hoody cron runs list --user <user> --entry-id <id> -o json` lists that entry's reported runs, newest first. The entry's own `last_run` holds only its latest reported run, or null. A scheduled run is reported only if `run_reports` was `true` when it ran, and runs reported earlier can stay listed after reporting stops (an entry disabled since, for one), within the history limits (50 ended runs per entry, 30 days); a Run now is recorded either way, so a run cron started is one whose `trigger` is `timer` (Example 1).

## Quirks & gotchas

- `user`: matches `^[A-Za-z0-9_.-]{1,32}$` for the character class, but the validator additionally rejects a **leading** `-` (trailing `-` is allowed).
- Vixie 5-field plus standard `@`-macros; Quartz rejected.
- `command`/`name`/`comment` reject CR, LF, null, VT, FF, NEL, LS and PS; an empty or whitespace-only value is refused too. `command` is capped at 4096 bytes after trimming; `name` (120 bytes) and `comment` (500 bytes) are stored as sent, so blanks around them count toward the cap.
- Send a managed entry's command exactly as a shell would run it, and do not escape `%`: the kit writes it into the crontab as `\%` so cron runs the command unchanged and reads it back the same way. A `\%` you send is escaped again and runs as `\%`, backslash included. Raw lines in a `hoody cron crontabs set` body are written as given, so a `%` there follows crontab rules: a bare `%` ends the command, and `\%` is a literal `%`.
- A managed entry's command is read back from the spool exactly as written, runs of whitespace included, so a later write for that user stores it unchanged: `echo "a  b"` stays `echo "a  b"`.
- `expires_at` RFC 3339, strictly future.
- Body cap 256 KiB by default, which the deployment can change, AND 10,000 lines; duplicate entry id rejected, and a duplicate `id=` within one metadata line is rejected.
- **`hoody cron crontabs set` replaces the whole crontab.** `hoody cron crontabs get` returns each managed entry as its `# hoody-cron:` metadata line followed by its rule line, and PUT parses those pairs back into the same managed entries with the same ids. So a read, edit, write cycle keeps every managed entry whose two lines are still in the body, except one whose `expires_at` has passed by the time of the write (it is dropped and counted in `removed_expired`); a managed entry left out of the body is deleted. Edit the text from `hoody cron crontabs get` instead of writing a fresh body, and do not re-create managed entries after a PUT: they are still there. Re-creating an identical entry answers 200 with the existing one and writes nothing; the same schedule and command with a different name, comment, `expires_at` or `enabled` is `409 ENTRY_EXISTS` (details give its id), so change it with PATCH. Comment or blank lines placed between a metadata line and its rule line are dropped.
- A PUT body may contain `# hoody-cron:` metadata lines written by the caller. The kit revalidates every managed entry it parses from them (schedule, command, name, comment) and rejects duplicate ids, but it does not check where the metadata came from: a well-formed pair written by hand is accepted as a managed entry, and a metadata line it cannot parse or pair is kept as a raw line, except one with two `id=` fields, which refuses the whole body with `400 INVALID_ID`. Every other non-comment line gets the syntax check of `crontab(1)`: a line it would refuse is `400 INVALID_CRONTAB` naming that line, and nothing is written.
- `hoody cron entries list`/`hoody cron entries get` never return an expired entry: a read removes expired entries before it answers.
- `hoody cron entries list` items have `type: "managed"` or `"raw"`; only `managed` items carry `id`.
- Expired managed entries are deleted shortly after `expires_at` passes, whether or not anything reads them.

## Common errors

Error bodies are `{ code, message, details }`, except where noted.

- `409 STORED_CRONTAB_INVALID` — the crontab already stored for the user cannot be used, for example a Unicode line break, a `# hoody-cron:` line with two id fields, a line or byte count over the cap, or a stored line that `crontab(1)` refuses when a delete or the expiry sweep writes back the remaining lines, or when a create or update finds a stored raw line it refuses; nothing in your request is wrong. Read `details` for the reason. Repair it with `hoody cron crontabs set` (workflow 4).
- `400 INVALID_EXPIRES_AT` / `EXPIRES_IN_PAST`.
- `400 INVALID_SCHEDULE / Invalid schedule` — Vixie 5-field plus `@`-macros only; Quartz / 6-field rejected.
- `400 INVALID_USER` (bad user name), `INVALID_COMMAND`, `INVALID_NAME`, `INVALID_COMMENT`: a field failed validation (see Quirks for the rules).
- `400 INVALID_ID`: the `{id}` path segment is not a UUID (`Entry id must be a UUID`), or a `hoody cron crontabs set` body holds two managed entries with the same id, or a `# hoody-cron:` line with two `id=` fields (`Invalid id`).
- `400 INVALID_PAGINATION`: `page` must be 1 or more and `limit` 1 to 200 (default 50). The CLI list commands walk the pages and send at most 200 per request, so a positive integer `--limit` above 200 is a total cap, not a refusal; a `--limit` that is not a positive integer is sent as typed and can be refused.
- `404 USER_NOT_FOUND`: the system user lookup did not find the user. `404 ENTRY_NOT_FOUND`: no managed entry has that id (it may have expired and been swept).
- `413 PAYLOAD_TOO_LARGE`: a request body over the size cap (256 KiB by default), or a crontab over 10,000 lines (a deployment that raised the cap meets a further ceiling of about 40 MB).
- `415 UNSUPPORTED_MEDIA_TYPE`: the Content-Type is neither `application/json` nor an `application/*+json` type. `400 INVALID_JSON`: the body is not valid JSON. `400 INVALID_BODY`: the JSON does not match the request fields (a missing or mistyped field).
- `500 BACKEND_ERROR` (`Internal server error`): a `crontab(1)` subprocess or I/O operation failed or timed out (30 s for a read and for each step of a write). A recognized syntax refusal by `crontab(1)` is `400 INVALID_CRONTAB` instead, and a refused stored line is `409 STORED_CRONTAB_INVALID` (above).
- `403 Forbidden` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only. The body is the plain text `Forbidden`, not JSON.

## Related namespaces

- `terminal`, `daemon`, `exec`, `watch`, `files`.

## Examples

Set `C` (the computer id, from `hoody computers list`) first.

### 1. Set up a nightly DB backup

**Goal:** schedule `pg_dump` daily at 02:00 in the computer's LOCAL timezone unless a `CRON_TZ=` or `TZ=` line earlier in that user's crontab applies (the entry then reads `tz_override: true` with a warning); the kit does no TZ conversion, and only `expires_at` is UTC-anchored, set the entry to expire one year from now.

**Create the entry.** Capture the returned `id`; `schedule_human` should read `"At 02:00 every day"`.

```bash
ID=$(hoody --computer "$C" cron entries create root \
  --schedule '0 2 * * *' \
  --command 'pg_dump -U postgres mydb | gzip > /backups/db-$(date +%F).sql.gz' \
  --name nightly-db-backup \
  --expires-at "$(date -u -d '+1 year' +%FT%TZ)" \
  -o json | jq -r '.id')
```

After the next scheduled time, list the entry's runs (`hoody --computer "$C" cron runs list --entry-id "$ID" -o json`) to confirm cron fired the job; the entry's `last_run` holds only its latest reported run, the list holds the run history. Scheduled runs are reported only while the entry's `run_reports` is `true`: the entry is enabled, its shell is POSIX, and its stored rule carries the current reporter's prefix. A run started on demand with `POST /api/v1/cron/users/{user}/entries/{id}/run` (HTTP only; no CLI command) (Run now) is recorded whatever `run_reports` says, so confirm that cron fired from a run whose `trigger` is `timer`.

### 2. Maintenance window — pause every managed job, do work, resume

**Goal:** disable every managed entry of one user's crontab during a 30-min DB migration; re-enable once clean. Raw crontab lines (entries with `type` `raw`) and other users' crontabs are not touched and keep running: pause those separately, or first convert them to managed entries.

**Step 1 — capture every enabled managed id.** The listing is paginated (50 per page by default, at most 200), so read every page before filtering: a job left on a later page stays enabled through the migration. The CLI fetches every page itself, up to 10,000 items or 1,000 requests, so check that it returned `total` rows. Run steps 1 and 2 as one script that exits on any listing or update failure; a partial list or a failed disable leaves jobs enabled. Even a clean run can skip a job: each page is read from the live crontab after expired entries are removed, so an entry that expires, or one another client adds or removes, between two pages shifts the rows. Keep the crontab still while you collect and disable (no other edits to it, no entry due to expire in the window), then read every page again and start the migration only when no managed entry is still enabled.

```bash
# One call fetches every page.
body=$(hoody --computer "$C" cron entries list root -o json) \
  || { echo "listing failed" >&2; exit 1; }
[ "$(jq '.entries | length' <<<"$body")" -eq "$(jq .total <<<"$body")" ] || { echo "listing incomplete" >&2; exit 1; }
IDS=$(jq -r '.entries[] | select(.type=="managed" and .enabled) | .id' <<<"$body") \
  || { echo "unreadable listing" >&2; exit 1; }
```

**Step 2 — bulk disable.**

```bash
# --no-enabled sends {"enabled":false}; --enabled sends true.
for id in $IDS; do
  hoody --computer "$C" cron entries update root "$id" --no-enabled >/dev/null \
    || { echo "disable failed for $id: do not start the migration" >&2; exit 1; }
done
```

**Step 3 — run your migration. Step 4 — bulk re-enable** the captured ids (same loop with `enabled: true`, that is `--enabled`). After a failed step 2, re-enable the same list: the entries disabled before the failure are still disabled. Entries pick up at their next regular tick; no missed-window catch-up.

### 3. Quick-disable a misbehaving entry by name

**Goal:** stop a runaway job you know only by name (`noisy-job`).

**Step 1 — find its id by name.** Names are not unique, so read every page and require exactly one match; if several entries share the name, pick the intended id explicitly.

```bash
body=$(hoody --computer "$C" cron entries list root -o json) || exit 1   # every page
[ "$(jq '.entries | length' <<<"$body")" -eq "$(jq .total <<<"$body")" ] || { echo "listing incomplete" >&2; exit 1; }
ENTRY_ID=$(jq -r '.entries[] | select(.type=="managed" and .name=="noisy-job") | .id' <<<"$body")
set -- $ENTRY_ID
[ $# -eq 1 ] || { echo "expected one entry named noisy-job, found $#: $ENTRY_ID" >&2; exit 1; }
ENTRY_ID=$1
```

**Step 2 — disable it (entry stays in the listing for forensics; cron won't fire it).**

```bash
hoody --computer "$C" cron entries update root "$ENTRY_ID" \
  --no-enabled --comment "disabled $(date -u +%FT%TZ) — investigating"
```

**Step 3 — re-enable later** by calling the same update with `enabled: true`, that is `--enabled`.

### 4. Atomic full-crontab replace from versioned config

**Goal:** your IaC layer keeps the canonical crontab as a string in Git; on deploy, push the whole thing. Warning: The canonical text becomes the whole crontab: raw lines not in it are removed, and so is every managed entry whose `# hoody-cron:` metadata and rule lines are not in it.

Snapshot the current state first, then push the canonical text:

```bash
hoody --computer "$C" cron crontabs get root -o json > /tmp/cron-snapshot.json || exit 1
hoody --computer "$C" cron crontabs set root \
  --crontab "$(cat /etc/iac/canonical-crontab.txt)"
```

### 5. Rotate-and-replace pattern — read, edit text, write back

**Goal:** remove ONE hand-written line (it has no id) without disturbing the rest. Match the whole line exactly, but keep a matching line whose nearest line above, past blank and comment lines, is a `# hoody-cron:` metadata line: it is a managed entry's rule (the parser pairs the two across blanks and comments), and dropping it orphans the entry. First read every page of `hoody cron entries list` and stop if a raw item's `line`, after leading whitespace, starts with `# hoody-cron:`: that is malformed metadata, which the parser treats as a plain comment, so the rule under it is a raw job that this filter would still keep. Every unprotected copy of the line goes: a raw line held twice loses both copies and the job no longer runs.

**Step 1 — fetch** the multi-line string and its `etag`. **Step 2 — edit client-side** (split, drop, rejoin). **Step 3 — write back** with the `etag` as a precondition (`--if-match`): a crontab changed since the read answers `412 PRECONDITION_FAILED` and nothing is written, so read again, recompute and retry; without it the write removes anything another client added since your read. Managed entries that have not expired survive with their ids (see the `hoody cron crontabs set` quirk): leave their lines untouched and re-create nothing afterwards.

```bash
# Check the read and the parse separately: a failed read must never become an empty PUT.
BODY=$(hoody --computer "$C" cron crontabs get root -o json) || exit 1
CUR=$(jq -er '.crontab | select(type == "string")' <<<"$BODY") || exit 1
ETAG=$(jq -er '.etag' <<<"$BODY") || exit 1
NEW=$(printf '%s\n' "$CUR" | awk -v target='*/30 * * * * /old.sh' \
  '{ keep = $0 != target || prev ~ /^[[:space:]]*# hoody-cron:/
     if ($0 !~ /^[[:space:]]*($|#)/ || $0 ~ /^[[:space:]]*# hoody-cron(-disabled)?:/) prev = $0 } keep')
hoody --computer "$C" cron crontabs set root --crontab "$NEW" --if-match "$ETAG"
```

## Reference

### `hoody cron` (12) — Cron scheduling

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody cron crontabs get` | read | get crontab | `cron.crontabs.get` | `hoody cron crontabs get alice` |
| `hoody cron crontabs list` | read | list all crontabs | `cron.crontabs.list` | `hoody cron crontabs list --page 1 --limit 10` |
| `hoody cron crontabs set` | write | put crontab | `cron.crontabs.set` | `hoody cron crontabs set alice --crontab <crontab>` |
| `hoody cron entries create` | write | create entry | `cron.entries.create` | `hoody cron entries create alice --command 'ls -la' --comment Hello --enabled --schedule '0 * * * *'` |
| `hoody cron entries delete` | destructive | delete entry | `cron.entries.delete` | `hoody cron entries delete alice 3fa85f64-5717-4562-b3fc-2c963f66afa6 -y` |
| `hoody cron entries get` | read | get entry | `cron.entries.get` | `hoody cron entries get alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries list` | read | list entries | `cron.entries.list` | `hoody cron entries list alice --page 1 --limit 10` |
| `hoody cron entries update` | write | update entry | `cron.entries.update` | `hoody cron entries update alice 3fa85f64-5717-4562-b3fc-2c963f66afa6 --clear-expiration --command 'ls -la'` |
| `hoody cron events stream` | read | Live-tail cron events over Server-Sent Events: entries created, updated or deleted, crontabs changed, jobs started and finished. Filter with `--user`, `--entry-id` and `--types`; resumes from `--since-id` on reconnect. | `cron.events.stream` | `hoody cron events stream --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron health` | read | health check | `cron.kit.getHealth` | `hoody cron health` |
| `hoody cron open` | action | Open the Cron kit job manager in your browser |  | `hoody cron open` |
| `hoody cron runs list` | read | List the latest runs of managed jobs, newest first (kept on disk when it can be used, so a restart keeps them) | `cron.runs.list` | `hoody cron runs list --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |

