> _**SDK skill · `files` namespace** · ~38,688 tokens · hoody-sdk v1.0.13_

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

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

Paths are absolute paths inside the computer. `client` is the computer client: `const client = await hoody.withComputer(computerId)`.

### 1. Read, write, list

An upload **replaces** a file that is there, and creates missing parent folders. **Is one of that name there already, and not from you?** Compare: the same content, go on; another one, take a new name with the date, and say it. The same on the person's own machine, for settings files and downloads too.

```typescript
const dir = await client.files.list('/home/user/docs');                                  // dir.data.paths (files.get on a folder: data.entries)
const st = await client.files.stat('/home/user/docs/a.txt');                             // st.data!.size, .permissions, .owner
const part = await client.files.readText('/home/user/docs/a.txt', { lines: '10-50' });   // '-20' = the last 20 lines
const bytes = await client.files.readBytes('/home/user/docs/a.txt');                     // readJson for parsed JSON
await client.files.upload('/home/user/docs/new.txt', Buffer.from('text'), { ifNoneMatch: '*' });   // only creates: throws (412) if the file exists
await client.files.upload('/home/user/docs/a.txt', bytes);                               // replaces
await client.files.append('/home/user/docs/a.txt', Buffer.from('one more line\n'));      // adds to the end, creates a missing file
```
`readText`, `readJson` and `readBytes` resolve to the content itself, `files.exists` to `true` or `false`. `files.get` resolves to `{ statusCode, message, data }`; its valueless flags take `''` (`{ history: '' }`), not `'1'` or `true`.

### 2. Find files, search in files

```typescript
const g = await client.files.glob('/home/user', { pattern: '**/*.md' });   // g.data!.entries, g.data!.truncated
const m = await client.files.grep('/home/user', { pattern: 'TODO', ignore_case: true, glob: '*.md', context: 2 });   // m.data!.matches
```

`*.md` in glob finds only the top folder's files, `**/*.md` those down to 50 levels (`max_depth`, at most 100; deeper files are missing without `truncated`). The grep pattern is a regular expression unless `fixed_string: true` is set. Both skip hidden names and what `.gitignore` excludes: add `hidden: true` and `no_ignore: true` to look there too. A `.git` folder below the searched one is always skipped, without a word: to search it, start in it. Glob gives the newest change first; the time is in `modified` (Unix seconds, may be null). Glob returns 1000 entries unless you raise `max_results` (at most 10000); `truncated: true` means files can be missing: this limit, the one of 100000 files looked at, or the time of 30 s was reached; then search a smaller folder. Grep gives at most 50 matches per file and 500 in all; `max_count` and `max_matches` raise that to 1000 and 10000. It skips files over 10 MiB.

### 3. Copy, move, make a folder, delete

**There is no trash, and deleting a folder deletes everything under it: always show a list with size and age first and wait for the yes, also for what you built. Only your own test entries, temporary files and new files you made in this job that nobody uses yet go without asking, never a page that was there before.** (Deleted by mistake? Workflow 4 can bring back a text file if history kept its content.) Copy refuses an existing destination (409 `DESTINATION_EXISTS`) unless overwrite is on; move always refuses it and has no overwrite. A failed step stops the rest.

```typescript
await client.files.mkdir('/home/user/archive');      // fine when it is there already
await client.files.copy('/home/user/app.toml', { copy_to: '/etc/myapp/app.toml' });
await client.files.chmod('/etc/myapp/app.toml', { chmod: '600' });
await client.files.move('/home/user/app.toml', { move_to: '/home/user/archive/app.toml' });
// Only after the yes, because the old destination is gone then: overwrite: true on copy, or, before a move:
// await client.files.delete('/home/user/archive/app.toml', { expect_type: 'file' });      // refused when a folder is there by now
```

If the destination of a move is the source itself, a folder holding it or a path inside it, stop and ask. To delete a folder, expect the type `dir` instead of `file`. A folder delete that fails partway leaves the rest in place: check with `files.stat` afterwards (404: not found through this API; any other error is a failed check).

### 4. Bring an old version of a file back

```typescript
const path = '/home/user/notes/plan.txt';
await client.files.journal.flush();      // writes the newest entries to disk first
const h = await client.files.get(path, { history: '' });      // revisions: seq, op, ts, size_after; has_more, next_after_id
const old = await client.files.readBytes(path, { revision: 3 });      // the last good one from that list, or at: '2026-12-24T20:00:00Z'
const diff = await client.files.get(path, { diff: '', from_seq: 3 });      // what changed from there to now
// Restoring replaces the current file: show what that loses (`diff`) and wait for the yes
// await client.files.copy(path, { copy_to: `${path}.before-restore` });
// await client.files.upload(path, old);
```

The list is oldest first, 100 revisions a page (`limit` up to 1000): while `has_more` is true, ask again with `after_id` set to `next_after_id`. **A text file that was deleted** comes back the same way: its history stays readable under its old path. Take the last good revision and only upload it; leave out the copy before that, because there is no file to copy. No history means the file was not written through `files`, lies in an excluded folder (`.git`, `build`, `dist`, `node_modules`, `/ramdisk`, …) or is too old. Of a binary version, or one over 2 MiB, the list has the entry but not the content (`422`). In both cases a snapshot of the computer is the other way back.

### 5. Download a URL, unpack, zip

A zip made here holds what is in the folder, without the folder itself: unpack it into a new folder.

```typescript
await client.files.mkdir('/home/user/inbox');      // the folder must exist
const d = await client.files.downloads.create('/home/user/inbox', { download: 'https://example.com/pack.zip', filename: 'pack.zip' });      // resolves when done, with the name it saved
const archive = `/home/user/inbox/${d.data.filename}`;
const list = await client.files.archives.preview(archive);
await client.files.archives.extract(archive, { extract: '', dest: 'pack-new' });      // all; one file or folder: extract: 'src/'
const zip = await client.files.zip('/home/user/project');      // a folder as one zip
```

- A download never replaces a file: a taken name is saved as `pack-1.zip`, so use the name in the answer. It runs on when you stop waiting (up to 12 hours): do not start it again, look at `client.files.downloads.listByDirectory(dir, { downloads: '' })` and `client.files.downloads.listHistory({ download_history: '' })`.
- **Unpacking into a folder that exists replaces files of the same name, and history does not record it:** use a new folder. The destination is relative to the archive's folder; an absolute one is a 400. A folder name in the archive ends in `/`; there are no wildcards. Links in the archive are never created, and a pipe, a device or a second entry with the same path is left out too, although the answer says `success: true`: look at `skipped_count` and `skipped` in its `data`.

### 6. Give someone else a file or a folder

**Never send a link to the files kit** (`…-files-1.…`): whoever has it can read, change and delete every file of the computer, also with `?zip` or a short address on it. For the computer's owner such a link is fine. For anyone else: copy what they may have into a new folder that holds nothing else, set a password first, then serve only that folder on a port of its own (`daemon`), and give them only a proxy alias of that port. The port's own link holds the computer's ids: by default whoever has them can open its terminal and files too, and the password on the port does not change that. The password closes the computer's other `http` ports too, a public site as well: look what is served, tell the person and wait for their yes. The calls stand in `SKILL-SDK.md § Proxy URLs` ("How to gate") and `SKILL-SDK.md § User-hosted services` ("Give a checked link").

A folder as one zip, by a link for the computer's owner only (local folders; the owner needs no file on disk for it):

```typescript
const { data: c } = await client.api.computers.get(computerId);
const link = `https://${c!.project_id}-${computerId}-files-1.${c!.server_name}.computers.hoody.com/api/v1/files/home/user/project?zip`;   // for the computer's owner only
```

### 7. A big file in parts

For a way that limits one request body: the first part creates, the others append.

```typescript
import { openAsBlob } from 'node:fs';
const data = await openAsBlob('./big.bin'), step = 8 * 1024 * 1024;      // read from the disk part by part, not into memory
await client.files.upload('/home/user/big.bin', data.slice(0, step), { ifNoneMatch: '*' });      // 412: stop and look: the name is taken, perhaps by an earlier try of this call
for (let i = step; i < data.size; i += step) await client.files.append('/home/user/big.bin', data.slice(i, i + step));
const size = (await client.files.stat('/home/user/big.bin')).data!.size;      // must equal data.size
```

**After a broken append, do not send the part again:** read the size with `files.stat` and append only the bytes after it. The same size does not prove the same content: compare the SHA-256 of both files, here `client.files.get('/home/user/big.bin', { hash: '' })` (`.data.hash`).

### 8. Remote storage and folders of another machine

```typescript
const conn = await client.files.backends.createSftp({ host: 'sftp.example.com', user: 'deploy', pass: process.env.SFTP_PASS!, description: 'my-sftp' });
const bid = conn.data.data!.id!;      // the kit's own body is { success, message, data }
const test = await client.files.backends.test(bid);
if (test.data.status !== 'connected') throw new Error(test.data.message);      // no error is thrown for "disconnected"
await client.files.get('/reports', { backend: bid });      // read it directly
const mnt = await client.files.mounts.create({ backend_id: bid, label: 'my-sftp', mount_path: '/hoody/mounts/permanent/my-sftp' });      // or as a folder
// To end it: await client.files.mounts.delete(mnt.data.data!.id!); then await client.files.backends.delete(bid), but only if client.files.mounts.list() names no other mount with this backend_id: the same login always has the same id, and deleting it ends all its mounts
```

Each of the 49 types has its own create call with its own settings (s3, drive, dropbox, …). **Google Drive, Dropbox, OneDrive and Box** need a token, and nothing here opens a sign-in page: the person runs `rclone authorize "drive"` (or `"dropbox"`, `"onedrive"`, `"box"`) on a machine with a browser, signs in there, and puts the JSON it prints into a private file that you name, never into the chat. Send all of it from that file, as one string, as `token`; it is a secret, so do not repeat it. OneDrive needs `drive_id` and `drive_type` too. Never ask for the password of such an account. **A mounted folder is open only to `files` and to root:** a program or terminal of `user` gets `Permission denied`, so copy what it needs to a normal folder with `files` first, or run it as root.

### Notes for the next session

"Write down where we are" means a file `NOTES.md` in the project's folder: the folder, what runs (programs, schedules, terminals), what was agreed and what comes next. If there is one already, read it and add to it; delete nothing in it. No passwords and no keys.

## Quirks & gotchas

- **What history leaves out.** Binary files and versions over 2 MiB keep only hash and size. URL downloads and archive extraction are not recorded; chmod, chown, touch, append, copy and move are. Never recorded: `.git`, everything under `/ramdisk` and `/dev/shm`, dev folders (`node_modules`, `target`, `build`, `dist`, `out`, `vendor`, `deps`, `obj`, `coverage`, `.cache`, `.next`, `.nuxt`, `.svelte-kit`, `.turbo`, `__pycache__`, `.venv`, `venv`, `env`, `__pypackages__`, `.tox`, `.nox`, `bower_components`, …) unless the deployment changed that, and what it excludes itself. Recording never blocks a write: when the journal is full or unhealthy the write succeeds and a `gap` entry can show up, so look at the file's history before you promise a restore.
- **Is history behind the disk?** `head_matches_disk` in the history answer (the header `X-Journal-Head-Matches-Disk` on reads of an old version and on diffs) is `false` when the file on disk is not the newest recorded version, for example after a program changed it. No flag means unknown. A diff compares with the file as it is on disk now; add `to_seq` or `to_ts` to compare two recorded versions.
- **Revision numbers (`seq`) count per path**, and history follows renames: after a rename, a copy or a move over another file, one number can stand for several versions in the list (a newer `files` then answers 409 and names their times, an older one opens one of them). If a number stands there twice, take the `ts` of the version you mean: `at` instead of `revision`, `from_ts` instead of `from_seq`, both as a string. `revisions` in `files.stat` is the latest number, not how many are still kept.
- **grep finds nothing after a NUL byte:** it stops there and skips the whole read block (about 64 KiB) that holds it, so a small file with a NUL gives no match.
- **Which operations work on a remote backend.** Read, stat, upload (not append), delete and make a folder. Lines, glob, grep, realpath, history, append, copy, move, extract and URL download are for local files only (`400`). Only `files.get`, `files.stat`, `files.upload`, `files.delete` and `files.mkdir` have the `backend` option (`files.list` has not). Do not force it onto another call with a cast: `archives.extract` with `owner`, and `downloads.create` with `owner` or `id`, then throw a `ValidationError`, and any other call drops it and works on the local files. History records local files only.
- **An append takes the whole body before it touches the file**, so a body that broke off changes nothing; a failure in the write after that can still leave part of it. An append over the WebDAV route (`files.writeChunk`) writes as the bytes come: part of a body that broke off stays in the file. The SDK never sends an append twice once it may have reached the kit: any answer or a lost connection is final. `files.writeChunk(path, bytes)` appends over the WebDAV route instead, to a file that exists; do not pass `updateRange` (it throws) or the type `application/json`.
- **Extract writes to disk, it does not return the file.** Without a destination it makes a folder named after the archive beside it (`hello.zip` → `hello/`, `x.tar.gz` → `x/`). An entry keeps its path inside the archive: read it afterwards from `<dest>/<entry>`.
- **A folder zip has limits:** local folders only (`501` for a backend), at most 1000000 files and 50 levels (`422 ARCHIVE_TOO_LARGE` before anything is sent). A file that could not be read is named in `__hoody-files_zip_errors__.txt` at the end of the zip, so look for that entry. Paths outside your access rules are left out. Where archive downloads are off, `GET /api/v1/files/<dir>?zip` answers `403 Archive download not allowed` and `files.zip` `404`.
- **A mount path lies under the mount directory** (`/hoody/mounts/permanent` by default; `400 Mount path must be under the configured mount directory` otherwise). A relative one is taken from there; without one the folder is named after the mount id. A file or folder that is there already gives `409 Mount path already exists and is not a symlink`, a path another mount holds a 409 too; **any other symlink there is replaced**.
- **The computer's files as a drive on the person's machine.** Windows *Map network drive* and macOS Finder *Connect to Server* open `https://{P}-{C}-files-1.{N}.computers.hoody.com/`. Deleting something in that drive deletes it on the computer. The built-in Windows and macOS clients keep no conflict copies, nor do mounts of other storage types: the last upload wins, so keep one writer per file.

## Common errors

- 400 `not supported with remote backends` -- drop the `backend` option.
- 400 `Cannot combine realpath with other operations`.
- 400 `Cannot preview a directory as archive`.
- 400 `Unknown operation` -- POST needs one query op.
- 400 `Missing query parameter or request body` -- PATCH needs an op or a body.
- 404 `Entry not found in archive` -- the entry name must be exact, a folder ends in `/`.
- 404 for a path in `/etc/supervisor/conf.d` does not mean that the program is missing: `files` never shows program configurations. Read and change programs with the `daemon` namespace; a configuration somebody put there by hand only in a terminal.
- 409 `DESTINATION_EXISTS`: nothing was moved or copied. Workflow 3 says what to do; never retry a move with an overwrite option. A folder copied onto another with overwrite on keeps the other's extra files. 409 `COPY_INCOMPLETE` is different: such a folder copy stopped partway, and what it had copied or replaced by then stays. Look at the destination before you try again.
- Other codes in `{success: false, error, code}`: `ACCESS_FORBIDDEN` 403 (a path rule, or the system refused the write), `RESOURCE_NOT_FOUND` 404, `INVALID_PATH` 400, `INVALID_PARAMETER` 400, `PATH_CONFLICT` 409, `OVERWRITE_REFUSED` 412 (WebDAV `Overwrite: F`), `DIRECTORY_EXISTS` 405, `PAYLOAD_TOO_LARGE` 413, `UPLOAD_INCOMPLETE` 400, `REMOTE_UPLOAD_FAILED` 502, `CONTAINS_SERVICE_STORAGE` 409, `FILE_MOVE_CROSSES_DEVICES` 409, and 409 `FILE_PATH_BUSY`, `FILE_PATH_CHANGED` and `MOUNT_PATH_RESERVED` for a path in use or held by a mount. Many refusals carry no `code`: then go by the status.
- **An upload to a remote backend that answers `202` with `stored: false` is not on the storage yet;** it is still being sent (`201` = the storage has it). The call does not throw on a 202: look at `statusCode` of what `files.upload` returns (the flag itself is `up.data.data.stored`, one level deeper than you expect). After a 202, or a 502 `REMOTE_UPLOAD_FAILED` (kept on the computer and tried again), delete the source only when `unsent_files` of `client.files.backends.get(id)` is there and no longer names the file, and `client.files.uploads.list()` shows no held upload that could be it, and `client.files.uploads.listUnreadable()` is empty (after a restart an unsent file stands only in these two); a missing `unsent_files` means unknown. Reading the file back through the backend does not prove it. Removing such a backend answers 409 `UPLOADS_NOT_SENT` with the names in `unsent_files`, and nothing is removed: wait and try again. `uploads: 'discard'` deletes these files, which can be the only copy: only when the person says so.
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

```typescript
let cursor = 0;      // kept by you between runs
await client.files.journal.flush();
const r = await client.files.journal.list({ limit: 200, after_id: cursor });      // path: '<p>' for one path
const { entries, has_more, next_after_id } = r.data!;
cursor = next_after_id ?? entries.at(-1)?.id ?? cursor;
const s = await client.files.journal.getStats();
```

`op` is one of `create`, `write`, `append`, `delete`, `touch`, `moved_from`, `moved_to`, `copied_from`, `copied_to`, `dir_moved_from`, `dir_moved_to`, `dir_copied_from`, `dir_copied_to`, `dir_deleted` (one entry for the folder, none per child), `mkdir`, `chmod`, `chown`, `gap`. In the stats, `writer_healthy: false`, or `entries_skipped_total`, `parse_failures` or `skipped_overflow` above 0 mean that entries are missing.

## Reference

**Accessor:** `client.files`  |  **Import:** `import * as files from 'hoody-sdk/files'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.files.archives.extractMember()` returns `Promise<FilesArchivesExtractMemberResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.files`: append, chmod, chown, copy, delete, exists, get, glob, grep, logout, mkdir, move, realpath, search, stat, touch, update, upload, whoami, writeChunk, zip, classify, getUrl, getZipUrl, list, readText, readJson, readBytes
- `client.files.backends`: createAzureblob, createAzurefiles, createB2, createBox, createCloudinary, createDrive, createDropbox, createFichier, createFilefabric, createFilescom, createFtp, createGofile, createGoogleCloudStorage, createGooglePhotos, createHdfs, createHidrive, createHttp, createIclouddrive, createImagekit, createInternetarchive, createJottacloud, createKoofr, createLinkbox, createMailru, createMega, createNetstorage, createOnedrive, createOpendrive, createOracleobjectstorage, createPcloud, createPikpak, createPixeldrain, createPremiumizeme, createProtondrive, createPutio, createQingstor, createQuatrix, createS3, createSeafile, createSftp, createSharefile, createSia, createSmb, createSugarsync, createSwift, createUlozto, createWebdav, createYandex, createZoho, delete, get, list, test, update
- `client.files.journal`: flush, getStats, list, listAll, listIterator
- `client.files.downloads`: cancel, create, get, list, listByDirectory, listHistory
- `client.files.mounts`: create, delete, get, list, update
- `client.files.archives`: extract, extractMember, preview, readMember
- `client.files.uploads`: delete, deleteUnreadable, deliver, download, list, listFiles, listUnreadable, stop
- `client.files.backends.providers`: getSchema, list
- `client.files.extractions`: cancel, list, listByDirectory, listHistory
- `client.files.ftp`: get
- `client.files.images`: convert, getThumbnailUrl
- `client.files.kit`: getHealth, getVersion
- `client.files.s3`: get
- `client.files.ssh`: get, upload
- `client.files.ui`: getPage
- `client.files.webdav`: copy, get, getOptions, getProperties, lock, move, unlock, updateProperties

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

### `client.files` (28) — File operations - upload, download, delete, list files

#### `append` — Append data to file

```typescript
client.files.append(path: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options?: { owner?: string; expectedLength?: string; ifMatch?: string; ifNoneMatch?: string; ifUnmodifiedSince?: string; contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File path |
| `owner` | query | Create-time owner (user[:group]/uid[:gid]) when this append creates a new file. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. |
| `expectedLength` | header `X-Expected-Length` | The length of the whole body in bytes, for a body streamed without Content-Length. A body that ends before this many bytes, or runs past them, is refused with 400 and nothing is written or appended: the file stays as it was. Send it whenever the length is known: some HTTP/2 clients end a request's body normally when they are aborted, so without it a cut-off body can look complete. Over the upload size limit it is refused with 413 before the body is read. |
| `ifMatch` | header `If-Match` | Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. |
| `ifNoneMatch` | header `If-None-Match` | '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. |
| `ifUnmodifiedSince` | header `If-Unmodified-Since` | Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. |

**HTTP:** `PUT /api/v1/files/append/{path}`
**CLI:** `hoody files append <path>`

---

#### `chmod` — Change file permissions

```typescript
client.files.chmod(path: string, options: { chmod: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path |
| `chmod` | query | Octal permission mode (e.g., 755, 644, 0755) |

**HTTP:** `PATCH /api/v1/files/chmod/{path}`
**CLI:** `hoody files chmod <path> --chmod <chmod>`

---

#### `chown` — Change file ownership

```typescript
client.files.chown(path: string, options: { chown: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path |
| `chown` | query | Owner and optional group (e.g., user:group, user, :group, or UID:GID) |

**HTTP:** `PATCH /api/v1/files/chown/{path}`
**CLI:** `hoody files chown <path> --chown <chown>`

---

#### `copy` — Copy file or directory

```typescript
client.files.copy(path: string, options: { copy_to: string; overwrite?: boolean | "true" | "false"; owner?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Source file or directory path |
| `copy_to` | query | Destination path to copy the file/directory to. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. |
| `overwrite` | query | Allow overwriting existing destination (default: false) |
| `owner` | query | Create-time owner (user[:group]/uid[:gid]) for newly-created copies. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. Overwritten existing files preserve their owner. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. |

**HTTP:** `POST /api/v1/files/copy/{path}`
**CLI:** `hoody files copy <path> --copy-to <copy-to>`

---

#### `delete` — Delete file or directory

```typescript
client.files.delete(path: string, options?: { backend?: string; expect_type?: "file" | "dir" | "symlink" | "fifo" | "socket" | "device" })
```

| Parameter | In | Description |
|---|---|---|
| `backend` | query | Backend ID for remote file deletion |
| `expect_type` | query | The type of entry you expect at the path, as `type` in a folder listing (GET /api/v1/files/{path}) gives it. When another type is there, the answer is 409 ENTRY_TYPE_MISMATCH and nothing is deleted. A symlink counts as `symlink`, whatever it points to, and only the link is deleted. The type is checked at the moment of the delete; it says nothing about the content, so another file under the same name is still a `file`. With `backend` only `file` and `dir` are accepted, because a storage shows nothing else, and a change made directly on the storage may be seen only some minutes later. Without this parameter, whatever is at the path is deleted. GET /api/v1/version lists `delete_expect_type` in `features` when the server accepts it. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/files/{path}`
**CLI:** `hoody files delete <path>`

---

#### `exists` — Whether a file or directory exists at `path`: true, or false when the kit answers 404.

```typescript
client.files.exists(path: string, options?: FilesExistsOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<boolean>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `get` — List a directory, or read a file: a line range, its hash, base64 or a journal version.

```typescript
client.files.get(path: string, options?: { backend?: string; hash?: boolean | ""; base64?: boolean | ""; lines?: string; history?: boolean | ""; at?: string; revision?: number; diff?: boolean | ""; from_seq?: number; from_ts?: string; to_seq?: number; to_ts?: string; after_id?: number; limit?: number; range?: string; ifRange?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path |
| `backend` | query | Backend ID for remote file access. Remote reads support listings, downloads, stat, hash, and base64. grep, glob, lines, and journal queries return 400. Remote folder ZIP and file thumbnails return 501. Archive-preview flags do not produce a preview: a remote file is downloaded and a remote directory is listed. |
| `hash` | query | Get SHA256 hash of file |
| `base64` | query | Get file content as base64 |
| `lines` | query | Extract specific lines from a file. Formats: '10-50' (range, 1-indexed inclusive), '100' (single line), '-20' (last 20 lines / tail), '50-' (line 50 to end). Returns text/plain with X-Line-Range header, which names the lines that were sent; it is absent for the last lines of a file so large (over 256 MB before them) that they were not counted. X-Total-Lines header included when naturally known (scan reached EOF). Max 100,000 lines or 64MB per request. |
| `history` | query | List all revisions of a file recorded in the journal. Returns JSON with revisions array, pagination via after_id, and head_matches_disk: true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. Mutually exclusive with at/revision/diff. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `at` | query | Read file content at a point in time, as the journal recorded it. Accepts RFC3339 timestamp or Unix milliseconds. Mutually exclusive with history/revision/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `revision` | query | Read file content by its number in ?history (`seq`). A renamed or copied file goes on counting, so each number stands for one version, also under the file's earlier names. Where a number stands for several versions (a file moved over another one brings its own numbers; a journal written by an earlier version of this program), the answer is 409 and names the time of each: read the one you mean with ?at. Mutually exclusive with history/at/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `diff` | query | Compute unified diff between two versions. Requires from_seq or from_ts. With to_seq or to_ts it compares two recorded versions; with neither it compares with the file as it is on disk now (410 when the file no longer exists, 422 when it is over the journal's size limit). Mutually exclusive with history/at/revision. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `from_seq` | query | Source revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with from_ts. |
| `from_ts` | query | Source timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with from_seq. |
| `to_seq` | query | Target revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with to_ts. Default: current file on disk. |
| `to_ts` | query | Target timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with to_seq. |
| `after_id` | query | Cursor for ?history pagination. Returns entries with id > after_id. |
| `limit` | query | Max entries to return for ?history. |
| `range` | header `Range` | File download only: ask for part of the file, as 'bytes=first-last', 'bytes=first-' or 'bytes=-suffix_length'. A last position past the end is clamped to the last byte, and a suffix longer than the file selects all of it. One satisfiable range answers 206 with Content-Range; several answer 206 as multipart/byteranges for a local file, while a remote file (with backend) answers 200 with the whole file. Ranges that cannot be satisfied are dropped from a list, and 416 comes only when none is left. A malformed header, another unit or more than 100 ranges is ignored (200, whole file). HEAD ignores Range. |
| `ifRange` | header `If-Range` | File download only: honour Range only if the file still has this ETag, exactly; otherwise answer 200 with the whole file. A date never matches, since two versions saved within the same second share it. A remote file's (with backend) ETag is weak, so with If-Range a remote file is always sent whole. |

**Returns:** `Promise<(ApiResponse<ArrayBuffer> | FilesGetResponse) & { etag?: string }>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/files/{path}`
**CLI:** `hoody files get <path>`

---

#### `glob` — Find files by glob pattern

```typescript
client.files.glob(path: string, options: { pattern: string; max_results?: number; max_depth?: number; max_files_scanned?: number; timeout?: number; no_ignore?: boolean; hidden?: boolean; sort?: "mtime" | "name" | "size"; order?: "asc" | "desc" })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Directory path to search within |
| `pattern` | query | Glob pattern, matched against paths relative to the searched folder (e.g. '**/*.rs', 'src/**/*.{ts,tsx}', '*.md'). '*' stays within one folder, '**' crosses folders. Cannot start with '/' or contain a '..' segment. |
| `max_results` | query | Maximum entries to return |
| `max_depth` | query | Maximum directory recursion depth |
| `max_files_scanned` | query | Maximum filesystem entries to scan |
| `timeout` | query | Search timeout in seconds |
| `no_ignore` | query | Also search files excluded by .gitignore (inside a git repository), .ignore, .git/info/exclude and the global git excludes |
| `hidden` | query | Also search names starting with '.', which are otherwise skipped unless an ignore file whitelists them. '.git' folders found inside the searched folder are still skipped, and the server's configured hidden paths still apply. Refused with 403 for an account that may only list this path. |
| `sort` | query | Sort results by: mtime (modification time), name, or size |
| `order` | query | Sort order. Default: desc for mtime, asc for name/size |

**HTTP:** `GET /api/v1/files/glob/{path}`
**CLI:** `hoody files glob <path> --pattern <pattern>`

---

#### `grep` — Search file contents (grep)

```typescript
client.files.grep(path: string, options: { pattern: string; ignore_case?: boolean; fixed_string?: boolean; glob?: string; context?: number; max_count?: number; max_matches?: number; max_depth?: number; max_filesize?: number; timeout?: number; no_ignore?: boolean; hidden?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path to search |
| `pattern` | query | Search pattern (regex by default, literal if fixed_string=true) |
| `ignore_case` | query | Case-insensitive matching |
| `fixed_string` | query | Treat pattern as literal string, not regex |
| `glob` | query | Only search files matching this glob (ripgrep -g syntax, one pattern per request, at most 1024 bytes). A pattern without '/' matches file names at any depth ('*.rs', '*.{ts,tsx}'). A pattern with a '/' other than a trailing one matches the path relative to the searched folder, and a leading '/' anchors it there ('src/**/*.go'). '*' stays within one folder and '**' crosses folders; '?' and '[...]' stand for one character. A leading '!' excludes instead ('!*_test.go'; '!vendor/' skips every folder named vendor); write '\!' for a literal '!' and '\#' for a leading '#'. Matching is case-sensitive whatever ignore_case says. A positive pattern ending in '/' names folders only and so selects no files; use 'src/**' for everything under a folder. A pattern that is only whitespace or a comment (an unescaped leading '#') is refused. The filter only narrows the search: it never brings back a file that ignore files or the default exclusion of names starting with '.' leave out; no_ignore and hidden do that. Not applied when the path is a single file. Repeating glob in a content search is refused. |
| `context` | query | Number of context lines before and after each match |
| `max_count` | query | Maximum matches per file |
| `max_matches` | query | Total maximum matches across all files |
| `max_filesize` | query | Skip files larger than this (bytes) |

**Parameters described under `glob`:** `max_depth`, `timeout`, `no_ignore`, `hidden`.

**HTTP:** `GET /api/v1/files/grep/{path}`
**CLI:** `hoody files grep <path> --pattern <pattern>`

---

#### `logout` — Clear authentication

```typescript
client.files.logout(path: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `LOGOUT /{path}`

---

#### `mkdir` — File operations (mkdir, extract, download, move, copy)

```typescript
client.files.mkdir(path: string, options?: { backend?: string; owner?: string })
```

| Parameter | In | Description |
|---|---|---|
| `backend` | query | Backend ID, for mkdir only: create the directory on that remote backend. Any other operation with backend is refused with 400 INVALID_PARAMETER. |
| `owner` | query | Create-time owner for newly-created inodes as user[:group] or uid[:gid]. Requires the deployment to have enabled chown, and must resolve to one of the owners it permits; refuses root (uid/gid 0). A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → the server default create owner. Applies to mkdir/extract/download_from/copy_to. |

**HTTP:** `POST /api/v1/files/{path}?mkdir`
**CLI:** `hoody files mkdir <path>`

---

#### `move` — Move file or directory

```typescript
client.files.move(path: string, options: { move_to: string; owner?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Source file or directory path |
| `move_to` | query | Destination path to move the file/directory to. The path is taken from the serve root: a destination without a leading '/' is also taken from the serve root, not from the source's folder. |
| `owner` | query | Create-time owner (user[:group]/uid[:gid]) for newly-created destination PARENT directories. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. The moved inode itself preserves its existing owner. A filesystem that gives every new folder an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. |

**HTTP:** `POST /api/v1/files/move/{path}`
**CLI:** `hoody files move <path> --move-to <move-to>`

---

#### `realpath` — Resolve canonical path (realpath)

```typescript
client.files.realpath(path: string)
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path to resolve |

**HTTP:** `GET /api/v1/files/realpath/{path}`
**CLI:** `hoody files realpath <path>`

---

#### `search` — Search directory

```typescript
client.files.search(directory: string, options: { q: string; json?: boolean | ""; colorScheme?: "light" | "dark" | "system"; font?: "ibm-plex-mono" | "cascadia-code" | "fira-code" | "hack" | "inconsolata" | "intel-one-mono" | "iosevka" | "jetbrains-mono" | "meslo-lgs" | "roboto-mono" | "source-code-pro" | "ubuntu-mono"; fontSize?: number; embedderOrigin?: string; chromeless?: boolean; borderless?: boolean; hideHeader?: boolean; hideSidebar?: boolean; hidePreview?: boolean; hideFooter?: boolean; embedBg?: "transparent" })
```

| Parameter | In | Description |
|---|---|---|
| `q` | query | Search query, case-insensitive: finds an entry whose name, or whose path below the searched folder, contains it. A full path from the served root works too. The searched folder's own path does not count as a match. Maximum 512 BYTES of UTF-8 after form/percent decoding, measured both before and after Unicode lowercasing, because lowercasing can change a string's byte length in either direction. Longer queries are rejected with 400; they are not truncated. Note this is a byte limit, not a character limit, so it is deliberately not expressed as `maxLength`. |
| `json` | query | Return JSON format instead of HTML |
| `colorScheme` | query | Controls the colour scheme and favicon of the HTML page. The system value follows the device setting. The page defaults to a saved standalone choice, then the device setting. |
| `font` | query | HTML page only: monospace font of the editor and listing. |
| `fontSize` | query | HTML page only: editor font size in pixels. Default 14. |
| `embedderOrigin` | query | HTML page only: origin of the page that embeds this one, such as https://app.example.com. The page then accepts theme and layout messages from that origin and tells it when it is ready. Only https origins are accepted. |
| `chromeless` | query | HTML page only: hide the header, sidebar, preview, footer and borders at once. Each can be turned back on with its own parameter set to false. |
| `borderless` | query | HTML page only: hide the page borders. |
| `hideHeader` | query | HTML page only: hide the header bar. |
| `hideSidebar` | query | HTML page only: hide the sidebar. |
| `hidePreview` | query | HTML page only: hide the preview pane. |
| `hideFooter` | query | HTML page only: hide the footer. |
| `embedBg` | query | HTML page only: transparent lets the background of the embedding page show through. |

**HTTP:** `GET /{directory}?q`
**CLI:** `hoody files search <directory> --query <query>`

---

#### `stat` — Get file metadata (stat)

```typescript
client.files.stat(path: string, options?: { backend?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path |
| `backend` | query | Backend ID: the metadata of the path on that remote backend instead of a local path |

**HTTP:** `GET /api/v1/files/stat/{path}`
**CLI:** `hoody files stat <path>`

---

#### `touch` — Touch file (create or update mtime)

```typescript
client.files.touch(path: string, options?: { type?: string; touch?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File path to touch |
| `touch` | query | Flag to indicate touch operation. `true` and `1` mean the same as no value, `false` and `0` a plain upload; any other value is refused with 400 and nothing is written |
| `type` | query | Names a remote backend type (an Hoody backend name such as sftp, webdav, ftp or s3). The request is then not a local touch: it is a remote request, which takes the connection parameters of an SSH upload, PUT /{path}?type=ssh (server, user, pass and the others) and needs remote access and uploads enabled. A remote connection has no touch: the request is refused with 400 and changes nothing, except with `touch=false` or `touch=0`, which is an upload of the request body. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `PUT /{path}?touch`
**CLI:** `hoody files touch <path>`

---

#### `update` — Modify file properties or move/rename

```typescript
client.files.update(path: string, data?: FilesUpdateRequest, options?: { owner?: string; chmod?: string; chown?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File path |
| `owner` | query | Create-time owner (user[:group]/uid[:gid]) for newly-created destination parent directories on a JSON-body move_to. Requires the deployment to have enabled chown and to permit the owner you name; cannot be root. The moved item keeps its own owner. A filesystem that gives every new folder an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. |
| `chmod` | query | Set file permissions using octal mode value (e.g., ?chmod=755) |
| `chown` | query | Set file ownership (e.g., ?chown=user:group or ?chown=user) |

**Body:** `MoveRequest | RenameRequest`

**HTTP:** `PATCH /api/v1/files/{path}`
**CLI:** `hoody files update <path>`

---

#### `upload` — Upload or append file

```typescript
client.files.upload(path: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options?: { backend?: string; append?: boolean | ""; chmod?: string; owner?: string; expectedLength?: string; ifMatch?: string; ifNoneMatch?: string; ifUnmodifiedSince?: string; contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `backend` | query | Backend ID for remote upload |
| `append` | query | Append body to end of existing file (create if missing) instead of overwriting. `true` and `1` mean the same as no value, `false` and `0` an upload that does not append; any other value is refused with 400 and nothing is written |
| `chmod` | query | Permission bits the local file ends with, in octal (`644`, `0600`, `0o755`, `000`), whatever the server's umask; the response gives them in `mode`, read back from the file. Where the filesystem keeps no permission bits of its own (a mount of a remote storage without them), the upload is answered 409 PERMISSIONS_NOT_APPLIED instead: nothing is changed when the bits asked for are narrower than the file's, and otherwise the body is written whole under the file's bits. Requires both upload and chmod to be enabled (403 otherwise). setuid, setgid and sticky bits are refused, as are values above 777. Refused with 400 together with `backend` or `append`, and when the path names something other than a regular file (a directory, a pipe, a device, a socket). Each of these refusals comes before the body is read: nothing is created or changed. |
| `owner` | query | Create-time owner (user[:group]/uid[:gid]) for a newly-created file. Requires the deployment to have enabled chown and to permit the owner you name; refuses root. Overwrites/appends to an existing file preserve its owner. A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → server default. |
| `ifMatch` | header `If-Match` | Local files only; with backend it is refused with 400. Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. |
| `ifNoneMatch` | header `If-None-Match` | Local files only; with backend it is refused with 400. '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. |
| `ifUnmodifiedSince` | header `If-Unmodified-Since` | Local files only; with backend it is refused with 400. Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. |

**Parameters described under `append`:** `expectedLength`.

**HTTP:** `PUT /api/v1/files/{path}`
**CLI:** `hoody files upload <path>`

---

#### `whoami` — Check authentication status

```typescript
client.files.whoami(path: string)
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `CHECKAUTH /{path}`
**CLI:** `hoody files whoami <path>`

---

#### `writeChunk` — File operations

```typescript
client.files.writeChunk(path: string, data?: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array>, options?: { ifMatch?: string; ifNoneMatch?: string; ifUnmodifiedSince?: string; contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `ifMatch` | header `If-Match` | Writes of content (X-Update-Range) only. Write only if the file has this ETag (the one a download of it answers with; a weak ETag never matches), or with '*' only if a file exists at the path. Otherwise 412 and nothing is written or created. |
| `ifNoneMatch` | header `If-None-Match` | Writes of content (X-Update-Range) only. '*' writes only if nothing exists at the path (create only); a tag writes only if the file does not have that ETag. Otherwise 412 and nothing is written. |
| `ifUnmodifiedSince` | header `If-Unmodified-Since` | Writes of content (X-Update-Range) only. Without If-Match, write only if the file has not changed since this HTTP date. Otherwise 412 and nothing is written. |

**Body:** Raw bytes (`Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array>`), nothing else. The method sends `X-Update-Range: append` itself.

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `PATCH /{path}`
**CLI:** `hoody files chunks write <path>`

---

#### `zip` — Download directory as ZIP

```typescript
client.files.zip(directory: string, options?: { zip?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `zip` | query | Selects this operation: send zip with no value. It is part of the route, not an option. |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /{directory}?zip`
**CLI:** `hoody files zip <directory>`

---

#### `classify` — SDK helper

```typescript
client.files.classify(filepath: string)
```

**Returns:** `'renderable' | 'binary' | 'text'`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `getUrl` — SDK helper

```typescript
client.files.getUrl(absPath: string, options?: { download?: '' }, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string })
```

**Returns:** `string`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `getZipUrl` — URL that downloads a directory as a zip (the URL of `zip`, without sending the request).

```typescript
client.files.getZipUrl(directory: string, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string })
```

**Returns:** `string`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `list` — List a directory as JSON: `files.ui.getPage(path, { json: '' })`.

```typescript
client.files.list(path: string, options?: { simple?: boolean | ""; sort?: "name" | "mtime" | "size"; order?: "asc" | "desc"; hash?: boolean | ""; sha256?: boolean | ""; base64?: boolean | ""; edit?: boolean | ""; view?: boolean | ""; download?: "" | "1" | "true"; contentType?: string; history?: boolean | ""; at?: string; revision?: number; diff?: boolean | ""; from_seq?: number; from_ts?: string; to_seq?: number; to_ts?: string; after_id?: number; limit?: number; colorScheme?: "light" | "dark" | "system"; font?: "ibm-plex-mono" | "cascadia-code" | "fira-code" | "hack" | "inconsolata" | "intel-one-mono" | "iosevka" | "jetbrains-mono" | "meslo-lgs" | "roboto-mono" | "source-code-pro" | "ubuntu-mono"; fontSize?: number; embedderOrigin?: string; chromeless?: boolean; borderless?: boolean; hideHeader?: boolean; hideSidebar?: boolean; hidePreview?: boolean; hideFooter?: boolean; embedBg?: "transparent" }, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<FilesUiGetPageResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `readText` — Read a file as text (UTF-8).

```typescript
client.files.readText(path: string, options?: FilesReadOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<string>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `readJson` — Read a file and parse it as JSON.

```typescript
client.files.readJson<T = unknown>(path: string, options?: FilesReadOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<T>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `readBytes` — Read a file as bytes.

```typescript
client.files.readBytes(path: string, options?: FilesReadOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string })
```

**Returns:** `Promise<Uint8Array>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.files.backends` (54) — Backend management - connect, list, test, and disconnect remote cloud storage backends

#### `createAzureblob` — Connect to azureblob backend

```typescript
client.files.backends.createAzureblob(data: FilesBackendsCreateAzureblobRequest)
```

**Body:** `{ access_tier: string="", account: string="", archive_tier_delete: bool=false, chunk_size: string="4194304", client_certificate_password: string="", client_id: string="", client_secret: string="", client_send_certificate_chain: bool=false, copy_concurrency: int=512, copy_cutoff: string="8388608", copy_total_concurrency: int=0, decompress: bool=false, delete_snapshots: "" | "include" | "only"="", description: string="", directory_markers: bool=false, disable_checksum: bool=false, disable_instance_discovery: bool=false, encoding: string="21078018", endpoint: string="", env_auth: false=false, hns: string="unset", key: string="", list_chunk: int=5000, list_parallelism: int=0, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, msi_client_id: string="", msi_mi_res_id: string="", msi_object_id: string="", no_check_container: bool=false, no_head_object: bool=false, password: string="", public_access: string="", sas_url: string="", tenant: string="", upload_concurrency: int=16, upload_cutoff: string="", use_arrow_list: bool=false, use_az: false=false, use_copy_blob: bool=true, use_emulator: false=false, use_msi: false=false, username: string="" }`

- azureblob backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/azureblob`
**CLI:** `hoody files backends azureblob create`

---

#### `createAzurefiles` — Connect to azurefiles backend

```typescript
client.files.backends.createAzurefiles(data: FilesBackendsCreateAzurefilesRequest)
```

**Body:** `{ account: string="", chunk_size: string="4194304", client_certificate_password: string="", client_id: string="", client_secret: string="", client_send_certificate_chain: bool=false, description: string="", disable_instance_discovery: bool=false, encoding: string="54634382", endpoint: string="", env_auth: false=false, key: string="", max_stream_size: string="10737418240", msi_client_id: string="", msi_mi_res_id: string="", msi_object_id: string="", password: string="", sas_url: string="", share_name: string="", tenant: string="", upload_concurrency: int=16, use_az: false=false, use_emulator: false=false, use_msi: false=false, username: string="" }`

- azurefiles backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `env_auth` — Runtime credentials are not available: leave env_auth false (true is refused with 400) and send the credentials in the request.
- `share_name` — Azure Files Share Name. This is required and is the name of the share to access.
- `use_az` — Azure CLI authentication is not available: leave use_az false (true is refused with 400).
- `use_emulator` — The storage emulator is not available: leave use_emulator false (true is refused with 400).
- `use_msi` — Managed identity authentication is not available: leave use_msi false (true is refused with 400).

**HTTP:** `POST /api/v1/backends/azurefiles`
**CLI:** `hoody files backends azurefiles create`

---

#### `createB2` — Connect to b2 backend

```typescript
client.files.backends.createB2(data: FilesBackendsCreateB2Request)
```

**Body:** `{ account*: string="", chunk_size: string="100663296", copy_cutoff: string="4294967296", description: string="", disable_checksum: bool=false, download_auth_duration: int=604800, download_url: string="", encoding: string="50438146", endpoint: string="", hard_delete: bool=false, key*: string="", lifecycle: int=0, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_base64: string="", sse_customer_key_md5: string="", test_mode: string="", upload_concurrency: int=4, upload_cutoff: string="209715200", version_at: string="0001-01-01T00:00:00Z", versions: bool=false }`

- b2 backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/b2`
**CLI:** `hoody files backends b2 create --account <account> --key <key>`

---

#### `createBox` — Connect to box backend

```typescript
client.files.backends.createBox(data: FilesBackendsCreateBoxRequest)
```

**Body:** `{ access_token: string="", auth_url: string="", box_sub_type: string="user", client_credentials: bool=false, client_id: string="", client_secret: string="", commit_retries: int=100, description: string="", encoding: string="52535298", impersonate: string="", list_chunk: int=1000, owned_by: string="", root_folder_id: string="0", token: string="", token_url: string="", upload_cutoff: string="52428800" }`

- box backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `token` — … Needed to connect: the connection lists the remote's root before it is kept, which needs a token. client_id and client_secret are needed only when the token was made with your own OAuth client.

**HTTP:** `POST /api/v1/backends/box`
**CLI:** `hoody files backends box create`

---

#### `createCloudinary` — Connect to cloudinary backend

```typescript
client.files.backends.createCloudinary(data: FilesBackendsCreateCloudinaryRequest)
```

**Body:** `{ adjust_media_files_extensions: bool=true, api_key*: string="", api_secret*: string="", cloud_name*: string="", description: string="", encoding: string="52543246", eventually_consistent_delay: int=0, media_extensions: string="3ds,3g2,3gp,ai,arw,avi,avif,bmp,bw,cr2,cr3,djvu,dng,eps3,fbx,flif,flv,gif,glb,gltf,hdp,heic,heif,ico,indd,jp2,jpe,jpeg,jpg,jxl,jxr,m2ts,mov,mp4,mpeg,mts,mxf,obj,ogv,pdf,ply,png,psd,svg,tga,tif,tiff,ts,u3ma,usdz,wdp,webm,webp,wmv", upload_prefix: string="", upload_preset: string="" }`

- cloudinary backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/cloudinary`
**CLI:** `hoody files backends cloudinary create --cloud-name <cloud-name> --api-key <api-key> --api-secret <api-secret>`

---

#### `createDrive` — Connect to drive backend

```typescript
client.files.backends.createDrive(data: FilesBackendsCreateDriveRequest)
```

**Body:** `{ acknowledge_abuse: bool=false, allow_import_name_change: bool=false, alternate_export: bool=false, auth_owner_only: bool=false, auth_url: string="", chunk_size: string="8388608", client_credentials: bool=false, client_id: string="", client_secret: string="", copy_shortcut_content: bool=false, description: string="", disable_http2: bool=true, encoding: string="16777216", env_auth: false=false, export_formats: string="docx,xlsx,pptx,svg", fast_list_bug_fix: bool=true, formats: string="", impersonate: string="", import_formats: string="", keep_revision_forever: bool=false, list_chunk: int=1000, metadata_enforce_expansive_access: bool=false, metadata_labels: string="0", metadata_owner: string="1", metadata_permissions: string="0", pacer_burst: int=100, pacer_min_sleep: int=0, resource_key: string="", root_folder_id: string="", scope: string="", server_side_across_configs: bool=false, service_account_credentials: string="", shared_with_me: bool=false, show_all_gdocs: bool=false, size_as_quota: bool=false, skip_checksum_gphotos: bool=false, skip_dangling_shortcuts: bool=false, skip_gdocs: bool=false, skip_shortcuts: bool=false, starred_only: bool=false, stop_on_download_limit: bool=false, stop_on_upload_limit: bool=false, team_drive: string="", token: string="", token_url: string="", trashed_only: bool=false, upload_cutoff: string="8388608", use_created_date: bool=false, use_shared_date: bool=false, use_trash: bool=true, v2_download_min_size: string="-1" }`

- drive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/drive`
**CLI:** `hoody files backends drive create`

---

#### `createDropbox` — Connect to dropbox backend

```typescript
client.files.backends.createDropbox(data: FilesBackendsCreateDropboxRequest)
```

**Body:** `{ auth_url: string="", batch_commit_timeout: int=600, batch_mode: string="sync", batch_size: int=0, batch_timeout: int=0, chunk_size: string="50331648", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="52469762", export_formats: string="html,md", impersonate: string="", impersonate_admin: string="", pacer_min_sleep: int=0, root_namespace: string="", shared_files: bool=false, shared_folders: bool=false, show_all_exports: bool=false, skip_exports: bool=false, skip_shared_folders: bool=false, skip_unowned_folders: bool=false, token: string="", token_url: string="" }`

- dropbox backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/dropbox`
**CLI:** `hoody files backends dropbox create`

---

#### `createFichier` — Connect to fichier backend

```typescript
client.files.backends.createFichier(data: FilesBackendsCreateFichierRequest)
```

**Body:** `{ api_key: string="", cdn: bool=false, description: string="", encoding: string="52666494", file_password: string="", folder_password: string="", shared_folder: string="" }`

- fichier backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/fichier`
**CLI:** `hoody files backends fichier create`

---

#### `createFilefabric` — Connect to filefabric backend

```typescript
client.files.backends.createFilefabric(data: FilesBackendsCreateFilefabricRequest)
```

**Body:** `{ description: string="", encoding: string="50429954", permanent_token: string="", root_folder_id: string="", token: string="", token_expiry: string="", url*: string="", version: string="" }`

- filefabric backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/filefabric`
**CLI:** `hoody files backends filefabric create --url <url>`

---

#### `createFilescom` — Connect to filescom backend

```typescript
client.files.backends.createFilescom(data: FilesBackendsCreateFilescomRequest)
```

**Body:** `{ api_key: string="", description: string="", encoding: string="60923906", password: string="", site: string="", username: string="" }`

- filescom backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/filescom`
**CLI:** `hoody files backends filescom create`

---

#### `createFtp` — Connect to ftp backend

```typescript
client.files.backends.createFtp(data: FilesBackendsCreateFtpRequest)
```

**Body:** `{ allow_insecure_tls_ciphers: bool=false, ask_password: bool=false, close_timeout: int=60, concurrency: int=0, description: string="", disable_epsv: bool=false, disable_mlsd: bool=false, disable_tls13: bool=false, disable_utf8: bool=false, encoding: string="35749890", explicit_tls: bool=false, force_list_hidden: bool=false, host*: string="", http_proxy: string="", idle_timeout: int=60, no_check_upload: bool=false, pass: string="", port: int=21, shut_timeout: int=60, socks_proxy: string="", tls: bool=false, tls_cache_size: int=32, user: string, writing_mdtm: bool=false }`

- ftp backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `ask_password` — Password prompting is unavailable. Leave ask_password false and supply pass when the server requires a password.
- `explicit_tls` — Use Explicit FTPS (FTP over TLS). When using explicit FTP over TLS the client explicitly requests security from the server in order to upgrade a plain text connection to an encrypted one. Cannot be used in combination with implicit FTPS.
- `tls` — Use Implicit FTPS (FTP over TLS). When using implicit FTP over TLS the client connects using TLS right from the start which breaks compatibility with non-TLS-aware servers. This is usually served over port 990 rather than port 21. Cannot be used in combination with explicit FTPS.

**HTTP:** `POST /api/v1/backends/ftp`
**CLI:** `hoody files backends ftp create --host <host>`

---

#### `createGofile` — Connect to gofile backend

```typescript
client.files.backends.createGofile(data: FilesBackendsCreateGofileRequest)
```

**Body:** `{ access_token: string="", account_id: string="", description: string="", encoding: string="323331982", list_chunk: int=1000, root_folder_id: string="" }`

- gofile backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/gofile`
**CLI:** `hoody files backends gofile create`

---

#### `createGoogleCloudStorage` — Connect to google cloud storage backend

```typescript
client.files.backends.createGoogleCloudStorage(data: FilesBackendsCreateGoogleCloudStorageRequest)
```

**Body:** `{ access_token: string="", anonymous: bool=false, auth_url: string="", bucket_acl: string="", bucket_policy_only: bool=false, client_credentials: bool=false, client_id: string="", client_secret: string="", decompress: bool=false, description: string="", directory_markers: bool=false, encoding: string="50348034", endpoint: string="", env_auth: false=false, location: string="", no_check_bucket: bool=false, object_acl: string="", project_number: string="", service_account_credentials: string="", storage_class: string="", token: string="", token_url: string="", user_project: string="" }`

- google cloud storage backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `access_token` — Short-lived access token. Leave blank normally. Needed only if you want use short-lived access token instead of interactive login.
- `env_auth` — Runtime credentials are not available: leave env_auth false (true is refused with 400) and send the credentials in the request.
- `project_number` — Project number. Optional - needed only for list/create/delete buckets - see your developer console.
- `service_account_credentials` — Service Account Credentials JSON blob. Leave blank normally. Needed only if you want use SA instead of interactive login.
- `user_project` — User project. Optional - needed only for requester pays.

**HTTP:** `POST /api/v1/backends/google-cloud-storage`
**CLI:** `hoody files backends googlecloudstorage create`

---

#### `createGooglePhotos` — Connect to google photos backend

```typescript
client.files.backends.createGooglePhotos(data: FilesBackendsCreateGooglePhotosRequest)
```

**Body:** `{ auth_url: string="", batch_commit_timeout: int=600, batch_mode: string="sync", batch_size: int=0, batch_timeout: int=0, client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50348034", include_archived: bool=false, proxy: string="", read_only: bool=false, read_size: bool=false, start_year: int=2000, token: string="", token_url: string="" }`

- google photos backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/google-photos`
**CLI:** `hoody files backends googlephotos create`

---

#### `createHdfs` — Connect to hdfs backend

```typescript
client.files.backends.createHdfs(data: FilesBackendsCreateHdfsRequest)
```

**Body:** `{ data_transfer_protection: string="", description: string="", encoding: string="50430082", namenode*: string="", username: string="" }`

- hdfs backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `data_transfer_protection` — Kerberos data transfer protection: authentication|integrity|privacy. Specifies whether or not authentication, data signature integrity checks, and wire encryption are required when communicating with the datanodes. … Used only with KERBEROS enabled.

**HTTP:** `POST /api/v1/backends/hdfs`
**CLI:** `hoody files backends hdfs create --namenode <namenode>`

---

#### `createHidrive` — Connect to hidrive backend

```typescript
client.files.backends.createHidrive(data: FilesBackendsCreateHidriveRequest)
```

**Body:** `{ auth_url: string="", chunk_size: string="50331648", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", disable_fetching_member_count: bool=false, encoding: string="33554434", endpoint: string="https://api.hidrive.strato.com/2.1", root_prefix: string="/", scope_access: string="rw", scope_role: string="user", token: string="", token_url: string="", upload_concurrency: int=4, upload_cutoff: string="100663296" }`

- hidrive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/hidrive`
**CLI:** `hoody files backends hidrive create`

---

#### `createHttp` — Connect to http backend

```typescript
client.files.backends.createHttp(data: FilesBackendsCreateHttpRequest)
```

**Body:** `{ description: string="", headers: string="", no_escape: bool=false, no_head: bool=false, no_head_size: string="-1", no_head_time: string="0001-01-01T00:00:00Z", no_slash: bool=false, url*: string="" }`

- http backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `headers` — Set HTTP headers for all transactions. … When headers are set, a redirect from https to http is refused as it would send them in cleartext.
- `no_head_size` — Set the reported file size for `no_head`. … Set this option to a non-negative value to report that size for every file, including 0. …

**HTTP:** `POST /api/v1/backends/http`
**CLI:** `hoody files backends http create --url <url>`

---

#### `createIclouddrive` — Connect to iclouddrive backend

```typescript
client.files.backends.createIclouddrive(data: FilesBackendsCreateIclouddriveRequest)
```

**Body:** `{ apple_id*: string="", client_id: string="d39ba9916b7251055b22c7f910e2ea796ee65e98b2ddecea8f5dde8d9d1a815d", cookies: string="", description: string="", encoding: string="50438146", password*: string="", service: string="drive", trust_token: string="" }`

- iclouddrive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/iclouddrive`
**CLI:** `hoody files backends iclouddrive create --apple-id <apple-id> --password <password>`

---

#### `createImagekit` — Connect to imagekit backend

```typescript
client.files.backends.createImagekit(data: FilesBackendsCreateImagekitRequest)
```

**Body:** `{ description: string="", encoding: string="117553486", endpoint*: string="", only_signed: bool=false, private_key*: string="", public_key*: string="", upload_tags: string="", versions: bool=false }`

- imagekit backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/imagekit`
**CLI:** `hoody files backends imagekit create --endpoint <endpoint> --public-key <public-key> --private-key <private-key>`

---

#### `createInternetarchive` — Connect to internetarchive backend

```typescript
client.files.backends.createInternetarchive(data: FilesBackendsCreateInternetarchiveRequest)
```

**Body:** `{ access_key_id: string="", description: string="", disable_checksum: bool=true, encoding: string="50446342", endpoint: string="https://s3.us.archive.org", front_endpoint: string="https://archive.org", item_derive: bool=true, item_metadata: string="", secret_access_key: string="", wait_archive: int=0 }`

- internetarchive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/internetarchive`
**CLI:** `hoody files backends internetarchive create`

---

#### `createJottacloud` — Connect to jottacloud backend

```typescript
client.files.backends.createJottacloud(data: FilesBackendsCreateJottacloudRequest)
```

**Body:** `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50435982", hard_delete: bool=false, md5_memory_limit: string="10485760", no_versions: bool=false, token: string="", token_url: string="", trashed_only: bool=false, upload_resume_limit: string="10485760" }`

- jottacloud backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `md5_memory_limit` — Files bigger than this will be cached on disk to calculate the MD5 if required.

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/jottacloud`
**CLI:** `hoody files backends jottacloud create`

---

#### `createKoofr` — Connect to koofr backend

```typescript
client.files.backends.createKoofr(data: FilesBackendsCreateKoofrRequest)
```

**Body:** `{ description: string="", encoding: string="50438146", endpoint*: string="", mountid: string="", password*: string="", provider: string="", setmtime: bool=true, user*: string="" }`

- koofr backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/koofr`
**CLI:** `hoody files backends koofr create --endpoint <endpoint> --user <user> --password <password>`

---

#### `createLinkbox` — Connect to linkbox backend

```typescript
client.files.backends.createLinkbox(data: FilesBackendsCreateLinkboxRequest)
```

**Body:** `{ description: string="", email*: string="", password*: string="", token*: string="", web_token: string="" }`

- linkbox backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/linkbox`
**CLI:** `hoody files backends linkbox create --backend-token <backend-token> --email <email> --password <password>`

---

#### `createMailru` — Connect to mailru backend

```typescript
client.files.backends.createMailru(data: FilesBackendsCreateMailruRequest)
```

**Body:** `{ auth_url: string="", check_hash: bool=true, client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50440078", pass*: string="", speedup_enable: bool=true, speedup_file_patterns: string="*.mkv,*.avi,*.mp4,*.mp3,*.zip,*.gz,*.rar,*.pdf", speedup_max_disk: string="3221225472", speedup_max_memory: string="33554432", token: string="", token_url: string="", user*: string="", user_agent: string="" }`

- mailru backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `pass` — Password. This must be an app password - Hoody will not work with your normal password. See the Configuration section in the docs for how to make an app password.
- `speedup_enable` — Skip full upload if there is another file with same data hash. … Please note that Hoody may need local memory and disk space to calculate content hash in advance and decide whether full upload is required. …

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/mailru`
**CLI:** `hoody files backends mailru create --user <user> --pass <pass>`

---

#### `createMega` — Connect to mega backend

```typescript
client.files.backends.createMega(data: FilesBackendsCreateMegaRequest)
```

**Body:** `{ 2fa: string="", debug: bool=false, description: string="", encoding: string="50331650", hard_delete: bool=false, master_key: string="", pass: string="", password: string, session_id: string="", use_https: bool=false, user*: string="" } (at least one of: pass | password required)`

- mega backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `password` — Another name for pass. An empty value is ignored; a value that differs from a non-empty pass is refused with 400.

**HTTP:** `POST /api/v1/backends/mega`
**CLI:** `hoody files backends mega create --user <user>`

---

#### `createNetstorage` — Connect to netstorage backend

```typescript
client.files.backends.createNetstorage(data: FilesBackendsCreateNetstorageRequest)
```

**Body:** `{ account*: string="", description: string="", host*: string="", protocol: string="https", secret*: string="" }`

- netstorage backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/netstorage`
**CLI:** `hoody files backends netstorage create --host <host> --account <account> --secret <secret>`

---

#### `createOnedrive` — Connect to onedrive backend

```typescript
client.files.backends.createOnedrive(data: FilesBackendsCreateOnedriveRequest)
```

**Body:** `{ access_scopes: string="Files.Read Files.ReadWrite Files.Read.All Files.ReadWrite.All Sites.Read.All offline_access", auth_url: string="", av_override: bool=false, chunk_size: string="10485760", client_credentials: bool=false, client_id: string="", client_secret: string="", delta: bool=false, description: string="", disable_site_permission: bool=false, drive_id: string="", drive_type: string="", encoding: string="57386894", expose_onenote_files: bool=false, hard_delete: bool=false, hash_type: string="auto", link_password: string="", link_scope: string="anonymous", link_type: string="view", list_chunk: int=1000, metadata_permissions: string="0", no_versions: bool=false, region: string="global", root_folder_id: string="", server_side_across_configs: bool=false, tenant: string="", tenant_api_version: string="v2.0", tenant_url: string="", token: string="", token_url: string="", upload_cutoff: string="-1" }`

- onedrive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/onedrive`
**CLI:** `hoody files backends onedrive create`

---

#### `createOpendrive` — Connect to opendrive backend

```typescript
client.files.backends.createOpendrive(data: FilesBackendsCreateOpendriveRequest)
```

**Body:** `{ access: string="private", chunk_size: string="10485760", description: string="", encoding: string="62007182", password*: string="", username*: string="" }`

- opendrive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/opendrive`
**CLI:** `hoody files backends opendrive create --username <username> --password <password>`

---

#### `createOracleobjectstorage` — Connect to oracleobjectstorage backend

```typescript
client.files.backends.createOracleobjectstorage(data: FilesBackendsCreateOracleobjectstorageRequest)
```

**Body:** `{ attempt_resume_upload: bool=false, chunk_size: string="5242880", compartment: string="", copy_cutoff: string="4999610368", copy_timeout: int=60, decompress: bool=false, description: string="", disable_checksum: bool=false, encoding: string="50348034", endpoint: string="", leave_parts_on_error: bool=false, max_upload_parts: int=10000, namespace*: string="", no_check_bucket: bool=false, provider*: "no_auth"="no_auth", region*: string="", sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_sha256: string="", sse_kms_key_id: string="", storage_tier: string="Standard", upload_concurrency: int=10, upload_cutoff: string="209715200" }`

- oracleobjectstorage backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/oracleobjectstorage`
**CLI:** `hoody files backends oracleobjectstorage create --provider <provider> --namespace <namespace> --region <region>`

---

#### `createPcloud` — Connect to pcloud backend

```typescript
client.files.backends.createPcloud(data: FilesBackendsCreatePcloudRequest)
```

**Body:** `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438146", hostname: string="api.pcloud.com", password: string="", root_folder_id: string="d0", token: string="", token_url: string="", username: string="" }`

- pcloud backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `username` — Your pcloud username. This is only required when you want to use the cleanup command. Due to a bug in the pcloud API the required API does not support OAuth authentication so we have to rely on user password authentication for it.

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/pcloud`
**CLI:** `hoody files backends pcloud create`

---

#### `createPikpak` — Connect to pikpak backend

```typescript
client.files.backends.createPikpak(data: FilesBackendsCreatePikpakRequest)
```

**Body:** `{ chunk_size: string="5242880", description: string="", device_id: string="", encoding: string="56829838", hash_memory_limit: string="10485760", no_media_link: bool=false, pass: string="", root_folder_id: string="", trashed_only: bool=false, upload_concurrency: int=4, upload_cutoff: string="209715200", use_trash: bool=true, user: string="", user_agent: string="Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0" }`

- pikpak backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `hash_memory_limit` — Files bigger than this will be cached on disk to calculate hash if required. Files of unknown size are always cached on disk.

**HTTP:** `POST /api/v1/backends/pikpak`
**CLI:** `hoody files backends pikpak create`

---

#### `createPixeldrain` — Connect to pixeldrain backend

```typescript
client.files.backends.createPixeldrain(data: FilesBackendsCreatePixeldrainRequest)
```

**Body:** `{ api_key: string="", api_url: string="https://pixeldrain.com/api", description: string="", root_folder_id: string="me" }`

- pixeldrain backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/pixeldrain`
**CLI:** `hoody files backends pixeldrain create`

---

#### `createPremiumizeme` — Connect to premiumizeme backend

```typescript
client.files.backends.createPremiumizeme(data: FilesBackendsCreatePremiumizemeRequest)
```

**Body:** `{ api_key: string="", auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438154", token: string="", token_url: string="" }`

- premiumizeme backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/premiumizeme`
**CLI:** `hoody files backends premiumizeme create`

---

#### `createProtondrive` — Connect to protondrive backend

```typescript
client.files.backends.createProtondrive(data: FilesBackendsCreateProtondriveRequest)
```

**Body:** `{ 2fa: string="", app_version: string="", client_access_token: string="", client_refresh_token: string="", client_salted_key_pass: string="", client_uid: string="", description: string="", enable_caching: bool=true, encoding: string="52559874", mailbox_password: string="", original_file_size: bool=true, otp_secret_key: string="", password: string="", replace_existing_draft: bool=false, username: string="" }`

- protondrive backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/protondrive`
**CLI:** `hoody files backends protondrive create`

---

#### `createPutio` — Connect to putio backend

```typescript
client.files.backends.createPutio(data: FilesBackendsCreatePutioRequest)
```

**Body:** `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50438146", token: string="", token_url: string="" }`

- putio backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/putio`
**CLI:** `hoody files backends putio create`

---

#### `createQingstor` — Connect to qingstor backend

```typescript
client.files.backends.createQingstor(data: FilesBackendsCreateQingstorRequest)
```

**Body:** `{ access_key_id: string="", chunk_size: string="4194304", connection_retries: int=3, description: string="", encoding: string="16842754", endpoint: string="", env_auth: false=false, secret_access_key: string="", upload_concurrency: int=1, upload_cutoff: string="209715200", zone: string="" }`

- qingstor backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `env_auth` — Runtime credentials are not available: leave env_auth false (true is refused with 400) and send the credentials in the request.

**HTTP:** `POST /api/v1/backends/qingstor`
**CLI:** `hoody files backends qingstor create`

---

#### `createQuatrix` — Connect to quatrix backend

```typescript
client.files.backends.createQuatrix(data: FilesBackendsCreateQuatrixRequest)
```

**Body:** `{ api_key*: string="", description: string="", effective_upload_time: string="4s", encoding: string="50438146", hard_delete: bool=false, host*: string="", maximal_summary_chunk_size: string="100000000", minimal_chunk_size: string="10000000", skip_project_folders: bool=false }`

- quatrix backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/quatrix`
**CLI:** `hoody files backends quatrix create --api-key <api-key> --host <host>`

---

#### `createS3` — Connect to s3 backend

```typescript
client.files.backends.createS3(data: FilesBackendsCreateS3Request)
```

**Body:** `{ access_key_id: string="", acl: string="", bucket_acl: string="", bucket_object_lock_enabled: bool=false, bypass_governance_retention: bool=false, chunk_size: string="5242880", copy_cutoff: string="4999610368", decompress: bool=false, description: string="", directory_bucket: bool=false, directory_markers: bool=false, disable_checksum: bool=false, disable_http2: bool=false, download_url: string="", encoding: string="50331650", endpoint: string="", env_auth: false=false, force_path_style: bool=true, ibm_api_key: string="", ibm_iam_endpoint: string="", ibm_resource_instance_id: string="", leave_parts_on_error: bool=false, list_chunk: int=1000, list_url_encode: string="unset", list_version: int=0, list_versions_oldest_first: string="unset", location_constraint: string="", max_upload_parts: int=10000, memory_pool_flush_time: int=60, memory_pool_use_mmap: bool=false, might_gzip: string="unset", no_check_bucket: bool=false, no_head: bool=false, no_head_object: bool=false, no_system_metadata: bool=false, object_lock_legal_hold_status: string="", object_lock_mode: string="", object_lock_retain_until_date: string="", object_lock_set_after_upload: bool=false, object_lock_supported: string="unset", provider: string="", region: string="", requester_pays: bool=false, role_arn: string="", role_external_id: string="", role_session_duration: string="", role_session_name: string="", sdk_log_mode: string="0", secret_access_key: string="", server_side_encryption: string="", session_token: string="", sign_accept_encoding: string="unset", sse_customer_algorithm: string="", sse_customer_key: string="", sse_customer_key_base64: string="", sse_customer_key_md5: string="", sse_kms_key_id: string="", storage_class: string="", sts_endpoint: string="", upload_concurrency: int=4, upload_cutoff: string="209715200", use_accelerate_endpoint: bool=false, use_accept_encoding_gzip: string="unset", use_already_exists: string="unset", use_arn_region: bool=false, use_data_integrity_protections: string="unset", use_dual_stack: bool=false, use_multipart_etag: string="unset", use_multipart_uploads: string="unset", use_presigned_request: bool=false, use_unsigned_payload: string="unset", use_x_id: string="unset", v2_auth: bool=false, version_at: string="0001-01-01T00:00:00Z", version_deleted: bool=false, versions: bool=false }`

- s3 backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/s3`
**CLI:** `hoody files backends s3 create --access-key-id <access-key-id> --secret-access-key <secret-access-key>`

---

#### `createSeafile` — Connect to seafile backend

```typescript
client.files.backends.createSeafile(data: FilesBackendsCreateSeafileRequest)
```

**Body:** `{ 2fa: bool=false, auth_token: string="", create_library: bool=false, description: string="", encoding: string="50405386", library: string="", library_key: string="", pass: string="", url*: string="", user: string="" }`

- seafile backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/seafile`
**CLI:** `hoody files backends seafile create --url <url>`

---

#### `createSftp` — Connect to sftp backend

```typescript
client.files.backends.createSftp(data: FilesBackendsCreateSftpRequest)
```

**Body:** `{ ask_password: bool=false, chunk_size: string="32768", ciphers: string="", concurrency: int=64, connections: int=0, copy_is_hardlink: bool=false, description: string="", disable_concurrent_reads: bool=false, disable_concurrent_writes: bool=false, disable_hashcheck: bool=false, encoding: string="33554434", hashes: string="", host*: string="", host_key_algorithms: string="", host_keys: string="", http_proxy: string="", idle_timeout: int=60, key: string, key_exchange: string="", key_file_pass: string="", key_pem: string="", macs: string="", multithread_upload: bool=false, pass: string="", passphrase: string, password: string, path_override: string="", pin_host_key: bool=false, port: int=22, pubkey: string="", set_env: string="", set_modtime: bool=true, shell_type: string="", skip_links: bool=false, socks_proxy: string="", subsystem: string="sftp", use_fstat: bool=false, use_insecure_cipher: bool=false, user*: string }`

- … Requires host, user, and one of pass, password, key_pem or key (the PEM itself; real line breaks are accepted). Credentials kept on the server, such as a key file or an ssh-agent, cannot be used. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/sftp`
**CLI:** `hoody files backends sftp create --host <host> --user <user> --pass <pass>` (or `--key <key>` instead of `--pass`: one of them is required)

---

#### `createSharefile` — Connect to sharefile backend

```typescript
client.files.backends.createSharefile(data: FilesBackendsCreateSharefileRequest)
```

**Body:** `{ auth_url: string="", chunk_size: string="67108864", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="57091982", endpoint: string="", root_folder_id: string="", token: string="", token_url: string="", upload_cutoff: string="134217728" }`

- sharefile backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `chunk_size` — Upload chunk size. Must a power of 2 >= 256k. Making this larger will improve performance, but note that each chunk is buffered in memory one per transfer. Reducing this will reduce memory usage but decrease performance.

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/sharefile`
**CLI:** `hoody files backends sharefile create`

---

#### `createSia` — Connect to sia backend

```typescript
client.files.backends.createSia(data: FilesBackendsCreateSiaRequest)
```

**Body:** `{ api_password: string="", api_url*: string, description: string="", encoding: string="50436354", user_agent: string="Sia-Agent" }`

- sia backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `api_url` — Sia daemon API URL, like http://sia.daemon.host:9980. Note that siad must run with --disable-api-security to open API port for other hosts (not recommended). Required: there is no default, so name the Sia daemon's URL.
- `user_agent` — Siad User Agent Sia daemon requires the 'Sia-Agent' user agent by default for security

**HTTP:** `POST /api/v1/backends/sia`
**CLI:** `hoody files backends sia create --api-url <api-url>`

---

#### `createSmb` — Connect to smb backend

```typescript
client.files.backends.createSmb(data: FilesBackendsCreateSmbRequest)
```

**Body:** `{ case_insensitive: bool=true, description: string="", domain: string="WORKGROUP", encoding: string="56698766", hide_special_share: bool=true, host*: string="", idle_timeout: int=60, pass: string="", port: int=445, spn: string="", use_kerberos: false=false, user: string, workstation: string="" }`

- smb backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `use_kerberos` — Kerberos authentication is not available. The schema permits `false`; enabling this option is refused with 400.

**HTTP:** `POST /api/v1/backends/smb`
**CLI:** `hoody files backends smb create --host <host>`

---

#### `createSugarsync` — Connect to sugarsync backend

```typescript
client.files.backends.createSugarsync(data: FilesBackendsCreateSugarsyncRequest)
```

**Body:** `{ access_key_id: string="", app_id: string="", authorization: string="", authorization_expiry: string="", deleted_id: string="", description: string="", encoding: string="50397186", hard_delete: bool=false, private_access_key: string="", refresh_token: string="", root_id: string="", user: string="" }`

- sugarsync backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/sugarsync`
**CLI:** `hoody files backends sugarsync create`

---

#### `createSwift` — Connect to swift backend

```typescript
client.files.backends.createSwift(data: FilesBackendsCreateSwiftRequest)
```

**Body:** `{ application_credential_id: string="", application_credential_name: string="", application_credential_secret: string="", auth: string="", auth_token: string="", auth_version: int=0, chunk_size: string="5368709120", description: string="", domain: string="", encoding: string="16777218", endpoint_type: string="public", env_auth: false=false, fetch_until_empty_page: bool=false, key: string="", leave_parts_on_error: bool=false, no_chunk: bool=false, no_large_objects: bool=false, partial_page_fetch_threshold: int=0, region: string="", storage_policy: string="", storage_url: string="", tenant: string="", tenant_domain: string="", tenant_id: string="", use_segments_container: string="unset", user: string="", user_id: string="" }`

- swift backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/swift`
**CLI:** `hoody files backends swift create`

---

#### `createUlozto` — Connect to ulozto backend

```typescript
client.files.backends.createUlozto(data: FilesBackendsCreateUloztoRequest)
```

**Body:** `{ app_token: string="", description: string="", encoding: string="50438146", list_page_size: int=500, password: string="", root_folder_slug: string="", username: string="" }`

- ulozto backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/ulozto`
**CLI:** `hoody files backends ulozto create`

---

#### `createWebdav` — Connect to webdav backend

```typescript
client.files.backends.createWebdav(data: FilesBackendsCreateWebdavRequest)
```

**Body:** `{ auth_redirect: bool=false, bearer_token: string="", description: string="", encoding: string="", headers: string="", nextcloud_chunk_size: string="10485760", owncloud_exclude_mounts: bool=false, owncloud_exclude_shares: bool=false, pacer_min_sleep: int=0, pass: string="", url*: string="", user: string="", vendor: string="" }`

- webdav backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `auth_redirect` — Preserve authentication on redirect. … Note that enabling this also permits sending your credentials over a plaintext HTTP connection if the server redirects from HTTPS to HTTP, which Hoody otherwise refuses to do.

**HTTP:** `POST /api/v1/backends/webdav`
**CLI:** `hoody files backends webdav create --url <url>`

---

#### `createYandex` — Connect to yandex backend

```typescript
client.files.backends.createYandex(data: FilesBackendsCreateYandexRequest)
```

**Body:** `{ app_folder: bool=false, auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="50429954", hard_delete: bool=false, spoof_ua: bool=true, token: string="", token_url: string="", upload_wait: int=0 }`

- yandex backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).
- `app_folder` — … If you registered your own OAuth application with Yandex with only the "Application Folder" permission (cloud_api:disk.app_folder) instead of full disk access, then Hoody needs to address paths with the "app:/" prefix instead of the usual "disk:/" prefix, otherwise all requests fail with a 403 Forbidden error. …

**Body fields described under `createBox`:** `token`.

**HTTP:** `POST /api/v1/backends/yandex`
**CLI:** `hoody files backends yandex create`

---

#### `createZoho` — Connect to zoho backend

```typescript
client.files.backends.createZoho(data: FilesBackendsCreateZohoRequest)
```

**Body:** `{ auth_url: string="", client_credentials: bool=false, client_id: string="", client_secret: string="", description: string="", encoding: string="16875520", list_folder_burst: int=6, list_folder_limit: int=19, list_folder_window: int=60, region: string="", root_folder_id: string="", token: string="", token_url: string="", tpslimit: string="6", tpslimit_burst: int=1, upload_cutoff: string="10485760" }`

- zoho backend configuration. A field not listed here is not refused for being unknown: it goes through the same admission rules (for example, an option that uses ambient credentials, a local file or a command is refused with 400).

**HTTP:** `POST /api/v1/backends/zoho`
**CLI:** `hoody files backends zoho create`

---

#### `delete` — Disconnect backend

```typescript
client.files.backends.delete(id: string, options?: { uploads?: "keep" | "discard" })
```

| Parameter | In | Description |
|---|---|---|
| `uploads` | query | What becomes of what is not uploaded yet, both what was written on the backend's mounts and files uploaded or changed through its file API (`?backend=`): keep uploading it (`keep`) or delete it for good (`discard`; what is not uploaded yet can be the only copy; refused with 409 `UPLOADS_DISCARD_SHARED` while a mount is served by the backend's shared connection: remove those mounts first) |

**HTTP:** `DELETE /api/v1/backends/{id}`
**CLI:** `hoody files backends delete <id>`

---

#### `get` — Get backend details

```typescript
client.files.backends.get(id: string)
```

**HTTP:** `GET /api/v1/backends/{id}`
**CLI:** `hoody files backends get <id>`

---

#### `list` — List all backends

```typescript
client.files.backends.list()
```

**HTTP:** `GET /api/v1/backends`
**CLI:** `hoody files backends list`

---

#### `test` — Test backend connection

```typescript
client.files.backends.test(id: string)
```

**HTTP:** `GET /api/v1/backends/{id}/test`
**CLI:** `hoody files backends test <id>`

---

#### `update` — Update backend credentials

```typescript
client.files.backends.update(id: string, data: FilesBackendsUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Backend ID (16-character hex string) |

**Body:** `{ [key: string]: string|null }`

- … Values must be strings or null (null deletes the field). pass and password together are refused with 400. On sftp, key, passphrase and password are other names for key_pem, key_file_pass and pass, and on mega password is another name for pass, as on connect: both names of one field set to different values are refused with 400, and a null under the other name is ignored, so it removes nothing (send key_pem: null to remove a key). On s3, oracleobjectstorage and qingstor, access_key_id and secret_access_key are changed together: one without the other is refused with 400.

**HTTP:** `PUT /api/v1/backends/{id}`
**CLI:** `hoody files backends update <id> --credential <credential>`

---

### `client.files.journal` (5) — Change journal - which files were changed through Hoody Files and when, its statistics, and flushing it to disk

#### `flush` — Flush journal to disk

```typescript
client.files.journal.flush()
```

**HTTP:** `POST /api/v1/journal/flush`
**CLI:** `hoody files journal flush`

---

#### `getStats` — Get journal statistics

```typescript
client.files.journal.getStats()
```

**HTTP:** `GET /api/v1/journal/stats`
**CLI:** `hoody files journal stats`

---

#### `list` — Query journal entries

```typescript
client.files.journal.list(options?: { path?: string; op?: string; since?: string; limit?: number; after_id?: number })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | Filter entries by path prefix |
| `op` | query | Filter by operation type(s), comma-separated (e.g. 'write,delete') |
| `since` | query | Return entries at or after this time: an RFC3339 timestamp (Z or an offset, any fractional precision), or a Unix timestamp in seconds or milliseconds. A number below 100000000000 is read as seconds. Omitted or empty, no time filter applies; any other value is refused with 400. |
| `limit` | query | Maximum entries to return, from `1` to `1000`. Default `100`. A whole number from `1001` up to `18446744073709551615` is lowered to `1000` and `0` is raised to `1`; any other value (a negative number, a fraction, a larger number, or not a number) uses the default. |
| `after_id` | query | Cursor: return entries with id > after_id |

**HTTP:** `GET /api/v1/journal`
**CLI:** `hoody files journal list`

---

#### `listAll` — Query journal entries (collect all pages)

```typescript
client.files.journal.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<FilesJournalListResponse>[]>` — every item of `data.entries`, pages collected from the cursor you pass, or from where `list()` starts without one (`list()` fetches one page). `listIterator()` streams the same items instead of collecting them.  |  **HTTP:** `GET /api/v1/journal`
**CLI:** `hoody files journal list`

---

#### `listIterator` — Query journal entries (async iterator)

```typescript
client.files.journal.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<FilesJournalListResponse>, void, unknown>` — one item of `data.entries` per step, the next page fetched on demand from the cursor you pass, or from where `list()` starts without one (`list()` fetches one page).  |  **HTTP:** `GET /api/v1/journal`
**CLI:** `hoody files journal list`

---

### `client.files.downloads` (6) — Download from a URL

#### `cancel` — Cancel a running download

```typescript
client.files.downloads.cancel(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | The id listed by GET /api/v1/downloads |

**HTTP:** `DELETE /api/v1/downloads/{id}`
**CLI:** `hoody files downloads cancel <id>`

---

#### `create` — Download file from remote URL

```typescript
client.files.downloads.create(path: string, options: { id?: string; filename?: string; timeout?: number; owner: string; download?: string })  // → Promise<FilesDownloadsCreateResponse>
client.files.downloads.create(path: string, options: { id: string; filename?: string; timeout?: number; owner?: string; download?: string })  // → Promise<FilesDownloadsCreateResponse>
client.files.downloads.create(directory: string, options: { download: string; filename?: string; timeout?: number })  // → Promise<{ statusCode: number; message: string; data: { download_id: string; filename: string; message: string; path: string; sha256?: string | null; size?: number; success: true } }>
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Destination directory |
| `download` | query | Required: form 1: No; form 2: No; form 3: Yes. URL to download from |
| `filename` | query | Custom filename for downloaded file |
| `timeout` | query | Download timeout in seconds. Default and maximum: 43200 (12 hours) |
| `id` | query | Required: form 1: No; form 2: Yes; form 3: —. With download_from: the download's id, chosen by the client, so that a request sent again after a lost answer never starts it twice. A random (version 4) UUID, hyphenated; anything else is refused with 400 INVALID_PARAMETER. The request answers 202 once the download is accepted. An id a download already had, running or ended within the last 7 days, is refused with 409 DOWNLOAD_ID_EXISTS and nothing changes; GET /api/v1/downloads/{id} finds that download. When a record of the id exists but cannot be read, the request is refused with 500 and nothing starts: an id is free only when no record of it is certain. The 202 is sent once the download's record is on stable storage, so a download accepted keeps its id across a crash. The id is checked after the limit of running jobs (a 429 records nothing) and before the path is reserved (a busy path records nothing). Servers that take id list `download_client_id` in the `features` of GET /api/v1/version. |
| `owner` | query | Required: form 1: Yes; form 2: No; form 3: —. Create-time owner for newly-created inodes as user[:group] or uid[:gid]. Requires the deployment to have enabled chown, and must resolve to one of the owners it permits; refuses root (uid/gid 0). A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → the server default create owner. Applies to mkdir/extract/download_from/copy_to. |

**Returns:** see each form above  |  **HTTP:** `GET /{directory}?download` (with `owner`: `POST /api/v1/files/{path}?download_from=<download>&owner=<owner>`; with `id`: `POST /api/v1/files/{path}?download_from=<download>&id=<id>`)
**CLI:** `hoody files downloads create <directory> --download <download>`

---

#### `get` — Get one download by id

```typescript
client.files.downloads.get(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | The download's id |

**HTTP:** `GET /api/v1/downloads/{id}`

---

#### `list` — List active downloads

```typescript
client.files.downloads.list()
```

**HTTP:** `GET /api/v1/downloads`
**CLI:** `hoody files downloads list`

---

#### `listByDirectory` — List the downloads running into one directory.

```typescript
client.files.downloads.listByDirectory(directory: string, options?: { downloads?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `downloads` | query | Selects this operation: send downloads with no value. It is part of the route, not an option. |

**HTTP:** `GET /{directory}?downloads`
**CLI:** `hoody files downloads list <directory>`

---

#### `listHistory` — Download history

```typescript
client.files.downloads.listHistory(options?: { download_history?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `download_history` | query | Selects this operation: send download_history with no value. It is part of the route, not an option. |

**HTTP:** `GET /?download_history`
**CLI:** `hoody files downloads history list`

---

### `client.files.mounts` (5) — Mount management - create, list, and remove FUSE filesystem mounts for remote backends

#### `create` — Create persistent FUSE mount

```typescript
client.files.mounts.create(data: FilesMountsCreateRequest)
```

**Body:** `{ auto_deliver: bool=true, backend_id*: string, label: string, mount_path: string, vfs_config: VfsConfigPatch }`

**HTTP:** `POST /api/v1/mounts`
**CLI:** `hoody files mounts create --backend-id <backend-id>`

---

#### `delete` — Unmount filesystem

```typescript
client.files.mounts.delete(id: string, options?: { uploads?: "keep" | "wait" | "discard"; wait_seconds?: number })
```

| Parameter | In | Description |
|---|---|---|
| `uploads` | query | What becomes of what was written on the mount and is not uploaded yet: keep uploading it (`keep`), the same and wait for it (`wait`), or delete it (`discard`; refused with 409 `UPLOADS_DISCARD_SHARED` for a mount served by its backend's shared connection) |
| `wait_seconds` | query | With `uploads=wait` only: the longest the answer waits, in seconds |

**HTTP:** `DELETE /api/v1/mounts/{id}`
**CLI:** `hoody files mounts delete <id>`

---

#### `get` — Get mount details

```typescript
client.files.mounts.get(id: string)
```

**HTTP:** `GET /api/v1/mounts/{id}`
**CLI:** `hoody files mounts get <id>`

---

#### `list` — List all mounts

```typescript
client.files.mounts.list(options?: { label?: string })
```

| Parameter | In | Description |
|---|---|---|
| `label` | query | Filter mounts by label. Only mounts with this exact label will be returned. |

**HTTP:** `GET /api/v1/mounts`
**CLI:** `hoody files mounts list`

---

#### `update` — Update mount VFS configuration

```typescript
client.files.mounts.update(id: string, data: FilesMountsUpdateRequest, options?: { switch?: "wait" | "immediate" })
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Mount ID |
| `switch` | query | wait (the default): files closed before the update finish uploading before the switch. immediate: switch at once; those files upload later with the previous settings, and such an upload can replace a newer write made through the new settings. If those files cannot all be checked within 10 seconds, the update answers 409 MOUNT_BUSY and changes nothing. |

**Body:** `{ auto_deliver: bool, vfs_config: VfsConfigPatch }`

**HTTP:** `PATCH /api/v1/mounts/{id}`
**CLI:** `hoody files mounts update <id>`

---

### `client.files.archives` (4) — Archive operations - extract, preview, download directories as ZIP

#### `extract` — Extract archive

```typescript
client.files.archives.extract(path: string, options: { extract?: string; dest?: string; owner: string })  // → Promise<FilesArchivesExtractResponse>
client.files.archives.extract(archive: string, options?: { dest?: string; extract?: string })  // → Promise<{ statusCode: number; message: string; data: { destination?: string; error?: string | null; extracted_bytes?: number; extracted_files?: number; extraction_id?: string; message?: string; replaced?: string[]; replaced_count?: number; selective?: boolean; selective_path?: string | null; skipped?: { path: string; reason: string }[]; skipped_count?: number; success?: boolean } }>
```

| Parameter | In | Description |
|---|---|---|
| `extract` | query | Empty for full extraction; path for selective (e.g. "src/" or "lib/") |
| `dest` | query | Destination folder, relative to the folder holding the archive. By default, the archive's name is used with its last extension removed, and then a `.tar` left at its end removed too: `release` for `release.zip`, `release.tar.gz` or `release.tar.zip`. Absolute paths and `..` components are refused with 400. |
| `owner` | query | Required: form 1: Yes; form 2: —. Create-time owner for newly-created inodes as user[:group] or uid[:gid]. Requires the deployment to have enabled chown, and must resolve to one of the owners it permits; refuses root (uid/gid 0). A filesystem that gives every new file an owner of its own (a folder shared from another computer) keeps that one. Absent → the server default create owner. Applies to mkdir/extract/download_from/copy_to. |

**Returns:** see each form above  |  **HTTP:** `GET /{archive}?extract` (with `owner`: `POST /api/v1/files/{path}?extract&owner=<owner>`)
**CLI:** `hoody files archives extract <archive> --member <member>`

---

#### `extractMember` — Extract file from archive

```typescript
client.files.archives.extractMember(archive: string, options: { extract: string; dest?: string })
```

| Parameter | In | Description |
|---|---|---|
| `archive` | path | Path to archive file |
| `extract` | query | Path of the file or directory inside the archive to extract (e.g. "src/" or "lib/") |

**Parameters described under `extract`:** `dest`.

**HTTP:** `GET /{archive}?extract_file`
**CLI:** `hoody files archives members extract <archive> <member>`

---

#### `preview` — Preview archive contents or read file

```typescript
client.files.archives.preview(archive: string, options?: { preview?: string; contents?: string })
```

| Parameter | In | Description |
|---|---|---|
| `archive` | path | Path to archive file |
| `preview` | query | Empty value lists archive contents; non-empty value reads a specific file from the archive (alias: ?contents) |
| `contents` | query | Alias for ?preview |

**HTTP:** `GET /{archive}?preview`
**CLI:** `hoody files archives preview <archive>`

---

#### `readMember` — View file from archive

```typescript
client.files.archives.readMember(archive: string, options: { preview: string })
```

| Parameter | In | Description |
|---|---|---|
| `archive` | path | Path to archive file |
| `preview` | query | Path of the file inside the archive to view (e.g. "src/" or "README.md") |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /{archive}?view_file`
**CLI:** `hoody files archives members read <archive> <member>`

---

### `client.files.uploads` (8) — Held upload data

**Shared parameters of `client.files.uploads`:**

| Parameter | In | Description |
|---|---|---|
| `id` | path | Pending upload ID: 32 lowercase hex characters, as the listing gives it |

#### `delete` — Discard a pending upload

```typescript
client.files.uploads.delete(id: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/pending-uploads/{id}`
**CLI:** `hoody files uploads delete <id>`

---

#### `deleteUnreadable` — Delete an unreadable pending upload

```typescript
client.files.uploads.deleteUnreadable(id: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/pending-uploads/unreadable/{id}`
**CLI:** `hoody files uploads unreadable delete <id>`

---

#### `deliver` — Deliver a pending upload

```typescript
client.files.uploads.deliver(id: string, data?: FilesUploadsDeliverRequest)
```

**Body:** `{ backend_id: string, paths: string[], paths_b64: string[] }`

**HTTP:** `POST /api/v1/pending-uploads/{id}/deliver`
**CLI:** `hoody files uploads deliver <id>`

---

#### `download` — Download a held file

```typescript
client.files.uploads.download(id: string, options?: { path?: string; path_b64?: string; range?: string; ifRange?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | A path from the item's files, exactly as listed. Give this or path_b64, not both. |
| `path_b64` | query | A path_b64 from the item's files, exactly as listed. Give this or path, not both. |
| `range` | header `Range` | Ask for part of the held file, as 'bytes=first-last', 'bytes=first-' or 'bytes=-suffix_length', as for a file download. One satisfiable range answers 206 with Content-Range; several answer 206 as multipart/byteranges. Ranges that cannot be satisfied are dropped from a list, and 416 comes only when none is left. A malformed header is ignored (200, whole file). |
| `ifRange` | header `If-Range` | Honour Range only if the held file still has this ETag, exactly; otherwise answer 200 with the whole file. |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/pending-uploads/{id}/file`
**CLI:** `hoody files uploads download <id>`

---

#### `list` — List pending uploads

```typescript
client.files.uploads.list(options?: { backend_id?: string })
```

| Parameter | In | Description |
|---|---|---|
| `backend_id` | query | Only items of this backend |

**HTTP:** `GET /api/v1/pending-uploads`
**CLI:** `hoody files uploads list`

---

#### `listFiles` — List a pending upload's files

```typescript
client.files.uploads.listFiles(id: string, options?: { cursor?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `cursor` | query | next_cursor from the previous page. Omit it for the first page. |
| `limit` | query | Largest number of files on the page |

**HTTP:** `GET /api/v1/pending-uploads/{id}/files`
**CLI:** `hoody files uploads files list <id>`

---

#### `listUnreadable` — List unreadable pending uploads

```typescript
client.files.uploads.listUnreadable()
```

**HTTP:** `GET /api/v1/pending-uploads/unreadable`
**CLI:** `hoody files uploads unreadable list`

---

#### `stop` — Stop a running upload

```typescript
client.files.uploads.stop(id: string)
```

**HTTP:** `POST /api/v1/pending-uploads/{id}/stop`
**CLI:** `hoody files uploads stop <id>`

---

### `client.files.backends.providers` (2) — Providers operations

#### `getSchema` — Get the connection fields for a storage provider

```typescript
client.files.backends.providers.getSchema(type: string)
```

| Parameter | In | Description |
|---|---|---|
| `type` | path | Provider type from the storage catalog. |

**HTTP:** `GET /api/v1/backends/providers/{type}/schema`

---

#### `list` — List supported storage providers

```typescript
client.files.backends.providers.list()
```

**HTTP:** `GET /api/v1/backends/providers`

---

### `client.files.extractions` (4) — Running archive extractions

#### `cancel` — Cancel a running extraction

```typescript
client.files.extractions.cancel(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | The id listed by GET /api/v1/extractions |

**HTTP:** `DELETE /api/v1/extractions/{id}`
**CLI:** `hoody files extractions cancel <id>`

---

#### `list` — List active extractions

```typescript
client.files.extractions.list()
```

**HTTP:** `GET /api/v1/extractions`
**CLI:** `hoody files extractions list`

---

#### Deprecated: `listByDirectory` — List active extractions

```typescript
client.files.extractions.listByDirectory(options: { extractions: boolean | "" })
```

| Parameter | In | Description |
|---|---|---|
| `extractions` | query | Selects this operation: send extractions with no value. It is part of the route, not an option. |

**HTTP:** `GET /?extractions`

---

#### `listHistory` — Extraction history

```typescript
client.files.extractions.listHistory(options?: { extraction_history?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `extraction_history` | query | Selects this operation: send extraction_history with no value. It is part of the route, not an option. |

**HTTP:** `GET /?extraction_history`
**CLI:** `hoody files extractions history list`

---

### `client.files.ftp` (1) — Access a file over FTP

#### `get` — Access file via FTP

```typescript
client.files.ftp.get(path: string, options: { type: "ftp"; server: string; user?: string; pass?: string; ftp_secure?: boolean; ftp_passive?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `pass` | query | FTP password, base64 encoded. |
| `ftp_secure` | query | Use explicit FTPS (AUTH TLS on the control connection). Accepts true, false, 1 or 0. |
| `ftp_passive` | query | Passive mode, the only mode supported: `false` is refused with 400. Accepts true, false, 1 or 0. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `GET /{path}?type=ftp`
**CLI:** `hoody files ftp get <path> --server <server>`

---

### `client.files.images` (2) — Image processing and conversion

#### `convert` — Process and convert images

```typescript
client.files.images.convert(image: string, options?: { format?: "jpeg" | "png" | "webp" | "gif" | "bmp"; size?: string; width?: number; height?: number; resize?: "fit" | "fill" | "cover" | "exact"; quality?: "low" | "medium" | "high"; q?: number; blur?: number; grayscale?: boolean | ""; bg?: string; thumbnail?: (boolean | "") })
```

| Parameter | In | Description |
|---|---|---|
| `image` | path | Path to image file |
| `thumbnail` | query | Enable image processing |
| `format` | query | Output format (default: jpeg) |
| `size` | query | Target box in pixels: WIDTHxHEIGHT, or a single N for an N×N box (max: 2000×2000) |
| `width` | query | Width in pixels (height auto-calculated) |
| `height` | query | Height in pixels (width auto-calculated) |
| `resize` | query | How the image meets a target box given by size, or by width and height together: fit (default) keeps the aspect ratio and fits inside the box; fill keeps the aspect ratio, covers the box and centre-crops to exactly WIDTH×HEIGHT; cover keeps the aspect ratio and covers the box, so one side may be larger than the box; exact forces WIDTH×HEIGHT and may distort. With only width or only height, the other side follows the aspect ratio. |
| `quality` | query | Resampling filter for resizing: low (box), medium (bilinear, the default) or high (Lanczos3). It does not set compression; q sets JPEG quality. |
| `q` | query | JPEG quality, 1-100 (higher is better). Only JPEG output uses it: PNG, WebP (lossless), GIF and BMP ignore it. |
| `blur` | query | Gaussian blur radius (0-50) |
| `grayscale` | query | Convert to grayscale/black-and-white |
| `bg` | query | Background color for transparency (hex RGB, e.g., 'ffffff' for white) |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /{image}?thumbnail`
**CLI:** `hoody files images convert <image>`

---

#### `getThumbnailUrl` — SDK helper

```typescript
client.files.images.getThumbnailUrl(imagePath: string, options?: { width?: number; height?: number; format?: string; quality?: string }, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string })
```

**Returns:** `string`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.files.kit` (2) — System endpoints - health checks, version info, and status monitoring

#### `getHealth` — Service health check

```typescript
client.files.kit.getHealth()
```

**HTTP:** `GET /api/v1/files/health`
**CLI:** `hoody files health`

---

#### `getVersion` — Get API version

```typescript
client.files.kit.getVersion()
```

**HTTP:** `GET /api/v1/version`
**CLI:** `hoody files version`

---

### `client.files.s3` (1) — Access a file over S3

#### `get` — Access file from S3

```typescript
client.files.s3.get(path: string, options: { type: "s3"; server: string; s3_bucket: string; s3_region: string; user?: string; pass?: string; s3_endpoint?: string })
```

| Parameter | In | Description |
|---|---|---|
| `server` | query | S3 service host. An AWS host (`*.amazonaws.com`) is reached by `s3_region`; any other host is the endpoint of an S3-compatible service (MinIO, DigitalOcean Spaces, ...), unless `s3_endpoint` names one. |
| `s3_bucket` | query | S3 bucket name. The connection is rooted at this bucket, and the path is the object key (or key prefix) within it. Reading an object also lists its folder, so the credentials (or anonymous access) need permission to list the bucket. |
| `user` | query | Access key ID. Give both `user` and `pass`, or neither for anonymous access to a public bucket. |
| `pass` | query | Secret access key (base64 encoded). Give both `user` and `pass`, or neither. |
| `s3_endpoint` | query | Endpoint of an S3-compatible service (MinIO, etc.), as a host or URL. Takes precedence over `server`. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `GET /{path}?type=s3`
**CLI:** `hoody files s3 get <path> --server <server> --s3-bucket <s3-bucket> --s3-region <s3-region>`

---

### `client.files.ssh` (2) — Access files over SSH/SFTP

#### `get` — Access file via SSH/SFTP

```typescript
client.files.ssh.get(path: string, options: { type: "ssh"; server: string; user: string; pass?: string; key?: string; passphrase?: string })
```

| Parameter | In | Description |
|---|---|---|
| `server` | query | Server hostname:port |
| `user` | query | SSH username |
| `pass` | query | Password (base64 encoded). Give `pass` or `key`; a request with neither is refused with 400. |
| `key` | query | Private key in PEM form (base64 encoded). Give `pass` or `key`; a request with neither is refused with 400. |
| `passphrase` | query | Key passphrase (base64 encoded) |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /{path}?type=ssh`
**CLI:** `hoody files ssh get <path> --server <server> --user <user> --pass <pass>` (or `--key <key>` instead of `--pass`: one of them is required)

---

#### `upload` — Upload file via SSH/SFTP

```typescript
client.files.ssh.upload(path: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options: { server: string; user: string; pass?: string; key?: string; passphrase?: string; contentType?: 'application/octet-stream' })
```

**Parameters described under `get`:** `server`, `user`, `pass`, `key`, `passphrase`.

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `PUT /{path}?type=ssh`
**CLI:** `hoody files ssh upload <path> --server <server> --user <user> --pass <pass>` (or `--key <key>` instead of `--pass`: one of them is required)

---

### `client.files.ui` (1) — File operations - upload, download, delete, list files

#### `getPage` — List directory contents or download file

```typescript
client.files.ui.getPage(path: string, options?: { json?: boolean | ""; simple?: boolean | ""; sort?: "name" | "mtime" | "size"; order?: "asc" | "desc"; hash?: boolean | ""; sha256?: boolean | ""; base64?: boolean | ""; edit?: boolean | ""; view?: boolean | ""; download?: "" | "1" | "true"; contentType?: string; history?: boolean | ""; at?: string; revision?: number; diff?: boolean | ""; from_seq?: number; from_ts?: string; to_seq?: number; to_ts?: string; after_id?: number; limit?: number; colorScheme?: "light" | "dark" | "system"; font?: "ibm-plex-mono" | "cascadia-code" | "fira-code" | "hack" | "inconsolata" | "intel-one-mono" | "iosevka" | "jetbrains-mono" | "meslo-lgs" | "roboto-mono" | "source-code-pro" | "ubuntu-mono"; fontSize?: number; embedderOrigin?: string; chromeless?: boolean; borderless?: boolean; hideHeader?: boolean; hideSidebar?: boolean; hidePreview?: boolean; hideFooter?: boolean; embedBg?: "transparent" })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | File or directory path |
| `json` | query | Return JSON format instead of HTML |
| `simple` | query | Directory only: return the entry names one per line (directories end in /) as text/plain |
| `sort` | query | Sort by field |
| `order` | query | Sort order |
| `hash` | query | Get SHA256 hash of file (returns plain text hash) |
| `sha256` | query | Get SHA256 hash of file (alias for hash) |
| `base64` | query | Get file content as base64 encoded string |
| `edit` | query | Open file in Web UI editor (requires allow-upload permission) |
| `view` | query | Open file in a read-only Web UI page: the text is shown with no Save, rename, move or delete. |
| `download` | query | For file paths only: force browser download (Content-Disposition: attachment). Accepted values: empty (?download), 1, or true. For directory paths, ?download is the URL download-manager operation. |
| `contentType` | query `content-type` | Override Content-Type header for file downloads |
| `history` | query | List all revisions of a file recorded in the journal. Returns JSON with revisions array, pagination via after_id, and head_matches_disk: true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. Mutually exclusive with at/revision/diff. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `at` | query | Read file content at a point in time, as the journal recorded it. Accepts RFC3339 timestamp or Unix milliseconds. Mutually exclusive with history/revision/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `revision` | query | Read file content by its number in ?history (`seq`). A renamed or copied file goes on counting, so each number stands for one version, also under the file's earlier names. Where a number stands for several versions (a file moved over another one brings its own numbers; a journal written by an earlier version of this program), the answer is 409 and names the time of each: read the one you mean with ?at. Mutually exclusive with history/at/diff. Composable with ?lines, ?hash, ?base64. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `diff` | query | Compute unified diff between two versions. Requires from_seq or from_ts. With to_seq or to_ts it compares two recorded versions; with neither it compares with the file as it is on disk now (410 when the file no longer exists, 422 when it is over the journal's size limit). Mutually exclusive with history/at/revision. The X-Journal-Head-Matches-Disk response header is true when the file on disk holds what the journal's newest record of it says, false when it does not (an outside write, an unrecorded change, pruned history or missing content history can each cause this; the flag alone does not identify the cause); absent for a folder or any other path that is neither a file nor missing, and when the file could not be read. The journal records only changes made through Hoody Files; a change made by the agent's tools, a terminal, a script or a program is not recorded. |
| `from_seq` | query | Source revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with from_ts. |
| `from_ts` | query | Source timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with from_seq. |
| `to_seq` | query | Target revision seq number for ?diff, read as `revision` is (409 when several versions have it). Mutually exclusive with to_ts. Default: current file on disk. |
| `to_ts` | query | Target timestamp for ?diff (RFC3339 or Unix ms). Mutually exclusive with to_seq. |
| `after_id` | query | Cursor for ?history pagination. Returns entries with id > after_id. |
| `limit` | query | Max entries to return for ?history. |
| `colorScheme` | query | Controls the colour scheme and favicon of the HTML page. The system value follows the device setting. The page defaults to a saved standalone choice, then the device setting. |
| `font` | query | HTML page only: monospace font of the editor and listing. |
| `fontSize` | query | HTML page only: editor font size in pixels. Default 14. |
| `embedderOrigin` | query | HTML page only: origin of the page that embeds this one, such as https://app.example.com. The page then accepts theme and layout messages from that origin and tells it when it is ready. Only https origins are accepted. |
| `chromeless` | query | HTML page only: hide the header, sidebar, preview, footer and borders at once. Each can be turned back on with its own parameter set to false. |
| `borderless` | query | HTML page only: hide the page borders. |
| `hideHeader` | query | HTML page only: hide the header bar. |
| `hideSidebar` | query | HTML page only: hide the sidebar. |
| `hidePreview` | query | HTML page only: hide the preview pane. |
| `hideFooter` | query | HTML page only: hide the footer. |
| `embedBg` | query | HTML page only: transparent lets the background of the embedding page show through. |

**Returns:** `Promise<(ApiResponse<ArrayBuffer> | FilesUiGetPageResponse) & { etag?: string }>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /{path}`

---

### `client.files.webdav` (8) — WebDAV protocol operations - PROPFIND, PROPPATCH, COPY, MOVE, LOCK, UNLOCK, OPTIONS

#### `copy` — Copy a file

```typescript
client.files.webdav.copy(path: string, options: { destination: string; overwrite?: "T" | "F" })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Source file path |
| `destination` | header `Destination` | Destination URL for the copy |
| `overwrite` | header `Overwrite` | T (default) replaces an existing destination; F refuses one, answering 412 and leaving it untouched. A request refused for another reason is answered for that reason instead, whatever this header says: copying or moving a resource onto itself is 403, and so is a source that is not a regular file. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `COPY /{path}`

---

#### `get` — Access file via WebDAV

```typescript
client.files.webdav.get(path: string, options: { type: "webdav"; server: string; user?: string; pass?: string; webdav_path?: string })
```

| Parameter | In | Description |
|---|---|---|
| `webdav_path` | query | WebDAV endpoint path |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `GET /{path}?type=webdav`
**CLI:** `hoody files webdav get <path> --server <server>`

---

#### `getOptions` — Get allowed methods

```typescript
client.files.webdav.getOptions(path: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `OPTIONS /{path}`

---

#### `getProperties` — Get WebDAV properties

```typescript
client.files.webdav.getProperties(path: string, data?: string, options?: { depth?: string })
```

| Parameter | In | Description |
|---|---|---|
| `depth` | header `Depth` | For directories, Depth 0 or 1 is accepted, defaulting to 1; other values receive 400. For files, Depth is ignored. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `PROPFIND /{path}`

---

#### `lock` — Lock file (WebDAV compatibility)

```typescript
client.files.webdav.lock(path: string, data?: string, options?: { depth?: "0" | "infinity" })
```

| Parameter | In | Description |
|---|---|---|
| `depth` | header `Depth` |  |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `LOCK /{path}`

---

#### `move` — Move or rename file/directory

```typescript
client.files.webdav.move(path: string, options: { destination: string; overwrite?: "T" | "F" })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Source file or directory path |
| `destination` | header `Destination` | Destination URL for the move |
| `overwrite` | header `Overwrite` | T (default) replaces an existing destination; F refuses one, answering 412 and leaving it untouched. A request refused for another reason is answered for that reason instead, whatever this header says: copying or moving a resource onto itself is 403. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `MOVE /{path}`

---

#### `unlock` — Unlock file (WebDAV compatibility)

```typescript
client.files.webdav.unlock(path: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `UNLOCK /{path}`

---

#### `updateProperties` — Update WebDAV properties

```typescript
client.files.webdav.updateProperties(path: string, data?: string)
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Path of the file; a directory is answered 404 |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `PROPPATCH /{path}`


### Body schemas

- `MoveRequest` — `{ move_to*: string }`
- `RenameRequest` — `{ name*: string }`
  - `name` — New filename (cannot contain `/`)
- `ChmodRequest` — `{ mode*: string }`
- `ChownRequest` — `{ group: string, owner: string }`
- `VfsConfigPatch` — `{ allow_non_empty: false, allow_other: false, cache_max_age: string | int, cache_max_size: string | 0 | int, cache_mode: "off" | "minimal" | "writes" | "full", contimeout: string | int, dir_cache_time: string | int, low_level_retries: int, poll_interval: string | int, read_chunk_size: string | int, read_only: bool, timeout: string | int, write_back: string | int }`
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

