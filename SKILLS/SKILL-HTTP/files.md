> _**HTTP skill · `files` namespace** · ~38,879 tokens · hoody-sdk v1.0.13_

# `files` — computer filesystem over HTTP, with automatic Git-like change history

## Purpose

Read, write, search, copy, move and delete files of a computer by absolute path (`/home/user/main.py`), download a URL into a folder, unpack archives, and attach remote storage. **Text files written through `files` keep their old versions** (up to 2 MiB per version, 90 days or 2 GiB in all by default), so a bad save can be taken back, **but not in `.git`, `/ramdisk`, `/dev/shm` or, by default, below a folder named `build`, `dist`, `out`, `env`, `vendor`, `target`, `node_modules` or the like** (Quirks). **Only writes made through `files` are recorded:** the agent's own file tools, a terminal, `exec` scripts and other programs write to the disk directly, and history never sees those changes. **So the first `files` write over such a text, or its deletion, cannot be taken back: copy the file first.**

## When to use

- Files on a computer you are not logged in to, and search (glob, grep) in them.
- An older version of a text file, or the list of changes `files` recorded (workflow 4, Example 1).
- A URL straight into a folder, unpacking, a folder as one zip (workflow 5).
- Remote storage (S3, SFTP, Google Drive, Dropbox, WebDAV, 49 types in all) read directly or mounted as a folder (workflow 8).

## When NOT to use

Run binaries -> `terminal`/`exec`, live events -> `watch`, TS/JS gen -> `exec`, indexed queries -> `sqlite`, traffic logs -> `proxyLogs`, one big file to another computer -> `pipe`, the whole computer back to an earlier state -> snapshots (`api`).

## Prerequisites

- **The standard `hoody_kit: true` computer image has reading, writing, deleting, search, archives and history switched on.** A raw kit deployment starts with the switches off and answers `403`: write needs write enabled, delete needs delete, move both, glob search, grep grep. Remote backends, mounts, chmod and chown are switches of their own (`403` where off). Access rules on the kit apply on top (`401`, or `403` for a path outside your rules).
- On the WebDAV-style `/{path}` route, replacing existing bytes needs delete enabled too; an append at the end does not.
- History over the API is two switches: `403` when API access to it is off, `404 Journal is not enabled` when recording is off.
- A kit that was idle may be asleep: the first request can answer `502` with an HTML body. Try again 2-3 times, a few seconds apart.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

Paths are absolute paths inside the computer, written straight after the route. All blocks use this variable (`P`, `C`, `N`: project id, computer id, server name):

```bash
KIT="https://${P}-${C}-files-1.${N}.computers.hoody.com"
```

### 1. Read, write, list

An upload **replaces** a file that is there, and creates missing parent folders. **Is one of that name there already, and not from you?** Compare: the same content, go on; another one, take a new name with the date, and say it. The same on the person's own machine, for settings files and downloads too.

```bash
curl -sSf "$KIT/api/v1/files/home/user/docs" | jq -r '.entries[].name'   # a folder: JSON listing
curl -sSf "$KIT/api/v1/files/stat/home/user/docs/a.txt"                  # size, owner, permissions, time
curl -sSf "$KIT/api/v1/files/home/user/docs/a.txt?lines=10-50"           # text; -20 = the last 20 lines, 50- = from line 50
curl -sSf "$KIT/api/v1/files/home/user/docs/a.txt" -o a.txt              # any file, byte for byte
curl -sSf -X PUT "$KIT/api/v1/files/home/user/docs/new.txt" -H 'If-None-Match: *' --data-binary @new.txt   # only creates: 412 if the file exists
curl -sSf -X PUT "$KIT/api/v1/files/home/user/docs/a.txt" --data-binary @a.txt                             # replaces
curl -sSf -X PUT "$KIT/api/v1/files/home/user/docs/a.txt?append=true" --data-binary 'one more line'        # adds to the end, creates a missing file
```
A plain `PUT` wins over whatever somebody else saved since you read the file. To replace only the version you read, send the `ETag` header of that `GET` back as `If-Match`; `412` means it changed meanwhile and nothing was written.

### 2. Find files, search in files

```bash
curl -sSf "$KIT/api/v1/files/glob/home/user?pattern=**/*.md" | jq '{truncated, names: [.entries[].name]}'
curl -sSf "$KIT/api/v1/files/grep/home/user?pattern=TODO&ignore_case=true&glob=*.md&context=2" | jq '.matches[] | {path, line_number, line}'
```

`*.md` in glob finds only the top folder's files, `**/*.md` those down to 50 levels (`max_depth`, at most 100; deeper files are missing without `truncated`). The grep pattern is a regular expression unless `fixed_string=true` is set. Both skip hidden names and what `.gitignore` excludes: add `hidden=true` and `no_ignore=true` to look there too. A `.git` folder below the searched one is always skipped, without a word: to search it, start in it. Glob gives the newest change first; the time is in `modified` (Unix seconds, may be null). Glob returns 1000 entries unless you raise `max_results` (at most 10000); `truncated: true` means files can be missing: this limit, the one of 100000 files looked at, or the time of 30 s was reached; then search a smaller folder. Grep gives at most 50 matches per file and 500 in all; `max_count` and `max_matches` raise that to 1000 and 10000. It skips files over 10 MiB.

### 3. Copy, move, make a folder, delete

**There is no trash, and deleting a folder deletes everything under it: always show a list with size and age first and wait for the yes, also for what you built. Only your own test entries, temporary files and new files you made in this job that nobody uses yet go without asking, never a page that was there before.** (Deleted by mistake? Workflow 4 can bring back a text file if history kept its content.) Copy refuses an existing destination (409 `DESTINATION_EXISTS`) unless overwrite is on; move always refuses it and has no overwrite. A failed step stops the rest.

```bash
curl -sSf -X POST "$KIT/api/v1/files/home/user/archive?mkdir=true" &&      # fine when it is there already
curl -sSf -X POST "$KIT/api/v1/files/copy/home/user/app.toml?copy_to=/etc/myapp/app.toml" &&
curl -sSf -X PATCH "$KIT/api/v1/files/chmod/etc/myapp/app.toml?chmod=600" &&
curl -sSf -X POST "$KIT/api/v1/files/move/home/user/app.toml?move_to=/home/user/archive/app.toml"
# Only after the yes, because the old destination is gone then: add &overwrite=true to the copy, or, before a move:
# curl -sSf -X DELETE "$KIT/api/v1/files/home/user/archive/app.toml?expect_type=file"      # 204; refused when a folder is there by now
```

If the destination of a move is the source itself, a folder holding it or a path inside it, stop and ask. To delete a folder, expect the type `dir` instead of `file`. A folder delete that fails partway leaves the rest in place: check with `GET /api/v1/files/stat/{path}` afterwards (404: not found through this API; any other error is a failed check).

### 4. Bring an old version of a file back

```bash
F=/home/user/notes/plan.txt
curl -sSf -X POST "$KIT/api/v1/journal/flush"      # writes the newest entries to disk first
curl -sSf "$KIT/api/v1/files$F?history=1" | jq '{has_more, next_after_id, revisions: [.revisions[] | {seq, op, ts, size_after}]}'
SEQ=3                                             # the last good one from that list
curl -sSf "$KIT/api/v1/files$F?revision=$SEQ" -o old && cat old      # or, for a moment: ?at=2026-12-24T20:00:00Z
curl -sSf "$KIT/api/v1/files$F?diff=1&from_seq=$SEQ"                 # what changed from there to now
# Restoring replaces the current file: show what that loses (the comparison above) and wait for the yes
# curl -sSf -X POST "$KIT/api/v1/files/copy$F?copy_to=$F.before-restore" && curl -sSf -X PUT "$KIT/api/v1/files$F" --data-binary @old
```

The list is oldest first, 100 revisions a page (`limit` up to 1000): while `has_more` is true, ask again with `after_id` set to `next_after_id`. **A text file that was deleted** comes back the same way: its history stays readable under its old path. Take the last good revision and only upload it; leave out the copy before that, because there is no file to copy. No history means the file was not written through `files`, lies in an excluded folder (`.git`, `build`, `dist`, `node_modules`, `/ramdisk`, …) or is too old. Of a binary version, or one over 2 MiB, the list has the entry but not the content (`422`). In both cases a snapshot of the computer is the other way back.

### 5. Download a URL, unpack, zip

A zip made here holds what is in the folder, without the folder itself: unpack it into a new folder.

```bash
curl -sSf -X POST "$KIT/api/v1/files/home/user/inbox?mkdir=true" &&      # the folder must exist
Z=$(curl -sSf "$KIT/home/user/inbox?download=$(jq -rn --arg u 'https://example.com/pack.zip' '$u|@uri')&filename=pack.zip" | jq -er .filename) &&      # 201 when done, with the name it saved
curl -sSf "$KIT/home/user/inbox/$Z?preview" | jq -e '[.entries[] | {path, size, is_dir}]' &&      # no value: ?preview=true answers 404
curl -sSf "$KIT/home/user/inbox/$Z?extract=&dest=pack-new"      # all; one file or folder: extract=src/
curl -sSf "$KIT/api/v1/files/home/user/project?zip" -o project.zip      # a folder as one zip
```
Download, preview and extract are written here for the root route `/{path}`. Under `/api/v1/files` the first and last are a `POST` instead: `?download_from=<url>` and `?extract=`.

- A download never replaces a file: a taken name is saved as `pack-1.zip`, so use the name in the answer. It runs on when you stop waiting (up to 12 hours): do not start it again, look at `GET /<dir>?downloads` and `GET /?download_history`.
- **Unpacking into a folder that exists replaces files of the same name, and history does not record it:** use a new folder. The destination is relative to the archive's folder; an absolute one is a 400. A folder name in the archive ends in `/`; there are no wildcards. Links in the archive are never created, and a pipe, a device or a second entry with the same path is left out too, although the answer says `success: true`: look at `skipped_count` and `skipped` in it.

### 6. Give someone else a file or a folder

**Never send a link to the files kit** (`…-files-1.…`): whoever has it can read, change and delete every file of the computer, also with `?zip` or a short address on it. For the computer's owner such a link is fine. For anyone else: copy what they may have into a new folder that holds nothing else, set a password first, then serve only that folder on a port of its own (`daemon`), and give them only a proxy alias of that port. The port's own link holds the computer's ids: by default whoever has them can open its terminal and files too, and the password on the port does not change that. The password closes the computer's other `http` ports too, a public site as well: look what is served, tell the person and wait for their yes. The calls stand in `SKILL-HTTP.md § Proxy URLs` ("How to gate") and `SKILL-HTTP.md § User-hosted services` ("Give a checked link").

A folder as one zip, by a link for the computer's owner only (local folders; the owner needs no file on disk for it):

```bash
echo "$KIT/api/v1/files/home/user/project?zip"   # for the computer's owner only
```

### 7. A big file in parts

For a way that limits one request body: the first part creates, the others append.

```bash
D=$(mktemp -d ./parts.XXXXXX) && split -b 8M -d -a 4 ./big.bin "$D/part." &&      # a new folder: only parts of this file are in it
curl -sSf -X PUT "$KIT/api/v1/files/home/user/big.bin" -H 'If-None-Match: *' --data-binary "@$D/part.0000" &&      # 412: the name is taken, nothing below runs, or it would append to somebody else's file
(for p in "$D"/part.*; do [ "$p" = "$D/part.0000" ] || curl -sSf -X PUT "$KIT/api/v1/files/append/home/user/big.bin" --data-binary "@$p" || { echo "stopped at $p" >&2; exit 1; }; done) &&
curl -sSf "$KIT/api/v1/files/stat/home/user/big.bin" | jq .size      # must be the size of ./big.bin; if it is, remove the parts: rm -r "$D"
```

**After a broken append, do not send the part again:** read the size with `GET /api/v1/files/stat/{path}` and append only the bytes after it. The same size does not prove the same content: compare the SHA-256 of both files, here `GET $KIT/api/v1/files/home/user/big.bin?hash` (`.hash`).

### 8. Remote storage and folders of another machine

```bash
BID=$(curl -sSf -X POST "$KIT/api/v1/backends/sftp" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg pass "$SFTP_PASS" '{host:"sftp.example.com", user:"deploy", pass:$pass, description:"my-sftp"}')" | jq -er '.data.id') &&
curl -sSf "$KIT/api/v1/backends/$BID/test" | jq -e '.status == "connected"' &&      # a 200 can also say "disconnected"
curl -sSf "$KIT/api/v1/files/reports?backend=$BID" &&      # read it directly
MID=$(curl -sSf -X POST "$KIT/api/v1/mounts" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg b "$BID" '{backend_id:$b, label:"my-sftp", mount_path:"/hoody/mounts/permanent/my-sftp"}')" | jq -er '.data.id')      # or as a folder
# To end it: curl -sSf -X DELETE "$KIT/api/v1/mounts/$MID"; then curl -sSf -X DELETE "$KIT/api/v1/backends/$BID", but only if GET $KIT/api/v1/mounts names no other mount with this backend_id: the same login always has the same id, and deleting it ends all its mounts
```

Each of the 49 types has its own create call with its own settings (s3, drive, dropbox, …). **Google Drive, Dropbox, OneDrive and Box** need a token, and nothing here opens a sign-in page: the person runs `rclone authorize "drive"` (or `"dropbox"`, `"onedrive"`, `"box"`) on a machine with a browser, signs in there, and puts the JSON it prints into a private file that you name, never into the chat. Send all of it from that file, as one string, as `token`; it is a secret, so do not repeat it. OneDrive needs `drive_id` and `drive_type` too. Never ask for the password of such an account. **A mounted folder is open only to `files` and to root:** a program or terminal of `user` gets `Permission denied`, so copy what it needs to a normal folder with `files` first, or run it as root.

### Notes for the next session

"Write down where we are" means a file `NOTES.md` in the project's folder: the folder, what runs (programs, schedules, terminals), what was agreed and what comes next. If there is one already, read it and add to it; delete nothing in it. No passwords and no keys.

## Quirks & gotchas

- **What history leaves out.** Binary files and versions over 2 MiB keep only hash and size. URL downloads and archive extraction are not recorded; chmod, chown, touch, append, copy and move are. Never recorded: `.git`, everything under `/ramdisk` and `/dev/shm`, dev folders (`node_modules`, `target`, `build`, `dist`, `out`, `vendor`, `deps`, `obj`, `coverage`, `.cache`, `.next`, `.nuxt`, `.svelte-kit`, `.turbo`, `__pycache__`, `.venv`, `venv`, `env`, `__pypackages__`, `.tox`, `.nox`, `bower_components`, …) unless the deployment changed that, and what it excludes itself. Recording never blocks a write: when the journal is full or unhealthy the write succeeds and a `gap` entry can show up, so look at the file's history before you promise a restore.
- **Is history behind the disk?** `head_matches_disk` in the history answer (the header `X-Journal-Head-Matches-Disk` on reads of an old version and on diffs) is `false` when the file on disk is not the newest recorded version, for example after a program changed it. No flag means unknown. A diff compares with the file as it is on disk now; add `to_seq` or `to_ts` to compare two recorded versions.
- **Revision numbers (`seq`) count per path**, and history follows renames: after a rename, a copy or a move over another file, one number can stand for several versions in the list (a newer `files` then answers 409 and names their times, an older one opens one of them). If a number stands there twice, take the `ts` of the version you mean: `at=<ts>` instead of `revision`, `from_ts=<ts>` instead of `from_seq`. `revisions` in `GET /api/v1/files/stat/{path}` is the latest number, not how many are still kept.
- **grep finds nothing after a NUL byte:** it stops there and skips the whole read block (about 64 KiB) that holds it, so a small file with a NUL gives no match.
- **Which operations work on a remote backend.** Read, stat, upload (not append), delete and make a folder. Lines, glob, grep, realpath, history, append, copy, move, extract and URL download are for local files only (`400`). On the root route's extraction and URL download a `backend` is ignored and the work happens locally. `?type=` on `/api/v1/files` is refused with `400 RESERVED_API_PATH`. History records local files only.
- **The words stat, chmod, chown, realpath, glob, grep, copy, move and append after `/api/v1/files/` are operations only with their own method** (stat, grep, glob, realpath: GET; chmod, chown: PATCH; copy, move: POST; append: PUT). `DELETE /api/v1/files/stat/foo` deletes the path `/stat/foo`.
- **`PATCH /api/v1/files/{path}` takes a small JSON body (at most 64 KiB) for metadata, never file content.** To write into a file at a position, use the root route: `PATCH /{path}` with `X-Update-Range: append` or `bytes=<start>-<end>` (no `/<size>` at the end) and `Content-Type: application/octet-stream`; it answers `204`. The file must exist and the start must lie inside it; the whole body is written from there, whatever the end says. With `application/json` as the type the range is ignored and the body is read as a metadata request.
- **An append sent without `Content-Length` (streamed, HTTP/2) needs `X-Expected-Length` with the byte count:** a body that broke off can otherwise look complete and the file ends short with no error. Only the REST append checks it. The root-route append writes bytes as they come, so after a break part of them may be in the file.
- **Only on the root route:** `?downloads`, `?download_history`, `?extractions` and `?extraction_history`; under `/api/v1/files` they answer `400 RESERVED_API_PATH`. `?preview` and `?contents` without a value list the archive; with a file's exact path in the archive they send that one file. A bare `?extract_file=` sends the whole archive back: use `?extract=<entry>`.
- `HEAD` answers headers only and ignores `Range`; for metadata as JSON use `GET /api/v1/files/stat/{path}`. A WebDAV `GET /{path}` of a folder is an HTML page unless you add `?json`.
- The root route speaks WebDAV: PROPFIND, PROPPATCH, MKCOL, COPY, MOVE, LOCK, UNLOCK, CHECKAUTH, LOGOUT.
- **An append takes the whole body before it touches the file**, so a body that broke off changes nothing; a failure in the write after that can still leave part of it. An append over the WebDAV route (`PATCH /{path}`) writes as the bytes come: part of a body that broke off stays in the file.
- **Extract writes to disk, it does not return the file.** Without a destination it makes a folder named after the archive beside it (`hello.zip` → `hello/`, `x.tar.gz` → `x/`). An entry keeps its path inside the archive: read it afterwards from `<dest>/<entry>`.
- **A folder zip has limits:** local folders only (`501` for a backend), at most 1000000 files and 50 levels (`422 ARCHIVE_TOO_LARGE` before anything is sent). A file that could not be read is named in `__hoody-files_zip_errors__.txt` at the end of the zip, so look for that entry. Paths outside your access rules are left out. Where archive downloads are off, `GET /api/v1/files/<dir>?zip` answers `403 Archive download not allowed`.
- **A mount path lies under the mount directory** (`/hoody/mounts/permanent` by default; `400 Mount path must be under the configured mount directory` otherwise). A relative one is taken from there; without one the folder is named after the mount id. A file or folder that is there already gives `409 Mount path already exists and is not a symlink`, a path another mount holds a 409 too; **any other symlink there is replaced**.
- **The computer's files as a drive on the person's machine.** Windows *Map network drive* and macOS Finder *Connect to Server* open `https://{P}-{C}-files-1.{N}.computers.hoody.com/`. Deleting something in that drive deletes it on the computer. The built-in Windows and macOS clients keep no conflict copies, nor do mounts of other storage types: the last upload wins, so keep one writer per file.

## Common errors

- 400 `not supported with remote backends` -- drop `?backend=`.
- 400 `Cannot combine realpath with other operations`.
- 400 `Cannot preview a directory as archive`.
- 400 `Unknown operation` -- POST needs one query op.
- 400 `Missing query parameter or request body` -- PATCH needs an op or a body.
- 404 `Entry not found in archive` -- the entry name must be exact, a folder ends in `/`.
- 404 for a path in `/etc/supervisor/conf.d` does not mean that the program is missing: `files` never shows program configurations. Read and change programs with the `daemon` namespace; a configuration somebody put there by hand only in a terminal.
- 409 `DESTINATION_EXISTS`: nothing was moved or copied. Workflow 3 says what to do; never retry a move with an overwrite option. A folder copied onto another with overwrite on keeps the other's extra files. 409 `COPY_INCOMPLETE` is different: such a folder copy stopped partway, and what it had copied or replaced by then stays. Look at the destination before you try again.
- Other codes in `{success: false, error, code}`: `ACCESS_FORBIDDEN` 403 (a path rule, or the system refused the write), `RESOURCE_NOT_FOUND` 404, `INVALID_PATH` 400, `INVALID_PARAMETER` 400, `PATH_CONFLICT` 409, `OVERWRITE_REFUSED` 412 (WebDAV `Overwrite: F`), `DIRECTORY_EXISTS` 405, `PAYLOAD_TOO_LARGE` 413, `UPLOAD_INCOMPLETE` 400, `REMOTE_UPLOAD_FAILED` 502, `CONTAINS_SERVICE_STORAGE` 409, `FILE_MOVE_CROSSES_DEVICES` 409, and 409 `FILE_PATH_BUSY`, `FILE_PATH_CHANGED` and `MOUNT_PATH_RESERVED` for a path in use or held by a mount. Many refusals carry no `code`: then go by the status.
- **An upload to a remote backend that answers `202` with `stored: false` is not on the storage yet;** it is still being sent (`201` = the storage has it). After a 202, or a 502 `REMOTE_UPLOAD_FAILED` (kept on the computer and tried again), delete the source only when `unsent_files` of `GET $KIT/api/v1/backends/<id>` is there and no longer names the file, and `GET $KIT/api/v1/pending-uploads` shows no held upload that could be it, and `GET $KIT/api/v1/pending-uploads/unreadable` is empty (after a restart an unsent file stands only in these two); a missing `unsent_files` means unknown. Reading the file back through the backend does not prove it. Removing such a backend answers 409 `UPLOADS_NOT_SENT` with the names in `unsent_files`, and nothing is removed: wait and try again. `?uploads=discard` deletes these files, which can be the only copy: only when the person says so.
- 429 `JOB_COUNT_LIMIT`: too many downloads or extractions at once; try again after one ends.
- 409 `PERMISSIONS_NOT_APPLIED` or `OWNER_NOT_APPLIED`: the storage keeps no permissions or owner, as on a mount of remote storage. A chmod, or an upload that asked for narrower permissions, changed nothing; an upload that asked for broader ones did write its body, so read the message before you send it again.
- A file `.hoody-download-<id>.part` in a folder is a URL download that is running or was cut off; the real name appears only when it is complete. A cancelled or failed one is normally cleaned up, but look for leftovers.

## Related namespaces

- `terminal` -- run binaries.
- `exec` -- TS/JS gen.
- `watch` -- live events.
- `sqlite` -- indexed queries.
- `browser`/`curl` -- scripted HTTP.

## Examples

### 1. Every change `files` recorded, since the last look

**Goal:** an audit feed or a mirror. Flush first, then page with a cursor. The cursor is the global entry `id`, not `seq`. `next_after_id` is set only while `has_more` is true; on the last page keep the last entry's `id`, and on an empty page the old cursor: storing `null` would start again from the beginning.

```bash
LAST=${LAST:-0}      # kept by you between runs
curl -sSf -X POST "$KIT/api/v1/journal/flush" >/dev/null
R=$(curl -sSf "$KIT/api/v1/journal?after_id=$LAST&limit=200") &&      # &path=<p> for one path
echo "$R" | jq '{has_more, entries: [.entries[] | {id, seq, op, path, ts, size_after, before, after, hash}]}' &&      # before/after: SHA-256 of the content
LAST=$(echo "$R" | jq --argjson last "$LAST" '.next_after_id // (.entries | last | .id) // $last')
curl -sSf "$KIT/api/v1/journal/stats" | jq '{writer_healthy, entries_skipped_total, parse_failures, skipped_overflow}'
```

`op` is one of `create`, `write`, `append`, `delete`, `touch`, `moved_from`, `moved_to`, `copied_from`, `copied_to`, `dir_moved_from`, `dir_moved_to`, `dir_copied_from`, `dir_copied_to`, `dir_deleted` (one entry for the folder, none per child), `mkdir`, `chmod`, `chown`, `gap`. In the stats, `writer_healthy: false`, or `entries_skipped_total`, `parse_failures` or `skipped_overflow` above 0 mean that entries are missing.

## Reference

### `archives` (4) — Archive operations - extract, preview, download directories as ZIP

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{archive}?extract` | Extract archive | `?extract*` `?dest` |
| `GET /{archive}?extract_file` | Extract file from archive | `?extract*` `?dest` |
| `GET /{archive}?preview` | Preview archive contents or read file | `?preview` `?contents` |
| `GET /{archive}?view_file` | View file from archive | `?preview*` |

**Param notes:**

- `extract` — Empty for full extraction; path for selective (e.g. "src/" or "lib/") _(on `GET /{archive}?extract`)_
- `dest` — Destination folder, relative to the folder holding the archive. By default, the archive's name is used with its last extension removed, and then a `.tar` left at its end removed too: `release` for `release.zip`, `release.tar.gz` or `release.tar.zip`. Absolute paths and `..` components are refused with 400.
- `archive` — Path to archive file _(on `GET /{archive}?extract_file`, `GET /{archive}?preview`, `GET /{archive}?view_file`)_
- `extract` — Path of the file or directory inside the archive to extract (e.g. "src/" or "lib/") _(on `GET /{archive}?extract_file`)_
- `preview` — Empty value lists archive contents; non-empty value reads a specific file from the archive (alias: ?contents) _(on `GET /{archive}?preview`)_
- `contents` — Alias for ?preview
- `preview` — Path of the file inside the archive to view (e.g. "src/" or "README.md") _(on `GET /{archive}?view_file`)_

### `backends` (54) — Backend management - connect, list, test, and disconnect remote cloud storage backends

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/backends/azureblob` | Connect to azureblob backend | `body*` |
| `POST /api/v1/backends/azurefiles` | Connect to azurefiles backend | `body*` |
| `POST /api/v1/backends/b2` | Connect to b2 backend | `body*` |
| `POST /api/v1/backends/box` | Connect to box backend | `body*` |
| `POST /api/v1/backends/cloudinary` | Connect to cloudinary backend | `body*` |
| `POST /api/v1/backends/drive` | Connect to drive backend | `body*` |
| `POST /api/v1/backends/dropbox` | Connect to dropbox backend | `body*` |
| `POST /api/v1/backends/fichier` | Connect to fichier backend | `body*` |
| `POST /api/v1/backends/filefabric` | Connect to filefabric backend | `body*` |
| `POST /api/v1/backends/filescom` | Connect to filescom backend | `body*` |
| `POST /api/v1/backends/ftp` | Connect to ftp backend | `body*` |
| `POST /api/v1/backends/gofile` | Connect to gofile backend | `body*` |
| `POST /api/v1/backends/google-cloud-storage` | Connect to google cloud storage backend | `body*` |
| `POST /api/v1/backends/google-photos` | Connect to google photos backend | `body*` |
| `POST /api/v1/backends/hdfs` | Connect to hdfs backend | `body*` |
| `POST /api/v1/backends/hidrive` | Connect to hidrive backend | `body*` |
| `POST /api/v1/backends/http` | Connect to http backend | `body*` |
| `POST /api/v1/backends/iclouddrive` | Connect to iclouddrive backend | `body*` |
| `POST /api/v1/backends/imagekit` | Connect to imagekit backend | `body*` |
| `POST /api/v1/backends/internetarchive` | Connect to internetarchive backend | `body*` |
| `POST /api/v1/backends/jottacloud` | Connect to jottacloud backend | `body*` |
| `POST /api/v1/backends/koofr` | Connect to koofr backend | `body*` |
| `POST /api/v1/backends/linkbox` | Connect to linkbox backend | `body*` |
| `POST /api/v1/backends/mailru` | Connect to mailru backend | `body*` |
| `POST /api/v1/backends/mega` | Connect to mega backend | `body*` |
| `POST /api/v1/backends/netstorage` | Connect to netstorage backend | `body*` |
| `POST /api/v1/backends/onedrive` | Connect to onedrive backend | `body*` |
| `POST /api/v1/backends/opendrive` | Connect to opendrive backend | `body*` |
| `POST /api/v1/backends/oracleobjectstorage` | Connect to oracleobjectstorage backend | `body*` |
| `POST /api/v1/backends/pcloud` | Connect to pcloud backend | `body*` |
| `POST /api/v1/backends/pikpak` | Connect to pikpak backend | `body*` |
| `POST /api/v1/backends/pixeldrain` | Connect to pixeldrain backend | `body*` |
| `POST /api/v1/backends/premiumizeme` | Connect to premiumizeme backend | `body*` |
| `POST /api/v1/backends/protondrive` | Connect to protondrive backend | `body*` |
| `POST /api/v1/backends/putio` | Connect to putio backend | `body*` |
| `POST /api/v1/backends/qingstor` | Connect to qingstor backend | `body*` |
| `POST /api/v1/backends/quatrix` | Connect to quatrix backend | `body*` |
| `POST /api/v1/backends/s3` | Connect to s3 backend | `body*` |
| `POST /api/v1/backends/seafile` | Connect to seafile backend | `body*` |
| `POST /api/v1/backends/sftp` | Connect to sftp backend | `body*` |
| `POST /api/v1/backends/sharefile` | Connect to sharefile backend | `body*` |
| `POST /api/v1/backends/sia` | Connect to sia backend | `body*` |
| `POST /api/v1/backends/smb` | Connect to smb backend | `body*` |
| `POST /api/v1/backends/sugarsync` | Connect to sugarsync backend | `body*` |
| `POST /api/v1/backends/swift` | Connect to swift backend | `body*` |
| `POST /api/v1/backends/ulozto` | Connect to ulozto backend | `body*` |
| `POST /api/v1/backends/webdav` | Connect to webdav backend | `body*` |
| `POST /api/v1/backends/yandex` | Connect to yandex backend | `body*` |
| `POST /api/v1/backends/zoho` | Connect to zoho backend | `body*` |
| `DELETE /api/v1/backends/{id}` | Disconnect backend | `?uploads` |
| `GET /api/v1/backends/{id}` | Get backend details |  |
| `GET /api/v1/backends` | List all backends |  |
| `GET /api/v1/backends/{id}/test` | Test backend connection |  |
| `PUT /api/v1/backends/{id}` | Update backend credentials | `body*` |

**Param notes:**

- `uploads` — What becomes of what is not uploaded yet, both what was written on the backend's mounts and files uploaded or changed through its file API (`?backend=`): keep uploading it (`keep`) or delete it for good (`discard`; what is not uploaded yet can be the only copy; refused with 409 `UPLOADS_DISCARD_SHARED` while a mount is served by the backend's shared connection: remove those mounts first)

**Body shapes:**

Every `POST /api/v1/backends/<type>` body below: A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

- `POST /api/v1/backends/azureblob` body — `{ access_tier: string="", account: string="", archive_tier_delete: bool=false, chunk_size: string="4194304", client_certificate_password: string="", client_id: string="", client_secret: string="", client_send_certificate_chain: bool=false, copy_concurrency: int=512, copy_cutoff: string="8388608", copy_total_concurrency: int=0, decompress: bool=false, delete_snapshots: "" | "include" | "only"="", description: string="", directory_markers: bool=false, disable_checksum: bool=false, disable_instance_discovery: bool=false, encoding: string="21078018", endpoint: string="", env_auth: false=false, hns: string="unset", key: string="", list_chunk: int=5000, list_parallelism: int=0, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, msi_client_id: string="", msi_mi_res_id: string="", msi_object_id: string="", no_check_container: bool=false, no_head_object: bool=false, password: string="", public_access: string="", sas_url: string="", tenant: string="", upload_concurrency: int=16, upload_cutoff: string="", use_arrow_list: bool=false, use_az: false=false, use_copy_blob: bool=true, use_emulator: false=false, use_msi: false=false, username: string="" }` — azureblob backend configuration.
  - _(43 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/azurefiles` body — `{ account: string="", chunk_size: string="4194304", client_certificate_password: string="", client_id: string="", client_secret: string="", client_send_certificate_chain: bool=false, description: string="", disable_instance_discovery: bool=false, encoding: string="54634382", endpoint: string="", env_auth: false=false, key: string="", max_stream_size: string="10737418240", msi_client_id: string="", msi_mi_res_id: string="", msi_object_id: string="", password: string="", sas_url: string="", share_name: string="", tenant: string="", upload_concurrency: int=16, use_az: false=false, use_emulator: false=false, use_msi: false=false, username: string="" }` — azurefiles backend configuration.
  - `account` — Azure Storage Account Name. Set this to the Azure Storage Account Name in use. Leave blank when using a SAS URL; otherwise it needs to be set.
  - `chunk_size` — Upload chunk size. Note that this is stored in memory and there may be up to `upload_concurrency` chunks of each upload stored at once in memory.
  - `client_certificate_password` — Password for the certificate file (optional). Optionally set this if using Service principal with certificate And the certificate has a password.
  - `client_id` — The ID of the client in use. Set this if using Service principal with client secret; Service principal with certificate; User with username and password
  - `client_secret` — One of the service principal's client secrets Set this if using Service principal with client secret
  - `client_send_certificate_chain` — Send the certificate chain when using certificate auth. Specifies whether an authentication request will include an x5c header to support subject name / issuer based authentication. When set to true, authentication requests include the x5c header. …
  - `description` — Description of the remote.
  - `disable_instance_discovery` — Skip requesting Microsoft Entra instance metadata This should be set true only by applications authenticating in disconnected clouds, or private clouds such as Azure Stack. …
  - `encoding` — The encoding for the backend.
  - `endpoint` — Endpoint for the service. Leave blank normally.
  - `env_auth` — Runtime credentials are not available: leave env_auth false (true is refused with 400) and send the credentials in the request.
  - `key` — Storage Account Shared Key. Leave blank when using a SAS URL.
  - `max_stream_size` — Max size for streamed files. Azure files needs to know in advance how big the file will be. When Hoody doesn't know it uses this value instead. This will be used when Hoody is streaming data, for example when copying a file of unknown length. …
  - `msi_client_id` — Client ID of a user-assigned managed identity. Managed identity authentication is unavailable.
  - `msi_mi_res_id` — Azure resource ID of the user-assigned MSI to use, if any. Leave blank if msi_client_id or msi_object_id specified.
  - `msi_object_id` — Object ID of the user-assigned MSI to use, if any. Leave blank if msi_client_id or msi_mi_res_id specified.
  - `password` — The user's password Set this if using User with username and password
  - `sas_url` — SAS URL for container level access only. Leave blank if using account/key.
  - `share_name` — Azure Files Share Name. This is required and is the name of the share to access.
  - `tenant` — ID of the service principal's tenant. Also called its directory ID. Set this if using Service principal with client secret; Service principal with certificate; User with username and password
  - `upload_concurrency` — Concurrency for multipart uploads. This is the number of chunks of the same file that are uploaded concurrently. If you are uploading small numbers of large files over high-speed links and these uploads do not fully utilize your bandwidth, then increasing this may help to speed up the transfers. …
  - `use_az` — Azure CLI authentication is not available: leave use_az false (true is refused with 400).
  - `use_emulator` — The storage emulator is not available: leave use_emulator false (true is refused with 400).
  - `use_msi` — Managed identity authentication is not available: leave use_msi false (true is refused with 400).
  - `username` — User name (usually an email address) Set this if using User with username and password
- `POST /api/v1/backends/b2` body — `{ account*: string="", chunk_size: string="100663296", copy_cutoff: string="4294967296", description: string="", disable_checksum: bool=false, download_auth_duration: int=604800, download_url: string="", encoding: string="50438146", endpoint: string="", hard_delete: bool=false, key*: string="", lifecycle: int=0, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_base64: string="", sse_customer_key_md5: string="", test_mode: string="", upload_concurrency: int=4, upload_cutoff: string="209715200", version_at: string="0001-01-01T00:00:00Z", versions: bool=false }` — b2 backend configuration.
  - _(23 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/box` body — `{ access_token: string="", auth_url: string="", box_sub_type: string="user", client_credentials: bool=false, client_id: string="", client_secret: string="", commit_retries: int=100, description: string="", encoding: string="52535298", impersonate: string="", list_chunk: int=1000, owned_by: string="", root_folder_id: string="0", token: string="", token_url: string="", upload_cutoff: string="52428800" }` — box backend configuration.
  - `access_token` — Box App Primary Access Token Leave blank normally.
  - `auth_url` — Auth server URL. Leave blank to use the provider defaults.
  - `client_credentials` — Use client credentials OAuth flow. This will use the OAUTH2 client Credentials Flow as described in RFC 6749. Note that this option is NOT supported by all backends.
  - `client_id` — OAuth Client Id. Leave blank normally.
  - `client_secret` — OAuth Client Secret. Leave blank normally.
  - `commit_retries` — Max number of times to try committing a multipart file.
  - `impersonate` — Impersonate this user ID when using a service account. Setting this flag allows Hoody, when using a JWT service account, to act on behalf of another user by setting the as-user header. The user ID is the Box identifier for a user. …
  - `list_chunk` — Size of listing chunk 1-1000.
  - `owned_by` — Only show items owned by the login (email address) passed in.
  - `root_folder_id` — Fill in for Hoody to use a non root folder as its starting point.
  - `token` — … Needed to connect: the connection lists the remote's root before it is kept, which needs a token. client_id and client_secret are needed only when the token was made with your own OAuth client.
  - `token_url` — Token server url. Leave blank to use the provider defaults.
  - `upload_cutoff` — Cutoff for switching to multipart upload (>= 50 MiB).
- `POST /api/v1/backends/cloudinary` body — `{ adjust_media_files_extensions: bool=true, api_key*: string="", api_secret*: string="", cloud_name*: string="", description: string="", encoding: string="52543246", eventually_consistent_delay: int=0, media_extensions: string="3ds,3g2,3gp,ai,arw,avi,avif,bmp,bw,cr2,cr3,djvu,dng,eps3,fbx,flif,flv,gif,glb,gltf,hdp,heic,heif,ico,indd,jp2,jpe,jpeg,jpg,jxl,jxr,m2ts,mov,mp4,mpeg,mts,mxf,obj,ogv,pdf,ply,png,psd,svg,tga,tif,tiff,ts,u3ma,usdz,wdp,webm,webp,wmv", upload_prefix: string="", upload_preset: string="" }` — cloudinary backend configuration.
  - `adjust_media_files_extensions` — Cloudinary handles media formats as a file attribute and strips it from the name, which is unlike most other file systems
  - `api_key` — Cloudinary API Key
  - `api_secret` — Cloudinary API Secret
  - `cloud_name` — Cloudinary Environment Name
  - `eventually_consistent_delay` — Wait N seconds for eventual consistency of the databases that support the backend operation
  - `media_extensions` — Cloudinary supported media extensions
  - `upload_prefix` — Specify the API endpoint for environments out of the US
  - `upload_preset` — Upload Preset to select asset manipulation on upload
- `POST /api/v1/backends/drive` body — `{ acknowledge_abuse: bool=false, allow_import_name_change: bool=false, alternate_export: bool=false, auth_owner_only: bool=false, auth_url: string="", chunk_size: string="8388608", client_credentials: bool=false, client_id: string="", client_secret: string="", copy_shortcut_content: bool=false, description: string="", disable_http2: bool=true, encoding: string="16777216", env_auth: false=false, export_formats: string="docx,xlsx,pptx,svg", fast_list_bug_fix: bool=true, formats: string="", impersonate: string="", import_formats: string="", keep_revision_forever: bool=false, list_chunk: int=1000, metadata_enforce_expansive_access: bool=false, metadata_labels: string="0", metadata_owner: string="1", metadata_permissions: string="0", pacer_burst: int=100, pacer_min_sleep: int=0, resource_key: string="", root_folder_id: string="", scope: string="", server_side_across_configs: bool=false, service_account_credentials: string="", shared_with_me: bool=false, show_all_gdocs: bool=false, size_as_quota: bool=false, skip_checksum_gphotos: bool=false, skip_dangling_shortcuts: bool=false, skip_gdocs: bool=false, skip_shortcuts: bool=false, starred_only: bool=false, stop_on_download_limit: bool=false, stop_on_upload_limit: bool=false, team_drive: string="", token: string="", token_url: string="", trashed_only: bool=false, upload_cutoff: string="8388608", use_created_date: bool=false, use_shared_date: bool=false, use_trash: bool=true, v2_download_min_size: string="-1" }` — drive backend configuration.
  - _(51 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/dropbox` body — `{ auth_url: string="", batch_commit_timeout: int=600, batch_mode: string="sync", batch_size: int=0, batch_timeout: int=0, chunk_size: string="50331648", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="52469762", export_formats: string="html,md", impersonate: string="", impersonate_admin: string="", pacer_min_sleep: int=0, root_namespace: string="", shared_files: bool=false, shared_folders: bool=false, show_all_exports: bool=false, skip_exports: bool=false, skip_shared_folders: bool=false, skip_unowned_folders: bool=false, token: string="", token_url: string="" }` — dropbox backend configuration.
  - _(24 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/fichier` body — `{ api_key: string="", cdn: bool=false, description: string="", encoding: string="52666494", file_password: string="", folder_password: string="", shared_folder: string="" }` — fichier backend configuration.
  - `api_key` — Your API Key, get it from https://1fichier.com/console/params.pl.
  - `cdn` — Set if you wish to use CDN download links.
  - `file_password` — If you want to download a shared file that is password protected, add this parameter.
  - `folder_password` — If you want to list the files in a shared folder that is password protected, add this parameter.
  - `shared_folder` — If you want to download a shared folder, add this parameter.
- `POST /api/v1/backends/filefabric` body — `{ description: string="", encoding: string="50429954", permanent_token: string="", root_folder_id: string="", token: string="", token_expiry: string="", url*: string="", version: string="" }` — filefabric backend configuration.
  - `permanent_token` — Permanent Authentication Token. A Permanent Authentication Token can be created in the Enterprise File Fabric, on the users Dashboard under Security, there is an entry you'll see called "My Authentication Tokens". Click the Manage button to create one. …
  - `root_folder_id` — ID of the root folder. Leave blank normally. Fill in to make Hoody start with directory of a given ID.
  - `token` — Session Token. This is a session token which Hoody caches in the config file. It is usually valid for 1 hour. Don't set this value - Hoody will set it automatically.
  - `token_expiry` — Token expiry time. Don't set this value - Hoody will set it automatically.
  - `url` — URL of the Enterprise File Fabric to connect to.
  - `version` — Version read from the file fabric. Don't set this value - Hoody will set it automatically.
- `POST /api/v1/backends/filescom` body — `{ api_key: string="", description: string="", encoding: string="60923906", password: string="", site: string="", username: string="" }` — filescom backend configuration.
  - `api_key` — The API key used to authenticate with Files.com.
  - `password` — The password used to authenticate with Files.com.
  - `site` — Your site subdomain (e.g. mysite) or custom domain (e.g. myfiles.customdomain.com).
  - `username` — The username used to authenticate with Files.com.
- `POST /api/v1/backends/ftp` body — `{ allow_insecure_tls_ciphers: bool=false, ask_password: bool=false, close_timeout: int=60, concurrency: int=0, description: string="", disable_epsv: bool=false, disable_mlsd: bool=false, disable_tls13: bool=false, disable_utf8: bool=false, encoding: string="35749890", explicit_tls: bool=false, force_list_hidden: bool=false, host*: string="", http_proxy: string="", idle_timeout: int=60, no_check_upload: bool=false, pass: string="", port: int=21, shut_timeout: int=60, socks_proxy: string="", tls: bool=false, tls_cache_size: int=32, user: string, writing_mdtm: bool=false }` — ftp backend configuration.
  - `allow_insecure_tls_ciphers` — Allow insecure TLS ciphers Setting this flag will allow the usage of the following TLS ciphers in addition to the secure defaults: TLS_RSA_WITH_AES_128_GCM_SHA256
  - `ask_password` — Password prompting is unavailable. Leave ask_password false and supply pass when the server requires a password.
  - `close_timeout` — Maximum time to wait for a response to close. (in seconds)
  - `concurrency` — Maximum number of FTP simultaneous connections, 0 for unlimited. Setting it can make transfers stall, so use it with care.
  - `disable_epsv` — Disable using EPSV even if server advertises support.
  - `disable_mlsd` — Disable using MLSD even if server advertises support.
  - `disable_tls13` — Disable TLS 1.3 (workaround for FTP servers with buggy TLS)
  - `disable_utf8` — Disable using UTF-8 even if server advertises support.
  - `explicit_tls` — Use Explicit FTPS (FTP over TLS). When using explicit FTP over TLS the client explicitly requests security from the server in order to upgrade a plain text connection to an encrypted one. Cannot be used in combination with implicit FTPS.
  - `force_list_hidden` — Use LIST -a to force listing of hidden files and folders. This will disable the use of MLSD.
  - `host` — FTP host to connect to. E.g. "ftp.example.com".
  - `http_proxy` — URL for HTTP CONNECT proxy Set this to a URL for an HTTP proxy which supports the HTTP CONNECT verb. Supports the format http://host:port, http://host:port, http://host. Example: http://proxyhostname.example.com:8000
  - `idle_timeout` — Max time before closing idle connections. If no connections have been returned to the connection pool in the time given, Hoody will empty the connection pool. Set to 0 to keep connections indefinitely. (in seconds)
  - `no_check_upload` — Don't check the upload is OK Normally Hoody will try to check the upload exists after it has uploaded a file to make sure the size and modification time are as expected. This flag stops Hoody doing these checks. This enables uploading to folders which are write only.
  - `pass` — FTP password.
  - `port` — FTP port number.
  - `shut_timeout` — Maximum time to wait for data connection closing status. (in seconds)
  - `socks_proxy` — Socks 5 proxy host. Supports the format user:pass@host:port, user@host:port, host:port. Example: myUser:myPass@localhost:9005
  - `tls` — Use Implicit FTPS (FTP over TLS). When using implicit FTP over TLS the client connects using TLS right from the start which breaks compatibility with non-TLS-aware servers. This is usually served over port 990 rather than port 21. Cannot be used in combination with explicit FTPS.
  - `tls_cache_size` — Size of TLS session cache for all control and data connections. TLS cache allows to resume TLS sessions and reuse PSK between connections. Increase if default size is not enough resulting in TLS resumption errors. Enabled by default. Use 0 to disable.
  - `user` — FTP username. If left out, the name of the account the Hoody Files service runs as.
  - `writing_mdtm` — Use MDTM to set modification time (VsFtpd quirk)
- `POST /api/v1/backends/gofile` body — `{ access_token: string="", account_id: string="", description: string="", encoding: string="323331982", list_chunk: int=1000, root_folder_id: string="" }` — gofile backend configuration.
  - `access_token` — API Access token You can get this from the web control panel.
  - `account_id` — Account ID Leave this blank normally, Hoody will fill it in automatically.
  - `list_chunk` — Number of items to list in each call
  - `root_folder_id` — ID of the root folder Leave this blank normally, Hoody will fill it in automatically. If you want Hoody to be restricted to a particular folder you can fill it in - see the docs for more info.
- `POST /api/v1/backends/google-cloud-storage` body — `{ access_token: string="", anonymous: bool=false, auth_url: string="", bucket_acl: string="", bucket_policy_only: bool=false, client_credentials: bool=false, client_id: string="", client_secret: string="", decompress: bool=false, description: string="", directory_markers: bool=false, encoding: string="50348034", endpoint: string="", env_auth: false=false, location: string="", no_check_bucket: bool=false, object_acl: string="", project_number: string="", service_account_credentials: string="", storage_class: string="", token: string="", token_url: string="", user_project: string="" }` — google cloud storage backend configuration.
  - `access_token` — Short-lived access token. Leave blank normally. Needed only if you want use short-lived access token instead of interactive login.
  - `anonymous` — Access public buckets and objects without credentials. Set to 'true' if you just want to download files and don't configure credentials.
  - `bucket_acl` — Access Control List for new buckets.
  - `bucket_policy_only` — Access checks should use bucket-level IAM policies. If you want to upload objects to a bucket with Bucket Policy Only set then you will need to set this. …
  - `decompress` — If set this will decompress gzip encoded objects. It is possible to upload objects to GCS with "Content-Encoding: gzip" set. Normally Hoody will download these files as compressed objects. If this flag is set then Hoody will decompress these files with "Content-Encoding: gzip" as they are …
  - `directory_markers` — Upload an empty object with a trailing slash when a new directory is created Empty folders are unsupported for bucket based remotes, this option creates an empty object ending with "/", to persist the folder.
  - `endpoint` — Custom endpoint for the storage API. … When using a custom endpoint that includes a subpath (e.g. example.org/custom/endpoint), the subpath will be ignored during upload operations due to a limitation in the underlying Google API Go client library. …
  - `location` — Location for the newly created buckets.
  - `no_check_bucket` — If set, don't attempt to check the bucket exists or create it. This can be useful when trying to minimise the number of transactions Hoody does if you know the bucket exists already.
  - `object_acl` — Access Control List for new objects.
  - `project_number` — Project number. Optional - needed only for list/create/delete buckets - see your developer console.
  - `service_account_credentials` — Service Account Credentials JSON blob. Leave blank normally. Needed only if you want use SA instead of interactive login.
  - `storage_class` — The storage class to use when storing objects in Google Cloud Storage.
  - `token` — OAuth token, as a JSON object with access_token, token_type, refresh_token and expiry, sent as a string, curly brackets included. Needed to connect unless you send service_account_credentials or access_token instead.
  - `user_project` — User project. Optional - needed only for requester pays.
- `POST /api/v1/backends/google-photos` body — `{ auth_url: string="", batch_commit_timeout: int=600, batch_mode: string="sync", batch_size: int=0, batch_timeout: int=0, client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50348034", include_archived: bool=false, proxy: string="", read_only: bool=false, read_size: bool=false, start_year: int=2000, token: string="", token_url: string="" }` — google photos backend configuration.
  - `batch_commit_timeout` — Max time to wait for a batch to finish committing. (no longer used) (in seconds)
  - `batch_mode` — Upload file batching sync|async|off. This sets the batch mode used by Hoody. …
  - `batch_size` — Max number of files in upload batch. This sets the batch size of files to upload. It has to be less than 50. …
  - `batch_timeout` — Max time to allow an idle upload batch before uploading. If an upload batch is idle for more than this long then it will be uploaded. …
  - `client_id` — OAuth Client Id. Creating your own is now strongly recommended. If you leave this blank Hoody uses a shared client_id which is being retired and will stop working during 2026.
  - `client_secret` — OAuth Client Secret. Leave blank to use Hoody's shared client_id. If you created your own client_id then enter its client secret here.
  - `include_archived` — Also view and download archived media. By default, Hoody does not request archived media. Thus, when syncing, archived media is not visible in directory listings or transferred. Note that media in albums is always visible and synced, no matter their archive status. …
  - `proxy` — Use the gphotosdl proxy for downloading the full resolution images The Google API will deliver images and video which aren't full resolution, and/or have EXIF data missing. However if you use the gphotosdl proxy then you can download original, unchanged images. …
  - `read_only` — Set to make the Google Photos backend read only. If you choose read only then Hoody will only request read only access to your photos, otherwise Hoody will request full access.
  - `read_size` — Set to read the size of media items. Normally Hoody does not read the size of media items since this takes another transaction. This isn't necessary for syncing. …
  - `start_year` — Year limits the photos to be downloaded to those which are uploaded after the given year.
- `POST /api/v1/backends/hdfs` body — `{ data_transfer_protection: string="", description: string="", encoding: string="50430082", namenode*: string="", username: string="" }` — hdfs backend configuration.
  - `data_transfer_protection` — Kerberos data transfer protection: authentication|integrity|privacy. Specifies whether or not authentication, data signature integrity checks, and wire encryption are required when communicating with the datanodes. … Used only with KERBEROS enabled.
  - `namenode` — Hadoop name nodes and ports. E.g. "namenode-1:8020,namenode-2:8020,..." to connect to host namenodes at port 8020.
  - `username` — Hadoop user name.
- `POST /api/v1/backends/hidrive` body — `{ auth_url: string="", chunk_size: string="50331648", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", disable_fetching_member_count: bool=false, encoding: string="33554434", endpoint: string="https://api.hidrive.strato.com/2.1", root_prefix: string="/", scope_access: string="rw", scope_role: string="user", token: string="", token_url: string="", upload_concurrency: int=4, upload_cutoff: string="100663296" }` — hidrive backend configuration.
  - `chunk_size` — Chunksize for chunked uploads. … That is the maximum amount of bytes a single upload-operation will support. …
  - `disable_fetching_member_count` — Do not fetch number of objects in directories unless it is absolutely necessary. Requests may be faster if the number of objects in subdirectories is not fetched.
  - `endpoint` — Endpoint for the service. This is the URL that API-calls will be made to.
  - `root_prefix` — The root/parent folder for all paths. Fill in to use the specified folder as the parent for all paths given to the remote. This way Hoody can use any folder as its starting point.
  - `scope_access` — Access permissions that Hoody should use when requesting access from HiDrive.
  - `scope_role` — User-level that Hoody should use when requesting access from HiDrive.
  - `upload_concurrency` — Concurrency for chunked uploads. This is the upper limit for how many transfers for the same file are running concurrently. Setting this above to a value smaller than 1 will cause uploads to deadlock. …
  - `upload_cutoff` — Cutoff/Threshold for chunked uploads. … That is the maximum amount of bytes a single upload-operation will support. …
- `POST /api/v1/backends/http` body — `{ description: string="", headers: string="", no_escape: bool=false, no_head: bool=false, no_head_size: string="-1", no_head_time: string="0001-01-01T00:00:00Z", no_slash: bool=false, url*: string="" }` — http backend configuration.
  - `headers` — Set HTTP headers for all transactions. … When headers are set, a redirect from https to http is refused as it would send them in cleartext.
  - `no_escape` — Do not escape URL metacharacters in path names.
  - `no_head` — Don't use HEAD requests. HEAD requests are mainly used to find file sizes in dir listing. If your site is being very slow to load then you can try this option. …
  - `no_head_size` — Set the reported file size for `no_head`. … Set this option to a non-negative value to report that size for every file, including 0. …
  - `no_head_time` — Set a default modification time for `no_head`. When HEAD requests are disabled, Hoody normally reports an unset modification time. Set this option to report the specified time for every file instead. Changing the configured time later makes every file appear modified to a sync.
  - `no_slash` — Set this if the site doesn't end directories with /. Use this if your target website does not use / on the end of directories. A / on the end of a path is how Hoody normally tells the difference between files and directories. …
  - `url` — URL of HTTP host to connect to. E.g. "https://example.com", or "https://example.com" to use a username and password.
- `POST /api/v1/backends/iclouddrive` body — `{ apple_id*: string="", client_id: string="d39ba9916b7251055b22c7f910e2ea796ee65e98b2ddecea8f5dde8d9d1a815d", cookies: string="", description: string="", encoding: string="50438146", password*: string="", service: string="drive", trust_token: string="" }` — iclouddrive backend configuration.
  - `apple_id` — Apple ID.
  - `client_id` — Client ID for iCloud API access.
  - `cookies` — Session cookies.
  - `password` — Password.
  - `service` — iCloud service to use.
  - `trust_token` — Trust token for session authentication.
- `POST /api/v1/backends/imagekit` body — `{ description: string="", encoding: string="117553486", endpoint*: string="", only_signed: bool=false, private_key*: string="", public_key*: string="", upload_tags: string="", versions: bool=false }` — imagekit backend configuration.
  - `endpoint` — You can find your ImageKit.io URL endpoint in your [dashboard](https://imagekit.io/dashboard/developer/api-keys)
  - `only_signed` — If you have configured `Restrict unsigned image URLs` in your dashboard settings, set this to true.
  - `private_key` — You can find your ImageKit.io private key in your [dashboard](https://imagekit.io/dashboard/developer/api-keys)
  - `public_key` — You can find your ImageKit.io public key in your [dashboard](https://imagekit.io/dashboard/developer/api-keys)
  - `upload_tags` — Tags to add to the uploaded files, e.g. "tag1,tag2".
  - `versions` — Include old versions in directory listings.
- `POST /api/v1/backends/internetarchive` body — `{ access_key_id: string="", description: string="", disable_checksum: bool=true, encoding: string="50446342", endpoint: string="https://s3.us.archive.org", front_endpoint: string="https://archive.org", item_derive: bool=true, item_metadata: string="", secret_access_key: string="", wait_archive: int=0 }` — internetarchive backend configuration.
  - `access_key_id` — IAS3 Access Key. Leave blank for anonymous access. You can find one here: https://archive.org/account/s3.php
  - `disable_checksum` — Don't ask the server to test against MD5 checksum calculated by Hoody. Normally Hoody will calculate the MD5 checksum of the input before uploading it so it can ask the server to check the object against checksum. …
  - `endpoint` — IAS3 Endpoint. Leave blank for default value.
  - `front_endpoint` — Host of InternetArchive Frontend. Leave blank for default value.
  - `item_derive` — Whether to trigger derive on the IA item or not. If set to false, the item will not be derived by IA upon upload. The derive process produces a number of secondary files from an upload to make an upload more usable on the web. …
  - `item_metadata` — Metadata to be set on the IA item. Format is key=value and the 'x-archive-meta-' prefix is automatically added.
  - `secret_access_key` — IAS3 Secret Key (password). Leave blank for anonymous access.
  - `wait_archive` — Timeout for waiting the server's processing tasks (specifically archive and book_op) to finish. Only enable if you need to be guaranteed to be reflected after write operations. 0 to disable waiting. No errors to be thrown in case of timeout. (in seconds)
- `POST /api/v1/backends/jottacloud` body — `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50435982", hard_delete: bool=false, md5_memory_limit: string="10485760", no_versions: bool=false, token: string="", token_url: string="", trashed_only: bool=false, upload_resume_limit: string="10485760" }` — jottacloud backend configuration.
  - `hard_delete` — Delete files permanently rather than putting them into the trash.
  - `md5_memory_limit` — Files bigger than this will be cached on disk to calculate the MD5 if required.
  - `no_versions` — Avoid server side versioning by deleting files and recreating files instead of overwriting them.
  - `trashed_only` — Only show files that are in the trash. This will show trashed files in their original directory structure.
  - `upload_resume_limit` — Files bigger than this can be resumed if the upload fail's.
- `POST /api/v1/backends/koofr` body — `{ description: string="", encoding: string="50438146", endpoint*: string="", mountid: string="", password*: string="", provider: string="", setmtime: bool=true, user*: string="" }` — koofr backend configuration.
  - `endpoint` — The Koofr API endpoint to use.
  - `mountid` — Mount ID of the mount to use. If omitted, the primary mount is used.
  - `password` — Password generated in your storage provider's settings.
  - `provider` — Choose your storage provider.
  - `setmtime` — Does the backend support setting modification time. Set this to false if you use a mount ID that points to a Dropbox or Amazon Drive backend.
  - `user` — Your user name.
- `POST /api/v1/backends/linkbox` body — `{ description: string="", email*: string="", password*: string="", token*: string="", web_token: string="" }` — linkbox backend configuration.
  - `email` — Email for login
  - `password` — Password for login
  - `token` — Token from https://www.linkbox.to/admin/account
  - `web_token` — Web API login token - set automatically.
- `POST /api/v1/backends/mailru` body — `{ auth_url: string="", check_hash: bool=true, client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50440078", pass*: string="", speedup_enable: bool=true, speedup_file_patterns: string="*.mkv,*.avi,*.mp4,*.mp3,*.zip,*.gz,*.rar,*.pdf", speedup_max_disk: string="3221225472", speedup_max_memory: string="33554432", token: string="", token_url: string="", user*: string="", user_agent: string="" }` — mailru backend configuration.
  - `check_hash` — What should copy do if file checksum is mismatched or invalid.
  - `pass` — Password. This must be an app password - Hoody will not work with your normal password. See the Configuration section in the docs for how to make an app password.
  - `speedup_enable` — Skip full upload if there is another file with same data hash. … Please note that Hoody may need local memory and disk space to calculate content hash in advance and decide whether full upload is required. …
  - `speedup_file_patterns` — Comma separated list of file name patterns eligible for speedup (put by hash). Patterns are case insensitive and can contain '*' or '?' meta characters.
  - `speedup_max_disk` — This option allows you to disable speedup (put by hash) for large files. Reason is that preliminary hashing can exhaust your RAM or disk space.
  - `speedup_max_memory` — Files larger than the size given below will always be hashed on disk.
  - `user` — User name (usually email).
  - `user_agent` — HTTP user agent used internally by client. Defaults to "Hoody/VERSION".
- `POST /api/v1/backends/mega` body — `{ 2fa: string="", debug: bool=false, description: string="", encoding: string="50331650", hard_delete: bool=false, master_key: string="", pass: string="", password: string, session_id: string="", use_https: bool=false, user*: string="" } (at least one of: pass | password required)` — mega backend configuration.
  - `2fa` — The 2FA code of your MEGA account if the account is set up with one
  - `debug` — Output more debug from Mega. If this flag is set (along with -vv) it will print further debugging information from the mega backend.
  - `hard_delete` — Delete files permanently rather than putting them into the trash. Normally the mega backend will put all deletions into the trash rather than permanently deleting them. If you specify this then Hoody will permanently delete objects instead.
  - `master_key` — Master key (internal use only)
  - `pass` — Password.
  - `password` — Another name for pass. An empty value is ignored; a value that differs from a non-empty pass is refused with 400.
  - `session_id` — Session (internal use only)
  - `use_https` — Use HTTPS for transfers. MEGA uses plain text HTTP connections by default. Some ISPs throttle HTTP connections, this causes transfers to become very slow. Enabling this will force MEGA to use HTTPS for all transfers. HTTPS is normally not necessary since all data is already encrypted anyway. …
  - `user` — User name.
- `POST /api/v1/backends/netstorage` body — `{ account*: string="", description: string="", host*: string="", protocol: string="https", secret*: string="" }` — netstorage backend configuration.
  - `account` — Set the NetStorage account name
  - `host` — Domain+path of NetStorage host to connect to. Format should be `<domain>/<internal folders>`
  - `protocol` — Select between HTTP or HTTPS protocol. Most users should choose HTTPS, which is the default. HTTP is provided primarily for debugging purposes.
  - `secret` — Set the NetStorage account secret/G2O key for authentication. Please choose the 'y' option to set your own password then enter your secret.
- `POST /api/v1/backends/onedrive` body — `{ access_scopes: string="Files.Read Files.ReadWrite Files.Read.All Files.ReadWrite.All Sites.Read.All offline_access", auth_url: string="", av_override: bool=false, chunk_size: string="10485760", client_credentials: bool=false, client_id: string="", client_secret: string="", delta: bool=false, description: string="", disable_site_permission: bool=false, drive_id: string="", drive_type: string="", encoding: string="57386894", expose_onenote_files: bool=false, hard_delete: bool=false, hash_type: string="auto", link_password: string="", link_scope: string="anonymous", link_type: string="view", list_chunk: int=1000, metadata_permissions: string="0", no_versions: bool=false, region: string="global", root_folder_id: string="", server_side_across_configs: bool=false, tenant: string="", tenant_api_version: string="v2.0", tenant_url: string="", token: string="", token_url: string="", upload_cutoff: string="-1" }` — onedrive backend configuration.
  - _(31 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/opendrive` body — `{ access: string="private", chunk_size: string="10485760", description: string="", encoding: string="62007182", password*: string="", username*: string="" }` — opendrive backend configuration.
  - `access` — Files and folders will be uploaded with this access permission (default private)
  - `chunk_size` — Files will be uploaded in chunks this size. Note that these chunks are buffered in memory so increasing them will increase memory use.
  - `username` — Username.
- `POST /api/v1/backends/oracleobjectstorage` body — `{ attempt_resume_upload: bool=false, chunk_size: string="5242880", compartment: string="", copy_cutoff: string="4999610368", copy_timeout: int=60, decompress: bool=false, description: string="", disable_checksum: bool=false, encoding: string="50348034", endpoint: string="", leave_parts_on_error: bool=false, max_upload_parts: int=10000, namespace*: string="", no_check_bucket: bool=false, provider*: "no_auth"="no_auth", region*: string="", sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_sha256: string="", sse_kms_key_id: string="", storage_tier: string="Standard", upload_concurrency: int=10, upload_cutoff: string="209715200" }` — oracleobjectstorage backend configuration.
  - _(23 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/pcloud` body — `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438146", hostname: string="api.pcloud.com", password: string="", root_folder_id: string="d0", token: string="", token_url: string="", username: string="" }` — pcloud backend configuration.
  - `hostname` — Hostname to connect to. This is normally set when Hoody initially does the oauth connection, however you will need to set it by hand if the token was obtained elsewhere.
  - `password` — Your pcloud password.
  - `username` — Your pcloud username. This is only required when you want to use the cleanup command. Due to a bug in the pcloud API the required API does not support OAuth authentication so we have to rely on user password authentication for it.
- `POST /api/v1/backends/pikpak` body — `{ chunk_size: string="5242880", description: string="", device_id: string="", encoding: string="56829838", hash_memory_limit: string="10485760", no_media_link: bool=false, pass: string="", root_folder_id: string="", trashed_only: bool=false, upload_concurrency: int=4, upload_cutoff: string="209715200", use_trash: bool=true, user: string="", user_agent: string="Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0" }` — pikpak backend configuration.
  - `chunk_size` — Chunk size for multipart uploads. Large files will be uploaded in chunks of this size. Note that this is stored in memory and there may be up to `upload_concurrency` chunks of each upload stored at once in memory. …
  - `device_id` — Device ID used for authorization.
  - `hash_memory_limit` — Files bigger than this will be cached on disk to calculate hash if required. Files of unknown size are always cached on disk.
  - `no_media_link` — Use original file links instead of media links. This avoids issues caused by invalid media links, but may reduce download speeds.
  - `pass` — Pikpak password.
  - `root_folder_id` — ID of the root folder. Leave blank normally. Fill in for Hoody to use a non root folder as its starting point.
  - `upload_concurrency` — Concurrency for multipart uploads. This is the number of chunks of the same file that are uploaded concurrently for multipart uploads. Note that chunks are stored in memory and there may be up to `upload_concurrency` chunks of each upload stored at once in memory. …
  - `upload_cutoff` — Cutoff for switching to chunked upload. Any files larger than this will be uploaded in chunks of chunk_size. The minimum is 0 and the maximum is 5 GiB.
  - `use_trash` — Send files to the trash instead of deleting permanently. Defaults to true, namely sending files to the trash. Send `use_trash: false` to delete files permanently instead.
  - `user` — Pikpak username.
  - `user_agent` — HTTP user agent for pikpak. Defaults to "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0"; send user_agent to override it.
- `POST /api/v1/backends/pixeldrain` body — `{ api_key: string="", api_url: string="https://pixeldrain.com/api", description: string="", root_folder_id: string="me" }` — pixeldrain backend configuration.
  - `api_key` — API key for your pixeldrain account. Found on https://pixeldrain.com/user/api_keys.
  - `api_url` — The API endpoint to connect to. In the vast majority of cases it's fine to leave this at default. It is only intended to be changed for testing purposes.
  - `root_folder_id` — Root of the filesystem to use. Set to 'me' to use your personal filesystem. Set to a shared directory ID to use a shared directory.
- `POST /api/v1/backends/premiumizeme` body — `{ api_key: string="", auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438154", token: string="", token_url: string="" }` — premiumizeme backend configuration.
  - `api_key` — API Key. This is not normally used - use oauth instead.
- `POST /api/v1/backends/protondrive` body — `{ 2fa: string="", app_version: string="", client_access_token: string="", client_refresh_token: string="", client_salted_key_pass: string="", client_uid: string="", description: string="", enable_caching: bool=true, encoding: string="52559874", mailbox_password: string="", original_file_size: bool=true, otp_secret_key: string="", password: string="", replace_existing_draft: bool=false, username: string="" }` — protondrive backend configuration.
  - `2fa` — The 2FA code The 2FA code of your proton drive account if the account is set up with two-factor authentication
  - `app_version` — The app version string The app version string identifies the client that is currently performing the API request. Third-party Proton Drive integrations should use the form external-drive-<project>@<version>. If this option is left empty, Hoody derives a compliant value from its own version. …
  - `client_access_token` — Client access token key (internal use only)
  - `client_refresh_token` — Client refresh token key (internal use only)
  - `client_salted_key_pass` — Client salted key pass key (internal use only)
  - `client_uid` — Client uid key (internal use only)
  - `enable_caching` — Caches the files and folders metadata to reduce API calls Notice: If you are mounting ProtonDrive as a VFS, please disable this feature, as the current implementation doesn't update or clear the cache when there are external changes. …
  - `mailbox_password` — The mailbox password of your two-password proton account. For more information regarding the mailbox password, please check the following official knowledge base article: https://proton.me/support/the-difference-between-the-mailbox-password-and-login-password
  - `original_file_size` — Return the file size before encryption The size of the encrypted file will be different from (bigger than) the original file size. …
  - `otp_secret_key` — The OTP secret key The OTP secret key of your proton drive account if the account is set up with two-factor authentication
  - `password` — The password of your proton account.
  - `replace_existing_draft` — Create a new revision when filename conflict is detected When a file upload is cancelled or failed before completion, a draft will be created and the subsequent upload of the same file to the same location will be reported as a conflict. …
  - `username` — The username of your proton account
- `POST /api/v1/backends/putio` body — `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438146", token: string="", token_url: string="" }` — putio backend configuration.
- `POST /api/v1/backends/qingstor` body — `{ access_key_id: string="", chunk_size: string="4194304", connection_retries: int=3, description: string="", encoding: string="16842754", endpoint: string="", env_auth: false=false, secret_access_key: string="", upload_concurrency: int=1, upload_cutoff: string="209715200", zone: string="" }` — qingstor backend configuration.
  - `access_key_id` — QingStor Access Key ID. Leave blank for anonymous access. Runtime credentials are not available.
  - `chunk_size` — Chunk size to use for uploading. When uploading files larger than upload_cutoff they will be uploaded as multipart uploads using this chunk size. Note that `upload_concurrency` chunks of this size are buffered in memory per transfer. …
  - `connection_retries` — Number of connection retries.
  - `endpoint` — Enter an endpoint URL to connection QingStor API. Leave blank will use the default value "https://qingstor.com:443".
  - `secret_access_key` — QingStor Secret Access Key (password). Leave blank for anonymous access. Runtime credentials are not available.
  - `upload_concurrency` — Concurrency for multipart uploads. This is the number of chunks of the same file that are uploaded concurrently. NB if you set this to > 1 then the checksums of multipart uploads become corrupted (the uploads themselves are not corrupted though). …
  - `zone` — Zone to connect to. Default is "pek3a".
- `POST /api/v1/backends/quatrix` body — `{ api_key*: string="", description: string="", effective_upload_time: string="4s", encoding: string="50438146", hard_delete: bool=false, host*: string="", maximal_summary_chunk_size: string="100000000", minimal_chunk_size: string="10000000", skip_project_folders: bool=false }` — quatrix backend configuration.
  - `api_key` — API key for accessing Quatrix account
  - `effective_upload_time` — Wanted upload time for one chunk
  - `hard_delete` — Delete files permanently rather than putting them into the trash
  - `host` — Host name of Quatrix account
  - `maximal_summary_chunk_size` — The maximal summary for all chunks. It should not be less than 'transfers'*'minimal_chunk_size'
  - `minimal_chunk_size` — The minimal size for one chunk
  - `skip_project_folders` — Skip project folders in operations
- `POST /api/v1/backends/s3` body — `{ access_key_id: string="", acl: string="", bucket_acl: string="", bucket_object_lock_enabled: bool=false, bypass_governance_retention: bool=false, chunk_size: string="5242880", copy_cutoff: string="4999610368", decompress: bool=false, description: string="", directory_bucket: bool=false, directory_markers: bool=false, disable_checksum: bool=false, disable_http2: bool=false, download_url: string="", encoding: string="50331650", endpoint: string="", env_auth: false=false, force_path_style: bool=true, ibm_api_key: string="", ibm_iam_endpoint: string="", ibm_resource_instance_id: string="", leave_parts_on_error: bool=false, list_chunk: int=1000, list_url_encode: string="unset", list_version: int=0, list_versions_oldest_first: string="unset", location_constraint: string="", max_upload_parts: int=10000, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, might_gzip: string="unset", no_check_bucket: bool=false, no_head: bool=false, no_head_object: bool=false, no_system_metadata: bool=false, object_lock_legal_hold_status: string="", object_lock_mode: string="", object_lock_retain_until_date: string="", object_lock_set_after_upload: bool=false, object_lock_supported: string="unset", provider: string="", region: string="", requester_pays: bool=false, role_arn: string="", role_external_id: string="", role_session_duration: string="", role_session_name: string="", sdk_log_mode: string="0", secret_access_key: string="", server_side_encryption: string="", session_token: string="", sign_accept_encoding: string="unset", sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_base64: string="", sse_customer_key_md5: string="", sse_kms_key_id: string="", storage_class: string="", sts_endpoint: string="", upload_concurrency: int=4, upload_cutoff: string="209715200", use_accelerate_endpoint: bool=false, use_accept_encoding_gzip: string="unset", use_already_exists: string="unset", use_arn_region: bool=false, use_data_integrity_protections: string="unset", use_dual_stack: bool=false, use_multipart_etag: string="unset", use_multipart_uploads: string="unset", use_presigned_request: bool=false, use_unsigned_payload: string="unset", use_x_id: string="unset", v2_auth: bool=false, version_at: string="0001-01-01T00:00:00Z", version_deleted: bool=false, versions: bool=false }` — s3 backend configuration.
  - _(76 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/seafile` body — `{ 2fa: bool=false, auth_token: string="", create_library: bool=false, description: string="", encoding: string="50405386", library: string="", library_key: string="", pass: string="", url*: string="", user: string="" }` — seafile backend configuration.
  - `2fa` — Two-factor authentication ('true' if the account has 2FA enabled).
  - `auth_token` — Authentication token.
  - `create_library` — Should Hoody create a library if it doesn't exist.
  - `library` — Name of the library. Leave blank to access all non-encrypted libraries.
  - `library_key` — Library password (for encrypted libraries only). Leave blank if you pass it through the command line.
  - `url` — URL of seafile host to connect to.
  - `user` — User name (usually email address).
- `POST /api/v1/backends/sftp` body — `{ ask_password: bool=false, chunk_size: string="32768", ciphers: string="", concurrency: int=64, connections: int=0, copy_is_hardlink: bool=false, description: string="", disable_concurrent_reads: bool=false, disable_concurrent_writes: bool=false, disable_hashcheck: bool=false, encoding: string="33554434", hashes: string="", host*: string="", host_key_algorithms: string="", host_keys: string="", http_proxy: string="", idle_timeout: int=60, key: string, key_exchange: string="", key_file_pass: string="", key_pem: string="", macs: string="", multithread_upload: bool=false, pass: string="", passphrase: string, password: string, path_override: string="", pin_host_key: bool=false, port: int=22, pubkey: string="", set_env: string="", set_modtime: bool=true, shell_type: string="", skip_links: bool=false, socks_proxy: string="", subsystem: string="sftp", use_fstat: bool=false, use_insecure_cipher: bool=false, user*: string }` — … Requires host, user, and one of pass, password, key_pem or key (the PEM itself; real line breaks are accepted). Credentials kept on the server, such as a key file or an ssh-agent, cannot be used.
  - _(39 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/sharefile` body — `{ auth_url: string="", chunk_size: string="67108864", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="57091982", endpoint: string="", root_folder_id: string="", token: string="", token_url: string="", upload_cutoff: string="134217728" }` — sharefile backend configuration.
  - `chunk_size` — Upload chunk size. Must a power of 2 >= 256k. Making this larger will improve performance, but note that each chunk is buffered in memory one per transfer. Reducing this will reduce memory usage but decrease performance.
  - `endpoint` — Endpoint for API calls. This is usually auto discovered as part of the oauth process, but can be set manually to something like: https://XXX.sharefile.com
  - `root_folder_id` — ID of the root folder. Leave blank to access "Personal Folders". You can use one of the standard values here or any folder ID (long hex number ID).
  - `upload_cutoff` — Cutoff for switching to multipart upload.
- `POST /api/v1/backends/sia` body — `{ api_password: string="", api_url*: string, description: string="", encoding: string="50436354", user_agent: string="Sia-Agent" }` — sia backend configuration.
  - `api_password` — Sia Daemon API Password. Can be found in the apipassword file located in HOME/.sia/ or in the daemon directory.
  - `api_url` — Sia daemon API URL, like http://sia.daemon.host:9980. Note that siad must run with --disable-api-security to open API port for other hosts (not recommended). Required: there is no default, so name the Sia daemon's URL.
  - `user_agent` — Siad User Agent Sia daemon requires the 'Sia-Agent' user agent by default for security
- `POST /api/v1/backends/smb` body — `{ case_insensitive: bool=true, description: string="", domain: string="WORKGROUP", encoding: string="56698766", hide_special_share: bool=true, host*: string="", idle_timeout: int=60, pass: string="", port: int=445, spn: string="", use_kerberos: false=false, user: string, workstation: string="" }` — smb backend configuration.
  - `case_insensitive` — Whether the server is configured to be case-insensitive. Always true on Windows shares.
  - `domain` — Domain name for NTLM authentication.
  - `hide_special_share` — Hide special shares (e.g. print$) which users aren't supposed to access.
  - `host` — SMB server hostname to connect to. E.g. "example.com".
  - `pass` — SMB password.
  - `port` — SMB port number.
  - `spn` — Service principal name. Hoody presents this name to the server. Some servers use this as further authentication, and it often needs to be set for clusters. For example: cifs/remotehost:1020 Leave blank if not sure.
  - `use_kerberos` — Kerberos authentication is not available. The schema permits `false`; enabling this option is refused with 400.
  - `user` — SMB username. Leave blank to use the current user name. If left out, the name of the account the Hoody Files service runs as.
  - `workstation` — Workstation name sent in NTLM authentication. The NetBIOS name sent as the client workstation in the NTLM AUTHENTICATE message. Some servers (e.g. domain-joined Windows servers with per-account workstation restrictions or NTLM allow-lists) require this to match a specific name. …
- `POST /api/v1/backends/sugarsync` body — `{ access_key_id: string="", app_id: string="", authorization: string="", authorization_expiry: string="", deleted_id: string="", description: string="", encoding: string="50397186", hard_delete: bool=false, private_access_key: string="", refresh_token: string="", root_id: string="", user: string="" }` — sugarsync backend configuration.
  - `access_key_id` — Sugarsync Access Key ID. Leave blank to use Hoody's.
  - `app_id` — Sugarsync App ID. Leave blank to use Hoody's.
  - `authorization` — Sugarsync authorization. Leave blank normally, will be auto configured by Hoody.
  - `authorization_expiry` — Sugarsync authorization expiry. Leave blank normally, will be auto configured by Hoody.
  - `deleted_id` — Sugarsync deleted folder id. Leave blank normally, will be auto configured by Hoody.
  - `hard_delete` — Permanently delete files if true otherwise put them in the deleted files.
  - `private_access_key` — Sugarsync Private Access Key. Leave blank to use Hoody's.
  - `refresh_token` — Sugarsync refresh token. Leave blank normally, will be auto configured by Hoody.
  - `root_id` — Sugarsync root id. Leave blank normally, will be auto configured by Hoody.
  - `user` — Sugarsync user. Leave blank normally, will be auto configured by Hoody.
- `POST /api/v1/backends/swift` body — `{ application_credential_id: string="", application_credential_name: string="", application_credential_secret: string="", auth: string="", auth_token: string="", auth_version: int=0, chunk_size: string="5368709120", description: string="", domain: string="", encoding: string="16777218", endpoint_type: string="public", env_auth: false=false, fetch_until_empty_page: bool=false, key: string="", leave_parts_on_error: bool=false, no_chunk: bool=false, no_large_objects: bool=false, partial_page_fetch_threshold: int=0, region: string="", storage_policy: string="", storage_url: string="", tenant: string="", tenant_domain: string="", tenant_id: string="", use_segments_container: string="unset", user: string="", user_id: string="" }` — swift backend configuration.
  - _(27 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/backends/ulozto` body — `{ app_token: string="", description: string="", encoding: string="50438146", list_page_size: int=500, password: string="", root_folder_slug: string="", username: string="" }` — ulozto backend configuration.
  - `app_token` — The application token identifying the app. An app API key can be either found in the API doc https://uloz.to/upload-resumable-api-beta or obtained from customer service.
  - `list_page_size` — The size of a single page for list commands. 1-500
  - `password` — The password for the user.
  - `root_folder_slug` — If set, Hoody will use this folder as the root folder for all operations. For example, if the slug identifies 'foo/bar/', 'ulozto:baz' is equivalent to 'ulozto:foo/bar/baz' without any root slug set.
  - `username` — The username of the principal to operate as.
- `POST /api/v1/backends/webdav` body — `{ auth_redirect: bool=false, bearer_token: string="", description: string="", encoding: string="", headers: string="", nextcloud_chunk_size: string="10485760", owncloud_exclude_mounts: bool=false, owncloud_exclude_shares: bool=false, pacer_min_sleep: int=0, pass: string="", url*: string="", user: string="", vendor: string="" }` — webdav backend configuration.
  - `auth_redirect` — Preserve authentication on redirect. … Note that enabling this also permits sending your credentials over a plaintext HTTP connection if the server redirects from HTTPS to HTTP, which Hoody otherwise refuses to do.
  - `bearer_token` — Bearer token instead of user/pass (e.g. a Macaroon).
  - `encoding` — The encoding for the backend. Default encoding is Slash,LtGt,DoubleQuote,Colon,Question,Asterisk,Pipe,Hash,Percent,BackSlash,Del,Ctl,LeftSpace,LeftTilde,RightSpace,RightPeriod,InvalidUtf8 for sharepoint-ntlm or identity otherwise.
  - `headers` — Set HTTP headers for all transactions. Use this to set additional HTTP headers for all transactions The input format is comma separated list of key,value pairs. Standard [CSV encoding](https://godoc.org/encoding/csv) may be used. …
  - `nextcloud_chunk_size` — Nextcloud upload chunk size. We recommend configuring your NextCloud instance to increase the max chunk size to 1 GB for better upload performances. …
  - `owncloud_exclude_mounts` — Exclude ownCloud mounted storages
  - `owncloud_exclude_shares` — Exclude ownCloud shares
  - `pacer_min_sleep` — Minimum time to sleep between API calls. (in seconds)
  - `url` — URL of http host to connect to. E.g. https://example.com.
  - `user` — User name. In case NTLM authentication is used, the username should be in the format 'Domain\User'.
  - `vendor` — Name of the WebDAV site/service/software you are using.
- `POST /api/v1/backends/yandex` body — `{ app_folder: bool=false, auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50429954", hard_delete: bool=false, spoof_ua: bool=true, token: string="", token_url: string="", upload_wait: int=0 }` — yandex backend configuration.
  - `app_folder` — … If you registered your own OAuth application with Yandex with only the "Application Folder" permission (cloud_api:disk.app_folder) instead of full disk access, then Hoody needs to address paths with the "app:/" prefix instead of the usual "disk:/" prefix, otherwise all requests fail with a 403 Forbidden error. …
  - `spoof_ua` — Set the user agent to match an official version of the yandex disk client. May help with upload performance.
  - `upload_wait` — Wait this long after an upload before setting the modification time. Yandex Disk finalizes an upload asynchronously on its servers after the upload has completed. If the modification time is set while this finalization is still in progress the server returns 500 Internal Server Error errors. …
- `POST /api/v1/backends/zoho` body — `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="16875520", list_folder_burst: int=6, list_folder_limit: int=19, list_folder_window: int=60, region: string="", root_folder_id: string="", token: string="", token_url: string="", tpslimit: string="6", tpslimit_burst: int=1, upload_cutoff: string="10485760" }` — zoho backend configuration.
  - _(16 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `PUT /api/v1/backends/{id}` body — `{ [key: string]: string|null }` — … Values must be strings or null (null deletes the field). pass and password together are refused with 400. On sftp, key, passphrase and password are other names for key_pem, key_file_pass and pass, and on mega password is another name for pass, as on connect: both names of one field set to different values are refused with 400, and a null under the other name is ignored, so it removes nothing (send key_pem: null to remove a key). On s3, oracleobjectstorage and qingstor, access_key_id and secret_access_key are changed together: one without the other is refused with 400.

### `backends.providers` (2) — Providers operations

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/backends/providers/{type}/schema` | Get the connection fields for a storage provider |  |
| `GET /api/v1/backends/providers` | List supported storage providers |  |

**Param notes:**

- `type` — Provider type from the storage catalog.

### `downloads` (6) — Download from a URL

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/downloads/{id}` | Cancel a running download |  |
| `GET /{directory}?download` | Download file from remote URL | `?download*` `?filename` `?timeout` |
| `GET /api/v1/downloads/{id}` | Get one download by id |  |
| `GET /api/v1/downloads` | List active downloads |  |
| `GET /{directory}?downloads` | List active downloads | `?downloads*` |
| `GET /?download_history` | Download history | `?download_history*` |

**Param notes:**

- `directory` — Destination directory _(on `GET /{directory}?download`)_
- `download` — URL to download from
- `filename` — Custom filename for downloaded file
- `timeout` — Download timeout in seconds. Default and maximum: 43200 (12 hours)
- `id` — The download's id _(on `GET /api/v1/downloads/{id}`)_
- `downloads` — Selects this operation: send downloads with no value. It is part of the route, not an option.
- `download_history` — Selects this operation: send download_history with no value. It is part of the route, not an option.

### `extractions` (4) — Running archive extractions

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/extractions/{id}` | Cancel a running extraction |  |
| `GET /api/v1/extractions` | List active extractions |  |
| `GET /?extractions` | List active extractions | `?extractions*` |
| `GET /?extraction_history` | Extraction history | `?extraction_history*` |

**Param notes:**

- `extractions` — Selects this operation: send extractions with no value. It is part of the route, not an option.
- `extraction_history` — Selects this operation: send extraction_history with no value. It is part of the route, not an option.

### `files` (27) — File operations - upload, download, delete, list files

| Method | Summary | Params |
|--------|---------|--------|
| `PUT /api/v1/files/append/{path}` | Append data to file | `?owner` `H:X-Expected-Length` `H:If-Match` `H:If-None-Match` `H:If-Unmodified-Since` `body*:application/octet-stream` |
| `PATCH /api/v1/files/chmod/{path}` | Change file permissions | `?chmod*` |
| `PATCH /api/v1/files/chown/{path}` | Change file ownership | `?chown*` |
| `POST /api/v1/files/copy/{path}` | Copy file or directory | `?copy_to*` `?overwrite` `?owner` |
| `DELETE /api/v1/files/{path}` | Delete file or directory | `?backend` `?expect_type` |
| `HEAD /{path}` | Get file metadata | `?history` `?at` `?revision` `?diff` `?from_seq` `?from_ts` `?to_seq` `?to_ts` `?after_id` `?limit` |
| `GET /api/v1/files/{path}` | List directory or download file | `?backend` `?hash` `?sha256` `?base64` `?preview` `?contents` `?stat` `?thumbnail` `?format` `?size` `?width` `?height` `?resize` `?quality` `?blur` `?grayscale` `?bg` `?q` `?grep` `?ignore_case` `?fixed_string` `?glob` `?context` `?max_count` `?max_matches` `?max_depth` `?max_filesize` `?timeout` `?no_ignore` `?hidden` `?max_results` `?max_files_scanned` `?sort` `?order` `?lines` `?history` `?at` `?revision` `?diff` `?from_seq` `?from_ts` `?to_seq` `?to_ts` `?after_id` `?limit` `?zip` `H:Range` `H:If-Range` |
| `GET /api/v1/files/glob/{path}` | Find files by glob pattern | `?pattern*` `?max_results` `?max_depth` `?max_files_scanned` `?timeout` `?no_ignore` `?hidden` `?sort` `?order` |
| `GET /api/v1/files/grep/{path}` | Search file contents (grep) | `?pattern*` `?ignore_case` `?fixed_string` `?glob` `?context` `?max_count` `?max_matches` `?max_depth` `?max_filesize` `?timeout` `?no_ignore` `?hidden` |
| `LOGOUT /{path}` | Clear authentication |  |
| `POST /api/v1/files/{path}` | File operations (mkdir, extract, download, move, copy) | `?backend` `?mkdir` `?extract` `?dest` `?download_from` `?id` `?filename` `?timeout` `?move_to` `?copy_to` `?overwrite` `?owner` |
| `POST /api/v1/files/move/{path}` | Move file or directory | `?move_to*` `?owner` |
| `GET /api/v1/files/realpath/{path}` | Resolve canonical path (realpath) |  |
| `GET /{directory}?q` | Search directory | `?q*` `?json` `?colorScheme` `?font` `?fontSize` `?embedderOrigin` `?chromeless` `?borderless` `?hideHeader` `?hideSidebar` `?hidePreview` `?hideFooter` `?embedBg` |
| `GET /api/v1/files/stat/{path}` | Get file metadata (stat) | `?backend` |
| `PUT /{path}?touch` | Touch file (create or update mtime) | `?touch*` `?type` |
| `PATCH /api/v1/files/{path}` | Modify file properties or move/rename | `?owner` `?chmod` `?chown` `body` |
| `PUT /api/v1/files/{path}` | Upload or append file | `?backend` `?append` `?chmod` `?owner` `H:X-Expected-Length` `H:If-Match` `H:If-None-Match` `H:If-Unmodified-Since` `body*:application/octet-stream` |
| `CHECKAUTH /{path}` | Check authentication status |  |
| `PATCH /{path}` | File operations | `H:X-Update-Range` `H:If-Match` `H:If-None-Match` `H:If-Unmodified-Since` `body:application/json,application/octet-stream` |
| `PUT /{path}` | Upload file | `H:If-Match` `H:If-None-Match` `H:If-Unmodified-Since` `body*:application/octet-stream` |
| `DELETE /{path}` | Delete file or directory | `?expect_type` |
| `MKCOL /{path}` | Create directory |  |
| `GET /{directory}?zip` | Download directory as ZIP | `?zip*` |
| `GET /` | List the root directory | `?json` `?simple` `?sort` `?order` `?hash` `?sha256` `?base64` `?edit` `?view` `?download` `?content-type` `?history` `?at` `?revision` `?diff` `?from_seq` `?from_ts` `?to_seq` `?to_ts` `?after_id` `?limit` `?colorScheme` `?font` `?fontSize` `?embedderOrigin` `?chromeless` `?borderless` `?hideHeader` `?hideSidebar` `?hidePreview` `?hideFooter` `?embedBg` |
| `GET /api/v1/file-link` | Read the one file a link shows | `?file*` `?file_id*` |
| `GET /api/v1/file-link/id` | Get the id a link to one file needs | `?file*` |

**Param notes:**

- `path` — File path _(on `PUT /api/v1/files/append/{path}`, `PATCH /api/v1/files/{path}`)_
- `owner` — Create-time owner (user[:group]/uid[:gid]) when this append creates a new file. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. _(on `PUT /api/v1/files/append/{path}`)_
- `X-Expected-Length` — The length of the whole body in bytes, for a body streamed without Content-Length. A body that ends before this many bytes, or runs past them, is refused with 400 and nothing is written or appended: the file stays as it was. Send it whenever the length is known: some HTTP/2 clients end a request's body normally when they are aborted, so without it a cut-off body can look complete. Over the upload size limit it is refused with 413 before the body is read.
- `If-Match` — Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. _(on `PUT /api/v1/files/append/{path}`, `PUT /{path}`)_
- `If-None-Match` — '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. _(on `PUT /api/v1/files/append/{path}`, `PUT /{path}`)_
- `If-Unmodified-Since` — Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. _(on `PUT /api/v1/files/append/{path}`, `PUT /{path}`)_
- `path` — File or directory path _(on `PATCH /api/v1/files/chmod/{path}`, `PATCH /api/v1/files/chown/{path}`, `GET /api/v1/files/{path}` +1 more)_
- `chmod` — Octal permission mode (e.g., 755, 644, 0755) _(on `PATCH /api/v1/files/chmod/{path}`)_
- `chown` — Owner and optional group (e.g., user:group, user, :group, or UID:GID) _(on `PATCH /api/v1/files/chown/{path}`)_
- `path` — Source file or directory path _(on `POST /api/v1/files/copy/{path}`, `POST /api/v1/files/move/{path}`)_
- `copy_to` — Destination path to copy the file/directory to. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. _(on `POST /api/v1/files/copy/{path}`)_
- `overwrite` — Allow overwriting existing destination (default: false) _(on `POST /api/v1/files/copy/{path}`)_
- `owner` — Create-time owner (user[:group]/uid[:gid]) for newly-created copies. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. Overwritten existing files preserve their owner. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. _(on `POST /api/v1/files/copy/{path}`)_
- `backend` — Backend ID for remote file deletion _(on `DELETE /api/v1/files/{path}`)_
- `expect_type` — The type of entry you expect at the path, as `type` in a folder listing (GET /api/v1/files/{path}) gives it. When another type is there, the answer is 409 ENTRY_TYPE_MISMATCH and nothing is deleted. A symlink counts as `symlink`, whatever it points to, and only the link is deleted. The type is checked at the moment of the delete; it says nothing about the content, so another file under the same name is still a `file`. With `backend` only `file` and `dir` are accepted, because a storage shows nothing else, and a change made directly on the storage may be seen only some minutes later. Without this parameter, whatever is at the path is deleted. GET /api/v1/version lists `delete_expect_type` in `features` when the server accepts it. One of: `file`, `dir`, `symlink`, `fifo`, `socket`, `device`. _(on `DELETE /api/v1/files/{path}`)_
- `history` — List all revisions of a file recorded in the journal. Returns JSON with revisions array, pagination via after_id, and head_matches_disk: true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. Mutually exclusive with at/revision/diff. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `at` — Read file content at a point in time, as the journal recorded it. Accepts RFC3339 timestamp or Unix milliseconds. Mutually exclusive with history/revision/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `revision` — Read file content by its number in ?history (`seq`). A renamed or copied file goes on counting, so each number stands for one version, also under the file's earlier names. Where a number stands for several versions (a file moved over another one brings its own numbers; a journal written by an earlier version of this program), the answer is 409 and names the time of each: read the one you mean with ?at. Mutually exclusive with history/at/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `diff` — Compute unified diff between two versions. Requires from_seq or from_ts. With to_seq or to_ts it compares two recorded versions; with neither it compares with the file as it is on disk now (410 when the file no longer exists, 422 when it is over the journal's size limit). Mutually exclusive with history/at/revision. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `from_seq` — Source revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with from_ts.
- `from_ts` — Source timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with from_seq.
- `to_seq` — Target revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with to_ts. Default: current file on disk.
- `to_ts` — Target timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with to_seq.
- `after_id` — Cursor for ?history pagination. Returns entries with id > after_id.
- `limit` — Max entries to return for ?history.
- `backend` — Backend ID for remote file access. Remote reads support listings, downloads, stat, hash, and base64. grep, glob, lines, and journal queries return 400. Remote folder ZIP and file thumbnails return 501. Archive-preview flags do not produce a preview: a remote file is downloaded and a remote directory is listed. _(on `GET /api/v1/files/{path}`)_
- `hash` — Get SHA256 hash of file _(on `GET /api/v1/files/{path}`)_
- `sha256` — Get SHA256 hash of file (alias for hash)
- `base64` — Get file content as base64 _(on `GET /api/v1/files/{path}`)_
- `preview` — Preview archive contents (for zip/tar files). Alias: ?contents
- `contents` — Alias for ?preview - list archive contents
- `stat` — Get file/directory metadata (stat) without downloading content
- `thumbnail` — Return a processed image (resize, format convert, blur, grayscale), shaped by format, size, width, height, resize, quality, blur, grayscale and bg: the same image as the WebDAV-style /{image}?thumbnail. Only where the deployment enabled thumbnail processing; returns 403 when disabled.
- `format` — With thumbnail: output image format. One of: `jpeg`, `png`, `webp`, `gif`, `bmp`.
- `size` — With thumbnail: Target box in pixels: WIDTHxHEIGHT, or a single N for an N×N box
- `width` — With thumbnail: target width in pixels
- `height` — With thumbnail: target height in pixels
- `resize` — With thumbnail: How the image meets a target box given by size, or by width and height together: fit (default) keeps the aspect ratio and fits inside the box; fill keeps the aspect ratio, covers the box and centre-crops to exactly WIDTH×HEIGHT; cover keeps the aspect ratio and covers the box, so one side may be larger than the box; exact forces WIDTH×HEIGHT and may distort. With only width or only height, the other side follows the aspect ratio.
- `quality` — With thumbnail: Resampling filter for resizing: low (box), medium (bilinear, the default) or high (Lanczos3). It does not set compression; q sets JPEG quality.
- `blur` — With thumbnail: Gaussian blur radius
- `grayscale` — With thumbnail: convert to grayscale
- `bg` — With thumbnail: background color for transparent areas
- `q` — Two roles. On a directory (without thumbnail): search the names and paths below it for this text, case-insensitive (the folder's own path does not count as a match; a full path from the served root works too); at most 512 bytes of UTF-8, measured before and after lowercasing (longer is refused with 400, not truncated); only where the deployment enabled search (403 otherwise). One search returns at most 1000 matches and looks at no more than 50000 entries; `truncated` in the answer is true when it stopped there. With thumbnail: JPEG quality, 1-100 (default 85); only JPEG output uses it. _(on `GET /api/v1/files/{path}`)_
- `grep` — Search file/directory contents for regex pattern (or literal if fixed_string=true). Only where the deployment enabled content search.
- `ignore_case` — Case-insensitive grep matching _(on `GET /api/v1/files/{path}`)_
- `fixed_string` — Treat grep pattern as literal string, not regex _(on `GET /api/v1/files/{path}`)_
- `glob` — Without grep, finds files and folders matching this glob (e.g. '**/*.rs', 'src/**/*.{ts,tsx}'); directory paths only, where the deployment enabled search. The pattern is matched against each path relative to the searched folder: '*' stays within one folder and '**' crosses folders, so '*.md' finds only the folder's own files and '**/*.md' finds them at any depth. '?' and '[...]' stand for one character. A pattern starting with '/' or holding a '..' segment is refused with 400. Symbolic links are listed but the search does not go into a linked folder. With grep, the content-search file filter. Only search files matching this glob (ripgrep -g syntax, one pattern per request, at most 1024 bytes). A pattern without '/' matches file names at any depth ('*.rs', '*.{ts,tsx}'). A pattern with a '/' other than a trailing one matches the path relative to the searched folder, and a leading '/' anchors it there ('src/**/*.go'). '*' stays within one folder and '**' crosses folders; '?' and '[...]' stand for one character. A leading '!' excludes instead ('!*_test.go'; '!vendor/' skips every folder named vendor); write '\!' for a literal '!' and '\#' for a leading '#'. Matching is case-sensitive whatever ignore_case says. A positive pattern ending in '/' names folders only and so selects no files; use 'src/**' for everything under a folder. A pattern that is only whitespace or a comment (an unescaped leading '#') is refused. The filter only narrows the search: it never brings back a file that ignore files or the default exclusion of names starting with '.' leave out; no_ignore and hidden do that. Not applied when the path is a single file. Repeating glob in a content search is refused. _(on `GET /api/v1/files/{path}`)_
- `context` — Number of context lines before/after each grep match _(on `GET /api/v1/files/{path}`)_
- `max_count` — Max matches per file for grep _(on `GET /api/v1/files/{path}`)_
- `max_matches` — Total max matches across all files for grep _(on `GET /api/v1/files/{path}`)_
- `max_depth` — Directory recursion depth for grep _(on `GET /api/v1/files/{path}`)_
- `max_filesize` — Skip files larger than this (bytes) during grep _(on `GET /api/v1/files/{path}`)_
- `timeout` — Grep timeout in seconds _(on `GET /api/v1/files/{path}`)_
- `no_ignore` — Also search files excluded by .gitignore (inside a git repository), .ignore, .git/info/exclude and the global git excludes
- `hidden` — Also search names starting with '.', which are otherwise skipped unless an ignore file whitelists them. '.git' folders found inside the searched folder are still skipped, and the server's configured hidden paths still apply. Refused with 403 for an account that may only list this path.
- `max_results` — Max entries returned for glob search _(on `GET /api/v1/files/{path}`)_
- `max_files_scanned` — Max filesystem entries scanned during glob search _(on `GET /api/v1/files/{path}`)_
- `sort` — Sort glob results by: mtime (default), name, or size _(on `GET /api/v1/files/{path}`)_
- `order` — Sort order for glob results. Default: desc for mtime, asc for name/size _(on `GET /api/v1/files/{path}`)_
- `lines` — Extract specific lines from a file. Formats: '10-50' (range, 1-indexed inclusive), '100' (single line), '-20' (last 20 lines / tail), '50-' (line 50 to end). Returns text/plain with X-Line-Range header, which names the lines that were sent; it is absent for the last lines of a file so large (over 256 MB before them) that they were not counted. X-Total-Lines header included when naturally known (scan reached EOF). Max 100,000 lines or 64MB per request.
- `zip` — Download a directory as a streaming zip archive (bare flag, e.g. ?zip). Local directories only (a folder of a remote backend, named with backend, answers 501), and only where the deployment enabled archive downloads (403 otherwise). Same behavior as the WebDAV-style /{directory}?zip, including its limits: a folder one archive cannot hold whole (more than 1000000 files, more than 10000000 files and folders in all, or folders nested deeper than 50 levels) is refused with 422 `ARCHIVE_TOO_LARGE`. _(on `GET /api/v1/files/{path}`)_
- `Range` — File download only: ask for part of the file, as 'bytes=first-last', 'bytes=first-' or 'bytes=-suffix_length'. A last position past the end is clamped to the last byte, and a suffix longer than the file selects all of it. One satisfiable range answers 206 with Content-Range; several answer 206 as multipart/byteranges for a local file, while a remote file (with backend) answers 200 with the whole file. Ranges that cannot be satisfied are dropped from a list, and 416 comes only when none is left. A malformed header, another unit or more than 100 ranges is ignored (200, whole file). HEAD ignores Range.
- `If-Range` — File download only: honour Range only if the file still has this ETag, exactly; otherwise answer 200 with the whole file. A date never matches, since two versions saved within the same second share it. A remote file's (with backend) ETag is weak, so with If-Range a remote file is always sent whole.
- `path` — Directory path to search within _(on `GET /api/v1/files/glob/{path}`)_
- `pattern` — Glob pattern, matched against paths relative to the searched folder (e.g. '**/*.rs', 'src/**/*.{ts,tsx}', '*.md'). '*' stays within one folder, '**' crosses folders. Cannot start with '/' or contain a '..' segment. _(on `GET /api/v1/files/glob/{path}`)_
- `max_results` — Maximum entries to return _(on `GET /api/v1/files/glob/{path}`)_
- `max_depth` — Maximum directory recursion depth _(on `GET /api/v1/files/glob/{path}`, `GET /api/v1/files/grep/{path}`)_
- `max_files_scanned` — Maximum filesystem entries to scan _(on `GET /api/v1/files/glob/{path}`)_
- `timeout` — Search timeout in seconds _(on `GET /api/v1/files/glob/{path}`, `GET /api/v1/files/grep/{path}`)_
- `sort` — Sort results by: mtime (modification time), name, or size _(on `GET /api/v1/files/glob/{path}`)_
- `order` — Sort order. Default: desc for mtime, asc for name/size _(on `GET /api/v1/files/glob/{path}`)_
- `path` — File or directory path to search _(on `GET /api/v1/files/grep/{path}`)_
- `pattern` — Search pattern (regex by default, literal if fixed_string=true) _(on `GET /api/v1/files/grep/{path}`)_
- `ignore_case` — Case-insensitive matching _(on `GET /api/v1/files/grep/{path}`)_
- `fixed_string` — Treat pattern as literal string, not regex _(on `GET /api/v1/files/grep/{path}`)_
- `glob` — Only search files matching this glob (ripgrep -g syntax, one pattern per request, at most 1024 bytes). A pattern without '/' matches file names at any depth ('*.rs', '*.{ts,tsx}'). A pattern with a '/' other than a trailing one matches the path relative to the searched folder, and a leading '/' anchors it there ('src/**/*.go'). '*' stays within one folder and '**' crosses folders; '?' and '[...]' stand for one character. A leading '!' excludes instead ('!*_test.go'; '!vendor/' skips every folder named vendor); write '\!' for a literal '!' and '\#' for a leading '#'. Matching is case-sensitive whatever ignore_case says. A positive pattern ending in '/' names folders only and so selects no files; use 'src/**' for everything under a folder. A pattern that is only whitespace or a comment (an unescaped leading '#') is refused. The filter only narrows the search: it never brings back a file that ignore files or the default exclusion of names starting with '.' leave out; no_ignore and hidden do that. Not applied when the path is a single file. Repeating glob in a content search is refused. _(on `GET /api/v1/files/grep/{path}`)_
- `context` — Number of context lines before and after each match _(on `GET /api/v1/files/grep/{path}`)_
- `max_count` — Maximum matches per file _(on `GET /api/v1/files/grep/{path}`)_
- `max_matches` — Total maximum matches across all files _(on `GET /api/v1/files/grep/{path}`)_
- `max_filesize` — Skip files larger than this (bytes) _(on `GET /api/v1/files/grep/{path}`)_
- `backend` — Backend ID, for mkdir only: create the directory on that remote backend. Any other operation with backend is refused with 400 INVALID_PARAMETER. _(on `POST /api/v1/files/{path}`)_
- `mkdir` — Create directory
- `extract` — Extract archive. Empty value extracts all; non-empty value is a selective path to extract (e.g. "src/" or "lib/")
- `dest` — Destination directory name for extraction (default: archive name without extension)
- `download_from` — Download the file at this URL into the directory named by the path. Without id, the request answers when the download has finished; with id, it answers 202 as soon as the download is accepted, and GET /api/v1/downloads/{id} gives its progress and outcome. Either way it appears in GET /api/v1/downloads while it runs, and can be cancelled with DELETE /api/v1/downloads/{id}. A client that stops waiting does not stop the download: it runs to its end and its outcome is recorded in the download history. The file appears under its name only once it is complete; until then the bytes go to a hidden `.hoody-download-<id>.part` file in the same directory, which is removed if the download fails or is cancelled.
- `id` — With download_from: the download's id, chosen by the client, so that a request sent again after a lost answer never starts it twice. A random (version 4) UUID, hyphenated; anything else is refused with 400 INVALID_PARAMETER. The request answers 202 once the download is accepted. An id a download already had, running or ended within the last 7 days, is refused with 409 DOWNLOAD_ID_EXISTS and nothing changes; GET /api/v1/downloads/{id} finds that download. When a record of the id exists but cannot be read, the request is refused with 500 and nothing starts: an id is free only when no record of it is certain. The 202 is sent once the download's record is on stable storage, so a download accepted keeps its id across a crash. The id is checked after the limit of running jobs (a 429 records nothing) and before the path is reserved (a busy path records nothing). Servers that take id list `download_client_id` in the `features` of GET /api/v1/version.
- `filename` — With download_from: the name to save the download as (default: from the response or the URL)
- `timeout` — With download_from: the most seconds the download may take, capped by the server's own limit _(on `POST /api/v1/files/{path}`)_
- `move_to` — Move file/directory to destination path. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. _(on `POST /api/v1/files/{path}`)_
- `copy_to` — Copy file/directory to destination path. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. A directory copy keeps symbolic links as links (see POST /api/v1/files/copy/{path}). _(on `POST /api/v1/files/{path}`)_
- `overwrite` — Allow overwriting existing destination (for copy) _(on `POST /api/v1/files/{path}`)_
- `owner` — Create-time owner for newly-created inodes as user[:group] or uid[:gid]. Requires the deployment to have enabled chown, and must resolve to one of the owners it permits; refuses root (uid/gid 0). A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → the server default create owner. Applies to mkdir/extract/download_from/copy_to. _(on `POST /api/v1/files/{path}`)_
- `move_to` — Destination path to move the file/directory to. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. _(on `POST /api/v1/files/move/{path}`)_
- `owner` — Create-time owner (user[:group]/uid[:gid]) for newly-created destination PARENT directories. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. The moved inode itself preserves its existing owner. A filesystem that gives every new folder an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. _(on `POST /api/v1/files/move/{path}`)_
- `path` — File or directory path to resolve _(on `GET /api/v1/files/realpath/{path}`)_
- `q` — Search query, case-insensitive: finds an entry whose name, or whose path below the searched folder, contains it. A full path from the served root works too. The searched folder's own path does not count as a match. Maximum 512 BYTES of UTF-8 after form/percent decoding, measured both before and after Unicode lowercasing, because lowercasing can change a string's byte length in either direction. Longer queries are rejected with 400; they are not truncated. Note this is a byte limit, not a character limit, so it is deliberately not expressed as `maxLength`. _(on `GET /{directory}?q`)_
- `json` — Return JSON format instead of HTML
- `colorScheme` — Controls the colour scheme and favicon of the HTML page. The system value follows the device setting. The page defaults to a saved standalone choice, then the device setting. One of: `light`, `dark`, `system`.
- `font` — HTML page only: monospace font of the editor and listing.
- `fontSize` — HTML page only: editor font size in pixels. Default 14.
- `embedderOrigin` — HTML page only: origin of the page that embeds this one, such as https://app.example.com. The page then accepts theme and layout messages from that origin and tells it when it is ready. Only https origins are accepted.
- `chromeless` — HTML page only: hide the header, sidebar, preview, footer and borders at once. Each can be turned back on with its own parameter set to false.
- `borderless` — HTML page only: hide the page borders.
- `hideHeader` — HTML page only: hide the header bar.
- `hideSidebar` — HTML page only: hide the sidebar.
- `hidePreview` — HTML page only: hide the preview pane.
- `hideFooter` — HTML page only: hide the footer.
- `embedBg` — HTML page only: transparent lets the background of the embedding page show through.
- `backend` — Backend ID: the metadata of the path on that remote backend instead of a local path _(on `GET /api/v1/files/stat/{path}`)_
- `path` — File path to touch _(on `PUT /{path}?touch`)_
- `touch` — Flag to indicate touch operation. `true` and `1` mean the same as no value, `false` and `0` a plain upload; any other value is refused with 400 and nothing is written
- `type` — Names a remote backend type (an Hoody backend name such as sftp, webdav, ftp or s3). The request is then not a local touch: it is a remote request, which takes the connection parameters of an SSH upload, PUT /{path}?type=ssh (server, user, pass and the others) and needs remote access and uploads enabled. A remote connection has no touch: the request is refused with 400 and changes nothing, except with `touch=false` or `touch=0`, which is an upload of the request body.
- `owner` — Create-time owner (user[:group]/uid[:gid]) for newly-created destination parent directories on a JSON-body move_to. Requires the deployment to have enabled chown and to permit the owner you name; cannot be root. The moved item keeps its own owner. A filesystem that gives every new folder an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. _(on `PATCH /api/v1/files/{path}`)_
- `chmod` — Set file permissions using octal mode value (e.g., ?chmod=755) _(on `PATCH /api/v1/files/{path}`)_
- `chown` — Set file ownership (e.g., ?chown=user:group or ?chown=user) _(on `PATCH /api/v1/files/{path}`)_
- `backend` — Backend ID for remote upload _(on `PUT /api/v1/files/{path}`)_
- `append` — Append body to end of existing file (create if missing) instead of overwriting. `true` and `1` mean the same as no value, `false` and `0` an upload that does not append; any other value is refused with 400 and nothing is written
- `chmod` — Permission bits the local file ends with, in octal (`644`, `0600`, `0o755`, `000`), whatever the server's umask; the response gives them in `mode`, read back from the file. Where the filesystem keeps no permission bits of its own (a mount of a remote storage without them), the upload is answered 409 PERMISSIONS_NOT_APPLIED instead: nothing is changed when the bits asked for are narrower than the file's, and otherwise the body is written whole under the file's bits. Requires both upload and chmod to be enabled (403 otherwise). setuid, setgid and sticky bits are refused, as are values above 777. Refused with 400 together with `backend` or `append`, and when the path names something other than a regular file (a directory, a pipe, a device, a socket). Each of these refusals comes before the body is read: nothing is created or changed. _(on `PUT /api/v1/files/{path}`)_
- `owner` — Create-time owner (user[:group]/uid[:gid]) for a newly-created file. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. Overwrites/appends to an existing file preserve its owner. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. _(on `PUT /api/v1/files/{path}`)_
- `If-Match` — Local files only; with backend it is refused with 400. Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. _(on `PUT /api/v1/files/{path}`)_
- `If-None-Match` — Local files only; with backend it is refused with 400. '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. _(on `PUT /api/v1/files/{path}`)_
- `If-Unmodified-Since` — Local files only; with backend it is refused with 400. Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. _(on `PUT /api/v1/files/{path}`)_
- `X-Update-Range` — Set to 'append' to append data to the end of the file. Perfect for logs and incremental writes. Example: curl -X PATCH -H 'X-Update-Range: append' --data-binary @data.txt http://server/file.log
- `If-Match` — Writes of content (X-Update-Range) only. Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. _(on `PATCH /{path}`)_
- `If-None-Match` — Writes of content (X-Update-Range) only. '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. _(on `PATCH /{path}`)_
- `If-Unmodified-Since` — Writes of content (X-Update-Range) only. Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. _(on `PATCH /{path}`)_
- `path` — Destination file path _(on `PUT /{path}`)_
- `path` — Path to file or directory to delete _(on `DELETE /{path}`)_
- `expect_type` — The type of entry you expect at the path, as `type` in a folder listing (GET /api/v1/files/{path}) gives it. When another type is there, the answer is 409 ENTRY_TYPE_MISMATCH and nothing is deleted. A symlink counts as `symlink`, whatever it points to, and only the link is deleted. The type is checked at the moment of the delete; it says nothing about the content, so another file under the same name is still a `file`. In a request that names a remote with `type` only `file` and `dir` are accepted, because a storage shows nothing else, and a change made directly on the storage may be seen only some minutes later. Without this parameter, whatever is at the path is deleted. GET /api/v1/version lists `delete_expect_type` in `features` when the server accepts it. One of: `file`, `dir`, `symlink`, `fifo`, `socket`, `device`. _(on `DELETE /{path}`)_
- `zip` — Selects this operation: send zip with no value. It is part of the route, not an option. _(on `GET /{directory}?zip`)_
- `simple` — Directory only: return the entry names one per line (directories end in /) as text/plain
- `sort` — Sort by field. One of: `name`, `mtime`, `size`. _(on `GET /`)_
- `order` — Sort order. One of: `asc`, `desc`. _(on `GET /`)_
- `hash` — Get SHA256 hash of file (returns plain text hash) _(on `GET /`)_
- `base64` — Get file content as base64 encoded string _(on `GET /`)_
- `edit` — Open file in Web UI editor (requires allow-upload permission)
- `view` — Open file in a read-only Web UI page: the text is shown with no Save, rename, move or delete.
- `download` — For file paths only: force browser download (Content-Disposition: attachment). Accepted values: empty (?download), 1, or true. For directory paths, ?download is the URL download-manager operation.
- `content-type` — Override Content-Type header for file downloads
- `file` — The full path of the file, plain: it begins with `/` and holds no `.`, `..` or empty part. Given once.
- `file_id` — The id GET /api/v1/file-link/id gave for this path. Given once.

**Body shapes:**

- `PATCH /api/v1/files/{path}` body — `files_MoveRequest | files_RenameRequest`
- `PATCH /{path}` body — `files_ChmodRequest | files_ChownRequest | files_RenameRequest` — application/octet-stream: for resumable uploads or appending to files; use the X-Update-Range: append header to append data to the end of the file. application/json: a chmod, chown or rename.

### `ftp` (1) — Access a file over FTP

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{path}?type=ftp` | Access file via FTP | `?type*` `?server*` `?user` `?pass` `?ftp_secure` `?ftp_passive` |

**Param notes:**

- `pass` — FTP password, base64 encoded.
- `ftp_secure` — Use explicit FTPS (AUTH TLS on the control connection). Accepts true, false, 1 or 0.
- `ftp_passive` — Passive mode, the only mode supported: `false` is refused with 400. Accepts true, false, 1 or 0.

### `images` (1) — Image processing and conversion

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{image}?thumbnail` | Process and convert images | `?thumbnail*` `?format` `?size` `?width` `?height` `?resize` `?quality` `?q` `?blur` `?grayscale` `?bg` |

**Param notes:**

- `image` — Path to image file
- `thumbnail` — Enable image processing
- `format` — Output format (default: jpeg). One of: `jpeg`, `png`, `webp`, `gif`, `bmp`.
- `size` — Target box in pixels: WIDTHxHEIGHT, or a single N for an N×N box (max: 2000×2000)
- `width` — Width in pixels (height auto-calculated)
- `height` — Height in pixels (width auto-calculated)
- `resize` — How the image meets a target box given by size, or by width and height together: fit (default) keeps the aspect ratio and fits inside the box; fill keeps the aspect ratio, covers the box and centre-crops to exactly WIDTH×HEIGHT; cover keeps the aspect ratio and covers the box, so one side may be larger than the box; exact forces WIDTH×HEIGHT and may distort. With only width or only height, the other side follows the aspect ratio.
- `quality` — Resampling filter for resizing: low (box), medium (bilinear, the default) or high (Lanczos3). It does not set compression; q sets JPEG quality.
- `q` — JPEG quality, 1-100 (higher is better). Only JPEG output uses it: PNG, WebP (lossless), GIF and BMP ignore it.
- `blur` — Gaussian blur radius (0-50)
- `grayscale` — Convert to grayscale/black-and-white
- `bg` — Background color for transparency (hex RGB, e.g., 'ffffff' for white)

### `journal` (3) — Change journal - which files were changed through Hoody Files and when, its statistics, and flushing it to disk

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/journal/flush` | Flush journal to disk |  |
| `GET /api/v1/journal/stats` | Get journal statistics |  |
| `GET /api/v1/journal` | Query journal entries | `?path` `?op` `?since` `?limit` `?after_id` |

**Param notes:**

- `path` — Filter entries by path prefix
- `op` — Filter by operation type(s), comma-separated (e.g. 'write,delete')
- `since` — Return entries at or after this time: an RFC3339 timestamp (Z or an offset, any fractional precision), or a Unix timestamp in seconds or milliseconds. A number below 100000000000 is read as seconds. Omitted or empty, no time filter applies; any other value is refused with 400.
- `limit` — Maximum entries to return, from `1` to `1000`. Default `100`. A whole number from `1001` up to `18446744073709551615` is lowered to `1000` and `0` is raised to `1`; any other value (a negative number, a fraction, a larger number, or not a number) uses the default.
- `after_id` — Cursor: return entries with id > after_id

### `kit` (2) — System endpoints - health checks, version info, and status monitoring

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/files/health` | Service health check |  |
| `GET /api/v1/version` | Get API version |  |

### `mounts` (5) — Mount management - create, list, and remove FUSE filesystem mounts for remote backends

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/mounts` | Create persistent FUSE mount | `body*` |
| `DELETE /api/v1/mounts/{id}` | Unmount filesystem | `?uploads` `?wait_seconds` |
| `GET /api/v1/mounts/{id}` | Get mount details |  |
| `GET /api/v1/mounts` | List all mounts | `?label` |
| `PATCH /api/v1/mounts/{id}` | Update mount VFS configuration | `?switch` `body*` |

**Param notes:**

- `uploads` — What becomes of what was written on the mount and is not uploaded yet: keep uploading it (`keep`), the same and wait for it (`wait`), or delete it (`discard`; refused with 409 `UPLOADS_DISCARD_SHARED` for a mount served by its backend's shared connection)
- `wait_seconds` — With `uploads=wait` only: the longest the answer waits, in seconds
- `label` — Filter mounts by label. Only mounts with this exact label will be returned.
- `switch` — wait (the default): files closed before the update finish uploading before the switch. immediate: switch at once; those files upload later with the previous settings, and such an upload can replace a newer write made through the new settings. If those files cannot all be checked within 10 seconds, the update answers 409 MOUNT_BUSY and changes nothing.

**Body shapes:**

- `POST /api/v1/mounts` body — `{ auto_deliver: bool=true, backend_id*: string, label: string, mount_path: string, vfs_config: files_VfsConfigPatch }`
  - `auto_deliver` — Saved with the mount. It currently has no effect: files kept on the server are not uploaded, whatever its value. Changing it does not restart the mount. Default for new mounts: true.
  - `backend_id` — Backend ID: 16 lowercase hex characters, the data.id of the connect answer
  - `label` — Optional human-readable label for this mount (e.g., "My NAS", "Work S3", "Photos Backup"). Used by the UI to identify mounts. Can be used to filter mounts via GET /api/v1/mounts?label=...
  - `mount_path` — Path for the mount. If omitted, the mount gets a new directory of its own in the configured mount directory. Relative paths are resolved under the configured mount directory.
- `PATCH /api/v1/mounts/{id}` body — `{ auto_deliver: bool, vfs_config: files_VfsConfigPatch }`

### `s3` (1) — Access a file over S3

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{path}?type=s3` | Access file from S3 | `?type*` `?server*` `?s3_bucket*` `?s3_region*` `?user` `?pass` `?s3_endpoint` |

**Param notes:**

- `server` — S3 service host. An AWS host (`*.amazonaws.com`) is reached by `s3_region`; any other host is the endpoint of an S3-compatible service (MinIO, DigitalOcean Spaces, ...), unless `s3_endpoint` names one.
- `s3_bucket` — S3 bucket name. The connection is rooted at this bucket, and the path is the object key (or key prefix) within it. Reading an object also lists its folder, so the credentials (or anonymous access) need permission to list the bucket.
- `user` — Access key ID. Give both `user` and `pass`, or neither for anonymous access to a public bucket.
- `pass` — Secret access key (base64 encoded). Give both `user` and `pass`, or neither.
- `s3_endpoint` — Endpoint of an S3-compatible service (MinIO, etc.), as a host or URL. Takes precedence over `server`.

### `ssh` (2) — Access files over SSH/SFTP

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{path}?type=ssh` | Access file via SSH/SFTP | `?type*` `?server*` `?user*` `?pass` `?key` `?passphrase` |
| `PUT /{path}?type=ssh` | Upload file via SSH/SFTP | `?server*` `?user*` `?pass` `?key` `?passphrase` `body*:application/octet-stream` |

**Param notes:**

- `server` — Server hostname:port
- `user` — SSH username
- `pass` — Password (base64 encoded). Give `pass` or `key`; a request with neither is refused with 400.
- `key` — Private key in PEM form (base64 encoded). Give `pass` or `key`; a request with neither is refused with 400.
- `passphrase` — Key passphrase (base64 encoded)

### `ui` (1) — File operations - upload, download, delete, list files

| Method | Summary | Params |
|--------|---------|--------|
| `GET /{path}` | List directory contents or download file | `?json` `?simple` `?sort` `?order` `?hash` `?sha256` `?base64` `?edit` `?view` `?download` `?content-type` `?history` `?at` `?revision` `?diff` `?from_seq` `?from_ts` `?to_seq` `?to_ts` `?after_id` `?limit` `?colorScheme` `?font` `?fontSize` `?embedderOrigin` `?chromeless` `?borderless` `?hideHeader` `?hideSidebar` `?hidePreview` `?hideFooter` `?embedBg` |

**Param notes:**

- `path` — File or directory path
- `json` — Return JSON format instead of HTML
- `simple` — Directory only: return the entry names one per line (directories end in /) as text/plain
- `sort` — Sort by field. One of: `name`, `mtime`, `size`.
- `order` — Sort order. One of: `asc`, `desc`.
- `hash` — Get SHA256 hash of file (returns plain text hash)
- `sha256` — Get SHA256 hash of file (alias for hash)
- `base64` — Get file content as base64 encoded string
- `edit` — Open file in Web UI editor (requires allow-upload permission)
- `view` — Open file in a read-only Web UI page: the text is shown with no Save, rename, move or delete.
- `download` — For file paths only: force browser download (Content-Disposition: attachment). Accepted values: empty (?download), 1, or true. For directory paths, ?download is the URL download-manager operation.
- `content-type` — Override Content-Type header for file downloads
- `history` — List all revisions of a file recorded in the journal. Returns JSON with revisions array, pagination via after_id, and head_matches_disk: true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. Mutually exclusive with at/revision/diff. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `at` — Read file content at a point in time, as the journal recorded it. Accepts RFC3339 timestamp or Unix milliseconds. Mutually exclusive with history/revision/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `revision` — Read file content by its number in ?history (`seq`). A renamed or copied file goes on counting, so each number stands for one version, also under the file's earlier names. Where a number stands for several versions (a file moved over another one brings its own numbers; a journal written by an earlier version of this program), the answer is 409 and names the time of each: read the one you mean with ?at. Mutually exclusive with history/at/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `diff` — Compute unified diff between two versions. Requires from_seq or from_ts. With to_seq or to_ts it compares two recorded versions; with neither it compares with the file as it is on disk now (410 when the file no longer exists, 422 when it is over the journal's size limit). Mutually exclusive with history/at/revision. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded.
- `from_seq` — Source revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with from_ts.
- `from_ts` — Source timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with from_seq.
- `to_seq` — Target revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with to_ts. Default: current file on disk.
- `to_ts` — Target timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with to_seq.
- `after_id` — Cursor for ?history pagination. Returns entries with id > after_id.
- `limit` — Max entries to return for ?history.
- `colorScheme` — Controls the colour scheme and favicon of the HTML page. The system value follows the device setting. The page defaults to a saved standalone choice, then the device setting. One of: `light`, `dark`, `system`.
- `font` — HTML page only: monospace font of the editor and listing.
- `fontSize` — HTML page only: editor font size in pixels. Default 14.
- `embedderOrigin` — HTML page only: origin of the page that embeds this one, such as https://app.example.com. The page then accepts theme and layout messages from that origin and tells it when it is ready. Only https origins are accepted.
- `chromeless` — HTML page only: hide the header, sidebar, preview, footer and borders at once. Each can be turned back on with its own parameter set to false.
- `borderless` — HTML page only: hide the page borders.
- `hideHeader` — HTML page only: hide the header bar.
- `hideSidebar` — HTML page only: hide the sidebar.
- `hidePreview` — HTML page only: hide the preview pane.
- `hideFooter` — HTML page only: hide the footer.
- `embedBg` — HTML page only: transparent lets the background of the embedding page show through.

### `uploads` (8) — Held upload data

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/pending-uploads/{id}` | Discard a pending upload |  |
| `DELETE /api/v1/pending-uploads/unreadable/{id}` | Delete an unreadable pending upload |  |
| `POST /api/v1/pending-uploads/{id}/deliver` | Deliver a pending upload | `body` |
| `GET /api/v1/pending-uploads/{id}/file` | Download a held file | `?path` `?path_b64` `H:Range` `H:If-Range` |
| `GET /api/v1/pending-uploads` | List pending uploads | `?backend_id` |
| `GET /api/v1/pending-uploads/{id}/files` | List a pending upload's files | `?cursor` `?limit` |
| `GET /api/v1/pending-uploads/unreadable` | List unreadable pending uploads |  |
| `POST /api/v1/pending-uploads/{id}/stop` | Stop a running upload |  |

**Param notes:**

- `path` — A path from the item's files, exactly as listed. Give this or path_b64, not both.
- `path_b64` — A path_b64 from the item's files, exactly as listed. Give this or path, not both.
- `Range` — Ask for part of the held file, as 'bytes=first-last', 'bytes=first-' or 'bytes=-suffix_length', as for a file download. One satisfiable range answers 206 with Content-Range; several answer 206 as multipart/byteranges. Ranges that cannot be satisfied are dropped from a list, and 416 comes only when none is left. A malformed header is ignored (200, whole file).
- `If-Range` — Honour Range only if the held file still has this ETag, exactly; otherwise answer 200 with the whole file.
- `backend_id` — Only items of this backend
- `cursor` — next_cursor from the previous page. Omit it for the first page.
- `limit` — Largest number of files on the page

**Body shapes:**

- `POST /api/v1/pending-uploads/{id}/deliver` body — `{ backend_id: string, paths: string[], paths_b64: string[] }`
  - `backend_id` — Deliver with this backend's current connection settings instead of the item's saved ones. Use it when deliverable is false because the saved settings are no longer accepted, or to deliver to another backend.
  - `paths` — Paths from the item's files, exactly as listed. Omit this and paths_b64 to deliver every complete file.
  - `paths_b64` — path_b64 values from the item's files, exactly as listed. Combined with paths.

### `webdav` (8) — WebDAV protocol operations - PROPFIND, PROPPATCH, COPY, MOVE, LOCK, UNLOCK, OPTIONS

| Method | Summary | Params |
|--------|---------|--------|
| `COPY /{path}` | Copy a file | `H:Destination*` `H:Overwrite` |
| `GET /{path}?type=webdav` | Access file via WebDAV | `?type*` `?server*` `?user` `?pass` `?webdav_path` |
| `OPTIONS /{path}` | Get allowed methods |  |
| `PROPFIND /{path}` | Get WebDAV properties | `H:Depth` `body:application/xml` |
| `LOCK /{path}` | Lock file (WebDAV compatibility) | `H:Depth` `body:application/xml` |
| `MOVE /{path}` | Move or rename file/directory | `H:Destination*` `H:Overwrite` |
| `UNLOCK /{path}` | Unlock file (WebDAV compatibility) |  |
| `PROPPATCH /{path}` | Update WebDAV properties | `body:application/xml` |

**Param notes:**

- `path` — Source file path _(on `COPY /{path}`)_
- `Destination` — Destination URL for the copy _(on `COPY /{path}`)_
- `Overwrite` — T (default) replaces an existing destination; F refuses one, answering 412 and leaving it untouched. A request refused for another reason is answered for that reason instead, whatever this header says: copying or moving a resource onto itself is 403, and so is a source that is not a regular file. _(on `COPY /{path}`)_
- `webdav_path` — WebDAV endpoint path
- `Depth` — For directories, Depth 0 or 1 is accepted, defaulting to 1; other values receive 400. For files, Depth is ignored. _(on `PROPFIND /{path}`)_
- `Depth` — One of: `0`, `infinity`. _(on `LOCK /{path}`)_
- `path` — Source file or directory path _(on `MOVE /{path}`)_
- `Destination` — Destination URL for the move _(on `MOVE /{path}`)_
- `Overwrite` — T (default) replaces an existing destination; F refuses one, answering 412 and leaving it untouched. A request refused for another reason is answered for that reason instead, whatever this header says: copying or moving a resource onto itself is 403. _(on `MOVE /{path}`)_
- `path` — Path of the file; a directory is answered 404 _(on `PROPPATCH /{path}`)_


### Body schemas

- `files_MoveRequest` — `{ move_to*: string }`
- `files_RenameRequest` — `{ name*: string }`
  - `name` — New filename (cannot contain `/`)
- `files_ChmodRequest` — `{ mode*: string }`
- `files_ChownRequest` — `{ group: string, owner: string }`
- `files_VfsConfigPatch` — `{ allow_non_empty: false, allow_other: false, cache_max_age: string | int, cache_max_size: string | 0 | int, cache_mode: "off" | "minimal" | "writes" | "full", contimeout: string | int, dir_cache_time: string | int, low_level_retries: int, poll_interval: string | int, read_chunk_size: string | int, read_only: bool, timeout: string | int, write_back: string | int }`
  - `allow_non_empty` — Accepted only as false, so a GET response can be sent back unchanged. It cannot be set.
  - `allow_other` — Accepted only as false, so a GET response can be sent back unchanged. It cannot be set.
  - `cache_max_age` — How long an unused file stays in the local cache. Seconds as a whole number, or a string such as "30s", "5m" or "1h30m" (units h, m and s; a number without a unit is seconds). Between 0 and 2592000 seconds (30 days). Default for new mounts: 1h.
  - `cache_mode` — How file contents are cached locally: off (no cache; a file cannot be opened for reading and writing at once), minimal, writes (files opened for writing), or full. Default for new mounts: writes.
  - `contimeout` — How long connecting to the backend may take before the attempt fails (1 minute when not set). Seconds as a whole number, or a string such as "30s", "5m" or "1h30m" (units h, m and s; a number without a unit is seconds). Between 1 and 120 seconds (2m).
  - `dir_cache_time` — How long directory listings are cached. Seconds as a whole number, or a string such as "30s", "5m" or "1h30m" (units h, m and s; a number without a unit is seconds). Between 0 and 2592000 seconds (30 days). Default for new mounts: 5m.
  - `low_level_retries` — How many times one failed request to the backend is retried before the operation fails: a whole number between 0 and 10. Not set for new mounts: 10 retries.
  - `poll_interval` — How often the backend is checked for changes, on backends that support it; 0 turns checking off. Seconds as a whole number, or a string such as "30s", "5m" or "1h30m" (units h, m and s; a number without a unit is seconds). Between 0 and 2592000 seconds (30 days). Default for new mounts: 1m.
  - `read_only` — Refuse writes through the mount path. The backend file API can still write. Default for new mounts: false.
  - `timeout` — How long a transfer with the backend may stay idle before it fails. … Between 1 and 600 seconds (10m).
  - `write_back` — Upload delay: how long a file written and closed waits before it is uploaded. Seconds as a whole number, or a string such as "30s", "5m" or "1h30m" (units h, m and s; a number without a unit is seconds). Between 0 and 3600 seconds (1h). Default for new mounts: 1s.
