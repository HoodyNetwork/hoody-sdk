> _**HTTP skill · `cron` namespace** · ~6,680 tokens · hoody-sdk v1.0.13_

# `cron` — managed crontab entries per system user

## Purpose

Edits the `crontab(1)` of a system user of the computer. Managed entries (id, name, comment, expiry, paused or not) live next to hand-written lines, which are kept.

## When to use

- Recurring jobs, and one-time ones such as a reminder in 20 minutes.
- Jobs that must end for good on a given date (they delete themselves; to stop for a while, pause).
- Changing a crontab without losing its hand-written lines.

## When NOT to use

- One command right now → `terminal` or `exec`. Long-running program → `daemon`. Reacting to file changes → `watch`.
- A job of several steps that must tell somebody when it fails, or that uses a database or an AI → `exec`, workflow 2 (it keeps the error text of each run; its times are UTC). One web request on a schedule → `curl`, workflow 4.

## Prerequisites

- An existing system user of the computer, for example `user` or `root`.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Schedule a job

```bash
KIT="https://${P}-${C}-cron-1.${N}.computers.hoody.com"   # project id, computer id, server name
curl -sS --fail-with-body -X POST "$KIT/api/v1/cron/users/user/entries" \
  -H 'Content-Type: application/json' -d '{
    "name": "nightly-job",
    "schedule": "0 2 * * *",
    "command": "/bin/sh /home/user/job.sh >>/home/user/job.log 2>&1"
  }'
```

`user` in the path is the system user the job runs as. Optional fields: `comment`, `enabled` (`false` creates it paused) and `expires_at` (RFC 3339, UTC): no run starts at or after that time, and the entry is deleted shortly after it.

The answer has the entry's `id` and `next_runs`, at most three next run times with their UTC offset (`null` when none comes: paused, `@reboot`, expired before): compare them with what the person asked for.

- **The schedule** is 5 fields or an `@` macro such as `@daily` or `@reboot` (no seconds field), in the computer's local time zone, which may not be the person's.
- **07:30 in the person's zone, all year**: Example 1 has the lines that work out the schedule, with both hours when the clocks differ, and the check in front of the command. Is it another weekday in the computer's zone? Shift the schedule's weekdays too. If the computer's time zone is changed later, work the schedule out anew, or the job may never run. Started at any other hour, this command does nothing and still ends with 0: for the test run (workflow 6) start only the part after `||`.
- **Once, at a set time**: name the day and the month (`0 21 27 12 *`) and let the entry expire an hour later (in UTC); without an expiry it runs again every year. In 20 minutes: `date -d '+20 minutes' '+%-M %-H %-d %-m *'` on the computer prints the schedule.
- **Never twice at once**: cron starts a run even while the last one is still going. Begin the command with `flock -n /home/user/job.lock /bin/sh /home/user/job.sh`: a run that finds the lock taken ends at once, with exit code 1.
- **The command** is one line of at most about 700 bytes: put a longer one into a script file and start that. Write `%` as in a shell, not `\%` (the backslash would stay): it is escaped for cron for you.
- **The job runs** under `/bin/sh` with `PATH=/usr/bin:/bin` and the `HOME` of its user (`user`: `/home/user`, `root`: `/root`), unless lines above it in the crontab set others. Write full paths. It has none of your shell's variables and none of the built-in `HOODY_…` ones (`HOODY_COMPUTER_ID` is empty): write the value itself. Variables set for the whole computer (`computers env`) do arrive, a change with the next run. Its output is not kept: send it to a file, as above.
- **It has no sign-in.** `hoody` works in it without one for the kits of the same computer, for jobs of `user` and `root`. So a job can tell the person itself: `hoody notifications send --display-id 1 --summary "$(find /home/user/photos -type f | wc -l) files"` (on their phone too, once they switched alerts on: `notifications`). Anything else (exit code mostly `77`) needs `hoody login`, run once as the job's user; from then on every `hoody` command in that user's jobs needs `--computer <id>`.

Then start it once and look at what it did (workflow 6).

**"… every night."** First look for a job that does this already (workflow 2): change that one, never make a second. Take the usual time in the person's time zone (three at night for a backup), and say when it runs next, in that time zone. **A backup:** Example 1, for a Postgres database, seven copies. Say that a copy on the same disk is lost with the computer. A job that needs to reach another computer gets a small key of its own (`api`, workflow 12). Checking a backup and going back to one: `sqlite`, workflow 8 (what it says about asking first holds for every database).

### 2. List, find an id by name

```bash
curl -sS --fail-with-body "$KIT/api/v1/cron/users/user/entries?page=1&limit=200" \
  | jq -r '.total, (.entries[] | select(.name=="nightly-job") | .id)'
```

`limit` is 50 by default and 200 at most: with a `total` above 200, read the next pages too. Jobs of all users: workflow 5.

Names are not unique: with more than one id, look at the entries and pick the one you mean. Items have `type` `managed` or `raw` (a hand-written line), in the list of all users `managed` or `job`; only `managed` items have an `id`.

### 3. Change, pause, resume, delete

```bash
curl -sS --fail-with-body -X PATCH "$KIT/api/v1/cron/users/user/entries/$ID" \
  -H 'Content-Type: application/json' -d '{"enabled": false}'   # pause; true resumes
# Gone for good, so show the entry and wait for the yes:
# curl -sS --fail-with-body -X DELETE "$KIT/api/v1/cron/users/user/entries/$ID"
```

PATCH also takes `schedule`, `command`, `name`, `comment`, `expires_at`, and `clear_expiration: true` (keep it forever; it wins over `expires_at`).

**An entry named `hoody-timer-…` belongs to a Bot or a chat of the agent.** You can pause it here, but never change its schedule or command here: the timer keeps its own times and may then skip every run. Ask that Bot or chat for the other time, or for a repeating one use `PATCH /api/v1/agent/timers/{timer_id}` with `days`, `at` and `zone`. `days` is a list such as `["mon","tue"]`, `at` a time such as `10:00`; the timer's id is the folder name after `.hoody/timers/` in the entry's command.

A field you do not send keeps its value. A pause has no end date: the entry stays off until somebody resumes it. But an entry with `expires_at` is removed on that day, paused or not: clear it first (`"clear_expiration":true`) if the pause can last longer, and set it again later. Runs missed while an entry is paused are not made up. Delete only after the person's yes; a pause can be undone.

### 4. Edit a whole crontab as text

Needed only for hand-written lines; use workflow 3 for managed entries. **`PUT /api/v1/cron/users/{user}/crontab` replaces the whole crontab: every line and every managed entry that is not in the new text is deleted.** So read it with `GET /api/v1/cron/users/{user}/crontab`, keep a copy, change that text and write it back with the `etag` of the read (`If-Match` header), so that a change made in between is refused (`412 PRECONDITION_FAILED`) instead of lost. Complete scripts, each a section of its own: `3. Replace the whole crontab from a file`, `4. Remove one hand-written line`.

- A managed entry is two lines: `# hoody-cron:` and the rule below it (`# hoody-cron-disabled:` in front of the rule when paused). Leave both as they are and the entry stays, with its id. Never put a `#` in front of its rule: the next job below would become its rule. Pause it instead (workflow 3). Never copy the two lines to make a second job (`400 INVALID_ID`): create one (workflow 1).
- In a hand-written line cron's own rule applies: a bare `%` ends the command, `\%` is a percent sign.

### 5. See who has jobs

`GET /api/v1/cron/entries` (`page`, `limit` as in workflow 2) returns the jobs of all users; `unreadable_users` names those whose crontab could not be read. `GET /api/v1/cron/crontab` returns the texts: `{ items: [{ user, crontab, etag }], total, page, limit }`, one item per account, most with an empty `crontab`. One unusable stored crontab fails the whole `/crontab` list with `409 STORED_CRONTAB_INVALID` naming the user: repair it (Common errors) and list again.

### 6. Check that a job works

**This run does the real job:** if it sends, orders, pays or deletes and the person did not ask for a run, ask first. Start it once, then look at the file it should have written, and at its time: `exit_code` 0 alone does not prove the job did anything (after a pipe it is the last command's).

```bash
curl -sS --fail-with-body -X POST "$KIT/api/v1/cron/users/user/entries/$ID/run" \
  -H 'Content-Type: application/json' -d '{}'      # starts the real command as cron would, and does not wait for its end
curl -sS "$KIT/api/v1/cron/runs?user=user&entry_id=$ID"
```

A paused entry cannot be started (`409 ENTRY_DISABLED`). After a lost answer look at the runs before you start it again: without an `Idempotency-Key` header every request runs the command once more (`409 RUN_IN_PROGRESS` while the first run is still going). `GET /api/v1/cron/info` shows whether the cron daemon is running (`cron_daemon`) and the computer's `timezone`.

- The answer is `{ runs: [{ started_at, status, exit_code, trigger }] }` (also `finished_at`, `duration_ms`; never the output; `status` is `running`, `finished`, also when it failed, or `lost`), newest first; `started_at` is RFC 3339. `trigger` is `timer` when cron started the run, `manual` for Run now. Only a `timer` run proves that cron fires the job. Hand-written lines have no runs. Kept are each entry's last 50 ended runs of the last 30 days; the entry's `last_run` is the latest.

## Quirks & gotchas

- No `timer` run in the list although one was due? Such runs are recorded only while the entry's `run_reports` is `true`: not when paused or under a `SHELL=` that is not a POSIX shell. A run of an `@reboot` job waits up to 10 s for this service, so that it is in the list. It is still missing when the service takes longer to start or is an older version: then let the job write to a file and look there.
- A `CRON_TZ=` or `TZ=` line in the crontab does not move an entry when `cron_impl` is `vixie` (`GET /api/v1/cron/info` names it): every entry runs on the computer's clock, and the line is only handed to the command. Another cron may read the hours in the zone of `CRON_TZ=`. For such entries `tz_override` is `true` and `next_runs` null.
- Creating the same entry again returns the existing one and writes nothing: an id from a create can be a job of the person. Look at it before you change it, and delete it only after their yes. The same schedule and command with another name, comment, expiry or paused state is `409 ENTRY_EXISTS`, with the id in `details`: look at it, and update it if it is the one you mean.
- No `command`, `name` (120 bytes) or `comment` (500 bytes) may be empty or contain a line break; the last two are stored as sent.

## Common errors

Error bodies are `{ code, message, details }`; `details` says which field or line and why.

- `409 STORED_CRONTAB_INVALID`: the crontab already stored for the user is unusable; your request is fine. `details` has the reason. Every read of this crontab fails the same way, so first save it on the computer (`crontab -l > "$HOME/crontab-before-repair-$(date +%s).txt"` as that user), repair that text, then write it back complete with `PUT /api/v1/cron/users/{user}/crontab` without `If-Match`. Whatever you leave out is deleted.
- `400 INVALID_CRONTAB`: `crontab(1)` would refuse a line of the text you wrote; the answer names the line, and nothing was changed.
- `400 INVALID_SCHEDULE`: a seconds field, `?`, `L`, `W` and `#` are refused.
- `400 EXPIRES_IN_PAST` / `INVALID_EXPIRES_AT`: the expiry must be RFC 3339 and in the future.
- `400 INVALID_ID`: the entry id is not a UUID, or (message only `Invalid id`) a crontab text holds the same managed entry twice.
- `400 INVALID_USER`: a user name has 1 to 32 letters, digits, `.`, `_` or `-` and does not start with `-`.
- `400 INVALID_COMMAND`, `INVALID_NAME`, `INVALID_COMMENT`, `INVALID_PAGINATION`, `INVALID_JSON`, `INVALID_BODY` and `415 UNSUPPORTED_MEDIA_TYPE`: the message and `details` say what to correct.
- `404 USER_NOT_FOUND`: no such system user on the computer. `404 ENTRY_NOT_FOUND`: no managed entry with that id for this user; it may have expired.
- `500 BACKEND_ERROR` (`Internal server error`): the computer's `crontab(1)` failed or took over 30 seconds. Read the crontab before you repeat a write.
- `403` with the plain text `Forbidden`: Hoody Kit programs are reached through their URLs only. A program on the computer itself, also when the access rules shut the computer out of its own URL, takes the socket: `curl --unix-socket /run/hoody-cron/entries.sock http://localhost/api/v1/cron/users/user/entries`, as that same system user, with the same paths for managed entries. The runs stand there under `/api/v1/cron/users/user/runs?entry_id=<id>` (without a `user` in the query), and Run now is not offered.

## Related namespaces

- `terminal`, `daemon`, `exec`, `watch`, `files`, `notifications`.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first, and run each example as a script.

### 1. Nightly database backup at three, seven copies

At 03:00 in the owner's time zone. A failed dump never replaces or removes a good copy. `user` must be able to open the database `mydb` without a password prompt. Every backup job has a folder of its own, and removes nothing but its own checked copies there. **Deleting old copies needs the person's yes:** until then `KEEP` stays empty and every copy stays. Ask for it when you report.

On the computer (`terminal`, workflow 1):

```bash
D=/home/user/backups/nightly-mydb      # a new folder for this job alone; exists already: take another name in every line
mkdir -p /home/user/backups && mkdir "$D" && cat > "$D/backup.sh" <<'E' &&
KEEP=      # 7 after the person's yes: then only the newest seven copies of this job stay
D=/home/user/backups/nightly-mydb; T=$(mktemp "$D/.new-XXXXXX") || exit 1      # a file of its own, until it is checked
trap 'rm -f "$T" "$T.gz"' EXIT
pg_dump mydb >"$T" && gzip "$T" && gzip -t "$T.gz" && mv "$T.gz" "$D/ok-$(date +%F-%H%M%S)-${T##*-}.sql.gz" || exit 1
[ -z "$KEEP" ] || ls -1 "$D"/ok-*.sql.gz | sort | head -n "-$KEEP" | xargs -r rm --      # ok-: only copies checked above
E
/bin/sh "$D/backup.sh" && ls -l "$D" &&      # run once now: is the new file there, not tiny?
at3() { env -u TZ date -d "TZ=\"Europe/Paris\" 2027-$1 03:00" "+$2"; } &&      # the owner's zone
M=$(at3 01-15 %-M) && H=$(for n in $(seq 0 364); do at3 "$(date -d "2027-01-01 +$n days" +%m-%d)" %-H 2>/dev/null || :; done) &&      # every day of the year: the two clocks may change on different days; a day without a 03:00 is left out
S="$M $(printf '%s\n' $H | sort -nu | paste -sd,) * * *" && echo "S='$S'"
```

The last line prints the schedule, such as `S='0 1,2 * * *'` on a computer in UTC. No line: a step failed, stop. Put it in place of the first line below. With two hours in it, `next_runs` names the runs of both: only those at 03:00 in the owner's zone make a copy, tell the person the first of these.

```bash
S='<the printed schedule>'
curl -sS --fail-with-body -X POST "https://${P}-${C}-cron-1.${N}.computers.hoody.com/api/v1/cron/users/user/entries" \
  -H 'Content-Type: application/json' -d "$(jq -nc --arg s "$S" '{name: "nightly-mydb", schedule: $s,
    command: "[ \"$(TZ=Europe/Paris date +%H)\" != 03 ] || /bin/sh /home/user/backups/nightly-mydb/backup.sh 2>>/home/user/backups/nightly-mydb/backup.log"}')" |
  jq 'if .id then {id, schedule_human, next_runs} else error(tostring) end'
```

### 2. Pause every managed job of a user during maintenance, then resume

Hand-written (`raw`) lines and other users' jobs keep running: pause those separately. Do not edit the crontab meanwhile, and do not start the maintenance if a listing or a pause failed. A job added, or one that expires, between two pages can be missed, so list once more before you start: no managed entry may still be enabled. A pause does not stop a run that has begun: wait until the runs list of the user (workflow 6, without the entry id, with `limit` 200) shows none with the status `running`. It is newest first and does not say when there is more: ask again with `before` = the last `started_at` until it comes back empty. Under a `SHELL=` that is not a POSIX shell it shows no timer runs: look at the computer's processes instead.

```bash
KIT="https://${P}-${C}-cron-1.${N}.computers.hoody.com"
IDS=""; page=1
while :; do
  body=$(curl -sS --fail-with-body "$KIT/api/v1/cron/users/user/entries?page=$page&limit=200") \
    || { echo "listing page $page failed: $body" >&2; exit 1; }
  ids=$(jq -r '.entries[] | select(.type=="managed" and .enabled) | .id' <<<"$body") || exit 1
  IDS="$IDS $ids"
  [ $((page * 200)) -lt "$(jq -r .total <<<"$body")" ] || break
  page=$((page + 1))
done
echo "$IDS"   # keep this list: you need it to resume
for id in $IDS; do
  out=$(curl -sS --fail-with-body -X PATCH "$KIT/api/v1/cron/users/user/entries/$id" \
    -H 'Content-Type: application/json' -d '{"enabled":false}') \
    || { echo "pause failed for $id: do not start: $out" >&2; exit 1; }
done
```

Resume with the same loop over the same ids and `{"enabled":true}`, also after a pause that failed halfway. An id that answers 404 `ENTRY_NOT_FOUND` has expired meanwhile: leave it out and go on with the rest. Only these ids: the other entries were paused before. Jobs go on at their next regular time.

### 3. Replace the whole crontab from a file

For a crontab that is kept in a file, for example in Git. Warning: the file becomes the whole crontab. Hand-written lines that are not in it are removed, and so is every managed entry whose two lines are not in it. The saved copy is the only way back: write its `crontab` text the same way.

```bash
KIT="https://${P}-${C}-cron-1.${N}.computers.hoody.com"
NEW=$(cat /home/user/crontab.txt) || exit 1
[ -n "$NEW" ] || { echo "empty file, nothing replaced" >&2; exit 1; }
SNAP="$HOME/crontab-before-$(date +%Y%m%dT%H%M%S).json"
curl -sSf "$KIT/api/v1/cron/users/user/crontab" > "$SNAP" || exit 1
ETAG=$(jq -er '.etag' "$SNAP") || exit 1
jq -r .crontab "$SNAP" | diff - /home/user/crontab.txt    # what goes ("<") and what comes (">")
# Only when every "<" line may go. This replaces every job of the user:
# curl -sS --fail-with-body -X PUT "$KIT/api/v1/cron/users/user/crontab" \
#   -H 'Content-Type: application/json' -H "If-Match: $ETAG" -d "$(jq -nc --arg c "$NEW" '{crontab:$c}')"
```

### 4. Remove one hand-written line

It has no id, so edit the text. The filter drops every line equal to the target (a line that is there twice loses both), but never the rule of a managed entry, which stands below its `# hoody-cron:` line. After `412 PRECONDITION_FAILED` run it again: the crontab changed since the read. Read back afterwards to confirm that the line is gone.

```bash
KIT="https://${P}-${C}-cron-1.${N}.computers.hoody.com"
# Check every step: a failed read or filter must never become an empty crontab.
BODY=$(curl -sS --fail-with-body "$KIT/api/v1/cron/users/user/crontab") || { echo "$BODY" >&2; exit 1; }
CUR=$(jq -er '.crontab | select(type == "string")' <<<"$BODY") || exit 1
ETAG=$(jq -er '.etag' <<<"$BODY") || exit 1
NEW=$(printf '%s\n' "$CUR" | TARGET='*/30 * * * * /old.sh' awk \
  '{ keep = $0 != ENVIRON["TARGET"] || prev ~ /^[[:space:]]*# hoody-cron:/
     if ($0 !~ /^[[:space:]]*($|#)/ || $0 ~ /^[[:space:]]*# hoody-cron(-disabled)?:/) prev = $0 } keep') || exit 1
diff <(printf '%s\n' "$CUR") <(printf '%s\n' "$NEW")
# Only when nothing but your line goes. This writes the whole crontab:
# curl -sS --fail-with-body -X PUT "$KIT/api/v1/cron/users/user/crontab" \
#   -H 'Content-Type: application/json' -H "If-Match: $ETAG" -d "$(jq -nc --arg c "$NEW" '{crontab:$c}')"
```

## Reference

### `crontabs` (3) — Raw crontab management

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/cron/users/{user}/crontab` | Get a user's raw crontab |  |
| `GET /api/v1/cron/crontab` | List users' raw crontabs | `?page` `?limit` |
| `PUT /api/v1/cron/users/{user}/crontab` | Replace a user's raw crontab | `H:If-Match` `body*:cron_RawCrontabRequest` |

**Param notes:**

- `user` — System username
- `page` — Page number (1-based, default 1)
- `limit` — Items per page (default 50, max 200)
- `If-Match` — Optional precondition (RFC 9110): replace the crontab only if it is still at one of these ETags, as returned by a read of it (the ETag header or the etag field of a crontab or entries read, or of the previous replace): a quoted tag, a comma-separated list of them, or `*` for any. A weak tag never matches. Otherwise 412 PRECONDITION_FAILED and nothing is written. Without it the replace is unconditional and removes entries another client added since your read.

### `entries` (8) — Managed entry CRUD

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/cron/users/{user}/entries` | Create a managed entry | `body*:cron_CreateEntryRequest` |
| `DELETE /api/v1/cron/users/{user}/entries/{id}` | Delete a managed entry | `?expected_revision` |
| `POST /api/v1/cron/schedule/describe` | Check a schedule and preview its runs | `body*:cron_DescribeScheduleRequest` |
| `GET /api/v1/cron/users/{user}/entries/{id}` | Get a managed entry |  |
| `GET /api/v1/cron/users/{user}/entries` | List a user's crontab entries | `?page` `?limit` |
| `GET /api/v1/cron/entries` | List entries across users | `?user` `?page` `?limit` |
| `POST /api/v1/cron/users/{user}/entries/{id}/run` | Run a managed entry now | `H:Idempotency-Key` `body*:cron_RunEntryRequest` |
| `PATCH /api/v1/cron/users/{user}/entries/{id}` | Update a managed entry | `body*:cron_UpdateEntryRequest` |

**Param notes:**

- `user` — System username _(on `POST /api/v1/cron/users/{user}/entries`, `DELETE /api/v1/cron/users/{user}/entries/{id}`, `GET /api/v1/cron/users/{user}/entries/{id}` +3 more)_
- `expected_revision` — The entry's revision as last read: the entry is deleted only if it is still at it (412 otherwise)
- `page` — Page number (1-based, default 1)
- `limit` — Items per page (default 50, max 200)
- `user` — Only this user's entries _(on `GET /api/v1/cron/entries`)_
- `Idempotency-Key` — A key new for this operation (1 to 255 visible ASCII characters). It is saved before the command starts: the same key and body answer the receipt of that request (200, or the same 500 when the command could not start; `state` follows the run) and never run the command again for 24 hours, and the receipt is read at GET /api/v1/cron/runs?key=. Without it, every accepted request runs the command again, so a retry cannot be told from a new request

### `events` (2) — Live events about entries, crontabs and job runs, and the latest runs

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/cron/events/ws` | Stream cron events over WebSocket | `?since_id` `?user` `?entry_id` `?types` |
| `GET /api/v1/cron/events/sse` | Stream cron events over SSE | `?since_id` `?user` `?entry_id` `?types` |

**Param notes:**

- `since_id` — Replay the retained events after this event id, then go live. Without it the stream starts with the next event _(on `GET /api/v1/cron/events/ws`)_
- `user` — Only events about this user's crontab and jobs
- `entry_id` — Only events about this managed entry (crontab_changed when it lists the entry)
- `types` — Only these event types, comma-separated: entry_created, entry_updated, entry_deleted, crontab_changed, job_started, job_finished. lag and end always arrive
- `since_id` — Replay the retained events after this event id, then go live. Without it the stream starts with the next event. A browser EventSource reconnecting with its Last-Event-ID header resumes the same way _(on `GET /api/v1/cron/events/sse`)_

### `kit` (2) — System endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/cron/health` | Check service health |  |
| `GET /api/v1/cron/info` | Get cron service information |  |

### `runs` (1) — Latest runs of managed jobs

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/cron/runs` | List recent runs of managed jobs | `?user` `?entry_id` `?run_id` `?key` `?before` `?limit` |

**Param notes:**

- `user` — Only runs of this user's jobs
- `entry_id` — Only runs of this managed entry
- `run_id` — Only the run with this id
- `key` — Only the run started by the Run now request with this Idempotency-Key, and that request's receipt (`receipt`)
- `before` — Only runs that started before this RFC 3339 time: pass the started_at of the last run received for the next page
- `limit` — Runs to return, newest first (default 50, max 200)

### `timezone` (1) — Time zone of the computer

| Method | Summary | Params |
|--------|---------|--------|
| `PUT /api/v1/cron/timezone` | Set the computer's time zone | `body*:cron_SetTimezoneRequest` |


### Body schemas

- `cron_RawCrontabRequest` — `{ crontab*: string }`
- `cron_DescribeScheduleRequest` — `{ schedule*: string }`
- `cron_CreateEntryRequest` — `{ command*: string, comment: string|null, enabled: bool|null, expires_at: string|null, name: string|null, schedule*: string }`
- `cron_UpdateEntryRequest` — `{ clear_expiration: bool|null, command: string|null, comment: string|null, enabled: bool|null, expected_revision: string|null, expires_at: string|null, name: string|null, schedule: string|null }`
  - `expected_revision` — The entry's `revision` as last read: the update is refused with 412 `PRECONDITION_FAILED` if the entry changed since.
- `cron_RunEntryRequest` — `{ expected_revision: string|null }`
  - `expected_revision` — The entry's `revision` as last read: the run is refused with 412 `PRECONDITION_FAILED` if the entry changed since.
- `cron_SetTimezoneRequest` — `{ timezone*: string }`
