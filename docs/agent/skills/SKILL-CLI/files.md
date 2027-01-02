> _**CLI skill · `files` namespace** · ~13,695 tokens · hoody-sdk v1.0.13_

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
- **Which computer.** Every `hoody files` command acts on the computer named by the global `-c <computerId>` (id or name), else `HOODY_COMPUTER`, then `HOODY_COMPUTER_ID`, then the older `HOODY_CONTAINER` and `HOODY_CONTAINER_ID`, else the `computer` saved in `~/.hoody/config.json`. With none of them the CLI refuses before sending anything, with one exception: not signed in, on a Hoody computer, the command acts on that computer. Before you delete or replace, give `-c <computerId>`.
- A kit that was idle may be asleep: the first request can answer `502` with an HTML body. Try again 2-3 times, a few seconds apart.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

Paths are absolute paths inside the computer. `hoody -c <computerId> files …` acts on another computer than the session's own. `hoody files <command> --help` lists all flags; the Reference table does not.

### 1. Read, write, list

An upload **replaces** a file that is there, and creates missing parent folders. **Is one of that name there already, and not from you?** Compare: the same content, go on; another one, take a new name with the date, and say it. The same on the person's own machine, for settings files and downloads too.

```bash
hoody files get /home/user/docs                                       # a folder: its entries
hoody files stat /home/user/docs/a.txt                                # size, owner, permissions, time
hoody files get /home/user/docs/a.txt --lines 10-50                   # text; -20 = the last 20 lines, 50- = from line 50
hoody files get /home/user/docs/a.txt --out-file ./a.txt              # any file, byte for byte
hoody files upload /home/user/docs/new.txt --input ./new.txt --if-none-match '*'   # only creates: 412 if the file exists
hoody files upload /home/user/docs/a.txt --input ./a.txt              # replaces; a pipe works too: echo hi | hoody files upload <path>
echo 'one more line' | hoody files upload /home/user/docs/a.txt --append            # adds to the end, creates a missing file
```
`hoody files exists <path>` exits 1 when the path is missing. A plain upload wins over whatever somebody else saved since you read the file. To replace only the version you read: `E=$(hoody files exists <path> -o json | jq -er .etag)` before you read it, then upload with `--if-match "$E"`; `412` means it changed meanwhile and nothing was written.

### 2. Find files, search in files

```bash
hoody files glob /home/user --pattern '**/*.md' -o json | jq '{truncated, names: [.entries[].name]}'
hoody files grep /home/user --pattern 'TODO' --ignore-case --glob '*.md' --context 2 -o json | jq '.matches[] | {path, line_number, line}'
```

`*.md` in glob finds only the top folder's files, `**/*.md` those down to 50 levels (`--max-depth`, at most 100; deeper files are missing without `truncated`). The grep pattern is a regular expression unless `--fixed-string` is set. Both skip hidden names and what `.gitignore` excludes: add `--hidden` and `--no-ignore` to look there too. A `.git` folder below the searched one is always skipped, without a word: to search it, start in it. Glob gives the newest change first; the time is in `modified` (Unix seconds, may be null). Glob returns 1000 entries unless you raise `--max-results` (at most 10000); `truncated: true` means files can be missing: this limit, the one of 100000 files looked at, or the time of 30 s was reached; then search a smaller folder. Grep gives at most 50 matches per file and 500 in all; `--max-count` and `--max-matches` raise that to 1000 and 10000. It skips files over 10 MiB.

### 3. Copy, move, make a folder, delete

**There is no trash, and deleting a folder deletes everything under it: always show a list with size and age first and wait for the yes, also for what you built. Only your own test entries, temporary files and new files you made in this job that nobody uses yet go without asking, never a page that was there before.** (Deleted by mistake? Workflow 4 can bring back a text file if history kept its content.) Copy refuses an existing destination (409 `DESTINATION_EXISTS`) unless overwrite is on; move always refuses it and has no overwrite. A failed step stops the rest.

```bash
hoody files mkdir /home/user/archive &&      # fine when it is there already
hoody files copy /home/user/app.toml --copy-to /etc/myapp/app.toml &&
hoody files chmod /etc/myapp/app.toml --chmod 600 &&
hoody files move /home/user/app.toml --move-to /home/user/archive/app.toml
# Only after the yes, because the old destination is gone then: add --overwrite to copy (a switch, it takes no value),
# or, before a move:
# hoody files delete /home/user/archive/app.toml --expect-type file -y      # refused when a folder is there by now
```
`-y` answers the question `delete` asks; without it and with no one at the terminal it exits 1 and deletes nothing.

If the destination of a move is the source itself, a folder holding it or a path inside it, stop and ask. To delete a folder, expect the type `dir` instead of `file`. A folder delete that fails partway leaves the rest in place: check with `hoody files stat` afterwards (404: not found through this API; any other error is a failed check).

### 4. Bring an old version of a file back

```bash
F=/home/user/notes/plan.txt
hoody files journal flush      # writes the newest entries to disk first
hoody files get "$F" --history -o json | jq '{has_more, next_after_id, revisions: [.revisions[] | {seq, op, ts, size_after}]}'
SEQ=3                          # the last good one from that list
hoody files get "$F" --revision "$SEQ" --out-file ./old && cat ./old      # or, for a moment: --at 2026-12-24T20:00:00Z
hoody -o raw files get "$F" --diff --from-seq "$SEQ"                      # what changed from there to now
# Restoring replaces the current file: show what that loses (the comparison above) and wait for the yes
# hoody files copy "$F" --copy-to "$F.before-restore" && hoody files upload "$F" --input ./old
```

The list is oldest first, 100 revisions a page (`--limit` up to 1000): while `has_more` is true, ask again with `--after-id` set to `next_after_id`. **A text file that was deleted** comes back the same way: its history stays readable under its old path. Take the last good revision and only upload it; leave out the copy before that, because there is no file to copy. No history means the file was not written through `files`, lies in an excluded folder (`.git`, `build`, `dist`, `node_modules`, `/ramdisk`, …) or is too old. Of a binary version, or one over 2 MiB, the list has the entry but not the content (`422`). In both cases a snapshot of the computer is the other way back.

### 5. Download a URL, unpack, zip

A zip made here holds what is in the folder, without the folder itself: unpack it into a new folder.

**Send a folder from the person's machine:** zip it there into a new file, `Z=$(mktemp -d)/site.zip && (cd site && zip -qry "$Z" . -x '.git/*' '*/.git/*' 'node_modules/*' '*/node_modules/*' '.env*' '*/.env*') && unzip -l "$Z"`. `.` takes hidden files too, `-x` leaves out (`*/`: in subfolders), and with `-y` what a symbolic link points to does not come along: say so if the folder has links. Look through the list for other files with keys before you upload the zip (workflow 1, `--input`), then preview and extract it as below, into a new folder.

```bash
hoody files mkdir /home/user/inbox &&      # the folder must exist
Z=$(hoody files downloads create /home/user/inbox --download 'https://example.com/pack.zip' --filename pack.zip -o json | jq -er .filename) &&      # answers when done, with the name it saved
hoody files archives preview "/home/user/inbox/$Z" &&
hoody files archives extract "/home/user/inbox/$Z" --dest pack-new      # all; one file or folder: --member 'src/'
hoody files zip /home/user/project --out-file ./project.zip      # a folder as one zip
```

- A download never replaces a file: a taken name is saved as `pack-1.zip`, so use the name in the answer. It runs on when you stop waiting (up to 12 hours): do not start it again, look at `hoody files downloads list <dir>` and `hoody files downloads history list`.
- **Unpacking into a folder that exists replaces files of the same name, and history does not record it:** use a new folder. The destination is relative to the archive's folder; an absolute one is a 400. A folder name in the archive ends in `/`; there are no wildcards. Links in the archive are never created, and a pipe, a device or a second entry with the same path is left out too, although the answer says `success: true`: look at `skipped_count` and `skipped` in it (`-o json`).

### 6. Give someone else a file or a folder

**Never send a link to the files kit** (`…-files-1.…`): whoever has it can read, change and delete every file of the computer, also with `?zip` or a short address on it. For the computer's owner such a link is fine. For anyone else: copy what they may have into a new folder that holds nothing else, set a password first, then serve only that folder on a port of its own (`daemon`), and give them only a proxy alias of that port. The port's own link holds the computer's ids: by default whoever has them can open its terminal and files too, and the password on the port does not change that. The password closes the computer's other `http` ports too, a public site as well: look what is served, tell the person and wait for their yes.

A folder as one zip, by a link for the computer's owner only (local folders; the owner needs no file on disk for it):

```bash
read -r P N < <(hoody computers get "$C" -o json | jq -r '"\(.project_id) \(.server_name)"')      # C: the computer's id
echo "https://${P}-${C}-files-1.${N}.computers.hoody.com/api/v1/files/home/user/project?zip"   # for the computer's owner only
```

For somebody else:

```bash
# On the computer that holds the folder. Look first, it changes nothing:
export HOODY_COMPUTER="${C:?set C to the id of this computer}"      # every line below acts on this computer
hoody daemon programs list --hoody-kit false --include-status true; ss -ltn      # what other web pages are served, which ports are taken
# After the person's yes:
(
set -euo pipefail
# KEEP=yes only after the person said that the groups the check names may keep access without the new password
KEEP=no; PORT=8437; NAME="share-$(openssl rand -hex 4)"; DIR="/home/user/$NAME"; PW=$(openssl rand -hex 16)
if ss -ltn | grep -q ":$PORT "; then echo "port $PORT is taken: choose another"; exit 1; fi
V=$(hoody computers proxy permissions effective get -o json | jq -er --argjson p "$PORT" --arg keep "$KEEP" 'def opens: if type=="array" then any(.[]; opens) elif type=="string" then .=="*" or (test("^[0-9]+-[0-9]+$") and (split("-")|map(tonumber)|.[0]<=$p and .[1]>=$p)) else .==true or .==$p end; [.groups[] | select(.permissions | (if .http==null then .["*"] else .http end) | opens) | .name // "a group of the project"] as $g | if ([.computer_rules, .project_rules] | all(.=="in_force" or .=="none") | not) then error("older access rules may still count: run this again in 2 minutes; if it stays, tell the person") elif ($g|length)>0 and $keep!="yes" then error("these groups open this port without the new password: \($g|join(", ")). Ask the person; KEEP=yes when they may keep access") else .file_version end')
mkdir "$DIR"; hoody files zip /home/user/photos --out-file "$DIR/photos.zip"      # one file: cp it into "$DIR" instead, and write its name for photos.zip in every line below
V=$(hoody computers proxy groups password set "$NAME" --auth-username guest --auth-password "$PW" --salt "$(openssl rand -hex 8)" --if-match "file:v$V" -o json | jq -er .file_version)
hoody computers proxy groups permissions set "$NAME" http --access "[$PORT]" --if-match "file:v$V" >/dev/null      # the answer holds stored credentials
# A short address: the port's own link holds the computer's ids, and with them anyone finds the terminal and the files
A=$(hoody proxy aliases create --computer-id "$HOODY_COMPUTER" --program http --port "$PORT" --target-path /photos.zip --no-allow-path-override -o json)
AID=$(jq -er .id <<<"$A"); URL=$(jq -er .url <<<"$A")
code() { curl -s -o /dev/null -w '%{http_code}' "$URL" || true; }
for _ in $(seq 45); do [ "$(code)" != 401 ] || break; sleep 2; done      # the rule can take up to 90 seconds
[ "$(code)" = 401 ] || { echo "the link is not ready or asks for no password: nothing is served. Alias id: $AID"; exit 1; }
ID=$(hoody daemon programs create --name "$NAME" --user user --boot --cwd "$DIR" --ready-port "$PORT" \
  --command "python3 -m http.server $PORT --bind 0.0.0.0 --directory $DIR" -o json | jq -er .program.id)
hoody daemon programs start "$ID" --if-not-running --wait --timeout 20
curl -fsS --retry 5 -u "guest:$PW" "$URL" | cmp - "$DIR/photos.zip"      # the exact link gives the exact file
(umask 077; echo "user guest, password $PW" > "$DIR-login.txt")
echo "Link: $URL   Login: $DIR-login.txt   To end it: program id $ID, alias id $AID"
)
# End it: hoody daemon programs delete <program id> -y; hoody proxy aliases delete <alias id> -y
```
The other person needs no Hoody account. Name the login file in the chat, not the login. The access rule stays after the end; `SKILL-CLI.md § Proxy URLs` ("How to gate") has the rules in full.

### 7. A big file in parts

`hoody files upload` and `hoody files append` take up to 10 GiB at once, from disk or from a pipe. For a bigger file take `rsync` or `hoody pipe` (`SKILL-CLI.md § Their own device`), or parts: the first part creates, the others append.

```bash
D=$(mktemp -d ./parts.XXXXXX) && split -b 8M -d -a 4 ./big.bin "$D/part." &&      # a new folder: only parts of this file are in it
hoody files upload /home/user/big.bin --if-none-match '*' --input "$D/part.0000" &&      # 412: the name is taken, nothing below runs, or it would append to somebody else's file
(for p in "$D"/part.*; do [ "$p" = "$D/part.0000" ] || hoody files append /home/user/big.bin --input "$p" || { echo "stopped at $p" >&2; exit 1; }; done) &&
hoody files stat /home/user/big.bin      # the size must be that of ./big.bin; if it is, remove the parts: rm -r "$D"
```

**After a broken append, do not send the part again:** read the size with `hoody files stat` and append only the bytes after it. The same size does not prove the same content: compare the SHA-256 of both files, here `hoody files get /home/user/big.bin --hash`.

### 8. Remote storage and folders of another machine

```bash
BID=$(hoody files backends sftp create --host sftp.example.com --user deploy --pass "$SFTP_PASS" --description my-sftp -o json | jq -er '.data.id') &&
hoody files backends test "$BID" &&
hoody files get /reports --backend-id "$BID" &&      # read it directly
MID=$(hoody files mounts create --backend-id "$BID" --label my-sftp --mount-path /hoody/mounts/permanent/my-sftp -o json | jq -er '.data.id')      # or as a folder
# To end it: hoody files mounts delete "$MID"; then hoody files backends delete "$BID", but only if hoody files mounts list -o json names no other mount with this backend_id: the same login always has the same id, and deleting it ends all its mounts
```
- **A folder of the person's own device inside the computer:** on their device `hoody -c <computerId> share ./photos --read-only`. It appears as `/hoody/mounts/permanent/photos` and works while that command runs and their device is online; `hoody share list` and `hoody share stop <name>` manage it. Everything in the folder can be read in the computer, `.env` and key files too. Without `--read-only` the computer can change the files on their device. It needs rclone there, and a Mac or Linux. For Windows and everything else between the two machines: section "Their own device" of `SKILL-CLI.md`.
- **The computer's files as a folder on their device:** `hoody mount <computerId> <localDir>` (Quirks).

Each of the 49 types has its own create call with its own settings (s3, drive, dropbox, …). **Google Drive, Dropbox, OneDrive and Box** need a token, and nothing here opens a sign-in page: the person runs `rclone authorize "drive"` (or `"dropbox"`, `"onedrive"`, `"box"`) on a machine with a browser, signs in there, and puts the JSON it prints into a private file that you name, never into the chat. Send all of it from that file, as one string, as `--backend-token`; it is a secret, so do not repeat it. OneDrive needs `drive_id` and `drive_type` too. Never ask for the password of such an account. **A mounted folder is open only to `files` and to root:** a program or terminal of `user` gets `Permission denied`, so copy what it needs to a normal folder with `files` first, or run it as root.

### Notes for the next session

"Write down where we are" means a file `NOTES.md` in the project's folder: the folder, what runs (programs, schedules, terminals), what was agreed and what comes next. If there is one already, read it and add to it; delete nothing in it. No passwords and no keys.

## Quirks & gotchas

- **What history leaves out.** Binary files and versions over 2 MiB keep only hash and size. URL downloads and archive extraction are not recorded; chmod, chown, touch, append, copy and move are. Never recorded: `.git`, everything under `/ramdisk` and `/dev/shm`, dev folders (`node_modules`, `target`, `build`, `dist`, `out`, `vendor`, `deps`, `obj`, `coverage`, `.cache`, `.next`, `.nuxt`, `.svelte-kit`, `.turbo`, `__pycache__`, `.venv`, `venv`, `env`, `__pypackages__`, `.tox`, `.nox`, `bower_components`, …) unless the deployment changed that, and what it excludes itself. Recording never blocks a write: when the journal is full or unhealthy the write succeeds and a `gap` entry can show up, so look at the file's history before you promise a restore.
- **Is history behind the disk?** `head_matches_disk` in the history answer (the header `X-Journal-Head-Matches-Disk` on reads of an old version and on diffs) is `false` when the file on disk is not the newest recorded version, for example after a program changed it. No flag means unknown. A diff compares with the file as it is on disk now; add `--to-seq` or `--to-ts` to compare two recorded versions.
- **Revision numbers (`seq`) count per path**, and history follows renames: after a rename, a copy or a move over another file, one number can stand for several versions in the list (a newer `files` then answers 409 and names their times, an older one opens one of them). If a number stands there twice, take the `ts` of the version you mean: `--at <ts>` instead of `--revision`, `--from-ts <ts>` instead of `--from-seq`. `revisions` in `hoody files stat` is the latest number, not how many are still kept.
- **grep finds nothing after a NUL byte:** it stops there and skips the whole read block (about 64 KiB) that holds it, so a small file with a NUL gives no match.
- **Which operations work on a remote backend.** Read, stat, upload (not append), delete and make a folder. Lines, glob, grep, realpath, history, append, copy, move, extract and URL download are for local files only (`400`). Only `get`, `stat`, `upload`, `delete` and `mkdir` have `--backend-id`; the others refuse it as an unknown option. History records local files only.
- **An append takes the whole body before it touches the file**, so a body that broke off changes nothing; a failure in the write after that can still leave part of it. An append over the WebDAV route (`files chunks write`) writes as the bytes come: part of a body that broke off stays in the file.
- **Extract writes to disk, it does not return the file.** Without a destination it makes a folder named after the archive beside it (`hello.zip` → `hello/`, `x.tar.gz` → `x/`). An entry keeps its path inside the archive: read it afterwards from `<dest>/<entry>`.
- **A folder zip has limits:** local folders only (`501` for a backend), at most 1000000 files and 50 levels (`422 ARCHIVE_TOO_LARGE` before anything is sent). A file that could not be read is named in `__hoody-files_zip_errors__.txt` at the end of the zip, so look for that entry. `hoody files zip` then names these files and exits 1, but it has saved the ZIP already, over an older one of that name. To replace an older ZIP, save under a new name and rename it only after exit 0. Paths outside your access rules are left out. Where archive downloads are off, `GET /api/v1/files/<dir>?zip` answers `403 Archive download not allowed` and `hoody files zip` `404`.
- **A mount path lies under the mount directory** (`/hoody/mounts/permanent` by default; `400 Mount path must be under the configured mount directory` otherwise). A relative one is taken from there; without one the folder is named after the mount id. A file or folder that is there already gives `409 Mount path already exists and is not a symlink`, a path another mount holds a 409 too; **any other symlink there is replaced**.
- **The computer's files as a drive on the person's machine.** Windows *Map network drive* and macOS Finder *Connect to Server* open `https://{P}-{C}-files-1.{N}.computers.hoody.com/`. Deleting something in that drive deletes it on the computer. `hoody mount <computerId> <localDir>` (`--read-only`, `--background`, `--auth-token-file <path>`, `--auth-password-file <path>`, `--auth-ip`) does the same on every system; it needs rclone on the local machine, and on Windows WinFsp too, a `<localDir>` that does not exist yet and no `--background`. It uploads a changed file whole about 1 s after it was closed, and shows changes made elsewhere after about 5 s. If the file changed on the computer meanwhile, that version is kept beside it as `<name> (conflict <host> <time>).<ext>` with no error on either side: look for such files after two sides worked at once. No copy is kept when a program on their machine saves an older text after the mount already received the newer one: keep one writer per file. The built-in Windows and macOS clients keep no conflict copies, nor do mounts of other storage types: the last upload wins, so keep one writer per file.
- `hoody files get` prints text as it is, on a terminal and in a pipe, but a `.json` file is parsed and laid out anew, and one with comments is refused: take `--out-file` for the exact file. `-o json` prints text as one JSON string, and JSON as JSON. For permissions, owner and symlink target use `files stat`; `hoody files exists <path>` prints only headers (size, type, time, ETag).
- `hoody files chunks write <path> --input <file>` only appends, and only to a file that exists; prefer `hoody files append`, which creates a missing one and answers JSON.
- **`hoody files move` has no overwrite option.** 409 `DESTINATION_EXISTS` moves nothing; an overwrite flag is rejected as unknown. Copy and move both create the destination's missing parent folders.
- **Uploads a mount has not delivered yet:** `hoody files uploads list` lists them, but not files that are still on their way from a mounted folder: an empty list does not mean that everything was sent. `hoody files uploads files list`, `hoody files uploads download`, `hoody files uploads deliver`, `hoody files uploads stop` and `hoody files uploads delete` work on them (`403 REMOTE_DISABLED` where remote mounts are off). `deliver` replaces newer versions on the remote, and `delete` deletes the only copy: only when the person says so. For files left over from a folder shared with `hoody share`, use `download` when `deliver` fails ("the upload process could not start", for example with very many files): the files stay on the computer. One with `complete: false` in `hoody files uploads files list` is only a part of the file.

## Common errors

- 400 `not supported with remote backends` -- drop `--backend-id`.
- 400 `Cannot combine realpath with other operations`.
- 400 `Cannot preview a directory as archive`.
- 400 `Unknown operation` -- POST needs one query op.
- 400 `Missing query parameter or request body` -- PATCH needs an op or a body.
- 404 `Entry not found in archive` -- the entry name must be exact, a folder ends in `/`.
- 404 for a path in `/etc/supervisor/conf.d` does not mean that the program is missing: `files` never shows program configurations. Read and change programs with the `daemon` namespace; a configuration somebody put there by hand only in a terminal.
- 409 `DESTINATION_EXISTS`: nothing was moved or copied. Workflow 3 says what to do; never retry a move with an overwrite option. A folder copied onto another with overwrite on keeps the other's extra files. 409 `COPY_INCOMPLETE` is different: such a folder copy stopped partway, and what it had copied or replaced by then stays. Look at the destination before you try again.
- Other codes in `{success: false, error, code}`: `ACCESS_FORBIDDEN` 403 (a path rule, or the system refused the write), `RESOURCE_NOT_FOUND` 404, `INVALID_PATH` 400, `INVALID_PARAMETER` 400, `PATH_CONFLICT` 409, `OVERWRITE_REFUSED` 412 (WebDAV `Overwrite: F`), `DIRECTORY_EXISTS` 405, `PAYLOAD_TOO_LARGE` 413, `UPLOAD_INCOMPLETE` 400, `REMOTE_UPLOAD_FAILED` 502, `CONTAINS_SERVICE_STORAGE` 409, `FILE_MOVE_CROSSES_DEVICES` 409, and 409 `FILE_PATH_BUSY`, `FILE_PATH_CHANGED` and `MOUNT_PATH_RESERVED` for a path in use or held by a mount. Many refusals carry no `code`: then go by the status.
- **An upload to a remote backend that answers `202` with `stored: false` is not on the storage yet;** it is still being sent (`201` = the storage has it). After a 202, or a 502 `REMOTE_UPLOAD_FAILED` (kept on the computer and tried again), delete the source only when `unsent_files` of `hoody files backends get <id> -o json` is there and no longer names the file, and `hoody files uploads list` shows no held upload that could be it, and `hoody files uploads unreadable list` is empty (after a restart an unsent file stands only in these two); a missing `unsent_files` means unknown. Reading the file back through the backend does not prove it. Removing such a backend answers 409 `UPLOADS_NOT_SENT` with the names in `unsent_files`, and nothing is removed: wait and try again. `--uploads discard` deletes these files, which can be the only copy: only when the person says so.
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
hoody files journal flush
R=$(hoody files journal list --after-id "$LAST" --limit 200 -o json) &&      # --path <p> for one path
echo "$R" | jq '{has_more, entries}' &&
LAST=$(echo "$R" | jq --argjson last "$LAST" '.next_after_id // (.entries | last | .id) // $last')
hoody files journal stats
```

`op` is one of `create`, `write`, `append`, `delete`, `touch`, `moved_from`, `moved_to`, `copied_from`, `copied_to`, `dir_moved_from`, `dir_moved_to`, `dir_copied_from`, `dir_copied_to`, `dir_deleted` (one entry for the folder, none per child), `mkdir`, `chmod`, `chown`, `gap`. In the stats, `writer_healthy: false`, or `entries_skipped_total`, `parse_failures` or `skipped_overflow` above 0 mean that entries are missing.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody files` (113) — File operations and remote backends

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody files append` | write | Append data to file | `files.append` | `hoody files append /home/user/file.txt --input ./local-file` |
| `hoody files archives extract` | write | Extract an archive | `files.archives.extract` | `hoody files archives extract /home/user/archive.zip --dest pack-new` |
| `hoody files archives extract` | write | With `--owner`: Extract an archive with an owner for the new files (answers success and message only) | `files.archives.extract` | `hoody files archives extract /home/user/archive.zip --owner <owner> --dest pack-new` |
| `hoody files archives members extract` | write | Extract file from archive | `files.archives.extractMember` | `hoody files archives members extract /home/user/archive.zip src/main.rs` |
| `hoody files archives members read` | read | View file from archive | `files.archives.readMember` | `hoody files archives members read /home/user/archive.zip src/main.rs` |
| `hoody files archives preview` | read | Preview archive contents (lists its entries) | `files.archives.preview` | `hoody files archives preview /home/user/archive.zip` |
| `hoody files backends azureblob create` | write | Connect to azureblob backend | `files.backends.createAzureblob` | `hoody files backends azureblob create --sas-url 'https://<account>.blob.core.windows.net/<container>?<sas-token>'` |
| `hoody files backends azurefiles create` | write | Connect to azurefiles backend | `files.backends.createAzurefiles` | `hoody files backends azurefiles create --account <account> --key <key> --share-name <share-name>` |
| `hoody files backends b2 create` | write | Connect to b2 backend | `files.backends.createB2` | `hoody files backends b2 create --account acc-abc --chunk-size 100663296 --copy-cutoff 4294967296 --key <key>` |
| `hoody files backends box create` | write | Connect to box backend | `files.backends.createBox` | `hoody files backends box create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends cloudinary create` | write | Connect to cloudinary backend | `files.backends.createCloudinary` | `hoody files backends cloudinary create --adjust-media-files-extensions --api-key <api_key> --api-secret <api_secret> --cloud-name <cloud_name> --description 'My description'` |
| `hoody files backends delete` | destructive | Disconnect backend | `files.backends.delete` | `hoody files backends delete abc-123` |
| `hoody files backends drive create` | write | Connect to drive backend | `files.backends.createDrive` | `hoody files backends drive create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends dropbox create` | write | Connect to dropbox backend | `files.backends.createDropbox` | `hoody files backends dropbox create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends fichier create` | write | Connect to fichier backend | `files.backends.createFichier` | `hoody files backends fichier create --api-key <api-key>` |
| `hoody files backends filefabric create` | write | Connect to filefabric backend | `files.backends.createFilefabric` | `hoody files backends filefabric create --permanent-token <permanent-token> --url https://example.com` |
| `hoody files backends filescom create` | write | Connect to filescom backend | `files.backends.createFilescom` | `hoody files backends filescom create --api-key <api-key>` |
| `hoody files backends ftp create` | write | Connect to ftp backend | `files.backends.createFtp` | `hoody files backends ftp create --close-timeout 60 --concurrency 0 --host ftp.example.com` |
| `hoody files backends get` | read | Get backend details | `files.backends.get` | `hoody files backends get abc-123` |
| `hoody files backends gofile create` | write | Connect to gofile backend | `files.backends.createGofile` | `hoody files backends gofile create --access-token <access-token>` |
| `hoody files backends googlecloudstorage create` | write | Connect to google cloud storage backend | `files.backends.createGoogleCloudStorage` | `hoody files backends googlecloudstorage create --project-number <project-number> --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends googlephotos create` | write | Connect to google photos backend | `files.backends.createGooglePhotos` | `hoody files backends googlephotos create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends hdfs create` | write | Connect to hdfs backend | `files.backends.createHdfs` | `hoody files backends hdfs create --description 'My description' --encoding 50430082 --namenode namenode-1:8020,namenode-2:8020` |
| `hoody files backends hidrive create` | write | Connect to hidrive backend | `files.backends.createHidrive` | `hoody files backends hidrive create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends http create` | write | Connect to http backend | `files.backends.createHttp` | `hoody files backends http create --description 'My description' --headers Cookie,name=value --url https://example.com` |
| `hoody files backends iclouddrive create` | write | Connect to iclouddrive backend | `files.backends.createIclouddrive` | `hoody files backends iclouddrive create --apple-id abc-123 --client-id d39ba9916b7251055b22c7f910e2ea796ee65e98b2ddecea8f5dde8d9d1a815d --description 'My description' --password <password>` |
| `hoody files backends imagekit create` | write | Connect to imagekit backend | `files.backends.createImagekit` | `hoody files backends imagekit create --description 'My description' --encoding 117553486 --endpoint https://example.com --private-key <private_key> --public-key pk_abc123` |
| `hoody files backends internetarchive create` | write | Connect to internetarchive backend | `files.backends.createInternetarchive` | `hoody files backends internetarchive create --description 'My description' --disable-checksum` |
| `hoody files backends jottacloud create` | write | Connect to jottacloud backend | `files.backends.createJottacloud` | `hoody files backends jottacloud create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends koofr create` | write | Connect to koofr backend | `files.backends.createKoofr` | `hoody files backends koofr create --description 'My description' --encoding 50438146 --endpoint https://example.com --password <password> --user alice` |
| `hoody files backends linkbox create` | write | Connect to linkbox backend | `files.backends.createLinkbox` | `hoody files backends linkbox create --description 'My description' --email user@example.com --password <password> --backend-token <token>` |
| `hoody files backends list` | read | List all backends | `files.backends.list` | `hoody files backends list` |
| `hoody files backends mailru create` | write | Connect to mailru backend | `files.backends.createMailru` | `hoody files backends mailru create --auth-url https://example.com/auth --check-hash --pass <pass> --user alice` |
| `hoody files backends mega create` | write | Connect to mega backend | `files.backends.createMega` | `hoody files backends mega create --debug --description 'My description' --pass <pass> --user alice` |
| `hoody files backends netstorage create` | write | Connect to netstorage backend | `files.backends.createNetstorage` | `hoody files backends netstorage create --account acc-abc --description 'My description' --host example.com --protocol https --secret <secret>` |
| `hoody files backends onedrive create` | write | Connect to onedrive backend | `files.backends.createOnedrive` | `hoody files backends onedrive create --drive-id <drive-id> --drive-type personal --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends opendrive create` | write | Connect to opendrive backend | `files.backends.createOpendrive` | `hoody files backends opendrive create --access private --chunk-size 10485760 --password <password> --username alice` |
| `hoody files backends oracleobjectstorage create` | write | Connect to oracleobjectstorage backend | `files.backends.createOracleobjectstorage` | `hoody files backends oracleobjectstorage create --attempt-resume-upload --chunk-size 5242880 --namespace <namespace> --provider no_auth --region eu-west-1` |
| `hoody files backends pcloud create` | write | Connect to pcloud backend | `files.backends.createPcloud` | `hoody files backends pcloud create --hostname api.pcloud.com --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends pikpak create` | write | Connect to pikpak backend | `files.backends.createPikpak` | `hoody files backends pikpak create --pass <pass> --user alice` |
| `hoody files backends pixeldrain create` | write | Connect to pixeldrain backend | `files.backends.createPixeldrain` | `hoody files backends pixeldrain create --api-key <api-key>` |
| `hoody files backends premiumizeme create` | write | Connect to premiumizeme backend | `files.backends.createPremiumizeme` | `hoody files backends premiumizeme create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends protondrive create` | write | Connect to protondrive backend | `files.backends.createProtondrive` | `hoody files backends protondrive create --password <password> --username alice` |
| `hoody files backends putio create` | write | Connect to putio backend | `files.backends.createPutio` | `hoody files backends putio create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends qingstor create` | write | Connect to qingstor backend | `files.backends.createQingstor` | `hoody files backends qingstor create --chunk-size 4194304 --connection-retries 3` |
| `hoody files backends quatrix create` | write | Connect to quatrix backend | `files.backends.createQuatrix` | `hoody files backends quatrix create --api-key <api_key> --description 'My description' --effective-upload-time 4s --host example.com` |
| `hoody files backends s3 create` | write | Connect to s3 backend | `files.backends.createS3` | `hoody files backends s3 create --access-key-id abc-123 --secret-access-key <secret_access_key>` |
| `hoody files backends seafile create` | write | Connect to seafile backend | `files.backends.createSeafile` | `hoody files backends seafile create --pass <pass> --url https://example.com --user alice` |
| `hoody files backends sftp create` | write | Connect to sftp backend | `files.backends.createSftp` | `hoody files backends sftp create --chunk-size 32768 --concurrency 64 --host example.com --pass <pass> --user alice` |
| `hoody files backends sharefile create` | write | Connect to sharefile backend | `files.backends.createSharefile` | `hoody files backends sharefile create --endpoint 'https://<subdomain>.sharefile.com' --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends sia create` | write | Connect to sia backend | `files.backends.createSia` | `hoody files backends sia create --api-url https://example.com --description 'My description' --encoding 50436354` |
| `hoody files backends smb create` | write | Connect to smb backend | `files.backends.createSmb` | `hoody files backends smb create --case-insensitive --description 'My description' --host example.com` |
| `hoody files backends sugarsync create` | write | Connect to sugarsync backend | `files.backends.createSugarsync` | `hoody files backends sugarsync create --description 'My description' --encoding 50397186` |
| `hoody files backends swift create` | write | Connect to swift backend | `files.backends.createSwift` | `hoody files backends swift create --auth https://example.com/auth --key <key> --tenant <tenant> --user alice` |
| `hoody files backends test` | read | Test backend connection | `files.backends.test` | `hoody files backends test abc-123` |
| `hoody files backends ulozto create` | write | Connect to ulozto backend | `files.backends.createUlozto` | `hoody files backends ulozto create --app-token <app-token> --password <password> --username alice` |
| `hoody files backends update` | write | Update backend credentials | `files.backends.update` | `hoody files backends update abc-123 --credential pass=s3cret` |
| `hoody files backends webdav create` | write | Connect to webdav backend | `files.backends.createWebdav` | `hoody files backends webdav create --url https://example.com` |
| `hoody files backends yandex create` | write | Connect to yandex backend | `files.backends.createYandex` | `hoody files backends yandex create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends zoho create` | write | Connect to zoho backend | `files.backends.createZoho` | `hoody files backends zoho create --region com --root-folder-id <root-folder-id> --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files chmod` | write | Change file permissions | `files.chmod` | `hoody files chmod /home/user/file.txt --chmod 755` |
| `hoody files chown` | write | Change file ownership | `files.chown` | `hoody files chown /home/user/file.txt --chown user:group` |
| `hoody files chunks write` | write | Append bytes to an existing file (no creation, no offsets); `files upload --append` creates a missing file | `files.writeChunk` | `hoody files chunks write /home/user/file.txt --input ./local-file` |
| `hoody files copy` | write | Copy file or directory | `files.copy` | `hoody files copy /home/user/file.txt --copy-to <copy_to>` |
| `hoody files delete` | destructive | Delete file or directory | `files.delete` | `hoody files delete /home/user/file.txt` |
| `hoody files downloads cancel` | action | Cancel a running download | `files.downloads.cancel` | `hoody files downloads cancel 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody files downloads create` | write | Download a file from a URL into a directory | `files.downloads.create` | `hoody files downloads create /home/user/src --download <download_from> --timeout 10` |
| `hoody files downloads create` | write | With `--owner`: Download a file from a URL with an owner for the new file or a client-chosen id (with an id it answers at once and the download runs on) | `files.downloads.create` | `hoody files downloads create /home/user/src --owner <owner> --download <download_from> --timeout 10` |
| `hoody files downloads history list` | read | Download history | `files.downloads.listHistory` | `hoody files downloads history list` |
| `hoody files downloads list` | read | List all active downloads | `files.downloads.list` | `hoody files downloads list` |
| `hoody files downloads list` | read | List active downloads of a directory | `files.downloads.listByDirectory` | `hoody files downloads list <directory>` |
| `hoody files exists` | read | Check that a path exists and print its size, type, ETag and modification time (the HEAD response headers); exits 1 when it does not exist. Revisions of a file: files get PATH --history | `files.exists` | `hoody files exists /home/user/file.txt` |
| `hoody files extractions cancel` | action | Cancel a running extraction | `files.extractions.cancel` | `hoody files extractions cancel 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody files extractions history list` | read | Extraction history | `files.extractions.listHistory` | `hoody files extractions history list` |
| `hoody files extractions list` | read | List active extractions | `files.extractions.list` | `hoody files extractions list` |
| `hoody files ftp get` | read | Access file via FTP | `files.ftp.get` | `hoody files ftp get /home/user/file.txt --server ftp.example.com:21 --user anonymous --pass <base64-email> --ftp-secure` |
| `hoody files get` | read | List directory or download file | `files.get` | `hoody files get /home/user/file.txt` |
| `hoody files glob` | read | Find files by glob pattern | `files.glob` | `hoody files glob /home/user/src --pattern '**/*.ts' --max-results 1000 --max-depth 50` |
| `hoody files grep` | read | Search file contents (grep) | `files.grep` | `hoody files grep /home/user/file.txt --pattern TODO --ignore-case --fixed-string` |
| `hoody files health` | read | Service health check | `files.kit.getHealth` | `hoody files health` |
| `hoody files images convert` | read | Process and convert images | `files.images.convert` | `hoody files images convert /home/user/photo.png --format jpeg --size 800x600 --out-file <out-file>` |
| `hoody files journal flush` | write | Flush journal to disk | `files.journal.flush` | `hoody files journal flush` |
| `hoody files journal list` | read | Query journal entries | `files.journal.list` | `hoody files journal list --path /home/user/file.txt --op write,delete` |
| `hoody files journal stats` | read | Get journal statistics | `files.journal.getStats` | `hoody files journal stats` |
| `hoody files mkdir` | write | Create a directory (--backend-id creates it on a remote backend, --owner sets its owner) | `files.mkdir` | `hoody files mkdir /home/user/new-folder` |
| `hoody files mounts create` | write | Create persistent FUSE mount | `files.mounts.create` | `hoody files mounts create --auto-deliver --backend-id a1b2c3d4e5f60718 --label my-label` |
| `hoody files mounts delete` | destructive | Unmount a filesystem. While files are still uploading it can take half a minute or longer; what is left then is in `hoody files uploads list` | `files.mounts.delete` | `hoody files mounts delete abc-123 --uploads keep` |
| `hoody files mounts get` | read | Get mount details | `files.mounts.get` | `hoody files mounts get abc-123` |
| `hoody files mounts list` | read | List all mounts | `files.mounts.list` | `hoody files mounts list --label my-label` |
| `hoody files mounts update` | write | Change a mount's VFS settings or its saved auto-deliver flag (currently has no effect) | `files.mounts.update` | `hoody files mounts update abc-123 --switch wait --auto-deliver` |
| `hoody files move` | write | Move file or directory | `files.move` | `hoody files move /home/user/file.txt --move-to <move_to>` |
| `hoody files open` | action | Open the Files kit file explorer at a folder in your browser |  | `hoody files open --path /home/user` |
| `hoody files realpath` | read | Resolve canonical path (realpath) | `files.realpath` | `hoody files realpath /home/user/file.txt` |
| `hoody files s3 get` | read | Access file from S3 | `files.s3.get` | `hoody files s3 get /home/user/file.txt --server s3.amazonaws.com --s3-bucket <s3_bucket> --s3-region us-east-1` |
| `hoody files search` | read | Search directory | `files.search` | `hoody files search /home/user/src --query <q> --color-scheme light --font ibm-plex-mono` |
| `hoody files ssh get` | read | Access file via SSH/SFTP | `files.ssh.get` | `hoody files ssh get /home/user/file.txt --server nas.local:22 --user alice --pass <base64-password>` |
| `hoody files ssh upload` | write | Upload file via SSH/SFTP | `files.ssh.upload` | `hoody files ssh upload /home/user/file.txt --server nas.local:22 --user alice --pass <base64-password> --input ./local-file` |
| `hoody files stat` | read | Get file metadata (stat) | `files.stat` | `hoody files stat /home/user/file.txt` |
| `hoody files touch` | write | Touch file (create or update mtime) | `files.touch` | `hoody files touch /home/user/file.txt` |
| `hoody files update` | write | Modify file properties or move/rename | `files.update` | `hoody files update /home/user/file.txt --move-to /new/dir/file.txt` |
| `hoody files upload` | write | Upload or append file | `files.upload` | `hoody files upload /home/user/file.txt --append --input ./local-file` |
| `hoody files uploads delete` | destructive | Delete every held file of a pending upload. They are the only copy of those changes; the backend is not touched | `files.uploads.delete` | `hoody files uploads delete 550e8400e29b41d4a716446655440000` |
| `hoody files uploads deliver` | write | Upload held files of a pending upload to a backend, overwriting newer versions there. Without --paths or --paths-b64, every complete file is delivered. Sending runs on in the background, and while the storage cannot be reached it keeps trying for up to 24 hours: `hoody files uploads list` shows how it stands, and `hoody files uploads stop` ends it and keeps the unsent files | `files.uploads.deliver` | `hoody files uploads deliver 550e8400e29b41d4a716446655440000 --paths photos/cat.jpg` |
| `hoody files uploads download` | read | Write the held copy of one file of a pending upload, byte for byte; save it with --out-file <path>. Name it with exactly one of --path or --path-b64, as listed | `files.uploads.download` | `hoody files uploads download 550e8400e29b41d4a716446655440000 --path photos/cat.jpg --out-file <out-file>` |
| `hoody files uploads files list` | read | List the files of a pending upload, one page at a time. When more follow, -o json shows next_cursor; pass it to --cursor | `files.uploads.listFiles` | `hoody files uploads files list 550e8400e29b41d4a716446655440000 --limit 1000` |
| `hoody files uploads list` | read | List pending uploads: unsent upload data held after a crash or stop, or still uploading | `files.uploads.list` | `hoody files uploads list` |
| `hoody files uploads stop` | action | Stop the uploads or the delivery of a pending upload and keep its unsent files. Nothing is lost | `files.uploads.stop` | `hoody files uploads stop 550e8400e29b41d4a716446655440000` |
| `hoody files uploads unreadable delete` | destructive | Delete an unreadable pending-upload record and every file it kept on the server. What it held cannot be known; the backend is not touched | `files.uploads.deleteUnreadable` | `hoody files uploads unreadable delete 550e8400e29b41d4a716446655440000` |
| `hoody files uploads unreadable list` | read | List the stored records of unsent files that cannot be read. While one exists, a mount or backend delete cannot confirm that nothing was left unsent | `files.uploads.listUnreadable` | `hoody files uploads unreadable list` |
| `hoody files version` | read | Get API version | `files.kit.getVersion` | `hoody files version` |
| `hoody files webdav get` | read | Access file via WebDAV | `files.webdav.get` | `hoody files webdav get /home/user/file.txt --server cloud.nextcloud.com --user alice --webdav-path /` |
| `hoody files whoami` | read | Show the user your credentials authenticate as | `files.whoami` | `hoody files whoami /home/user/file.txt` |
| `hoody files zip` | read | Download directory as ZIP | `files.zip` | `hoody files zip /home/user/src --out-file <out-file>` |

