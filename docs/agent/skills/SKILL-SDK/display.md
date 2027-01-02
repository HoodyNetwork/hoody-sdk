> _**SDK skill · `display` namespace** · ~16,578 tokens · hoody-sdk v1.0.13_

# `display` — programmatic GUI desktops with screenshots, input, and windows

## Purpose

Per-computer HTML5 desktop (X11 via proxy): screenshots, input, windows, clipboard.

## When to use

- Start a desktop program and show it to a person (workflow 1).
- Click/type/drag/scroll at coords; screenshots/thumbnails for vision; X11 window ops; clipboard r/w.

## When NOT to use

Not for: opening an app for a person to use in the browser → `run` (workflow 1 there starts it with a screen and prints the address), shell → `terminal`/`exec`, files → `files`, headless web → `browser`, toasts → `notifications`.

## Prerequisites

- An X11 display with a program on it: workflow 1 makes both. No `terminal_id` value ever implies a display in `terminal.sessions.create`: name it, as a string.
- Display ID resolution: `*-display-N.*` host (e.g. `https://{projectId}-{computerId}-display-1.{server}.computers.hoody.com` for display `1`) or query override `?displayId=N`.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`client` is scoped to one computer (`withComputer()`). Every call needs `{ displayId: 10 }` in its options: without it the call goes to display 1, often the person's own. `P`, `C` and `N` are `project_id`, `id` and `server_name` of `client.api.computers.get(computerId)`.

### 1. Start a desktop program, see it, show it to the person

Takes a number that is free, here 10, for the terminal and its display:

```typescript
const term = { serviceIndex: 10 }, on10 = { displayId: 10 };
const used = (await client.terminal.system.listDisplays()).data as unknown as Array<{ display: string | number }>;
if (used.some((d) => String(d.display) === '10')) throw new Error('display 10 is in use: take another number everywhere');
await client.terminal.sessions.create({ terminal_id: '10', display: '10', exclusive: true }, term); // 409 SESSION_EXISTS: the same
await client.terminal.commands.run({ command: 'gimp &', wait: true }, { terminal_id: '10' }, term);
const seen = await client.display.windows.wait({ condition: 'window-present', match: 'class', pattern: 'gimp', timeoutMs: 25000 }, on10);
if (!seen.data!.success) throw new Error('no window yet');
const shot = (await client.display.screenshots.capture({ ...on10, base64: true, region: '0,0,1280,800' })).data as any; // shot.image.data
console.log(`https://${P}-${C}-display-10.${N}.computers.hoody.com`); // the link for the person
```

- **It stopped because no window came?** `gimp &` gives the shell back at once, so its command does not fail when the program does. Do not hand out the link yet. Read what the program wrote in its terminal: `client.terminal.sessions.getSnapshot({ terminal_id: '10' }, term)`. `command not found`: it is not installed, ask before you install it. No message: it may be slow or its window has another class; look at `windows.list` and go on from the wait step (the steps before it are done). Do not start it a second time before that.
- **Whoever has the link sees the screen, clicks, types and reads the clipboard,** and, without access rules, can reach the whole computer (terminal, files) from it. Give it only to people the person trusts with all of that.
- The `region` is there because a display that no viewer has opened yet is 8192x4096: scaled down as a whole, the window is very small in it. When the window is not in that part, `windows.getGeometry` says where it is (workflow 3 finds its id), or look at the whole screen once with `maxWidth: 1600` in place of the `region`.
- One program, one number: each display then has its own link and its own pictures and input. Put programs on one display only when they shall be seen together.
- A whole desktop instead of one program: see "Open a program on "desktop 1"" below.
- To end what you started: find the pid of the program you started (check its `user` and `ppid`: the person may have one open too) with `client.terminal.processes.list({ filter: 'gimp' })`, signal that pid with `client.terminal.processes.signal({ pid, signal: 'SIGTERM' })`, then `client.terminal.sessions.delete('10', undefined, term)` and `client.terminal.system.stopDisplay(10)`. Unsaved work in the program is lost. The last step ends every program on that display: only when nothing else uses it. Signal the pid, never the name: a name reaches every such program on the computer.

### Open a program on "desktop 1"

Desktop N is display and terminal `1600 + N`: desktop 1 is **1601**, never display 1. The first call starts the desktop, or leaves a running one as it is.

```typescript
const desk = { serviceIndex: 1601 }, onDesk = { displayId: 1601 };
await client.terminal.sessions.create({ terminal_id: '1601', display: '1601', desktop: true, desktop_env: 'xfce' }, desk);
const up = await client.display.windows.wait({ condition: 'window-present', match: 'class', pattern: 'xfce4-panel|mate-panel', timeoutMs: 25000 }, onDesk);
if (!up.data!.success) throw new Error('the desktop is not up yet');
await client.terminal.commands.run({ command: 'soffice --calc /home/user/table.ods &', wait: true }, { terminal_id: '1601' }, desk);
const open = await client.display.windows.wait({ condition: 'window-present', match: 'name', pattern: 'table\\.ods', timeoutMs: 25000 }, onDesk);
if (!open.data!.success) throw new Error('no window yet');
console.log(`https://${P}-${C}-desktop-1.${N}.computers.hoody.com`); // the link for the person
```

- Never start a screen of your own for it (`Xvfb`, `startxfce4`).
- Never delete terminal 1601 or stop display 1601 to tidy up: that closes programs the person may be using, and unsaved work is lost. End only the program you started, by its pid.
- The desktop doesn't come up, and the first call said `already_active`? Its screen was stopped, or terminal 1601 was started without a desktop. Ask the person first, also with `display_ready: false`: programs may be running in its shell. Then delete terminal 1601 and run the first call again.
- Say that it is open on desktop 1 only when the last wait answered `true`. Otherwise say that it is not, and what you did try.
- No window? Take a screenshot of display 1601: the program may be asking something first. Or it was already open on another screen and opened the file there (LibreOffice does).

### 2. See, act, see again

```typescript
const before = (await client.display.screenshots.capture({ ...on10, base64: true })).data as any; // before.image.data
// Look at the picture first, then put a point of your own window in place of 120, 80:
// Only a click: await client.display.input.click({ x: 120, y: 80 }, on10). Not before typing: type clicks the point itself
await client.display.input.type({ x: 120, y: 80, text: 'hello world\n' }, on10); // clicks there, types, \n presses Return
const after = (await client.display.screenshots.capture({ ...on10, base64: true })).data as any;
```

- **A pixel of a full PNG screenshot is a click coordinate.** With a `region`, add its `x1` and `y1`. A scaled image needs its `source` rectangle (Example 2).
- A `200` means that the click was delivered, not that the program acted on it: look again. There is no cheap change check: every capture is a full new one, and its `timestamp` is only the time in seconds.
- `keyboard.type` types into the window that has the focus; add a `delay` (0 to 1000 ms per key; in all at most 4 s per line and 25 s per request, else a 400) when a program drops characters.

### 3. Find a window, focus it, press keys

```typescript
const found = (await client.display.windows.search({ pattern: 'Notes', name: true }, on10)).data!.windows ?? [];
if (found.length !== 1) throw new Error(`${found.length} windows match`);
const wid = found[0]!;
const focus = await client.display.windows.focus({ windowId: wid, sync: true }, on10);
if (!focus.data!.details?.inputFocus) throw new Error('no keyboard focus: do not type');
await client.display.keyboard.press({ keys: ['ctrl+Home'] }, on10); // goes to that window
```

- `pattern` is a regular expression; `name` (the title), `class` and `classname` pick what it is matched against. No match, or several: `windows.list` shows the windows (at most 200) with their ids, titles and places; take the id from there.
- `inputFocus: false` means that the window is hidden, for example minimized: `windows.restore` it, then focus again. `409 SYNC_TIMEOUT` after 5 s: the focus was not seen, do not type either. `windows.getActive` and `windows.raise` are no substitute for this check.
- Keys: up to 20 combinations, pressed in turn: `Return`, `Escape`, `Tab`, `BackSpace`, `Delete`, `Up`/`Down`/`Left`/`Right`, `Home`, `End`, `Page_Up`, `F1`…, joined to `ctrl`, `shift`, `alt`, `super` with `+` (X keysym names, upper and lower case count). Focus the window as above even when you name it with `window`: without the focus the keys are only simulated, which many programs ignore (`details.warning` says so).
- `409 NO_WINDOW_MANAGER` from `windows.list` or `windows.getActive`: none runs there, and retrying does not help. `windows.search`, geometry, mouse and keyboard work without one, and so does `windows.focus` on a window that can be seen.

### 4. Drag / select

`client.display.input.drag({ startX: 50, startY: 50, endX: 200, endY: 150, steps: 20 }, on10)`.

- `input.drag`: more `steps` (at most 1000) help when a program misses fast moves. `input.select` clicks one point and shift-clicks the other.
- After a drag that broke off, or when clicks act as if Shift were held, `input.reset` releases every key and button (Quirks).

### 5. Clipboard hand-off

```typescript
await client.display.clipboard.set({ text: 'pasted text' }, on10);
if ((await client.display.clipboard.get(on10)).data!.text !== 'pasted text') throw new Error('the clipboard write failed');
await client.display.keyboard.press({ keys: ['ctrl+v'] }, on10); // into the window with the focus (workflow 3)
```

- A program that pastes from the primary selection needs `selection` `primary` in `clipboard.set` and `clipboard.get`, and the keys `shift+Insert`.

### 6. Batch input replay

- `input.actMany` sends up to 50 actions in one request (Example 1). It stops at the first failure and still answers 200, so check `success` and `failed`. 

### 7. Hold a key or a button

- `keyboard.down` / `keyboard.up` hold and release one key. Give the hold a limit (`holdMs: 5000`): without it the key stays down, also after your program has ended, until it is released. To release a hold made with a `window`, pass the same `window` to `keyboard.up`.

### 8. Follow window changes

`windows.stream` opens a Server-Sent Events stream: first a `snapshot` of the listed windows, then `closed`, `opened`, `title_changed`, `raised` and `activated` as they happen (Example 3). Replace your window state with every `snapshot`: there is no replay. Open a new stream after an `error` or `end` event; `end` comes after 30 minutes at the latest.

## Quirks & gotchas

- `?displayId=N` overrides `*-display-N.*` host.
- `displayId` `1..999999`, digits only (must match `^\d+$`); over raw HTTP an out-of-range or non-numeric value is silently ignored and the id is taken from the host instead; the SDK refuses such a value with a `ValidationError` before sending.
- Requests for a screenshot image return binary PNG, or the format asked for with `format`; turn `base64` on for JSON: `image.data`, with `info.timestamp` and `info.full.width`/`height`. The metadata-only form still takes a full capture and only leaves the image out.
- `screenshots.get` takes a string containing the capture's `timestamp` (Unix seconds, or milliseconds, microseconds or nanoseconds), a date such as its `timestamp_human`, its file name or stem, or `latest`/`newest`. A file name or stem identifies one capture even when captures share a second. An unparseable value returns `400 VALIDATION_ERROR`.
- A screenshot spans the whole screen at its current size, and where no window is, the image is transparent. Take a new one after a viewer attaches: the screen then takes the viewer's size, the windows move, and the size can stay after the viewer has gone. `display.getGeometry` returns the size.
- `maxWidth` and `maxHeight` (1-16383) scale to fit without stretching or enlarging the image; `format` is `png`, `jpeg` or `webp`, and `quality` (1-100, default 80) is taken only with `format` `jpeg` or `webp` (with `png` or no `format` it is a `400`). Any one of the four switches the answer to the scaled form: the base64 `image` carries `width`, `height` and `source` and no `dataUrl`; a binary answer carries the headers `X-Hoody-Image-Width`, `X-Hoody-Image-Height` and `X-Hoody-Source-Rect` (`x,y,width,height`). Areas with no window are white in a JPEG. The stored capture stays a full-size PNG, so `screenshots.get` and `screenshots.getLatest` return the original. A `webp` image larger than 7680x2160 pixels in all (`quality` 100: 5120x2880) is a `400 VALIDATION_ERROR`: take PNG or JPEG, or set `maxWidth`.
- `captureContext` on `screenshots.capture` (`screenshotContext: true` on `input.act`) adds `capture`: `startedAtMs` and `endedAtMs` (Unix milliseconds) around the capture, and `cursorBefore` / `cursorAfter`, the pointer in screen coordinates just before and just after it, or `null` when it could not be read. A binary answer carries the same object as the `X-Hoody-Capture` header.
- `input.click` and `input.type` refuse a point with no viewable window with `409 WINDOW_NOT_VIEWABLE` and click nothing: the bare desktop between windows, or a hidden window (unless an open menu takes the click). A point outside the display's current size is `400 VALIDATION_ERROR`. After a click, `details.pointer` reports where the pointer was and the window under it (`x`, `y`, `window`).
- A line break in `text` (`\n`, `\r\n` or `\r`) presses Return in `keyboard.type` and `input.type`; `\t` presses Tab. Every other key goes through `keyboard.press`.
- `409 WINDOW_NOT_VIEWABLE` from `keyboard.type` or `keyboard.press` without a `window` means nothing was sent: no viewable window has keyboard focus; focus one first (workflow 3). The check is no guarantee: keys pressed over the bare desktop can still reach desktop shortcuts, and keys go unchecked when the check cannot run. A named `window` that no longer exists is `404 WINDOW_NOT_FOUND`.
- Clipboard `selection`: `clipboard` (default), `primary`, `secondary`. PRIMARY ≠ Ctrl+V.
- Window IDs are accepted as decimal or hex (`0x...`). `windows.list`, `windows.search` and `windows.getActive` return decimal numbers; the path-parameter routes (`windows.get`, `windows.getGeometry`, `windows.getTitle`) echo `windowId` exactly as sent, as a string. Compare ids as numbers, not strings.
- `windows.focus` answers `success: true` also when it could only activate the window: `details.inputFocus: false`, with a `warning`. `windows.getActive` confirms the activation only.
- `windows.close` (and `window/close` in a batch) destroys the window without asking the program: unsaved work is lost.
- `windows.list` returns at most 200 windows, each with `windowId`, `pid`, `name`, `class`, `desktop`, `geometry` (`{x,y,width,height}`), `focused`, `states` and `stackPosition`. The window in front is the parent object's `frontWindowId` (the highest `stackPosition`), not the first one of the list and not always `focusedWindowId`, the active one. `frontWindowId` and every `stackPosition` are `null` when the order could not be read: list again. `focusedWindowId` is `null` when no window is active. A window that cannot be seen has `stackPosition` `null`, but a minimized one can keep its position and even be `frontWindowId`: its `states` then carry `_NET_WM_STATE_HIDDEN`, and `onlyVisible` leaves it out. A menu or popup is not in the list. A display that no program has used yet answers with an empty list and is not started by it.
- `windows.raise` with `sync` on answers once the window is `frontWindowId`, or `409 SYNC_TIMEOUT` after 3 s; the raise was still sent. Any other failure comes at once (`503`, `409 NO_WINDOW_MANAGER` or `500 INPUT_ACTION_FAILED`). Without `sync` nothing is checked. It promises no keyboard focus. With a viewer attached the viewer decides and may refuse (read-only, or a dialog is open); a window that already has the viewer's focus is not raised again and can stay behind (`409`). `429 QUEUE_FULL`: too many such waits at once (4 per display, 16 in all, shared with `windows.wait`). In a batch the entry fails inside the HTTP 200 answer, and the later entries are skipped.
- `windows.stream` events: `snapshot` {`display`, `parked`, `frontWindowId`, `focusedWindowId`, `windows`: [{`windowId`, `name`}]}, `opened` {`windowId`, `name`}, `closed` {`windowId`}, `title_changed` {`windowId`, `name`}, `raised` {`previousFrontWindowId`, `frontWindowId`}, `activated` {`previousFocusedWindowId`, `focusedWindowId`}, all with `display`; `error` {`code`, `error`, `details`}; `end` {`reason`}. It looks about once per second, so a shorter change can be missed. A `: heartbeat` comment line arrives every 10 s. A display that no program has used yet is not started by the stream: its snapshot is empty with `parked: true`, and a new one follows once something starts it. Treat a closed connection like an `end`. At most 8 streams per display and 32 in all (`429 QUEUE_FULL`).
- The HTML5 client page has no SDK method. Build its URL with `client.embeds.display.client()` on a client scoped to one computer (`withComputer()`), and open it or put it in an iframe. On an unscoped client pass the computer as the first argument (`client.embeds.display.client(computer)`); without one the call throws `TARGET_INVALID`.
- List stored screenshots with `client.display.screenshots.list({ displayId: 1 })`; the list method belongs to the `screenshots` service.
- `screenshots.save(path?, options?)` takes a new screenshot and writes the PNG on the computer's filesystem, not on the machine the SDK runs on, replacing a file that is already there. `path` is an absolute `.png` file in a folder that exists; a bare file name, or no `path`, saves under `/hoody/storage/hoody-sdk/screenshots`. Options: `dir` (instead of `path`: a generated file name in that folder, which is created) and `displayOptions: { displayId }` to pick the display. It resolves to `{ path, size, timestamp, source, format }` itself, with no `.data` envelope, throws `ScreenshotSaveError` (read its `code`) and needs a client scoped to one computer (`withComputer()`).
- `display.get` returns display info, a window list (its `id` is a viewer id that `windows.*` and `input.*` do not take: get theirs from `windows.list` or `windows.search`) and the screenshot list, but NOT the screen's size: that is `display.getGeometry`.
- `input.reset` releases, in one call, every key and button held through this API, Shift / Ctrl / Alt / Super / Meta and the mouse buttons 1-5, and is safe when nothing is stuck. A button 6 or 7 that something else left pressed needs a mouse up on that button.
- When `input.act` fails only at its screenshot, the action already ran: the answer carries it in `action`, and `details.help` says not to repeat the request. Take a fresh screenshot with `screenshots.capture` instead of sending the action again. A screenshot failure after `input.wait` also carries the completed wait in `action`.
- `windows.wait` answers 200 even when it times out: the body is `success: false, timedOut: true`, so check `timedOut`, not the status. `timeoutMs` is 100-25000 (default 10000).
- `windows.restore` waits by default (`sync`, up to 2 s) until the window manager reports the window as no longer minimized, unlike the other window actions; a window still minimized after that is `409 SYNC_TIMEOUT`. With `sync: false` the answer's `details.state` is `null`, unless the window was already normal: that no-op answers `details.state: "normal"` with `details.synced: true`.

## Common errors

- `400 NO_DISPLAY_CONTEXT` — supply `?displayId=N` or `*-display-N.*`.
- `503 DISPLAY_NOT_AVAILABLE` — the display does not run or did not answer in time. A computer has none until a terminal session starts one (workflow 1). `details` can say more: `state` `x-live` means that programs and input work, but the viewer and screenshots do not; `reason` `dependency_missing` means that software is missing on the computer, and trying again does not help. When the message says that the display is still starting, try again in a few seconds.
- `500 SCREENSHOT_FAILED` — the picture could not be taken or converted; `details.message` says which. If only the smaller or converted image failed, ask for the PNG without a size, quality or format option. If it timed out (`details.help` says so), try again in a few seconds; if it happens again, open the display once in a browser, which makes its screen smaller. `503 COMMAND_DEADLINE_EXCEEDED` on a screenshot: others of a large screen were still being converted, ask again.
- `404 SCREENSHOT_NOT_FOUND` on `screenshots.get` or `screenshots.getLatest` — no stored capture has that timestamp, or none is stored yet on that display. Take a new one with `screenshots.capture`: `screenshots.getLatest` returns the latest stored image and takes none.
- `409 WINDOW_NOT_VIEWABLE` — nothing was clicked or typed: no viewable window at the point, or none with keyboard focus (Quirks).
- `404 WINDOW_NOT_FOUND` — the window is gone (on restore: or not managed by the window manager); search for it again.
- `409 NO_WINDOW_MANAGER` — none runs on the display; retrying does not help (workflow 3).
- `409 SYNC_TIMEOUT` — the `sync` wait ran out, but the request was sent: list the windows again.
- `429 QUEUE_FULL` — too many commands, waits or event streams at once (on that display or in all); wait for one to finish or close a stream, then retry.
- `500 CLIPBOARD_FAILED` — the clipboard could not be read or written; read it back after a write.
- `400 VALIDATION_ERROR` — a malformed parameter, or a click outside the display's current size (not clicked).
- An `input.act` error whose answer carries `action` — the action already ran: take a fresh screenshot, do not resend it (Quirks).

## Related namespaces

`terminal`, `notifications`, `browser`, `files`, `exec`.

## Examples

`P`, `C` and `N` are the project id, the computer id and the server name, from `computers.get` (`client.api.computers.get(computerId)`). The examples use display 10, made with workflow 1. Clicks, keys and clipboard writes on display 1 land among the person's windows: use it only when they asked for that.

### 1. Batch input replay — one POST, many actions

**Goal:** move, wait, click, wait and type in one request. Each item of `actions` (at most 50) is `{ action, params }`. `action` is the action's route path, whatever mode you call from (`keyboard/key`, not `keyboard/press`), and `params` its body. The names: `mouse/` + `click`, `double-click`, `move`, `move-relative`, `down`, `up`, `scroll`; `keyboard/` + `type`, `key`, `key-down`, `key-up`; `input/` + `click-at`, `type-at`, `drag`, `select`, `wait` (here with `ms` only); `clipboard/` + `read` (its one optional param names the selection), `write` (params: the body of `clipboard.set`); `window/` + `focus`, `raise`, `minimize`, `restore`, `move`, `resize`, `close`, `search`. The batch stops at the first failure and nothing is rolled back. A failed action is still HTTP 200: check `success`, then `completed` (the actions that ran), `failed` (`{index, action, error}`) and `skipped`.

```typescript
const batch = await client.display.input.actMany(
  {
    actions: [
      { action: 'mouse/move',    params: { x: 120, y: 80 } },
      { action: 'input/wait',    params: { ms: 150 } },
      { action: 'mouse/click',   params: { button: 1 } },
      { action: 'input/wait',    params: { ms: 150 } },
      { action: 'keyboard/type', params: { text: 'replayed', delay: 15 } },
    ],
  },
  { displayId: 10 },
);
if (!batch.data!.success) throw new Error(`Batch failed: ${batch.data!.failed?.error}`);
```

`input.wait` alone (`ms` 50 to 30000) pauses between separate calls.

### 2. Small screenshots for a phone, and clicking from them

**Goal:** keep each screenshot small over a slow link, then click a point picked on the scaled image. On a display that no viewer has opened yet the screen is 8192x4096: add a `region` (workflow 1), or the window is too small to read. `image.source` is the screen rectangle the image shows and `image.width` / `image.height` its size, so a point (i, j) on the image is screen point (`source.x + floor((i + 0.5) * source.width / image.width)`, `source.y + floor((j + 0.5) * source.height / image.height)`).

```typescript
const shot = (await client.display.screenshots.capture({
  displayId: 10, base64: true, maxWidth: 800, format: 'jpeg', quality: 70,
})).data as any; // { info, image: { data, mimeType, width, height, source } }
const { width, height, source } = shot.image;
const toScreen = (i: number, j: number) => ({
  x: source.x + Math.floor(((i + 0.5) * source.width) / width),
  y: source.y + Math.floor(((j + 0.5) * source.height) / height),
});
await client.display.input.click({ ...toScreen(400, 200), button: 1 }, { displayId: 10 });
```

`input.act` takes the same options for the screenshot it takes after its action: `screenshotMaxWidth`, `screenshotMaxHeight`, `screenshotFormat`, `screenshotQuality` and `screenshotContext`, answered under `screenshot`.

### 3. Follow window changes, and raise a window with confirmation

**Goal:** react when a window opens, closes, changes its title or comes to the front, without polling `windows.list`; then bring one window to the front and know that it got there.

```typescript
const events = await client.display.windows.stream({ displayId: 10 });
void (async () => {
  for await (const ev of events) {
    if (!ev.declared) continue;
    if (ev.event === 'snapshot') { /* replace your window state with ev.data.windows */ }
    if (ev.event === 'raised') console.log('front:', ev.data.frontWindowId);
    if (ev.event === 'error' || ev.event === 'end') break; // open a new stream to go on
  }
})();
await events.response; // accepted after the first observation: the snapshot is the state before the raise
await client.display.windows.raise({ windowId: 4194307, sync: true }, { displayId: 10 });
await events.return(); // close the stream
```

## Reference

**Accessor:** `client.display`  |  **Import:** `import * as display from 'hoody-sdk/display'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.display.clipboard.get()` returns `Promise<DisplayClipboardGetResponse>`.

**Services** (the ones the notes and examples above call most come first):

- `client.display.windows`: close, focus, get, getActive, getGeometry, getTitle, list, minimize, move, raise, resize, restore, search, stream, wait
- `client.display.input`: act, actMany, click, drag, reset, select, type, wait
- `client.display.screenshots`: capture, get, getLatest, list, save
- `client.display`: get, getGeometry
- `client.display.clipboard`: get, set
- `client.display.keyboard`: down, press, type, up
- `client.display.kit`: getHealth
- `client.display.mouse`: click, doubleClick, down, getPosition, move, moveBy, scroll, up
- `client.display.thumbnails`: capture, get, getLatest

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section when the name is there, else in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `displayId` | query | Display ID to use (overrides the `*-display-N.*` hostname pattern). Valid range: 1-999999 |

### `client.display.windows` (15) — Window management operations

**Shared parameters of `client.display.windows`:**

| Parameter | In | Description |
|---|---|---|
| `windowId` | path | Window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits |

#### `close` — Close a window

```typescript
client.display.windows.close(data: DisplayWindowsCloseRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowIdBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/close`
**CLI:** `hoody display windows close <window-id>`

---

#### `focus` — Focus/activate a window

```typescript
client.display.windows.focus(data: DisplayWindowsFocusRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowSyncBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/focus`
**CLI:** `hoody display windows focus <window-id>`

---

#### `get` — Get extended properties for a window

```typescript
client.display.windows.get(windowId: string, options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/window/{windowId}/properties`
**CLI:** `hoody display windows get <window-id>`

---

#### `getActive` — Get the active window ID

```typescript
client.display.windows.getActive(options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/window/active`
**CLI:** `hoody display windows active get`

---

#### `getGeometry` — Get window position and size

```typescript
client.display.windows.getGeometry(windowId: string, options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/window/{windowId}/geometry`
**CLI:** `hoody display windows geometry get <window-id>`

---

#### `getTitle` — Get window title

```typescript
client.display.windows.getTitle(windowId: string, options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/window/{windowId}/name`
**CLI:** `hoody display windows title get <window-id>`

---

#### `list` — List windows on the current display

```typescript
client.display.windows.list(options?: { displayId?: number; onlyVisible?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `onlyVisible` | query | Drop windows carrying `_NET_WM_STATE_HIDDEN`. A minimized window carries that state, so this does exclude minimized windows. This is a different test from the `onlyVisible` on `window/search` and `input/wait-until`, which ask the X server whether the window is viewable and still match a minimized one. |

**HTTP:** `GET /api/v1/display/windows`
**CLI:** `hoody display windows list`

---

#### `minimize` — Minimize a window

```typescript
client.display.windows.minimize(data: DisplayWindowsMinimizeRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowSyncBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/minimize`
**CLI:** `hoody display windows minimize <window-id>`

---

#### `move` — Move a window

```typescript
client.display.windows.move(data: DisplayWindowsMoveRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowMoveBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/move`
**CLI:** `hoody display windows move <window-id> --x <x> --y <y>`

---

#### `raise` — Raise a window to the top

```typescript
client.display.windows.raise(data: DisplayWindowsRaiseRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowRaiseBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/raise`
**CLI:** `hoody display windows raise <window-id>`

---

#### `resize` — Resize a window

```typescript
client.display.windows.resize(data: DisplayWindowsResizeRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowResizeBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/resize`
**CLI:** `hoody display windows resize <window-id> --width <width> --height <height>`

---

#### `restore` — Restore (un-minimize) a window

```typescript
client.display.windows.restore(data: DisplayWindowsRestoreRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowRestoreBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/restore`
**CLI:** `hoody display windows restore <window-id>`

---

#### `search` — Search for windows by pattern

```typescript
client.display.windows.search(data: DisplayWindowsSearchRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WindowSearchBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/window/search`
**CLI:** `hoody display windows search --pattern <pattern>`

---

#### `stream` — Stream window changes on the current display

```typescript
client.display.windows.stream(options?: { displayId?: number; idleTimeoutMs?: number })
```

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<DisplayWindowsStreamFrames>>>`  |  **HTTP:** `GET /api/v1/display/events`
**CLI:** `hoody display windows stream`

---

#### `wait` — Wait for a window to appear or disappear

```typescript
client.display.windows.wait(data: DisplayWindowsWaitRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WaitUntilBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/wait-until`
**CLI:** `hoody display windows wait --condition <condition>`

---

### `client.display.input` (8) — Mouse, keyboard, and window control operations

#### `act` — Execute one action with optional screenshot

```typescript
client.display.input.act(data: DisplayInputActRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `ActBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/act`
**CLI:** `hoody display input act --action <action>`

---

#### `actMany` — Execute a sequence of actions

```typescript
client.display.input.actMany(data: DisplayInputActManyRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `BatchBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/batch`
**CLI:** `hoody display input batch act --actions <actions>`

---

#### `click` — Move cursor and click

```typescript
client.display.input.click(data: DisplayInputClickRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `ClickAtBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/click-at`
**CLI:** `hoody display input click --x <x> --y <y>`

---

#### `drag` — Drag from one position to another

```typescript
client.display.input.drag(data: DisplayInputDragRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `DragBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/drag`
**CLI:** `hoody display input drag --start-x <start-x> --start-y <start-y> --end-x <end-x> --end-y <end-y>`

---

#### `reset` — Emergency release all inputs

```typescript
client.display.input.reset(data?: DisplayInputResetRequest, options?: { displayId?: number })
```

**HTTP:** `POST /api/v1/display/input/reset`
**CLI:** `hoody display input reset`

---

#### `select` — Select a range via click + shift-click

```typescript
client.display.input.select(data: DisplayInputSelectRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `SelectBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/select`
**CLI:** `hoody display input select --x <x> --y <y> --end-x <end-x> --end-y <end-y>`

---

#### `type` — Move, click, and type in one operation

```typescript
client.display.input.type(data: DisplayInputTypeRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `TypeAtBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/type-at`
**CLI:** `hoody display input type --x <x> --y <y> --text <text>`

---

#### `wait` — Wait for a duration with optional screenshot

```typescript
client.display.input.wait(data: DisplayInputWaitRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `WaitBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/input/wait`
**CLI:** `hoody display input wait --ms <ms>`

---

### `client.display.screenshots` (5) — Screenshot capture and retrieval operations

**Shared parameters of `client.display.screenshots`:**

| Parameter | In | Description |
|---|---|---|
| `base64` | query | Return base64-encoded JSON response instead of binary image. Useful for AI agents and systems that can't handle binary data. Accepted values: `true`, `1`, `` (empty) - Return base64 JSON; `false`, `0` - Return binary (default) |

#### `capture` — Capture a new screenshot

```typescript
client.display.screenshots.capture(options: { displayId?: number; metadata: true })  // → Promise<DisplayScreenshotsCaptureResponse>
client.display.screenshots.capture(options?: { base64?: boolean; displayId?: number; region?: string; cursor?: boolean; maxWidth?: number; maxHeight?: number; format?: "png" | "jpeg" | "webp"; quality?: number; captureContext?: boolean; metadata?: false })  // → Promise<ApiResponse<ArrayBuffer> | { statusCode: number; message: string; data: { info: ScreenshotInfo; image: CapturedImageData; cursor?: { x: number; y: number }; capture?: CaptureContext } }>
client.display.screenshots.capture(options?: { base64?: boolean; displayId?: number; region?: string; cursor?: boolean; maxWidth?: number; maxHeight?: number; format?: "png" | "jpeg" | "webp"; quality?: number; captureContext?: boolean; metadata?: boolean })  // → Promise<DisplayScreenshotsCaptureResponse> | Promise<ApiResponse<ArrayBuffer> | { statusCode: number; message: string; data: { info: ScreenshotInfo; image: CapturedImageData; cursor?: { x: number; y: number }; capture?: CaptureContext } }>
```

| Parameter | In | Description |
|---|---|---|
| `region` | query | Crop the returned image to `x1,y1,x2,y2`. Minimum 10x10 px, maximum 65535 on each axis, `x2 > x1` and `y2 > y1`; anything else, an empty `region` or one given twice included, is a 400. A capture spans the whole screen, so these are screen coordinates: the same ones `POST /api/v1/display/input/click-at` takes and `GET /api/v1/display/input/display-geometry` describes. The cropped image starts at `x1,y1`: its pixel (x, y) is screen point (x1 + x, y1 + y), unless `maxWidth` or `maxHeight` made it smaller (see the screenshot route). The region must lie inside the captured screen (`x2` at most its width, `y2` at most its height): one that does not is a 400 `VALIDATION_ERROR` naming the screen size. That check needs the capture, so it comes after the display was started. |
| `cursor` | query | Include the pointer position in the response. Only has an effect on the base64 JSON form, which gains a `cursor` object; a binary PNG response has nowhere to put it. Accepted values: `true`, `1`, `` (empty). Anything else is off. |
| `maxWidth` | query | Fit the image inside this width, in pixels (1-16383, digits only, given once). The image keeps its aspect ratio and is never enlarged. |
| `maxHeight` | query | Fit the image inside this height, in pixels (1-16383, digits only, given once). The image keeps its aspect ratio and is never enlarged. |
| `format` | query | Image format of the answer: `png` (the stored format), `jpeg` or `webp`, lowercase. Transparent areas are white in a JPEG. A very large screen needs `maxWidth` with `webp`. |
| `quality` | query | Quality of a `jpeg` or `webp` image, 1-100 (default 80). Only with `format` jpeg or webp; with any other format it is a 400. |
| `captureContext` | query | Report when the capture ran and where the pointer was (`capture`, or the `X-Hoody-Capture` header of a binary answer). Accepted values: `true`, `1`, `` (empty) for on, `false`, `0` for off; anything else, or the parameter given twice, is a 400. |
| `metadata` | option | Answer the screenshot metadata instead of the image. |

**Returns:** see each form above  |  **HTTP:** `GET /api/v1/display/screenshot` (with `metadata: true`: `GET /api/v1/display/screenshot/info`)
**CLI:** `hoody display screenshots capture`

---

#### `get` — Retrieve a specific screenshot by timestamp

```typescript
client.display.screenshots.get(timestamp: string, options?: { base64?: boolean; displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `timestamp` | path | The screenshot to return. Any of these names it: Unix time in seconds (`1749541160`), with or without a fraction (`1749541160.5`). Unix time in milliseconds, microseconds or nanoseconds (`1749541160123`); the unit is read from the number of whole digits after any leading zeros (12 or more is milliseconds, 15 or more microseconds, 18 or more nanoseconds). A number that equals a stored `timestamp` exactly, as written, matches that screenshot first. A date and time, such as the `timestamp_human` field (`2025-06-10T07:39:20+00:00`): an ISO 8601 calendar date written with dashes (`2025-06-10T07:39:20Z`, with an offset or none, or `2025-06-10` alone), an RFC 2822 date (`Tue, 10 Jun 2025 07:39:20 GMT`), or a date such as `06/10/2025 07:39:20`. A date with no zone is read as UTC. ISO 8601 week and ordinal dates and the form without dashes are not accepted. A date first matches the screenshot whose `timestamp_human` is that second, then one whose `timestamp` is: `timestamp_human` is when the file was written, which can be a few seconds after `timestamp`, so one second can name two different screenshots. Unix time matches `timestamp` only. The screenshot's file name from `full.path` or `thumbnail.path` (`1749541160.4242.17.png`), or the whole path, URL-encoded. This names exactly that screenshot, even when another was taken in the same second. The `.png` can be left off a name in three parts (`1749541160.4242.17`); an older single-number name (`1749541160.png`) needs it, as without it the value is Unix time. `latest` (or `newest`): the newest stored screenshot. Times are matched to the second. Two screenshots taken in the same second share a timestamp: Unix time returns the newer one (after any exact match as written), a date the first one whose `timestamp_human` is that second (which can be the older). Use the file name to pick a screenshot exactly. Anything else is a 400 `VALIDATION_ERROR`. |

**Returns:** `Promise<ApiResponse<ArrayBuffer> | DisplayScreenshotsGetResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/display/screenshot/{timestamp}`
**CLI:** `hoody display screenshots get <timestamp>`

---

#### `getLatest` — Retrieve the most recent screenshot

```typescript
client.display.screenshots.getLatest(options: { displayId?: number; metadata: true })  // → Promise<DisplayScreenshotsGetLatestResponse>
client.display.screenshots.getLatest(options?: { base64?: boolean; displayId?: number; metadata?: false })  // → Promise<ApiResponse<ArrayBuffer> | { statusCode: number; message: string; data: { info: ScreenshotInfo; image: Base64ImageData; cursor?: { x: number; y: number } } }>
client.display.screenshots.getLatest(options?: { base64?: boolean; displayId?: number; metadata?: boolean })  // → Promise<DisplayScreenshotsGetLatestResponse> | Promise<ApiResponse<ArrayBuffer> | { statusCode: number; message: string; data: { info: ScreenshotInfo; image: Base64ImageData; cursor?: { x: number; y: number } } }>
```

| Parameter | In | Description |
|---|---|---|
| `metadata` | option | Answer the latest screenshot metadata instead of the image. |

**Returns:** see each form above  |  **HTTP:** `GET /api/v1/display/screenshot/last` (with `metadata: true`: `GET /api/v1/display/screenshot/last/info`)
**CLI:** `hoody display screenshots latest get`

---

#### `list` — List all available screenshots

```typescript
client.display.screenshots.list(options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/screenshots`
**CLI:** `hoody display screenshots list`

---

#### `save` — Capture a display screenshot and save it to the computer filesystem.

```typescript
client.display.screenshots.save(path?: string, options?: Omit<SaveScreenshotOptions, 'source' | 'path'>)
```

**Returns:** `Promise<SaveScreenshotResult>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.display` (2) — Display information and management

#### `get` — Get display information and screenshots

```typescript
client.display.get(options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/info`
**CLI:** `hoody display get`

---

#### `getGeometry` — Get display dimensions

```typescript
client.display.getGeometry(options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/input/display-geometry`
**CLI:** `hoody display geometry get`

---

### `client.display.clipboard` (2) — Clipboard get/set

#### `get` — Read clipboard text

```typescript
client.display.clipboard.get(options?: { displayId?: number; selection?: "clipboard" | "primary" | "secondary" })
```

| Parameter | In | Description |
|---|---|---|
| `selection` | query | Clipboard buffer selection |

**HTTP:** `GET /api/v1/display/clipboard`
**CLI:** `hoody display clipboard get`

---

#### `set` — Write clipboard text

```typescript
client.display.clipboard.set(data: DisplayClipboardSetRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `ClipboardWriteBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/clipboard`
**CLI:** `hoody display clipboard set --text <text>`

---

### `client.display.keyboard` (4) — Keyboard automation

#### `down` — Hold a key down

```typescript
client.display.keyboard.down(data: DisplayKeyboardDownRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `KeyboardKeyDownBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/keyboard/key-down`
**CLI:** `hoody display keyboard down --key <key>`

---

#### `press` — Press key combinations

```typescript
client.display.keyboard.press(data: DisplayKeyboardPressRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `KeyboardKeyBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/keyboard/key`
**CLI:** `hoody display keyboard press --keys <keys>`

---

#### `type` — Type a string of text

```typescript
client.display.keyboard.type(data: DisplayKeyboardTypeRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `KeyboardTypeBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/keyboard/type`
**CLI:** `hoody display keyboard type --text <text>`

---

#### `up` — Release a held key

```typescript
client.display.keyboard.up(data: DisplayKeyboardUpRequest, options?: { displayId?: number })
```

**Body:** `{ key*: string, window: int | string }`

- `key` — Key name of a key held by `keyboard/key-down`. Letters, digits, `_`, `+`, `-` and `.` only. Names of reserved commands are refused, in any letter case.
- `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits

**HTTP:** `POST /api/v1/display/keyboard/key-up`
**CLI:** `hoody display keyboard up --key <key>`

---

### `client.display.kit` (1) — Server health and status endpoints

#### `getHealth` — Service health check

```typescript
client.display.kit.getHealth()
```

**HTTP:** `GET /api/v1/display/health`
**CLI:** `hoody display health`

---

### `client.display.mouse` (8) — Mouse control operations

#### `click` — Click a mouse button

```typescript
client.display.mouse.click(data?: DisplayMouseClickRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `MouseClickBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/mouse/click`
**CLI:** `hoody display mouse click`

---

#### `doubleClick` — Double-click a mouse button

```typescript
client.display.mouse.doubleClick(data?: DisplayMouseDoubleClickRequest, options?: { displayId?: number })
```

**Body:** `{ button: int=1, window: int | string }`

- `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits

**HTTP:** `POST /api/v1/display/mouse/double-click`
**CLI:** `hoody display mouse click --double`

---

#### `down` — Press and hold a mouse button

```typescript
client.display.mouse.down(data?: DisplayMouseDownRequest, options?: { displayId?: number })
```

**Body:** `{ button: int=1, window: int | string, holdMs: int }`

- `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits

**HTTP:** `POST /api/v1/display/mouse/down`
**CLI:** `hoody display mouse down`

---

#### `getPosition` — Get cursor position

```typescript
client.display.mouse.getPosition(options?: { displayId?: number })
```

**HTTP:** `GET /api/v1/display/mouse/location`
**CLI:** `hoody display mouse position get`

---

#### `move` — Move cursor to absolute position

```typescript
client.display.mouse.move(data: DisplayMouseMoveRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `MouseMoveBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/mouse/move`
**CLI:** `hoody display mouse move --x <x> --y <y>`

---

#### `moveBy` — Move cursor by offset

```typescript
client.display.mouse.moveBy(data: DisplayMouseMoveByRequest, options?: { displayId?: number })
```

**Body:** `{ x*: int, y*: int, sync: bool }`

**HTTP:** `POST /api/v1/display/mouse/move-relative`
**CLI:** `hoody display mouse move --relative --x <x> --y <y>`

---

#### `scroll` — Scroll in a direction

```typescript
client.display.mouse.scroll(data: DisplayMouseScrollRequest, options?: { displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `MouseScrollBody` under Body schemas. |

**HTTP:** `POST /api/v1/display/mouse/scroll`
**CLI:** `hoody display mouse scroll --direction <direction>`

---

#### `up` — Release a mouse button

```typescript
client.display.mouse.up(data?: DisplayMouseUpRequest, options?: { displayId?: number })
```

**Body:** `{ button: int=1, window: int | string }`

- `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits

**HTTP:** `POST /api/v1/display/mouse/up`
**CLI:** `hoody display mouse up`

---

### `client.display.thumbnails` (3) — Thumbnail image operations

**Shared parameters of `client.display.thumbnails`:**

| Parameter | In | Description |
|---|---|---|
| `base64` | query | Return base64-encoded JSON response instead of binary image. Useful for AI agents and systems that can't handle binary data. Accepted values: `true`, `1`, `` (empty) - Return base64 JSON; `false`, `0` - Return binary (default) |

#### `capture` — Capture a new screenshot thumbnail

```typescript
client.display.thumbnails.capture(options?: { base64?: boolean; displayId?: number })
```

**Returns:** `Promise<ApiResponse<ArrayBuffer> | DisplayThumbnailsCaptureResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/display/thumbnail`
**CLI:** `hoody display thumbnails capture`

---

#### `get` — Retrieve a specific thumbnail by timestamp

```typescript
client.display.thumbnails.get(timestamp: string, options?: { base64?: boolean; displayId?: number })
```

| Parameter | In | Description |
|---|---|---|
| `timestamp` | path | The screenshot to return. Any of these names it: Unix time in seconds (`1749541160`), with or without a fraction (`1749541160.5`). Unix time in milliseconds, microseconds or nanoseconds (`1749541160123`); the unit is read from the number of whole digits after any leading zeros (12 or more is milliseconds, 15 or more microseconds, 18 or more nanoseconds). A number that equals a stored `timestamp` exactly, as written, matches that screenshot first. A date and time, such as the `timestamp_human` field (`2025-06-10T07:39:20+00:00`): an ISO 8601 calendar date written with dashes (`2025-06-10T07:39:20Z`, with an offset or none, or `2025-06-10` alone), an RFC 2822 date (`Tue, 10 Jun 2025 07:39:20 GMT`), or a date such as `06/10/2025 07:39:20`. A date with no zone is read as UTC. ISO 8601 week and ordinal dates and the form without dashes are not accepted. A date first matches the screenshot whose `timestamp_human` is that second, then one whose `timestamp` is: `timestamp_human` is when the file was written, which can be a few seconds after `timestamp`, so one second can name two different screenshots. Unix time matches `timestamp` only. The screenshot's file name from `full.path` or `thumbnail.path` (`1749541160.4242.17.png`), or the whole path, URL-encoded. This names exactly that screenshot, even when another was taken in the same second. The `.png` can be left off a name in three parts (`1749541160.4242.17`); an older single-number name (`1749541160.png`) needs it, as without it the value is Unix time. `latest` (or `newest`): the newest stored screenshot. Times are matched to the second. Two screenshots taken in the same second share a timestamp: Unix time returns the newer one (after any exact match as written), a date the first one whose `timestamp_human` is that second (which can be the older). Use the file name to pick a screenshot exactly. Anything else is a 400 `VALIDATION_ERROR`. |

**Returns:** `Promise<ApiResponse<ArrayBuffer> | DisplayThumbnailsGetResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/display/thumbnail/{timestamp}`
**CLI:** `hoody display thumbnails get <timestamp>`

---

#### `getLatest` — Retrieve the most recent thumbnail

```typescript
client.display.thumbnails.getLatest(options?: { base64?: boolean; displayId?: number })
```

**Returns:** `Promise<ApiResponse<ArrayBuffer> | DisplayThumbnailsGetLatestResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/display/thumbnail/last`
**CLI:** `hoody display thumbnails latest get`


### Body schemas

- `ClipboardWriteBody` — `{ text*: string, selection: "clipboard" | "primary" | "secondary"="clipboard" }`
  - `text` — Clipboard text content, up to 1,048,576 characters. Its UTF-8 encoding may not exceed 4 MiB, and the whole request body is limited to 2 MiB. An empty string empties the selection.
- `WindowSyncBody` — `{ windowId*: int | string, sync: bool }`
  - `sync` — Wait for the change to be applied before answering. … When the display is running but the change is not seen within 5 s (the window manager refused it, or the window was already that way), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `WindowMoveBody` — `{ windowId*: int | string, x*: int, y*: int, sync: bool, relative: bool }`
  - `windowId` — Window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits
  - `sync` — Wait until the window is at the new position before answering. A move to where the window already is answers at once. When the display is running but the window has not moved within 2 s (the window manager refused it), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `WindowResizeBody` — `{ windowId*: int | string, width*: int, height*: int, sync: bool, useHints: bool }`
  - `windowId` — Window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits
  - `sync` — Wait until the change is seen before answering. When the display is running but the change is not seen within 5 s (the window manager refused or adjusted it, or the window was already that way), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `WindowRestoreBody` — `{ windowId*: int | string, sync: bool=true }`
  - `sync` — Wait (up to 2 s) until the window manager reports the window as no longer minimized. Defaults to true, unlike the other window actions: the restore request is a message the window manager may ignore, so without waiting the response cannot say whether it worked. A window still minimized after 2 s answers 409 `SYNC_TIMEOUT`.
- `WindowIdBody` — `{ windowId*: int | string }`
- `WindowRaiseBody` — `{ windowId*: int | string, sync: bool }`
  - `sync` — Wait until the window is the front one of the listed windows (`frontWindowId` of `GET /api/v1/display/windows`) before answering, for at most 3 s after the raise was sent. … When the display is running but the window is not seen in front in time, the call answers 409 `SYNC_TIMEOUT`; the raise was still sent. …
- `WindowSearchBody` — `{ pattern*: string, name: bool, class: bool, classname: bool, onlyVisible: bool }`
  - `pattern` — Extended POSIX regular expression, matched case-insensitively. A pattern that does not compile, or that contains a NUL character, is a 400 `VALIDATION_ERROR`.
- `WaitUntilBody` — `{ condition*: "window-present" | "window-absent", pattern: string, match: "name" | "class" | "classname"="name", onlyVisible: bool=false, windowId: int | string, timeoutMs: int=10000, pollMs: int=250 }`
  - `pattern` — Extended POSIX regex. Required for `window-present`; for `window-absent` give either this or `windowId`, not both. A pattern that does not compile is a 400, not an empty result, and so is one containing a NUL (it could never reach the subprocess).
  - `onlyVisible` — Restrict the search to windows that are currently viewable. … Sending it alongside `windowId` is rejected: that is an identity check, not a search, so the flag would be silently ignored. …
  - `pollMs` — Gap between observations. An explicit value above `timeoutMs` is rejected; the default is not, so a `timeoutMs` under 250 is a legal request for a single look rather than an error.
- `MouseClickBody` — `{ button: int=1, repeat: int=1, delay: int, window: int | string }`
  - `repeat` — Number of clicks. `repeat` x `delay` must not exceed 4000 ms, or the request is rejected with 400 `VALIDATION_ERROR` naming both fields. The count is never silently capped, so `repeat: 100` stays valid at `delay: 40` or less.
- `MouseMoveBody` — `{ x*: int, y*: int, window: int | string, screen: int, sync: bool }`
- `MouseScrollBody` — `{ direction*: "up" | "down" | "left" | "right", clicks: int=5, delay: int, x: int, y: int }`
  - `clicks` — Wheel clicks. `clicks` x `delay` must not exceed 4000 ms, or the request is rejected with 400 `VALIDATION_ERROR`; `clicks: 100` therefore needs `delay: 40` or less.
  - `x` — Scroll at this point instead of wherever the pointer happens to be. Must be given together with `y`. The move and the wheel events are sent as one chained command, so no other request can move the pointer in between.
  - `y` — Must be given together with `x`.
- `KeyboardTypeBody` — `{ text*: string, window: int | string, delay: int, clearModifiers: bool }`
  - `text` — … Each line is typed as one command and must fit its 4000 ms: its characters times `delay` (12 ms when not given; 0 counts as 1 ms), so 333 characters per line at the default delay, more with a lower one. The whole text must fit 25000 ms: all its characters times `delay`, plus 100 ms per line break (200 lines of a few characters fit at the default delay). Text over either bound is a 400 `VALIDATION_ERROR`: the message names the largest `delay` that fits when one does, and otherwise asks you to send at most 4000 characters per line or to split the text into several requests.
- `KeyboardKeyBody` — `{ keys*: string[], window: int | string, delay: int, clearModifiers: bool }`
  - `keys` — … Unknown names are a 400 `VALIDATION_ERROR` naming every one (with a very long list the message says "perhaps more" and that some other keys may not have been sent); otherwise the request's other keys, if it had any, were pressed. …
- `KeyboardKeyDownBody` — `{ key*: string, window: int | string, holdMs: int }`
  - `key` — Key name (X11 keysym, e.g. Shift_L, ctrl). Letters, digits, `_`, `+`, `-` and `.` only. Names of reserved commands are refused, in any letter case.
- `ClickAtBody` — `{ x*: int, y*: int, button: int=1, repeat: int=1, delay: int }`
- `TypeAtBody` — `{ x*: int, y*: int, text*: string, delay: int }`
  - `text` — … Each line is typed as one command and must fit its 4000 ms: its characters times `delay` (12 ms when not given; 0 counts as 1 ms), so 333 characters per line at the default delay, more with a lower one. The whole text must fit 25000 ms: all its characters times `delay`, plus 100 ms per line break (200 lines of a few characters fit at the default delay). Text over either bound is a 400 `VALIDATION_ERROR`: the message names the largest `delay` that fits when one does, and otherwise asks you to send at most 4000 characters per line or to split the text into several requests.
- `DragBody` — `{ startX*: int, startY*: int, endX*: int, endY*: int, button: int=1, steps: int }`
- `SelectBody` — `{ x*: int, y*: int, endX*: int, endY*: int }`
- `ActBody` — `{ action*: string, params: object, screenshot: bool=true, screenshotDelay: int=100, screenshotRegion: string, screenshotMaxWidth: int, screenshotMaxHeight: int, screenshotFormat: "png" | "jpeg" | "webp", screenshotQuality: int, screenshotContext: bool }`
  - `action` — Action path. … `act` runs one action, so a rejection here IS a 400 `VALIDATION_ERROR` (inside `/input/batch` the same rejection is reported in the 200 body as `failed.error` instead).
  - `screenshotDelay` — Milliseconds to wait after the action before the screenshot is taken (0-5000)
  - `screenshotRegion` — Crop the screenshot to `x1,y1,x2,y2`, in screen coordinates: minimum 10x10 px, maximum 65535 on each axis, `x2 > x1` and `y2 > y1`; anything else is a 400 `VALIDATION_ERROR`, answered before the action runs. A cropped image carries no `dataUrl`.
  - `screenshotQuality` — Quality of a `jpeg` or `webp` screenshot (default 80); only with `screenshotFormat` jpeg or webp.
- `WaitBody` — `{ ms*: int, screenshot: bool=false }`
- `BatchBody` — `{ actions*: { action*: string, params: object }[] }`

