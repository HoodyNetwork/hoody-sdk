> _**SDK skill · `pipe` namespace** · ~13,800 tokens · hoody-sdk v1.0.12_

# `pipe` — Zero-storage streaming HTTP transfers

## Purpose

A meeting point for two programs: a sender POSTs to a name, receivers GET the same name, and the bytes run through memory from one to the other. Nothing is stored, so there is no replay, no queue and no resume. A name exists only while somebody waits or sends on it.

## When to use

- Send a file or a stream from one computer to another without a third copy.
- Give the same bytes to up to 256 receivers at once.
- Get a file from a person or hand them one through a page in the browser (send page `/`: file, text or pasted image; receive link and QR).
- Show live video, a screen or a camera in a browser.

## When NOT to use

- Keep a file or give it by a lasting link → see `files`
- Ask an HTTP server for something → see `curl`
- Reach a server on another machine for longer → see `tunnel`

## Prerequisites

- Both sides use the same pipe URL and the same name. The other side has to come within 5 minutes, or within `wait` (1 to 3600 seconds).

## Capability URL

`https://{projectId}-{computerId}-pipe-{n}.{server}.computers.hoody.com`; one service runs per computer, so `n` is normally `1`. → See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Send a file from one computer to another

**Whoever can reach the pipe URL and knows the name can take the data, send in your place or watch.** Use a new random name for every transfer, never a word like `backup`. For private data put a password on the pipe URL first (`SKILL-SDK.md § Proxy URLs`, "How to gate").

**With a password on the pipe URL,** make the client on each side with `await hoody.withComputer(computer, { kitAuth: { services: { pipe: { type: 'password', username, password } } } })`. `PipeStream.fromClient(client, computer)` then sends it with HTTP and WebSocket requests.

```typescript
import { PipeStream } from 'hoody-sdk';      // Node; in a browser PipeBrowser (workflow 3)
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { rename, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
// computer: the record from hoody.api.computers.get(id); client = await hoody.withComputer(computer). Both sides use the same computer's pipe.
const ps = PipeStream.fromClient(client, computer);
const path = `transfer-${crypto.randomUUID()}`;      // the other side needs this name

// Receiving side: resolves once the sender arrives
if (existsSync('/data/big.img')) throw new Error('/data/big.img is there already');      // rename would replace it
const r = await ps.receive(path, { wait: 600, sha256: true });
await pipeline(Readable.fromWeb(r.body as any), createWriteStream('/data/big.img.part', { flags: 'wx' }));      // 'wx' fails when that file is there
await r.verified;      // throws when the bytes are not the ones sent
await rename('/data/big.img.part', '/data/big.img');

// Sending side, within those 10 minutes
const s = await ps.send(path, Readable.toWeb(createReadStream('/data/big.img')) as any,
  { wait: 600, sha256: true, contentLength: (await stat('/data/big.img')).size });      // the size makes a cut transfer fail
await s.done;      // resolves only when the transfer is confirmed as complete, else PipeTransferError
```

- `client.pipe.*` works only on a computer's client; on the account client it throws `pipe is a computer kit: call client.withComputer(computer) first`.
- For small things `client.pipe.send(path, data)` (string, Blob, ArrayBuffer, Uint8Array, FormData, ReadableStream; `{ headers }` for request headers) and `client.pipe.receive(path)` (the whole body in `data`) are enough. `client.pipe.receive` stops when no sender arrives within 30 seconds, and both stop when nothing comes for 30 seconds, unless you pass `timeoutMs: 0`. A waiting send is kept open by a status line every 5 seconds. It throws `PipeTransferError` when the transfer fails. A receive is sent once: if the transfer breaks, `client.pipe.receive` throws and does not ask again, because a second request would take the next sender's data. Right after a computer started it can fail with the answer that the pipe program is still starting: call it again then.
- `ps.receive(path, { n, download, filename, wait, sha256, live, signal })` resolves with `{ body, headers, status, transferId, verified }`. `verified` rejects with `PipeIntegrityError` (`kind`: `mismatch`, `unavailable`, `incomplete`), or with the stream's own error when reading failed.
- `s.done` rejects with `PipeTransferError`: `message` is the reason (`Timed out waiting for receivers.`, `All receivers disconnected before transfer completed.`), `messages` the status lines. A dropped connection, an abort or a throwing `onStatus` rejects with that error itself, so check `err instanceof PipeTransferError` first. `onStatus` gets an object with `level` and `message`, not a string. A refused send (non-2xx) throws the client's `ApiError`, or `PipeTransferError` when `ps` was built from `{ pipeBaseUrl }`. With `sha256`, the promise `s.sha256` gives the digest (null when not hashed or failed).

### 2. One sender, many receivers

Everybody, the sender too, gives the same number of receivers (`n: 3`, at most 256); a different number is refused with 400. The transfer starts when all are there, and the slowest one sets the speed. For people who come and go use a live broadcast (workflow 6).

### 3. A page for a person

The person opens one link in the browser and clicks. Whoever opens a link first can use it, and a chat's link preview can already take the data of a receive, share or viewer link, so for private data set a password first (workflow 1). **The link holds the computer's ids:** by default whoever has it can open the terminal and the files too, and a password on `pipe` alone does not change that. Give it only to someone the person trusts with the whole computer, or close the tools first, after their yes (`SKILL-SDK.md § Proxy URLs`, "Close the tools"). A viewer link shows the screen, camera or microphone of the person who shares: use a random name and tell them before they start. Never put a secret in `text`: it is part of the URL.

In a browser, `PipeBrowser` and `PipeMedia` (from `hoody-sdk`, `fromClient(client, computer)` or `{ pipeBaseUrl }`) have `getPageUrl(page, name, options)` and `openPage(page, name, options)` for `send`, `receive`, `share`, `video`, `progress`, `noscript`. Options use the names of the tables below (`autostart: true`, `audio: true|false`, `live: true`, `wait: <s>`); a wrong option or value throws.

`<kit>` is the pipe URL; values are percent-encoded, a name part by part between its `/`.

| Page | Link | Parameters |
|---|---|---|
| Send | `<kit>/api/v1/pipe/?name=<name>&…` | `name` (absent: random), `n`, `text` (at most 100000 characters, selects text mode), `mode=file` or `text`, `filename` (at most 255 characters), `autostart=1` (sends on open; only with `text`) |
| Receive | `<kit>/api/v1/pipe/<name>?receive&…` | `n` (the sender's), `filename`, `autostart=1` (download starts on open), `wait` |
| Share | `<kit>/api/v1/pipe/<name>?share&…` | `source=screen`, `camera` or `audio`; `audio=1` or `0` (the screen's sound); `surface=monitor`, `window` or `browser` (offered first); `quality=low`, `medium` or `high` (480p, 720p, 1080p; default `medium`); `fps` (1–60, default 30); `n` viewers; `live=1` (starts at once, viewers come and go, `n` does not apply) |
| Video (the viewer of a share) | `<kit>/api/v1/pipe/<name>?video&…` | `n` (only above 1), `live=1`, `wait` |
| Progress | `<kit>/api/v1/pipe/<name>?progress` | none; takes no receiver slot |
| Send without JavaScript | `<kit>/api/v1/pipe/noscript?path=<name>&…` | `mode`, `wait`, `sha256=1` |

An invalid value falls back to the page's default. Capture and picking a file always need the person's click. The receive page hands the download to the browser and cannot see whether it finished; the send page says Delivered only when it did.

### 4. Look at a transfer

`ps.getStatus(path, { transfer? })` gives one answer (`PipeBrowser` too); `ps.streamProgress(path)` yields live events. In a browser, `new EventSource('<kit>/api/v1/pipe/<name>?progress=1')`; the same URL opened as a page is a dashboard. `ps.getMetrics()` returns the metrics text.

- Neither takes a receiver slot. Status fields: `state` (`idle`, `waiting`, `streaming`, `complete`, `failed`), `kind` (`pipe`, `ws`, `live` or null), `peers`, `transferId`, `hasSender`, `activeReceivers`, `totalReceivers`, `bytesTransferred`, `totalBytes`, `speed`, `eta`, `elapsed`, `reason`, `sha256`.
- Progress events are `state` (`idle`, `waiting`, `streaming`), `progress` (`bytesTransferred`, `totalBytes`) and at the end `done`, the only one that says how it ended: `state` is `complete`, or `failed` with a `reason`. A watcher who comes after the end gets no events (`204`) for up to 30 seconds and then those of an unused name. A sender that leaves before the pairing gives no `done`.
- To look a transfer up after it ended, choose its id when you send: `ps.send(path, source, { transfer: id })`, then `ps.getStatus(path, { transfer: id })` (16 to 64 of `A-Z a-z 0-9 _ -`). It is kept for up to 10 minutes, less on a busy pipe. A receiver finds the id in the header `X-Hoody-Pipe-Transfer-Id`. An id in use is refused with 409, an unknown or expired one is 404.

### 5. Video in the browser

Open `getPageUrl('video', name)` (or `<kit>/api/v1/pipe/<name>?video`) in the browser first, then give the encoder's stream to `ps.send(name, stream)` and await its `done`.

- WebM (VP8, VP9, AV1) and fragmented MP4 play while they arrive; an ordinary MP4 only once it has all arrived, at most 256 MB; MPEG-TS plays in VLC or mpv, not in the browser. With sound use `-c:a libvorbis`: Chromium does not play ffmpeg's default Opus sound while it streams.
- A video file, live for several viewers: `ffmpeg -re -i film.mp4 -c:v libvpx -deadline realtime -cpu-used 8 -b:v 2M -c:a libvorbis -f webm -` in place of the screen (`-re` sends at playing speed), into `ps.send(name, stream, { live: true })`. Give the person the viewer link `<kit>/api/v1/pipe/<name>?video&live=1` under the computer's full address, never one with `localhost`.
- The desktop of a person's own Linux machine is mostly display `:0`. When ffmpeg fails at once (a wrong display number), the empty transfer still counts as complete: read what ffmpeg says.
- A media player (`mpv "<the same URL>"`) gets the raw stream; start it before the sender. For a browser and a player together use 2 receivers everywhere (workflow 2).
- In a browser, `PipeMedia.shareScreen`, `shareWebcam` and `shareAudio({ microphone, systemAudio, n })` capture and send; viewers open `session.url`. They need a browser that can upload a stream (Chromium-based; `PipeMedia.isSupported()`), else they throw before asking for a camera. `session.done` rejects with `PipeTransferError` when it failed (nobody joined in 5 minutes, every viewer left, idle, network), and more than 16 MiB waiting to be sent ends it too. `session.pause()` holds until `session.resume()`. Watching a live camera or screen in Firefox works only without sound.
- `PipeBrowser` also has `sendFile(path, File|Blob|string|ArrayBuffer, { n, filename, contentType, transfer, onProgress, onStatus, signal })`, `receive(path, { n, live, signal })` → `{ body, headers, status }`, `download(path, { n, filename })` (the browser's download manager; it sends no `kitAuth` headers, so not for a protected pipe) and `streamProgress(path)`.
- Embed views `pipe.send`, `pipe.share`, `pipe.receive` take `name` (send) or `path` (share, receive) and the page parameters as strings (`audio: '1'`, `live: '1'`), without `autostart`; framing the share page needs `allow="display-capture; camera; microphone; autoplay"`.

### 6. Live broadcast

It starts at once with nobody watching; up to 256 viewers join and leave while it runs, and each gets the stream from then on. What is sent while nobody watches is lost. Anybody with the name can watch, and logs often hold secrets, so use a random name.

`ps.send(path, source, { live: true })` and `ps.receive(path, { live: true })` (`PipeBrowser.receive` too); `PipeMedia.shareScreen|shareWebcam|shareAudio({ live: true })` (WebM only). A live receiver's `transferId` is null. A viewer under Bun is never cut for reading slowly: the backlog grows in its own memory instead.

- Not together with `n` above 1, `sha256`, `ws` or a form upload (400).
- A viewer more than 8 MiB behind, or taking nothing for 60 s, is cut: its body ends with an error. When the sender ends cleanly, viewers get up to 60 s to finish; when it drops or is silent for 5 minutes, all are cut.
- WebM viewers join at the next keyframe, so players can decode it. Viewers get the header `X-Hoody-Pipe-Live: 1`, but not the sender's file name, `X-Piping` or `X-Hoody-Pipe`.
- The sender can hold the name with the header `X-Hoody-Pipe-Sender-Key` (16 to 128 of `A-Z a-z 0-9 _ -`): while it streams and for one hour after, a send without that key gets 403. Viewers never need it. `client.pipe.send(path, data, { live: '1', pipeSenderKey, timeoutMs: 0 })`.

### 7. Two-way: messages, or one TCP connection

**Whoever joins the name first gets what the other side offers (a database, a shell):** use a random name, and put a password on the pipe URL first (workflow 1). To reach a server for more than one connection use `tunnel`.

`ps.connect(name, { wait, protocols, signal })` → `{ readable, writable, closed, close }`, one chunk is one message; a refusal is a `PipeWsError` with `.status`. One TCP connection: `ps.forwardTcp({ transport: 'ws', path, listen: { port } })` on one side and `ps.forwardTcp({ transport: 'ws', path, connect: { host, port } })` on the other; the local client must connect within 5 minutes of the `connect` side starting.

Messages pass both ways, at most 1 MiB each. What the first peer sends is held (4096 messages, 2 MiB) until the second arrives (`wait`, default 300 s, then close `4408`). A reader more than 2 MiB behind closes the pair with `1013`; a dropped peer arrives as `1001`.

## Quirks & gotchas

- Names: at most 1024 characters as sent (percent-encoded), else 414. Not usable: `help`, `noscript`, `favicon.ico`, `robots.txt`, `health`, `metrics` and an empty name; the SDK and the CLI refuse them before sending. Control characters, backslashes, encoded slashes (`%2F`, `%5C`) and a lone `%` are refused with 400; send a literal `%` as `%25`. A name is not decoded: `%41` is not `A`.
- Health and metrics are at `/api/v1/pipe/health` and `/api/v1/pipe/metrics` only.
- An active transfer that is idle for 5 minutes is ended. A waiting sender gets `[INFO] Still waiting for receivers to connect.` every 5 s; one that leaves while it waits frees the name within about 5 s. At most 1000 pending and 1000 active transfers.
- The sender's `Content-Type`, `X-Piping` and `X-Hoody-Pipe` (at most 8 KiB each) reach the receivers, for example to pass a build number along: `{ headers: { 'X-Hoody-Pipe': 'build-id=42' } }` in `client.pipe.send`, `r.headers` of `ps.receive`. HTML, SVG and JavaScript types arrive as `text/plain`. There is normally no `Content-Length`, so a download shows no total size.
- Each receiver chooses how a browser treats the data: `filename` or `download: true` makes it a saved file (and overrides the sender's name), `download: false` removes `Content-Disposition` even when the sender set it.
- `?video`, `?receive` and `?share` give a page only to a browser (`Accept: text/html`); any other program, a link preview too, is a receiver and gets the data. The player takes one receiver slot.
- The player never skips without `live`: it buffers at most 45 s ahead plus 256 MB, so a long recording sent much faster than it plays can be cut off by the 5 minute idle limit. With `live` it may jump to the newest part. The next stream sent to the same name replaces the one in the player at once.
- The share page needs a Chromium-based browser over HTTPS. Without `live` the stream starts when all `n` viewers have opened the link, and ends when they do not come within 5 minutes or all have left. Stop, or the browser's own stop-sharing control, ends it; starting again uses the same name.
- A form upload (`multipart/form-data`): the first file part is sent on with its name and type; other fields and further files are dropped without an error. With no file part, the first field named `input_text` is sent as text.
- Two transfers cannot share a name: while one runs, a second sender or receiver is refused. A name holds either a transfer, a live broadcast or a WebSocket pair.

## Common errors

- 400 — a running transfer or another sender already has the name, a different `n`, all receiver slots taken, `n` above 256, a reserved name, forbidden characters, a request header `Service-Worker` (receiver) or `Content-Range` (sender).
- 403 — a send on a name that a live sender holds with its key.
- 405 — transfer names accept GET, POST, PUT and OPTIONS. `HEAD` works only for `?status`, health, metrics and the pages.
- 408 — a receiver whose `wait` passed. `Timed out waiting for sender.`: nobody sends. `Timed out waiting for receivers.`: some of the `n` receivers never came. A sender has already had its 200 and learns of a timeout only from the `[ERROR]` line in its body.
- 409 — the name is used in another way: `This name is in use by a live stream.` (add `live` to watch it), `This name is in use by a normal transfer.`, a WebSocket pair is on it (or already has two peers, or another subprotocol); or `Transfer id already in use.`
- 414 — the name is over 1024 characters.
- 426 — `?ws` without a WebSocket upgrade.
- 429 — a limit is reached: pending or active transfers, 50 watchers of `?progress` on one name (500 watched names), 100 live streams, 256 viewers of one, 4096 viewers in all, 500 WebSocket pairs, 1000 held names. An ordinary sender reads it as `[ERROR] Server at maximum active transfer capacity. Try again later.` in its body.

## Related namespaces

- `files` — keep a file, or give it by a lasting link.
- `tunnel` — reach a server on another machine for longer.
- `curl` — ask an HTTP server.
- `terminal`, `exec` — run the commands on the other computer.

## Reference

**Accessor:** `client.pipe`  |  **Import:** `import * as pipe from 'hoody-sdk/pipe'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field.

### `client.pipe` (3) — Named pipes for streaming data between clients

#### `getStatus` — One snapshot of a pipe name (GET ?status): state, sender, receivers, bytes. Takes no receiver slot.

```typescript
client.pipe.getStatus(path: string, options: { transfer?: string; headersOnly: true })  // → Promise<ApiResponse<Record<string, string>>>
client.pipe.getStatus(path: string, options?: { transfer?: string; headersOnly?: false })  // → Promise<PipeGetStatusResponse>
client.pipe.getStatus(path: string, options?: { transfer?: string; headersOnly?: boolean })  // → Promise<ApiResponse<Record<string, string>>> | Promise<PipeGetStatusResponse>
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Pipe path name to receive from. It must match the path used by the sender. Reserved paths (`/help`, `/noscript`, etc.) return their own content on GET instead of acting as pipe receivers. |
| `transfer` | query | With `status`: answer for one transfer, by the id a receiver got in `X-Hoody-Pipe-Transfer-Id` or the id a sender chose with its own `transfer`, even after the name was reused or its 30 s linger ended. A `?sha256` transfer, and every transfer with a sender-chosen id, leaves a receipt (state, reason, digest, bytes) kept 10 minutes (at most 1000; the oldest go first), so a receiver verifies its bytes after it has read them all: `complete` with the same `sha256` means the bytes match. A sender-chosen id answers from the sender's arrival on (`waiting`). An id that is neither the name's current transfer nor a kept receipt for this name is 404. A `transfer` on a `ws` upgrade is 400 (with `status`, the snapshot is answered before `ws` is looked at). |
| `headersOnly` | option | Answer only the response headers (HEAD ?status): a liveness probe with no snapshot. |

**Returns:** see each form above  |  **HTTP:** `GET /api/v1/pipe/{path}?status` (with `headersOnly: true`: `HEAD /api/v1/pipe/{path}?status`)
**CLI:** `hoody pipe status <path>`

---

#### `receive` — Receive data from a pipe

```typescript
client.pipe.receive(path: string, options?: { n?: number; download?: "true" | "false" | "yes" | "no" | "1" | "0"; filename?: string; video?: "true" | "false" | "yes" | "no" | "1" | "0"; progress?: "true" | "false" | "yes" | "no" | "1" | "0"; receive?: "true" | "false" | "yes" | "no" | "1" | "0"; share?: "true" | "false" | "yes" | "no" | "1" | "0"; autostart?: "1" | "true" | "yes" | "0" | "false" | "no"; source?: "screen" | "camera" | "audio"; audio?: "1" | "true" | "yes" | "0" | "false" | "no"; surface?: "monitor" | "window" | "browser"; quality?: "low" | "medium" | "high"; fps?: number; status?: "" | "true" | "false" | "yes" | "no" | "1" | "0"; transfer?: string; wait?: number; ws?: "" | "true" | "false" | "yes" | "no" | "1" | "0"; live?: "" | "true" | "false" | "yes" | "no" | "1" | "0"; sha256?: "" | "true" | "false" | "yes" | "no" | "1" | "0" })
```

| Parameter | In | Description |
|---|---|---|
| `n` | query | Expected number of receivers. Must match the sender's `n` value exactly: a mismatch returns 400. When `n > 1`, the pipe waits for all `n` receivers and the sender before streaming. With `video`, `share` or `receive` (browser pages), `n` is the receiver or viewer count the page uses; there an invalid value becomes 1 and a value above 256 becomes 256. |
| `download` | query | Control whether the response triggers a browser download. `?download` (bare), `?download=true`, `?download=yes`, `?download=1`: force `Content-Disposition: attachment` (triggers download). Uses sender's filename if available, otherwise pipe path basename. A `live` viewer never gets the pipe path as a filename: without a sender or `filename` value its disposition is a bare `attachment`. `?download=false`, `?download=no`, `?download=0`: suppress `Content-Disposition` entirely, even if sender set one (forces inline display). Absent: the sender's Content-Disposition is passed through after sanitising. Multipart `form-data` dispositions are auto-converted to `attachment`, and an `inline` disposition is converted to `attachment` unless the content type is an image (not SVG), audio, video, `text/plain` or `application/pdf`. Works per-receiver: with `n=2`, one receiver can have `?download` and the other can display inline. |
| `filename` | query | Set a custom download filename. Implies `?download`: the response will have `Content-Disposition: attachment; filename="<value>"`, unless `?download` is also given as `false`, `no` or `0`, which sends no `Content-Disposition` at all. **Priority:** `?filename` overrides any filename from the sender's Content-Disposition header. **Sanitization:** Null bytes, CRLF, path separators (`/`, `\`), control characters and `: < > " ? * \|` are stripped, then leading dots. Truncated to 255 characters. Non-ASCII filenames use RFC 5987 `filename*=UTF-8''...` encoding. A `?filename` that sanitizes to empty falls back to the sender's filename (from its Content-Disposition), then to the pipe path's last segment (sanitized); only when neither gives a usable name is the header a bare `attachment`. A live viewer gets neither fallback: the live stream carries no sender filename and no path, so it gets a bare `attachment`. With `receive` (browser page), the sanitized value pre-fills the page's "Save as" field and names the download. |
| `video` | query | Return an HTML page with an embedded MSE (MediaSource Extensions) video player instead of raw pipe data. The player page fetches the raw stream internally, so no pipe receiver slot is consumed by the page itself. The page does not contain the pipe name: the player fetches its own page URL (with `live`, `n` and `wait` as the page uses them), so a link that shows only its own URL keeps the name to itself and still plays. **Browser detection:** Only serves the HTML player when the client sends `Accept: text/html` (i.e. a browser) and no `X-Pipe-Stream: 1` header. Non-browser clients (VLC, mpv, curl, ffplay) with `?video` fall through to normal pipe receiver behavior and get the raw stream, ensuring automatic compatibility with media players. The player's own fetch sends `X-Pipe-Stream: 1` and gets the stream the same way. **Auto-detection:** The player detects the container/codec from the stream's first bytes: WebM (VP8/VP9/AV1 + Opus/Vorbis), or audio-only WebM (Opus/Vorbis); MP4/fMP4 (H.264/H.265/VP09/AV01 + AAC). A fragmented MP4 (ffmpeg: `-movflags +frag_keyframe+empty_moov+default_base_moof`) plays while it arrives, an ordinary one only after all of it has arrived, up to 256 MB. Some browsers (Safari on an iPhone) play any stream only after all of it has arrived, and a live one not at all; MPEG-TS is recognized, but most browsers cannot play it: the player then says so. Play MPEG-TS in a media player (VLC, mpv, ffplay) from the same URL. **UI features:** Click to unmute (autoplay requires muted), or to start playback where the browser refuses autoplay; Right-click to pause/resume; Status overlay: "Waiting for stream…", "Connected", "Stream ended", "Click to play" (the browser refused autoplay); for audio-only streams a lasting "Audio — click to unmute" / "Playing audio"; Plays each stream to its end, including a short file that arrives all at once, and keeps waiting on the path: the next stream sent there replaces it at once, even if the earlier one has not finished playing. After it has joined a live stream it waits for the next live one; an ordinary sender on that name then gets 409 until the page is closed or reloaded; With `?n=N`, the N players may be tabs of one browser; Without `live`, never skips content: a stream that fell behind stays behind, and the player buffers at most 45 s ahead of playback, with up to 256 MB more waiting in the page's memory. A long recording sent much faster than it plays that needs more than that can be cut off by the 5-minute idle limit; the page then says so. With `?video&live`, a player that falls behind jumps to the live edge; Playback that stops for 1.5 s with media buffered ahead moves on to that media; A valid `wait` on the player URL is used by each of its receives (how long it waits for a sender); an invalid one is ignored and the default applies **Values:** `?video` (bare), `?video=true`, `?video=yes`, `?video=1` → show player. `?video=false`, `?video=no`, `?video=0` → normal pipe receiver. **Security:** CSP with nonces (`script-src`, `style-src`), `connect-src 'self'`, `media-src blob:`, `default-src 'none'`. |
| `progress` | query | Return real-time transfer progress as a Server-Sent Events (SSE) stream or HTML dashboard. Does NOT consume a pipe receiver slot: spectators are completely independent of the transfer. **Accept header routing:** `Accept: text/event-stream` → SSE stream (EventSource, curl); `Accept: text/html` → HTML dashboard page (browser); `Accept: */*` or missing → SSE stream (default to data, not markup) **SSE event types:** `state`: state snapshots: `idle`, `waiting` or `streaming` while a transfer runs. The end arrives as a `done` event (its `state` is `complete` or `failed`), sent only to spectators connected when the transfer ends. A spectator that connects after the end gets no event and no final state: its request is answered `204 No Content` (see **After a transfer**); `progress`: during streaming (throttled 250ms; the last change before a pause is sent when the 250 ms are over): bytesTransferred, speed, ETA, receivers; `done`: terminal event with final stats (bytesTransferred, duration, avgSpeed, `reason` when failed, `sha256` (the digest with `?sha256` on a complete transfer, else null) and `transferId`); On a live stream (`live`), every `state` and `progress` event (the first ones a spectator gets on connecting included) also carries `live: true` and `totalReceivers: null`; `activeReceivers` is the viewers watching now, and a viewer joining or leaving sends a `progress` event (within the 250 ms throttle). `totalBytes` and `eta` are null. On a WebSocket pair (`ws`), every `state` and `progress` event also carries `peers`, the peers connected now (1 while the first peer waits, 2 while paired); `activeReceivers` is 0, and `state` events carry `totalReceivers: 0` (`progress` events have no `totalReceivers`). A first peer that leaves before a second one comes ends nothing: the name reads `idle` again, with no `done` event. **State machine:** `idle` (no pipe) → `waiting` (sender/receivers connecting) → `streaming` (data flowing) → `complete` or `failed` **DoS protections:** Max 50 spectators per path. A `?progress` stream stays open for at most 30 minutes (EventSource reconnects after it closes). When 500 names have an open `?progress` stream or a waiting or running transfer, a subscription to another name gets 429 (names already counted stay allowed); a finished transfer with no open progress stream does not count. **After a transfer:** after a transfer on the path finishes, the SSE request is answered `204 No Content` for up to 30 s, until the path is used again (no stream, so EventSource does not reconnect); the HTML dashboard then shows "Transfer already finished". The dashboard's elapsed time follows the `elapsed` field of `progress` events, so it counts from the transfer start. **Values:** `?progress` (bare), `?progress=true`, `?progress=yes`, `?progress=1` → show progress. `?progress=false`, `?progress=no`, `?progress=0` → normal pipe receiver. **Security:** HTML dashboard uses CSP with nonces. Pipe path HTML-escaped. SSE includes `X-Accel-Buffering: no` for Nginx compatibility. |
| `receive` | query | Return the receive page instead of raw pipe data. The page itself takes no receiver slot. **Browser detection:** like `video`, only a client whose `Accept` header includes `text/html` gets the page. Other clients with `?receive` fall through to the normal receiver and get the data. **What the page does:** it shows the pipe name and whether a sender is waiting (from the `?progress` stream). On **Receive**, or by itself with `autostart=1`, the browser's download manager receives `/{path}?download` (plus `n` and `filename`), so the data streams to disk at any size without passing through the page. Progress and the result are in the browser's downloads list: the page cannot see the download and never reports it as finished. It fails with the server's error text, for example `Timed out waiting for sender.` when no sender comes within 5 minutes (or the `wait` given), or a receiver-count mismatch; **Receive again** retries. What is happening on the path for all its senders and receivers (no sender yet, a sender waiting for receivers, a transfer running) is shown as information only, under a "Status for this name" label; while it cannot be read the page says `Status unavailable, retrying…`. **Cancel** frees the receiver slot while the receive waits; a download that has already started continues in the browser's downloads. Without JavaScript it shows a plain download link. **Page parameters:** `n` (receiver count, editable on the page), `filename` (download name), `autostart`, and the receiver's own `wait` and `sha256`, forwarded to its download (and to the no-JavaScript link). An invalid `wait` is dropped there. The page shows no checksum: compare one with `?status&transfer=<id>` from a client that reads the `X-Hoody-Pipe-Transfer-Id` header. **Values:** `?receive` (bare), `?receive=true`, `?receive=yes`, `?receive=1` → page. `?receive=false`, `?receive=no`, `?receive=0` → normal pipe receiver. **Precedence:** with several page parameters a browser gets `video`, then `progress`, then `share`, then `receive`. With `video` on, the other page parameters are ignored for every client: a browser gets the player, and the player's own request (`X-Pipe-Stream: 1`) or any other client gets the data, so a link showing only a `video` URL never reaches a page that shows the name. **Security:** CSP with nonces, `connect-src 'self'`, `frame-src 'self'`, no external resources, `Cache-Control: no-store`. Values from the URL are only rendered as escaped text. The page uses no cookies or browser storage. |
| `share` | query | Return the share page: stream the screen (a screen, window or tab, optionally with its audio), a camera with microphone, or the microphone alone, live to the viewers of `/{path}?video`. The page itself takes no receiver slot. **Browser detection:** like `video`, only a client whose `Accept` header includes `text/html` gets the page. Other clients with `?share` fall through to the normal receiver. **What the page does:** Start asks the browser for the capture (the user picks the screen, window or tab in the browser's own picker), records it as WebM (a non-live video share falls back to MP4 in a browser that cannot record WebM) and sends it to the path as one streaming upload. The page shows a link for viewers (`?video`, with `n` when it is above 1; copy button and QR code), viewers connected, streaming state and elapsed time. Stop, or ending the share from the browser's own controls, finishes the stream; Start again on the same path reconnects the viewers. A share nobody joins ends after the server's 5-minute wait (not with Live, which starts at once). A browser that cannot stream an upload gets a clear "not supported" message. **Live:** with the Live box ticked (`live=1` on the page URL) the upload is a `live` broadcast (`POST /{path}?live`): it starts at once, viewers join and leave at any time through `?video&live=1` (each from the next keyframe; the page asks the recorder for one every 2 s), `n` is ignored, and the page shows the viewers watching now from `?progress`. Live needs a WebM recording; a browser that cannot record WebM gets a "not supported" message. **Page parameters:** `source`, `audio`, `surface`, `quality`, `fps`, `live`, `n` (viewers). They only pre-fill the controls: capture always starts with the user's click on Start. **Values:** `?share` (bare), `?share=true`, `?share=yes`, `?share=1` → page. `?share=false`, `?share=no`, `?share=0` → normal pipe receiver. **Security:** CSP with nonces, `connect-src 'self'`, no external resources, `Cache-Control: no-store`. The page uses no cookies or browser storage. |
| `autostart` | query | Receive page (`receive`) only: `1`, `true`, `yes` or bare starts the receive without a click once the page has loaded. Any other value, or none, waits for the user's click. Ignored on every other request. |
| `source` | query | Share page (`share`) only. Pre-selects the source. `screen` (default) is a screen, window or tab; `camera` is a camera with microphone; `audio` is the microphone alone. Invalid → `screen`. |
| `audio` | query | Share page (`share`) only. `1`, `true`, `yes` or bare pre-checks "include audio" for a screen share (tab or system audio, where the browser offers it). Default off. |
| `surface` | query | Share page (`share`) only. Which kind of surface the browser's picker offers first. `monitor` (a whole screen), `window` or `browser` (a tab). The user still makes the choice. Default no hint. |
| `quality` | query | Share page (`share`) only. Capture size and bit rate. `low` (about 480p), `medium` (about 720p, default) or `high` (about 1080p). Invalid → `medium`. |
| `fps` | query | Share page (`share`) only. Frames per second for screen and camera, 1-60. Invalid → 30. |
| `status` | query | Return one JSON snapshot of the name (`PipeStatus`) instead of receiving. It takes no receiver slot, is answered at once and is never held open; poll it from scripts and agents that cannot hold a `?progress` stream. Checked before every other parameter (`progress`, `share`, `receive`, `n`, `wait`, and the modes `live`, `ws` and `live` with `ws`), for browsers too. With `video` on it is not answered: a link that shows only a `video` URL passes other keys through, and the snapshot carries the sender's own transfer id. Without `video`, `HEAD` with `?status` returns the headers only. A POST/PUT with `?status` ignores it and is a sender as usual (a live sender with `live`). `state`: `idle` (nobody on the name; an unused name is idle, not 404), `waiting`, `streaming`, `complete`, `failed`; `kind`: `null` when idle, `"pipe"` for a transfer, `"ws"` for a WebSocket pair (`ws`), `"live"` for a live stream (`live`); `peers`: with `"ws"`, the peers connected now (0-2); `null` for a transfer; `transferId`: set from when the transfer starts streaming, or from the sender's arrival when it chose its own (`transfer` on the sender); the same value receivers get in `X-Hoody-Pipe-Transfer-Id`; `hasSender`, `activeReceivers`, `totalReceivers`, `bytesTransferred`, `totalBytes`, `speed` (bytes/s), `eta` (s), `elapsed` (s): the `?progress` fields; `speed` is the average since streaming started, and in `complete`/`failed` `elapsed` and `speed` are frozen at the end; `reason`: why it failed (`Timed out`, `Idle timeout`, `Sender disconnected`, ...), else `null`; `sha256`: the digest in `complete` when `?sha256` was on, else `null` A finished transfer stays visible for 30 s (at most the 1000 most recent ones), then the name reads `idle`; a new sender or receiver on the name starts a fresh `waiting`. Responses carry `Cache-Control: no-store`. **Values:** `?status` (bare), `true`, `yes`, `1` → snapshot; `false`, `no`, `0` → normal receiver. |
| `wait` | query | How long this receiver waits for the sender (and the other receivers of an `n` transfer), in seconds, counted from its own arrival: an integer from 1 to 3600 (default 300). When it passes it gets 408 `Timed out waiting for sender.` (no sender connected) or `Timed out waiting for receivers.` (the sender is there, fewer than `n` receivers are), and a waiting sender sees `[INFO] A receiver disconnected.` and keeps waiting. Anything else (`abc`, `1.5`, `0`, `3601`, or a bare `?wait`) is a 400 and nothing is registered. |
| `ws` | query | WebSocket relay: open a duplex message connection on the name instead of receiving. Send `GET /{path}?ws` with a WebSocket upgrade (`Upgrade: websocket`; a plain GET is 426). Two peers on the same name are paired 1:1: every message one sends reaches the other with its type (text or binary) and boundaries kept. The first peer is accepted at once (101) and its messages are held until the second arrives (at most 4096 messages, and 2 MiB counting 64 bytes per message on top of its payload); it waits `wait` seconds (default 300), then is closed with 4408 `Timed out waiting for peer.` (the pair reads `failed`). A message within the 1 MiB message limit that would pass that hold closes the peer with 1013 `Relay buffer full: no peer yet.` (the pair reads `failed`). If the first peer leaves before a second peer comes, the name reads `idle` again. A third peer is 409. Behind HTTP/2 a browser opens the socket over HTTP/1.1 (no extended CONNECT is needed). A name holds one kind of session: a name with an HTTP transfer (sender or receivers) refuses `?ws` with 409, and a name with a WebSocket pair refuses senders and receivers with 409. `?status` reports a pair as `kind: "ws"` with `peers` 0-2; `?progress` sees its state and byte counts. **Subprotocol:** the first peer's `Sec-WebSocket-Protocol` choice (its first offered token, echoed back) is latched for the pair; the second peer must offer that token, or offer none when the first offered none (else 409). **Limits:** messages up to 1 MiB (a bigger one closes its sender's connection with 1009, and the other peer is closed with 1009 `Message too big.`). Each direction buffers at most 2 MiB for a slow reader; past that the pair is closed with 1013. Idle peers are pinged; one that does not answer within about 120 s is dropped. **Close codes:** a peer's close is forwarded to the other: 1000-1003, 1007-1014 and 3000-4999 as sent; 1005 (no code) as 1000; anything else (1006, a dropped connection) as 1001 `Peer disconnected.`. The relay's own: 1013 `Relay buffer full: no peer yet.` / `Relay buffer full: the reader is too slow.` / `Relay dropped a message.`, 4408 `Timed out waiting for peer.`, 1011 `Internal error.`, 1001 `Server shutting down.`. **Reader behind at the close:** when one peer closes, the other first gets the messages already accepted for it, then the close. A reader 32 KiB or more behind is waited for until it has caught up to within 32 KiB; after 60 seconds without progress it is closed anyway and can lose the rest. The relay pings a reader after every 32 KiB to see how far it is, so a client that ignores pings and was sent that much gets its close 60 seconds late or more. The name is free as soon as one peer closes, and `?status` and `?progress` report the pair as ended from then on (`complete` does not mean the reader has read everything). The relay's own closes do not wait. Not with `n` (400). `live` with `ws` is 400 before any other check except `status` without `video`, with or without an upgrade. `wait` applies as for receivers. **Values:** `?ws` (bare), `true`, `yes`, `1` → WebSocket relay; `false`, `no`, `0` → normal receiver. **Upgrade response:** an accepted peer gets `101 Switching Protocols`; the first peer gets it at once, before the second arrives. |
| `live` | query | Watch a live stream (a sender with `?live`): join at any time, leave and rejoin at will. With no live sender yet, the viewer waits like a receiver (`wait`, default 300 s, then 408 `Timed out waiting for sender.`). The body is a **suffix** of the stream: no `Content-Length`, `X-Hoody-Pipe-Live: 1`, `Cache-Control: no-store`, no `X-Hoody-Pipe-Transfer-Id`. A WebM stream starts with its header, sent as soon as it is known so the response begins without waiting for a keyframe, then a Cluster that begins with a video keyframe (any Cluster for audio-only), or, for a viewer that was there before the first Cluster, the stream from its first byte; other bodies start at the next chunk. A live viewer gets none of the sender's own metadata: no `X-Piping` or `X-Hoody-Pipe`, and of its `Content-Disposition` only the type, and only `inline`, `attachment` or `form-data` (as `attachment`), never a filename. **Slow viewers:** a viewer that falls 2 MiB behind skips whole Clusters (WebM) until it has caught up to 512 KiB, resuming at a keyframe Cluster. One more than 8 MiB or 4096 pieces behind, or one that takes nothing for 60 s while data waits for it, is cut; when the server's live memory budget is full, viewers that are behind are cut to make room. A cut viewer's body ends without the chunked terminator. The others are never slowed. **Ending:** after the sender's clean end a viewer takes what it was already sent (up to 60 s), then its body ends normally; if the sender fails, every viewer is cut. A viewer's response counts against the limits until it disconnects, or until 35 s after its body ended cleanly (6 s after it was cut). **Plain GET:** a GET without `live` on a name whose live stream is running joins it the same way (a suffix, marked `X-Hoody-Pipe-Live: 1`). On a name held by `X-Hoody-Pipe-Sender-Key`, a plain GET between streams is a live viewer too: it waits for the next stream (so `n` other than 1 and `sha256` are 400), and `live=0` is 409, unless the sender of the key owner's ordinary transfer waits on the name (both then pair with it). If that sender leaves first, the receivers it left still waiting get 409 as soon as a viewer arrives (`live` or a plain GET, which then waits for the next stream) or the owner starts the next live stream. On a name nobody holds, while `?live` viewers wait for a sender, a plain GET or `live=0` is 409. `?video&live` serves the player for a live stream; on `?share` (a browser), `live=1` pre-ticks the page's Live box. Not with `n` above 1, `sha256` or `ws` (400). At most 256 viewers per stream and 4096 live viewer responses in all (429). **Values:** `?live` (bare), `true`, `yes`, `1` → watch live; `false`, `no`, `0` → an ordinary receiver (409 on a live name, or on a name held by a sender key unless the sender of its owner's ordinary transfer waits there). |
| `sha256` | query | Ask the server to hash the transfer (a receiver can switch it on alone). Read `X-Hoody-Pipe-Transfer-Id`, hash the bytes as you receive them, then compare with `?status&transfer=<id>` (see `transfer`). The digest cannot come in-band: response headers go out before the body, and HTTP trailers are not sent. **Values:** `?sha256` (bare), `true`, `yes`, `1` → on; `false`, `no`, `0` → off. |

**Parameters described under `getStatus`:** `path`, `transfer`.

**Returns:** `Promise<ApiResponse<ArrayBuffer> | PipeReceiveResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/pipe/{path}`
**CLI:** `hoody pipe receive <path>`

---

#### `send` — Send data to a pipe

```typescript
client.pipe.send(path: string, data?: string | FormData | Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array>, options?: { n?: number; wait?: number; sha256?: "" | "true" | "false" | "yes" | "no" | "1" | "0"; transfer?: string; live?: "" | "true" | "false" | "yes" | "no" | "1" | "0"; pipeSenderKey?: string; contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Unique pipe path name. Must not be a reserved path (`/`, `/help`, `/noscript`, `/favicon.ico`, `/robots.txt`). POST/PUT to a reserved path return 400; any other method except GET/HEAD/OPTIONS returns 405 with `[ERROR] Method <verb> is not allowed.\n` and `Allow: GET, HEAD, OPTIONS`. Examples: `myfile`, `transfer123`, `secret.png`, `logs/today` |
| `n` | query | Number of receivers to wait for before starting the transfer. All receivers get identical copies of the data (fan-out). Must be a positive integer, max 256. |
| `wait` | query | How long this sender waits for its `n` receivers, in seconds, counted from its own arrival: an integer from 1 to 3600 (default 300). When it passes, the status stream ends with `[ERROR] Timed out waiting for receivers.` Receivers already waiting keep their own `wait`, so another sender may still come for them. Anything else (`abc`, `1.5`, `0`, `3601`, or a bare `?wait`) is a 400 and nothing is registered, so a script is never given a shorter wait than it asked for. **Through the Hoody edge:** a sender whose large body is still waiting is cut after about 30 minutes; receivers and small senders can wait the full hour. For long waits with large files, let the receiver wait (`?wait=3600`) and start the sender once `?status` shows it. |
| `sha256` | query | Compute the SHA-256 of the bytes forwarded to receivers (for multipart, of the file part or `input_text`, which is what receivers get). On a complete transfer the status stream gets `[INFO] SHA-256: <64 hex>` between `[INFO] Upload complete.` and `[INFO] Transfer complete.`, and the digest is in the `?progress` `done` event and in `?status`. A failed transfer has no digest. Any receiver can switch hashing on as well. Hashing adds processing overhead per byte, so it is opt-in. **Values:** `?sha256` (bare), `true`, `yes`, `1` → on; `false`, `no`, `0` → off. |
| `transfer` | query | This transfer's own id instead of a generated one: 16-64 characters `A-Z a-z 0-9 _ -`. A sender cannot read response headers while it uploads, so it picks the id up front to follow its own transfer with `?status&transfer=<id>`. The id is the `transferId` in `?status` from the sender's arrival (also while it waits), the `X-Hoody-Pipe-Transfer-Id` receivers get, and the `done` event's `transferId`. A transfer with its own id leaves a receipt for every outcome, kept 10 minutes: `complete`, or `failed` with its `reason`, also when it ended before streaming (`Timed out waiting for receivers`, `Sender disconnected`, `Server at capacity`). Any other value is 400. An id still held by a waiting, running or finished transfer on any name, or by a kept receipt, is 409. Not with `ws` (400). On a `live` sender it is the live stream's `transferId` in `?status` from the start, and its receipt (`"kind": "live"`, `complete` or `failed`) once it ends; live viewers get no `X-Hoody-Pipe-Transfer-Id`. |
| `live` | query | Live broadcast: start streaming at once, even with no viewers, and let any number of viewers join and leave at any time (`GET /{path}?live`; up to 256 at once). Nothing waits for a receiver and nothing is stored: bytes sent while nobody watches are dropped. Viewers are never in lockstep: one that falls behind skips ahead (WebM: whole Clusters, resuming at a keyframe Cluster) or is cut, and never slows the sender or the others. **WebM bodies** (starting with the EBML magic, e.g. MediaRecorder or `ffmpeg -f webm`) get keyframe joins: a viewer receives the stream header, then the stream from the next Cluster that starts with a video keyframe (any Cluster for audio-only). A viewer that was there before the first Cluster gets the stream from its first byte. Join delay is the keyframe interval. **Any other body** (logs, text, other containers) is sent to a viewer from the next chunk on. **Status lines** (at most four): `[INFO] Live: streaming. Viewers can join at any time.`, then `[INFO] Live stream ended (peak N viewers).` on a clean end, or the idle-timeout / failure `[ERROR]` lines. Viewer counts are on `?progress` and `?status` (`kind: "live"`). **Ending:** a clean end lets each viewer take what it was already sent (up to 60 s), then its body ends normally. A sender that disconnects, fails or idles 5 minutes cuts every viewer (their bodies end without the chunked terminator, which clients report as an error). The name is free for reuse as soon as the sender ends, unless the sender held it with `X-Hoody-Pipe-Sender-Key`. Not with `n` above 1, `sha256`, `ws` or a multipart body (400). A name with waiting or streaming ordinary transfers, or a WebSocket pair, is 409, except on a name held by `X-Hoody-Pipe-Sender-Key` with its key: there, receivers of an ordinary transfer left waiting without its sender are turned away (409 to them) and the stream starts. At most 100 live streams and 4096 viewer responses at once (429). `wait` is validated but a live sender never waits. **Values:** `?live` (bare), `true`, `yes`, `1` → live; `false`, `no`, `0` → an ordinary sender. |
| `pipeSenderKey` | header `X-Hoody-Pipe-Sender-Key` | With `live`: a secret that holds the name for this sender. The first live sender that sends one holds the name while it streams and for 1 hour after its stream ends; in that time every POST or PUT on the name, live or not, must send the same key (403 otherwise), and `?ws` on the name is 409. Viewers never need it. Send it on every restart of the stream; a name held by nobody takes a new key. The hold starts with that first keyed sender, so start the stream before sharing its viewer link. Only a hash of the key is kept, in memory. 16-128 characters `A-Z a-z 0-9 _ -` (400 otherwise); without `live` on a name nobody holds, 400. At most 1000 names are held at once (429 for a new key past that; nothing is released early). |

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `POST /api/v1/pipe/{path}`
**CLI:** `hoody pipe send <path>`

---

### `client.pipe.kit` (3) — info

#### `getCheatsheet` — Get help text with curl examples

```typescript
client.pipe.kit.getCheatsheet()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/pipe/help`
**CLI:** `hoody pipe cheatsheet get`

---

#### `getHealth` — Service health check

```typescript
client.pipe.kit.getHealth()
```

**Returns:** `Promise<PipeKitGetHealthResponse>`  |  **HTTP:** `GET /api/v1/pipe/health`
**CLI:** `hoody pipe health`

---

#### `getMetrics` — Service metrics (Prometheus)

```typescript
client.pipe.kit.getMetrics()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/pipe/metrics`
**CLI:** `hoody pipe metrics`

