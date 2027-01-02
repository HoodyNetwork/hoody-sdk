> _**CLI skill · `cron` namespace** · ~5,560 tokens · hoody-sdk v1.0.13_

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

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Schedule a job

```bash
hoody --computer "$C" cron entries create user --name nightly-job \
  --schedule '0 2 * * *' \
  --command '/bin/sh /home/user/job.sh >>/home/user/job.log 2>&1' -o json
```

`$C` is the computer id; on that computer itself, without a sign-in, leave `--computer "$C"` out. `user` is the system user the job runs as. Optional: `--comment <text>`, `--no-enabled` (create it paused) and `--expires-at <RFC 3339, UTC>`: no run starts at or after that time, and the entry is deleted shortly after it.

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
hoody --computer "$C" cron entries list user -o json | jq -r '.entries[] | select(.name=="nightly-job") | .id'
```

The list fetches every page itself (`--limit N` caps the total; at most 10,000 items or 1,000 requests).

Names are not unique: with more than one id, look at the entries and pick the one you mean. Items have `type` `managed` or `raw` (a hand-written line); only `managed` items have an `id`.

### 3. Change, pause, resume, delete

```bash
hoody --computer "$C" cron entries update user <id> --schedule '*/5 * * * *'   # also --command, --name, --comment
hoody --computer "$C" cron entries update user <id> --no-enabled               # pause; --enabled resumes
hoody --computer "$C" cron entries update user <id> --expires-at 2027-06-30T00:00:00Z   # --clear-expiration: keep it forever
# Gone for good, so show the entry and wait for the yes (without `-y` the command asks too):
# hoody --computer "$C" cron entries delete user <id> -y
```

**An entry named `hoody-timer-…` belongs to a Bot or a chat of the agent.** You can pause it here, but never change its schedule or command here: the timer keeps its own times and may then skip every run. Ask that Bot or chat for the other time.

A field you do not send keeps its value. A pause has no end date: the entry stays off until somebody resumes it. But an entry with `expires_at` is removed on that day, paused or not: clear it first (`--clear-expiration`) if the pause can last longer, and set it again later. Runs missed while an entry is paused are not made up. Delete only after the person's yes; a pause can be undone.

### 4. Edit a whole crontab as text

Needed only for hand-written lines; use workflow 3 for managed entries. **`hoody cron crontabs set` replaces the whole crontab: every line and every managed entry that is not in the new text is deleted.** So read it with `hoody --computer "$C" cron crontabs get user -o json`, keep a copy, change that text and write it back with the `etag` of the read (`--if-match`), so that a change made in between is refused (`412 PRECONDITION_FAILED`) instead of lost. Complete scripts, each a section of its own: `3. Replace the whole crontab from a file`, `4. Remove one hand-written line`.

- A managed entry is two lines: `# hoody-cron:` and the rule below it (`# hoody-cron-disabled:` in front of the rule when paused). Leave both as they are and the entry stays, with its id. Never put a `#` in front of its rule: the next job below would become its rule. Pause it instead (workflow 3). Never copy the two lines to make a second job (`400 INVALID_ID`): create one (workflow 1).
- In a hand-written line cron's own rule applies: a bare `%` ends the command, `\%` is a percent sign.

### 5. See who has jobs

`hoody --computer "$C" cron crontabs list -o json` returns every page as `{ items: [{ user, crontab, etag }], total, page, limit }`, one item per account of the computer: those with a non-empty `crontab` have jobs. One unusable stored crontab fails the whole list with `409 STORED_CRONTAB_INVALID` naming the user: repair it (Common errors) and list again.

### 6. Check that a job works

**This run does the real job:** if it sends, orders, pays or deletes and the person did not ask for a run, ask first. Start it once, then look at the file it should have written, and at its time: `exit_code` 0 alone does not prove the job did anything (after a pipe it is the last command's).

```bash
hoody --computer "$C" cron entries run user <id> -o json      # starts the real command as cron would, and does not wait for its end
hoody --computer "$C" cron runs list --user user --entry-id <id> -o json
```

A paused entry cannot be started (`409 ENTRY_DISABLED`). After a lost answer look at the runs before you start it again: without `--idempotency-key` every call runs the command once more (`409 RUN_IN_PROGRESS` while the first run is still going).

- The answer is `{ runs: [{ started_at, status, exit_code, trigger }] }` (also `finished_at`, `duration_ms`; never the output; `status` is `running`, `finished`, also when it failed, or `lost`), newest first; `started_at` is RFC 3339. `trigger` is `timer` when cron started the run, `manual` for Run now. Only a `timer` run proves that cron fires the job. Hand-written lines have no runs. Kept are each entry's last 50 ended runs of the last 30 days; the entry's `last_run` is the latest.

## Quirks & gotchas

- No `timer` run in the list although one was due? Such runs are recorded only while the entry's `run_reports` is `true`: not when paused or under a `SHELL=` that is not a POSIX shell. A run of an `@reboot` job waits up to 10 s for this service, so that it is in the list. It is still missing when the service takes longer to start or is an older version: then let the job write to a file and look there.
- A `CRON_TZ=` or `TZ=` line in the crontab does not move an entry when `cron_impl` is `vixie` (`GET /api/v1/cron/info` on the kit URL names it): every entry runs on the computer's clock, and the line is only handed to the command. Another cron may read the hours in the zone of `CRON_TZ=`. For such entries `tz_override` is `true` and `next_runs` null.
- Creating the same entry again returns the existing one and writes nothing: an id from a create can be a job of the person. Look at it before you change it, and delete it only after their yes. The same schedule and command with another name, comment, expiry or paused state is `409 ENTRY_EXISTS`, with the id in `details`: look at it, and update it if it is the one you mean.
- No `command`, `name` (120 bytes) or `comment` (500 bytes) may be empty or contain a line break; the last two are stored as sent.

## Common errors

Error bodies are `{ code, message, details }`; `details` says which field or line and why.

- `409 STORED_CRONTAB_INVALID`: the crontab already stored for the user is unusable; your request is fine. `details` has the reason. Every read of this crontab fails the same way, so first save it on the computer (`crontab -l > "$HOME/crontab-before-repair-$(date +%s).txt"` as that user), repair that text, then write it back complete with `hoody cron crontabs set` without `--if-match`. Whatever you leave out is deleted.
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

Set `C` (the computer id, from `hoody computers list`) first, and run each example as a script.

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
hoody --computer "$C" cron entries create user --name nightly-mydb --schedule "$S" -o json \
  --command '[ "$(TZ=Europe/Paris date +%H)" != 03 ] || /bin/sh /home/user/backups/nightly-mydb/backup.sh 2>>/home/user/backups/nightly-mydb/backup.log' |
  jq '{id, schedule_human, next_runs}'
```

### 2. Pause every managed job of a user during maintenance, then resume

Hand-written (`raw`) lines and other users' jobs keep running: pause those separately. Do not edit the crontab meanwhile, and do not start the maintenance if a listing or a pause failed. A job added, or one that expires, between two pages can be missed, so list once more before you start: no managed entry may still be enabled. A pause does not stop a run that has begun: wait until the runs list of the user (workflow 6, without the entry id, with `limit` 200) shows none with the status `running`. It is newest first and does not say when there is more: ask again with `before` = the last `started_at` until it comes back empty. Under a `SHELL=` that is not a POSIX shell it shows no timer runs: look at the computer's processes instead.

```bash
body=$(hoody --computer "$C" cron entries list user -o json) || { echo "listing failed" >&2; exit 1; }
[ "$(jq '.entries | length' <<<"$body")" -eq "$(jq .total <<<"$body")" ] || { echo "listing incomplete" >&2; exit 1; }
IDS=$(jq -r '.entries[] | select(.type=="managed" and .enabled) | .id' <<<"$body") || exit 1
echo "$IDS"   # keep this list: you need it to resume
for id in $IDS; do
  hoody --computer "$C" cron entries update user "$id" --no-enabled >/dev/null \
    || { echo "pause failed for $id: do not start" >&2; exit 1; }
done
```

Resume with the same loop over the same ids and `--enabled`, also after a pause that failed halfway. An id that answers 404 `ENTRY_NOT_FOUND` has expired meanwhile: leave it out and go on with the rest. Only these ids: the other entries were paused before. Jobs go on at their next regular time.

### 3. Replace the whole crontab from a file

For a crontab that is kept in a file, for example in Git. Warning: the file becomes the whole crontab. Hand-written lines that are not in it are removed, and so is every managed entry whose two lines are not in it. The saved copy is the only way back: write its `crontab` text the same way.

```bash
NEW=$(cat /home/user/crontab.txt) || exit 1
[ -n "$NEW" ] || { echo "empty file, nothing replaced" >&2; exit 1; }
SNAP="$HOME/crontab-before-$(date +%Y%m%dT%H%M%S).json"
hoody --computer "$C" cron crontabs get user -o json > "$SNAP" || exit 1
ETAG=$(jq -er '.etag' "$SNAP") || exit 1
jq -r .crontab "$SNAP" | diff - /home/user/crontab.txt    # what goes ("<") and what comes (">")
# Only when every "<" line may go. This replaces every job of the user:
# hoody --computer "$C" cron crontabs set user --crontab "$NEW" --if-match "$ETAG" -y
```

### 4. Remove one hand-written line

It has no id, so edit the text. The filter drops every line equal to the target (a line that is there twice loses both), but never the rule of a managed entry, which stands below its `# hoody-cron:` line. After `412 PRECONDITION_FAILED` run it again: the crontab changed since the read. Read back afterwards to confirm that the line is gone.

```bash
# Check every step: a failed read or filter must never become an empty crontab.
BODY=$(hoody --computer "$C" cron crontabs get user -o json) || exit 1
CUR=$(jq -er '.crontab | select(type == "string")' <<<"$BODY") || exit 1
ETAG=$(jq -er '.etag' <<<"$BODY") || exit 1
NEW=$(printf '%s\n' "$CUR" | TARGET='*/30 * * * * /old.sh' awk \
  '{ keep = $0 != ENVIRON["TARGET"] || prev ~ /^[[:space:]]*# hoody-cron:/
     if ($0 !~ /^[[:space:]]*($|#)/ || $0 ~ /^[[:space:]]*# hoody-cron(-disabled)?:/) prev = $0 } keep') || exit 1
diff <(printf '%s\n' "$CUR") <(printf '%s\n' "$NEW")
# Only when nothing but your line goes. This writes the whole crontab:
# hoody --computer "$C" cron crontabs set user --crontab "$NEW" --if-match "$ETAG" -y
```

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody cron` (14) — Cron scheduling

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody cron crontabs get` | read | get crontab | `cron.crontabs.get` | `hoody cron crontabs get alice` |
| `hoody cron crontabs list` | read | list all crontabs | `cron.crontabs.list` | `hoody cron crontabs list --page 1 --limit 10` |
| `hoody cron crontabs set` | write | Replace a user's whole crontab: every line and entry that is not in the new text is deleted (to add one: hoody cron entries create) | `cron.crontabs.set` | `hoody cron crontabs set alice --crontab <crontab>` |
| `hoody cron entries create` | write | create entry | `cron.entries.create` | `hoody cron entries create alice --command 'ls -la' --comment Hello --enabled --schedule '0 * * * *'` |
| `hoody cron entries delete` | destructive | delete entry | `cron.entries.delete` | `hoody cron entries delete alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries get` | read | get entry | `cron.entries.get` | `hoody cron entries get alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries list` | read | list entries | `cron.entries.list` | `hoody cron entries list alice --page 1 --limit 10` |
| `hoody cron entries run` | write | Start an entry now, as cron would, and print the ID of the run; it does not wait for the end | `cron.entries.run` | `hoody cron entries run alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries update` | write | update entry | `cron.entries.update` | `hoody cron entries update alice 3fa85f64-5717-4562-b3fc-2c963f66afa6 --command 'ls -la'` |
| `hoody cron events stream` | read | Live-tail cron events over Server-Sent Events: entries created, updated or deleted, crontabs changed, jobs started and finished. Filter with `--user`, `--entry-id` and `--types`; resumes from `--since-id` on reconnect. | `cron.events.stream` | `hoody cron events stream --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron health` | read | health check | `cron.kit.getHealth` | `hoody cron health` |
| `hoody cron open` | action | Open the Cron kit job manager in your browser |  | `hoody cron open` |
| `hoody cron runs list` | read | List the latest runs of managed jobs, newest first (kept on disk when it can be used, so a restart keeps them) | `cron.runs.list` | `hoody cron runs list --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron timezone set` | write | Set the time zone of the whole computer. Scheduled jobs without a time zone of their own follow it at once; programs that are running may keep the old one until they start again | `cron.timezone.set` | `hoody cron timezone set Europe/Paris` |

