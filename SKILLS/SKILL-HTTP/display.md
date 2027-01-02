> _**HTTP skill · `display` namespace** · ~12,417 tokens · hoody-sdk v1.0.13_

# `display` — programmatic GUI desktops with screenshots, input, and windows

## Purpose

Per-computer HTML5 desktop (X11 via proxy): screenshots, input, windows, clipboard.

## When to use

- Start a desktop program and show it to a person (workflow 1).
- Click/type/drag/scroll at coords; screenshots/thumbnails for vision; X11 window ops; clipboard r/w.

## When NOT to use

Not for: opening an app for a person to use in the browser → `run` (workflow 1 there starts it with a screen and prints the address), shell → `terminal`/`exec`, files → `files`, headless web → `browser`, toasts → `notifications`.

## Prerequisites

- An X11 display with a program on it: workflow 1 makes both. No `terminal_id` value ever implies a display in `POST /api/v1/terminal/create`: name it, as a string.
- Display ID resolution: `*-display-N.*` host (e.g. `https://{projectId}-{computerId}-display-1.{server}.computers.hoody.com` for display `1`) or query override `?displayId=N`.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`P`, `C` and `N` are the project id, the computer id and the server name. The number in the `display-N` host is the display; display 1 is often the person's own.

### 1. Start a desktop program, see it, show it to the person

Takes a number that is free, here 10, for the terminal and its display:

```bash
T="https://${P}-${C}-terminal-10.${N}.computers.hoody.com/api/v1"; D="https://${P}-${C}-display-10.${N}.computers.hoody.com"
curl -sSf "$T/system/displays" | jq -e 'all(.[]; (.display|tostring) != "10")' &&   # false: display 10 is in use, take another number everywhere
curl -sS --fail-with-body -X POST "$T/terminal/create" -H 'Content-Type: application/json' \
  -d '{"terminal_id":"10","display":"10","exclusive":true}' &&   # 409 SESSION_EXISTS: the same
curl -sSf -X POST "$T/terminal/execute?terminal_id=10" -H 'Content-Type: application/json' -d '{"command":"gimp &","wait":true}' &&
curl -sSf -X POST "$D/api/v1/display/input/wait-until" -H 'Content-Type: application/json' \
  -d '{"condition":"window-present","match":"class","pattern":"gimp","timeoutMs":25000}' | jq -e .success &&   # false: no window yet, it stops here
curl -sSf "$D/api/v1/display/screenshot?region=0,0,1280,800" -o /tmp/gimp.png &&
echo "$D"   # the link for the person
```

- **It stopped because no window came?** `gimp &` gives the shell back at once, so its command does not fail when the program does. Do not hand out the link yet. Read what the program wrote in its terminal: `curl -sSf "$T/terminal/snapshot?terminal_id=10" | jq -r '.lines[]'`. `command not found`: it is not installed, ask before you install it. No message: it may be slow or its window has another class; look at `GET /api/v1/display/windows` and go on from the wait step (the steps before it are done). Do not start it a second time before that.
- **Whoever has the link sees the screen, clicks, types and reads the clipboard,** and, without access rules, can reach the whole computer (terminal, files) from it. Give it only to people the person trusts with all of that.
- The `region` is there because a display that no viewer has opened yet is 8192x4096: scaled down as a whole, the window is very small in it. When the window is not in that part, `GET /api/v1/display/window/{windowId}/geometry` says where it is (workflow 3 finds its id), or look at the whole screen once with `maxWidth=1600` in place of the `region`.
- One program, one number: each display then has its own link and its own pictures and input. Put programs on one display only when they shall be seen together.
- A whole desktop instead of one program: see "Open a program on "desktop 1"" below.
- To end what you started: find the pid of the program you started (check its `user` and `ppid`: the person may have one open too) with `GET /api/v1/system/processes?filter=gimp`, signal that pid with `POST /api/v1/system/process/signal` and `{"pid":<pid>,"signal":"SIGTERM"}`, then `DELETE /api/v1/terminal/10` and `POST /api/v1/system/displays/10/stop`, all on the terminal URL. Unsaved work in the program is lost. The last step ends every program on that display: only when nothing else uses it. Signal the pid, never the name: a name reaches every such program on the computer.

### Open a program on "desktop 1"

Desktop N is display and terminal `1600 + N`: desktop 1 is **1601**, never display 1. The first call starts the desktop, or leaves a running one as it is.

```bash
T="https://${P}-${C}-terminal-1601.${N}.computers.hoody.com/api/v1"; D="https://${P}-${C}-display-1601.${N}.computers.hoody.com"
curl -sS --fail-with-body -X POST "$T/terminal/create" -H 'Content-Type: application/json' \
  -d '{"terminal_id":"1601","display":"1601","desktop":true,"desktop_env":"xfce"}' &&
curl -sSf -X POST "$D/api/v1/display/input/wait-until" -H 'Content-Type: application/json' \
  -d '{"condition":"window-present","match":"class","pattern":"xfce4-panel|mate-panel","timeoutMs":25000}' | jq -e .success &&   # the desktop is up
curl -sSf -X POST "$T/terminal/execute?terminal_id=1601" -H 'Content-Type: application/json' -d '{"command":"soffice --calc /home/user/table.ods &","wait":true}' &&
curl -sSf -X POST "$D/api/v1/display/input/wait-until" -H 'Content-Type: application/json' \
  -d '{"condition":"window-present","match":"name","pattern":"table\\.ods","timeoutMs":25000}' | jq -e .success &&   # its window is there
echo "https://${P}-${C}-desktop-1.${N}.computers.hoody.com"   # the link for the person
```

- Never start a screen of your own for it (`Xvfb`, `startxfce4`).
- Never delete terminal 1601 or stop display 1601 to tidy up: that closes programs the person may be using, and unsaved work is lost. End only the program you started, by its pid.
- The desktop doesn't come up, and the first call said `already_active`? Its screen was stopped, or terminal 1601 was started without a desktop. Ask the person first, also with `display_ready: false`: programs may be running in its shell. Then delete terminal 1601 and run the first call again.
- Say that it is open on desktop 1 only when the last wait answered `true`. Otherwise say that it is not, and what you did try.
- No window? Take a screenshot of display 1601: the program may be asking something first. Or it was already open on another screen and opened the file there (LibreOffice does).

### 2. See, act, see again

```bash
curl -sSf "$D/api/v1/display/screenshot" -o /tmp/before.png   # or ?base64=true: JSON with .image.data
# Look at the picture first, then put a point of your own window in place of 120, 80:
# Only a click: the same call to /input/click-at with {"x":120,"y":80}. Not before typing: type-at clicks the point itself
curl -sSf -X POST "$D/api/v1/display/input/type-at" -H 'Content-Type: application/json' -d '{"x":120,"y":80,"text":"hello world\n"}' &&   # clicks there, types, \n presses Return
curl -sSf "$D/api/v1/display/screenshot" -o /tmp/after.png
```

- **A pixel of a full PNG screenshot is a click coordinate.** With a `region`, add its `x1` and `y1`. A scaled image needs its `source` rectangle (Example 2).
- A `200` means that the click was delivered, not that the program acted on it: look again. There is no cheap change check: every capture is a full new one, and its `timestamp` is only the time in seconds.
- `POST /api/v1/display/keyboard/type` types into the window that has the focus; add a `delay` (0 to 1000 ms per key; in all at most 4 s per line and 25 s per request, else a 400) when a program drops characters.

### 3. Find a window, focus it, press keys

```bash
WID=$(curl -sSf -X POST "$D/api/v1/display/window/search" -H 'Content-Type: application/json' -d '{"pattern":"Notes","name":true}' | jq -er '.windows | select(length == 1)[0]') &&   # goes on only with exactly one match
curl -sSf -X POST "$D/api/v1/display/window/focus" -H 'Content-Type: application/json' -d "{\"windowId\":$WID,\"sync\":true}" | jq -e '.details.inputFocus' &&   # false or an error: do not type
curl -sSf -X POST "$D/api/v1/display/keyboard/key" -H 'Content-Type: application/json' -d '{"keys":["ctrl+Home"]}'   # goes to that window
```

- `pattern` is a regular expression; `name` (the title), `class` and `classname` pick what it is matched against. No match, or several: `GET /api/v1/display/windows` shows the windows (at most 200) with their ids, titles and places; take the id from there.
- `inputFocus: false` means that the window is hidden, for example minimized: `POST /api/v1/display/window/restore` it, then focus again. `409 SYNC_TIMEOUT` after 5 s: the focus was not seen, do not type either. `GET /api/v1/display/window/active` and `POST /api/v1/display/window/raise` are no substitute for this check.
- Keys: up to 20 combinations, pressed in turn: `Return`, `Escape`, `Tab`, `BackSpace`, `Delete`, `Up`/`Down`/`Left`/`Right`, `Home`, `End`, `Page_Up`, `F1`…, joined to `ctrl`, `shift`, `alt`, `super` with `+` (X keysym names, upper and lower case count). Focus the window as above even when you name it with `window`: without the focus the keys are only simulated, which many programs ignore (`details.warning` says so).
- `409 NO_WINDOW_MANAGER` from `GET /api/v1/display/windows` or `GET /api/v1/display/window/active`: none runs there, and retrying does not help. `POST /api/v1/display/window/search`, geometry, mouse and keyboard work without one, and so does `POST /api/v1/display/window/focus` on a window that can be seen.

### 4. Drag / select

`POST /api/v1/display/input/drag` with `{"startX":50,"startY":50,"endX":200,"endY":150,"steps":20}`.

- `POST /api/v1/display/input/drag`: more `steps` (at most 1000) help when a program misses fast moves. `POST /api/v1/display/input/select` clicks one point and shift-clicks the other.
- After a drag that broke off, or when clicks act as if Shift were held, `POST /api/v1/display/input/reset` releases every key and button (Quirks).

### 5. Clipboard hand-off

```bash
curl -sSf -X POST "$D/api/v1/display/clipboard" -H 'Content-Type: application/json' -d '{"text":"pasted text"}' &&
curl -sSf "$D/api/v1/display/clipboard" | jq -e '.text == "pasted text"' &&   # false: the write failed, it stops here
curl -sSf -X POST "$D/api/v1/display/keyboard/key" -H 'Content-Type: application/json' -d '{"keys":["ctrl+v"]}'   # into the window with the focus (workflow 3)
```

- A program that pastes from the primary selection needs `selection` `primary` in `POST /api/v1/display/clipboard` and `GET /api/v1/display/clipboard`, and the keys `shift+Insert`.

### 6. Batch input replay

- `POST /api/v1/display/input/batch` sends up to 50 actions in one request (Example 1). It stops at the first failure and still answers 200, so check `success` and `failed`. 

### 7. Hold a key or a button

- `POST /api/v1/display/keyboard/key-down` / `POST /api/v1/display/keyboard/key-up` hold and release one key. Give the hold a limit (`"holdMs":5000`): without it the key stays down, also after your program has ended, until it is released. To release a hold made with a `window`, pass the same `window` to `POST /api/v1/display/keyboard/key-up`.

### 8. Follow window changes

`GET /api/v1/display/events` opens a Server-Sent Events stream: first a `snapshot` of the listed windows, then `closed`, `opened`, `title_changed`, `raised` and `activated` as they happen (Example 3). Replace your window state with every `snapshot`: there is no replay. Open a new stream after an `error` or `end` event; `end` comes after 30 minutes at the latest.

## Quirks & gotchas

- `?displayId=N` overrides `*-display-N.*` host.
- `displayId` `1..999999`, digits only (must match `^\d+$`); over raw HTTP an out-of-range or non-numeric value is silently ignored and the id is taken from the host instead.
- Requests for a screenshot image return binary PNG, or the format asked for with `format`; turn `base64` on for JSON: `image.data`, with `info.timestamp` and `info.full.width`/`height`. The metadata-only form still takes a full capture and only leaves the image out.
- `GET /api/v1/display/screenshot/{timestamp}` takes a string containing the capture's `timestamp` (Unix seconds, or milliseconds, microseconds or nanoseconds), a date such as its `timestamp_human`, its file name or stem, or `latest`/`newest`. A file name or stem identifies one capture even when captures share a second. An unparseable value returns `400 VALIDATION_ERROR`.
- A screenshot spans the whole screen at its current size, and where no window is, the image is transparent. Take a new one after a viewer attaches: the screen then takes the viewer's size, the windows move, and the size can stay after the viewer has gone. `GET /api/v1/display/input/display-geometry` returns the size.
- `maxWidth` and `maxHeight` (1-16383) scale to fit without stretching or enlarging the image; `format` is `png`, `jpeg` or `webp`, and `quality` (1-100, default 80) is taken only with `format` `jpeg` or `webp` (with `png` or no `format` it is a `400`). Any one of the four switches the answer to the scaled form: the base64 `image` carries `width`, `height` and `source` and no `dataUrl`; a binary answer carries the headers `X-Hoody-Image-Width`, `X-Hoody-Image-Height` and `X-Hoody-Source-Rect` (`x,y,width,height`). Areas with no window are white in a JPEG. The stored capture stays a full-size PNG, so `GET /api/v1/display/screenshot/{timestamp}` and `GET /api/v1/display/screenshot/last` return the original. A `webp` image larger than 7680x2160 pixels in all (`quality` 100: 5120x2880) is a `400 VALIDATION_ERROR`: take PNG or JPEG, or set `maxWidth`.
- `captureContext=true` on `GET /api/v1/display/screenshot` (`screenshotContext: true` in the body of `POST /api/v1/display/input/act`) adds `capture`: `startedAtMs` and `endedAtMs` (Unix milliseconds) around the capture, and `cursorBefore` / `cursorAfter`, the pointer in screen coordinates just before and just after it, or `null` when it could not be read. A binary answer carries the same object as the `X-Hoody-Capture` header.
- `POST /api/v1/display/input/click-at` and `POST /api/v1/display/input/type-at` refuse a point with no viewable window with `409 WINDOW_NOT_VIEWABLE` and click nothing: the bare desktop between windows, or a hidden window (unless an open menu takes the click). A point outside the display's current size is `400 VALIDATION_ERROR`. After a click, `details.pointer` reports where the pointer was and the window under it (`x`, `y`, `window`).
- A line break in `text` (`\n`, `\r\n` or `\r`) presses Return in `POST /api/v1/display/keyboard/type` and `POST /api/v1/display/input/type-at`; `\t` presses Tab. Every other key goes through `POST /api/v1/display/keyboard/key`.
- `409 WINDOW_NOT_VIEWABLE` from `POST /api/v1/display/keyboard/type` or `POST /api/v1/display/keyboard/key` without a `window` means nothing was sent: no viewable window has keyboard focus; focus one first (workflow 3). The check is no guarantee: keys pressed over the bare desktop can still reach desktop shortcuts, and keys go unchecked when the check cannot run. A named `window` that no longer exists is `404 WINDOW_NOT_FOUND`.
- Clipboard `selection`: `clipboard` (default), `primary`, `secondary`. PRIMARY ≠ Ctrl+V.
- Window IDs are accepted as decimal or hex (`0x...`). `GET /api/v1/display/windows`, `POST /api/v1/display/window/search` and `GET /api/v1/display/window/active` return decimal numbers; the path-parameter routes (`GET /api/v1/display/window/{windowId}/properties`, `GET /api/v1/display/window/{windowId}/geometry`, `GET /api/v1/display/window/{windowId}/name`) echo `windowId` exactly as sent, as a string. Compare ids as numbers, not strings.
- `POST /api/v1/display/window/focus` answers `success: true` also when it could only activate the window: `details.inputFocus: false`, with a `warning`. `GET /api/v1/display/window/active` confirms the activation only.
- `POST /api/v1/display/window/close` (and `window/close` in a batch) destroys the window without asking the program: unsaved work is lost.
- `GET /api/v1/display/windows` returns at most 200 windows, each with `windowId`, `pid`, `name`, `class`, `desktop`, `geometry` (`{x,y,width,height}`), `focused`, `states` and `stackPosition`. The window in front is the parent object's `frontWindowId` (the highest `stackPosition`), not the first one of the list and not always `focusedWindowId`, the active one. `frontWindowId` and every `stackPosition` are `null` when the order could not be read: list again. `focusedWindowId` is `null` when no window is active. A window that cannot be seen has `stackPosition` `null`, but a minimized one can keep its position and even be `frontWindowId`: its `states` then carry `_NET_WM_STATE_HIDDEN`, and `onlyVisible` leaves it out. A menu or popup is not in the list. A display that no program has used yet answers with an empty list and is not started by it.
- `POST /api/v1/display/window/raise` with `sync` on answers once the window is `frontWindowId`, or `409 SYNC_TIMEOUT` after 3 s; the raise was still sent. Any other failure comes at once (`503`, `409 NO_WINDOW_MANAGER` or `500 INPUT_ACTION_FAILED`). Without `sync` nothing is checked. It promises no keyboard focus. With a viewer attached the viewer decides and may refuse (read-only, or a dialog is open); a window that already has the viewer's focus is not raised again and can stay behind (`409`). `429 QUEUE_FULL`: too many such waits at once (4 per display, 16 in all, shared with `POST /api/v1/display/input/wait-until`). In a batch the entry fails inside the HTTP 200 answer, and the later entries are skipped.
- `GET /api/v1/display/events` events: `snapshot` {`display`, `parked`, `frontWindowId`, `focusedWindowId`, `windows`: [{`windowId`, `name`}]}, `opened` {`windowId`, `name`}, `closed` {`windowId`}, `title_changed` {`windowId`, `name`}, `raised` {`previousFrontWindowId`, `frontWindowId`}, `activated` {`previousFocusedWindowId`, `focusedWindowId`}, all with `display`; `error` {`code`, `error`, `details`}; `end` {`reason`}. It looks about once per second, so a shorter change can be missed. A `: heartbeat` comment line arrives every 10 s. A display that no program has used yet is not started by the stream: its snapshot is empty with `parked: true`, and a new one follows once something starts it. Treat a closed connection like an `end`. At most 8 streams per display and 32 in all (`429 QUEUE_FULL`).
- `GET /api/v1/display/info` returns display info, a window list (its `id` is a viewer id that `* /api/v1/display/*` and `* /api/v1/display/input/*` do not take: get theirs from `GET /api/v1/display/windows` or `POST /api/v1/display/window/search`) and the screenshot list, but NOT the screen's size: that is `GET /api/v1/display/input/display-geometry`.
- `POST /api/v1/display/input/reset` releases, in one call, every key and button held through this API, Shift / Ctrl / Alt / Super / Meta and the mouse buttons 1-5, and is safe when nothing is stuck. A button 6 or 7 that something else left pressed needs a mouse up on that button.
- When `POST /api/v1/display/input/act` fails only at its screenshot, the action already ran: the answer carries it in `action`, and `details.help` says not to repeat the request. Take a fresh screenshot with `GET /api/v1/display/screenshot` instead of sending the action again. A screenshot failure after `POST /api/v1/display/input/wait` also carries the completed wait in `action`.
- `POST /api/v1/display/input/wait-until` answers 200 even when it times out: the body is `success: false, timedOut: true`, so check `timedOut`, not the status. `timeoutMs` is 100-25000 (default 10000).
- `POST /api/v1/display/window/restore` waits by default (`sync`, up to 2 s) until the window manager reports the window as no longer minimized, unlike the other window actions; a window still minimized after that is `409 SYNC_TIMEOUT`. With `sync: false` the answer's `details.state` is `null`, unless the window was already normal: that no-op answers `details.state: "normal"` with `details.synced: true`.

## Common errors

- `400 NO_DISPLAY_CONTEXT` — supply `?displayId=N` or `*-display-N.*`.
- `503 DISPLAY_NOT_AVAILABLE` — the display does not run or did not answer in time. A computer has none until a terminal session starts one (workflow 1). `details` can say more: `state` `x-live` means that programs and input work, but the viewer and screenshots do not; `reason` `dependency_missing` means that software is missing on the computer, and trying again does not help. When the message says that the display is still starting, try again in a few seconds.
- `500 SCREENSHOT_FAILED` — the picture could not be taken or converted; `details.message` says which. If only the smaller or converted image failed, ask for the PNG without a size, quality or format option. If it timed out (`details.help` says so), try again in a few seconds; if it happens again, open the display once in a browser, which makes its screen smaller. `503 COMMAND_DEADLINE_EXCEEDED` on a screenshot: others of a large screen were still being converted, ask again.
- `404 SCREENSHOT_NOT_FOUND` on `GET /api/v1/display/screenshot/{timestamp}` or `GET /api/v1/display/screenshot/last` — no stored capture has that timestamp, or none is stored yet on that display. Take a new one with `GET /api/v1/display/screenshot`: `GET /api/v1/display/screenshot/last` returns the latest stored image and takes none.
- `409 WINDOW_NOT_VIEWABLE` — nothing was clicked or typed: no viewable window at the point, or none with keyboard focus (Quirks).
- `404 WINDOW_NOT_FOUND` — the window is gone (on restore: or not managed by the window manager); search for it again.
- `409 NO_WINDOW_MANAGER` — none runs on the display; retrying does not help (workflow 3).
- `409 SYNC_TIMEOUT` — the `sync` wait ran out, but the request was sent: list the windows again.
- `429 QUEUE_FULL` — too many commands, waits or event streams at once (on that display or in all); wait for one to finish or close a stream, then retry.
- `500 CLIPBOARD_FAILED` — the clipboard could not be read or written; read it back after a write.
- `400 VALIDATION_ERROR` — a malformed parameter, or a click outside the display's current size (not clicked).
- An `POST /api/v1/display/input/act` error whose answer carries `action` — the action already ran: take a fresh screenshot, do not resend it (Quirks).

## Related namespaces

`terminal`, `notifications`, `browser`, `files`, `exec`.

## Examples

`P`, `C` and `N` are the project id, the computer id and the server name, from `GET /api/v1/computers/{id}`. The examples use display 10, made with workflow 1. Clicks, keys and clipboard writes on display 1 land among the person's windows: use it only when they asked for that.

### 1. Batch input replay — one POST, many actions

**Goal:** move, wait, click, wait and type in one request. Each item of `actions` (at most 50) is `{ action, params }`. `action` is the action's route path, whatever mode you call from (`keyboard/key`, not `keyboard/press`), and `params` its body. The names: `mouse/` + `click`, `double-click`, `move`, `move-relative`, `down`, `up`, `scroll`; `keyboard/` + `type`, `key`, `key-down`, `key-up`; `input/` + `click-at`, `type-at`, `drag`, `select`, `wait` (here with `ms` only); `clipboard/` + `read` (its one optional param names the selection), `write` (params: the body of `POST /api/v1/display/clipboard`); `window/` + `focus`, `raise`, `minimize`, `restore`, `move`, `resize`, `close`, `search`. The batch stops at the first failure and nothing is rolled back. A failed action is still HTTP 200: check `success`, then `completed` (the actions that ran), `failed` (`{index, action, error}`) and `skipped`.

```bash
D="https://${P}-${C}-display-10.${N}.computers.hoody.com"
curl -sX POST "$D/api/v1/display/input/batch" \
  -H 'Content-Type: application/json' \
  -d '{
    "actions":[
      {"action":"mouse/move",   "params":{"x":120,"y":80}},
      {"action":"input/wait",   "params":{"ms":150}},
      {"action":"mouse/click",  "params":{"button":1}},
      {"action":"input/wait",   "params":{"ms":150}},
      {"action":"keyboard/type","params":{"text":"replayed","delay":15}}
    ]
  }'
```

`POST /api/v1/display/input/wait` alone (`ms` 50 to 30000) pauses between separate calls.

### 2. Small screenshots for a phone, and clicking from them

**Goal:** keep each screenshot small over a slow link, then click a point picked on the scaled image. On a display that no viewer has opened yet the screen is 8192x4096: add a `region` (workflow 1), or the window is too small to read. `image.source` is the screen rectangle the image shows and `image.width` / `image.height` its size, so a point (i, j) on the image is screen point (`source.x + floor((i + 0.5) * source.width / image.width)`, `source.y + floor((j + 0.5) * source.height / image.height)`).

```bash
D="https://${P}-${C}-display-10.${N}.computers.hoody.com"
curl -sSf "$D/api/v1/display/screenshot?base64=true&maxWidth=800&format=jpeg&quality=70" > /tmp/small.json
# Point (400, 200) on the image, as a screen point:
jq '.image as $i | {x: ($i.source.x + ((400 + 0.5) * $i.source.width / $i.width | floor)), y: ($i.source.y + ((200 + 0.5) * $i.source.height / $i.height | floor))}' /tmp/small.json
```

`POST /api/v1/display/input/act` takes the same options for the screenshot it takes after its action: `screenshotMaxWidth`, `screenshotMaxHeight`, `screenshotFormat`, `screenshotQuality` and `screenshotContext`, answered under `screenshot`.

### 3. Follow window changes, and raise a window with confirmation

**Goal:** react when a window opens, closes, changes its title or comes to the front, without polling `GET /api/v1/display/windows`; then bring one window to the front and know that it got there.

```bash
D="https://${P}-${C}-display-10.${N}.computers.hoody.com"
# One shell: follow the stream (Ctrl+C to stop)
curl -sN "$D/api/v1/display/events"
# event: snapshot
# data: {"display":10,"parked":false,"frontWindowId":4194311,"focusedWindowId":4194311,"windows":[{"windowId":4194307,"name":"Editor"},{"windowId":4194311,"name":"Browser"}]}

# Another shell: raise the editor and wait until it is in front
curl -sX POST "$D/api/v1/display/window/raise" \
  -H 'Content-Type: application/json' -d '{"windowId":4194307,"sync":true}'
# The stream then shows:
# event: raised
# data: {"display":10,"previousFrontWindowId":4194311,"frontWindowId":4194307}
```

## Reference

**Param notes for every section** (a parameter named here means this wherever a row lists it, unless its own section says otherwise):

- `displayId` — Display ID to use (overrides the `*-display-N.*` hostname pattern). Valid range: 1-999999

### `clipboard` (2) — Clipboard get/set

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/display/clipboard` | Read clipboard text | `?displayId` `?selection` |
| `POST /api/v1/display/clipboard` | Write clipboard text | `?displayId` `body*:display_ClipboardWriteBody` |

**Param notes:**

- `selection` — Clipboard buffer selection. One of: `clipboard`, `primary`, `secondary`.

### `display` (2) — Display information and management

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/display/info` | Get display information and screenshots | `?displayId` |
| `GET /api/v1/display/input/display-geometry` | Get display dimensions | `?displayId` |

### `input` (8) — Mouse, keyboard, and window control operations

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/display/input/act` | Execute one action with optional screenshot | `?displayId` `body*:display_ActBody` |
| `POST /api/v1/display/input/batch` | Execute a sequence of actions | `?displayId` `body*:display_BatchBody` |
| `POST /api/v1/display/input/click-at` | Move cursor and click | `?displayId` `body*:display_ClickAtBody` |
| `POST /api/v1/display/input/drag` | Drag from one position to another | `?displayId` `body*:display_DragBody` |
| `POST /api/v1/display/input/reset` | Emergency release all inputs | `?displayId` `body` |
| `POST /api/v1/display/input/select` | Select a range via click + shift-click | `?displayId` `body*:display_SelectBody` |
| `POST /api/v1/display/input/type-at` | Move, click, and type in one operation | `?displayId` `body*:display_TypeAtBody` |
| `POST /api/v1/display/input/wait` | Wait for a duration with optional screenshot | `?displayId` `body*:display_WaitBody` |

**Body shapes:**

- `POST /api/v1/display/input/reset` body — `object` — No parameters; a body, when sent, must be a JSON object, and its fields are ignored.

### `keyboard` (4) — Keyboard automation

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/display/keyboard/key-down` | Hold a key down | `?displayId` `body*:display_KeyboardKeyDownBody` |
| `POST /api/v1/display/keyboard/key` | Press key combinations | `?displayId` `body*:display_KeyboardKeyBody` |
| `POST /api/v1/display/keyboard/type` | Type a string of text | `?displayId` `body*:display_KeyboardTypeBody` |
| `POST /api/v1/display/keyboard/key-up` | Release a held key | `?displayId` `body*` |

**Body shapes:**

- `POST /api/v1/display/keyboard/key-up` body — `{ key*: string, window: int | string }`
  - `key` — Key name of a key held by `keyboard/key-down`. Letters, digits, `_`, `+`, `-` and `.` only. Names of reserved commands are refused, in any letter case.
  - `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits

### `kit` (1) — Server health and status endpoints

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/display/health` | Service health check |  |

### `mouse` (8) — Mouse control operations

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/display/mouse/click` | Click a mouse button | `?displayId` `body:display_MouseClickBody` |
| `POST /api/v1/display/mouse/double-click` | Double-click a mouse button | `?displayId` `body` |
| `POST /api/v1/display/mouse/down` | Press and hold a mouse button | `?displayId` `body` |
| `GET /api/v1/display/mouse/location` | Get cursor position | `?displayId` |
| `POST /api/v1/display/mouse/move` | Move cursor to absolute position | `?displayId` `body*:display_MouseMoveBody` |
| `POST /api/v1/display/mouse/move-relative` | Move cursor by offset | `?displayId` `body*` |
| `POST /api/v1/display/mouse/scroll` | Scroll in a direction | `?displayId` `body*:display_MouseScrollBody` |
| `POST /api/v1/display/mouse/up` | Release a mouse button | `?displayId` `body` |

**Body shapes:**

- `POST /api/v1/display/mouse/double-click` body — `{ button: int=1, window: int | string }`
  - `button` — Mouse button (1=left, 2=middle, 3=right; 4-7 are the scroll wheel: 4=up, 5=down, 6=left, 7=right)
  - `window` — Target window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits
- `POST /api/v1/display/mouse/down` body — `{ button: int=1, window: int | string, holdMs: int }`
  - `holdMs` — Auto-release after this many milliseconds
- `POST /api/v1/display/mouse/move-relative` body — `{ x*: int, y*: int, sync: bool }`
  - `x` — Horizontal distance to move by, in pixels. Negative moves left.
  - `y` — Vertical distance to move by, in pixels. Negative moves up.
  - `sync` — Accepted and ignored. The pointer is at its new position when the call answers, whether or not it is set.
- `POST /api/v1/display/mouse/up` body — `{ button: int=1, window: int | string }`

### `screenshots` (6) — Screenshot capture and retrieval operations

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/display/screenshot` | Capture a new screenshot | `?base64` `?displayId` `?region` `?cursor` `?maxWidth` `?maxHeight` `?format` `?quality` `?captureContext` |
| `GET /api/v1/display/screenshot/info` | Capture screenshot and return metadata only | `?displayId` |
| `GET /api/v1/display/screenshot/{timestamp}` | Retrieve a specific screenshot by timestamp | `?base64` `?displayId` |
| `GET /api/v1/display/screenshot/last` | Retrieve the most recent screenshot | `?base64` `?displayId` |
| `GET /api/v1/display/screenshot/last/info` | Get metadata for the most recent screenshot | `?displayId` |
| `GET /api/v1/display/screenshots` | List all available screenshots | `?displayId` |

**Param notes:**

- `base64` — Return base64-encoded JSON response instead of binary image. Useful for AI agents and systems that can't handle binary data. Accepted values: `true`, `1`, `` (empty) - Return base64 JSON; `false`, `0` - Return binary (default)
- `region` — Crop the returned image to `x1,y1,x2,y2`. Minimum 10x10 px, maximum 65535 on each axis, `x2 > x1` and `y2 > y1`; anything else, an empty `region` or one given twice included, is a 400. A capture spans the whole screen, so these are screen coordinates: the same ones `POST /api/v1/display/input/click-at` takes and `GET /api/v1/display/input/display-geometry` describes. The cropped image starts at `x1,y1`: its pixel (x, y) is screen point (x1 + x, y1 + y), unless `maxWidth` or `maxHeight` made it smaller (see the screenshot route). The region must lie inside the captured screen (`x2` at most its width, `y2` at most its height): one that does not is a 400 `VALIDATION_ERROR` naming the screen size. That check needs the capture, so it comes after the display was started.
- `cursor` — Include the pointer position in the response. Only has an effect on the base64 JSON form, which gains a `cursor` object; a binary PNG response has nowhere to put it. Accepted values: `true`, `1`, `` (empty). Anything else is off.
- `maxWidth` — Fit the image inside this width, in pixels (1-16383, digits only, given once). The image keeps its aspect ratio and is never enlarged.
- `maxHeight` — Fit the image inside this height, in pixels (1-16383, digits only, given once). The image keeps its aspect ratio and is never enlarged.
- `format` — Image format of the answer: `png` (the stored format), `jpeg` or `webp`, lowercase. Transparent areas are white in a JPEG. A very large screen needs `maxWidth` with `webp`.
- `quality` — Quality of a `jpeg` or `webp` image, 1-100 (default 80). Only with `format` jpeg or webp; with any other format it is a 400.
- `captureContext` — Report when the capture ran and where the pointer was (`capture`, or the `X-Hoody-Capture` header of a binary answer). Accepted values: `true`, `1`, `` (empty) for on, `false`, `0` for off; anything else, or the parameter given twice, is a 400.
- `timestamp` — The screenshot to return. Any of these names it: Unix time in seconds (`1749541160`), with or without a fraction (`1749541160.5`). Unix time in milliseconds, microseconds or nanoseconds (`1749541160123`); the unit is read from the number of whole digits after any leading zeros (12 or more is milliseconds, 15 or more microseconds, 18 or more nanoseconds). A number that equals a stored `timestamp` exactly, as written, matches that screenshot first. A date and time, such as the `timestamp_human` field (`2025-06-10T07:39:20+00:00`): an ISO 8601 calendar date written with dashes (`2025-06-10T07:39:20Z`, with an offset or none, or `2025-06-10` alone), an RFC 2822 date (`Tue, 10 Jun 2025 07:39:20 GMT`), or a date such as `06/10/2025 07:39:20`. A date with no zone is read as UTC. ISO 8601 week and ordinal dates and the form without dashes are not accepted. A date first matches the screenshot whose `timestamp_human` is that second, then one whose `timestamp` is: `timestamp_human` is when the file was written, which can be a few seconds after `timestamp`, so one second can name two different screenshots. Unix time matches `timestamp` only. The screenshot's file name from `full.path` or `thumbnail.path` (`1749541160.4242.17.png`), or the whole path, URL-encoded. This names exactly that screenshot, even when another was taken in the same second. The `.png` can be left off a name in three parts (`1749541160.4242.17`); an older single-number name (`1749541160.png`) needs it, as without it the value is Unix time. `latest` (or `newest`): the newest stored screenshot. Times are matched to the second. Two screenshots taken in the same second share a timestamp: Unix time returns the newer one (after any exact match as written), a date the first one whose `timestamp_human` is that second (which can be the older). Use the file name to pick a screenshot exactly. Anything else is a 400 `VALIDATION_ERROR`.

### `thumbnails` (3) — Thumbnail image operations

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/display/thumbnail` | Capture a new screenshot thumbnail | `?base64` `?displayId` |
| `GET /api/v1/display/thumbnail/{timestamp}` | Retrieve a specific thumbnail by timestamp | `?base64` `?displayId` |
| `GET /api/v1/display/thumbnail/last` | Retrieve the most recent thumbnail | `?base64` `?displayId` |

**Param notes:**

- `base64` — Return base64-encoded JSON response instead of binary image. Useful for AI agents and systems that can't handle binary data. Accepted values: `true`, `1`, `` (empty) - Return base64 JSON; `false`, `0` - Return binary (default)
- `timestamp` — The screenshot to return. Any of these names it: Unix time in seconds (`1749541160`), with or without a fraction (`1749541160.5`). Unix time in milliseconds, microseconds or nanoseconds (`1749541160123`); the unit is read from the number of whole digits after any leading zeros (12 or more is milliseconds, 15 or more microseconds, 18 or more nanoseconds). A number that equals a stored `timestamp` exactly, as written, matches that screenshot first. A date and time, such as the `timestamp_human` field (`2025-06-10T07:39:20+00:00`): an ISO 8601 calendar date written with dashes (`2025-06-10T07:39:20Z`, with an offset or none, or `2025-06-10` alone), an RFC 2822 date (`Tue, 10 Jun 2025 07:39:20 GMT`), or a date such as `06/10/2025 07:39:20`. A date with no zone is read as UTC. ISO 8601 week and ordinal dates and the form without dashes are not accepted. A date first matches the screenshot whose `timestamp_human` is that second, then one whose `timestamp` is: `timestamp_human` is when the file was written, which can be a few seconds after `timestamp`, so one second can name two different screenshots. Unix time matches `timestamp` only. The screenshot's file name from `full.path` or `thumbnail.path` (`1749541160.4242.17.png`), or the whole path, URL-encoded. This names exactly that screenshot, even when another was taken in the same second. The `.png` can be left off a name in three parts (`1749541160.4242.17`); an older single-number name (`1749541160.png`) needs it, as without it the value is Unix time. `latest` (or `newest`): the newest stored screenshot. Times are matched to the second. Two screenshots taken in the same second share a timestamp: Unix time returns the newer one (after any exact match as written), a date the first one whose `timestamp_human` is that second (which can be the older). Use the file name to pick a screenshot exactly. Anything else is a 400 `VALIDATION_ERROR`.

### `windows` (15) — Window management operations

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/display/window/close` | Close a window | `?displayId` `body*:display_WindowIdBody` |
| `POST /api/v1/display/window/focus` | Focus/activate a window | `?displayId` `body*:display_WindowSyncBody` |
| `GET /api/v1/display/window/{windowId}/properties` | Get extended properties for a window | `?displayId` |
| `GET /api/v1/display/window/active` | Get the active window ID | `?displayId` |
| `GET /api/v1/display/window/{windowId}/geometry` | Get window position and size | `?displayId` |
| `GET /api/v1/display/window/{windowId}/name` | Get window title | `?displayId` |
| `GET /api/v1/display/windows` | List windows on the current display | `?displayId` `?onlyVisible` |
| `POST /api/v1/display/window/minimize` | Minimize a window | `?displayId` `body*:display_WindowSyncBody` |
| `POST /api/v1/display/window/move` | Move a window | `?displayId` `body*:display_WindowMoveBody` |
| `POST /api/v1/display/window/raise` | Raise a window to the top | `?displayId` `body*:display_WindowRaiseBody` |
| `POST /api/v1/display/window/resize` | Resize a window | `?displayId` `body*:display_WindowResizeBody` |
| `POST /api/v1/display/window/restore` | Restore (un-minimize) a window | `?displayId` `body*:display_WindowRestoreBody` |
| `POST /api/v1/display/window/search` | Search for windows by pattern | `?displayId` `body*:display_WindowSearchBody` |
| `GET /api/v1/display/events` | Stream window changes on the current display | `?displayId` |
| `POST /api/v1/display/input/wait-until` | Wait for a window to appear or disappear | `?displayId` `body*:display_WaitUntilBody` |

**Param notes:**

- `onlyVisible` — Drop windows carrying `_NET_WM_STATE_HIDDEN`. A minimized window carries that state, so this does exclude minimized windows. This is a different test from the `onlyVisible` on `window/search` and `input/wait-until`, which ask the X server whether the window is viewable and still match a minimized one.


### Body schemas

- `display_ClipboardWriteBody` — `{ text*: string, selection: "clipboard" | "primary" | "secondary"="clipboard" }`
  - `text` — Clipboard text content, up to 1,048,576 characters. Its UTF-8 encoding may not exceed 4 MiB, and the whole request body is limited to 2 MiB. An empty string empties the selection.
- `display_WindowSyncBody` — `{ windowId*: int | string, sync: bool }`
  - `sync` — Wait for the change to be applied before answering. … When the display is running but the change is not seen within 5 s (the window manager refused it, or the window was already that way), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `display_WindowMoveBody` — `{ windowId*: int | string, x*: int, y*: int, sync: bool, relative: bool }`
  - `windowId` — Window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits
  - `sync` — Wait until the window is at the new position before answering. A move to where the window already is answers at once. When the display is running but the window has not moved within 2 s (the window manager refused it), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `display_WindowResizeBody` — `{ windowId*: int | string, width*: int, height*: int, sync: bool, useHints: bool }`
  - `windowId` — Window ID: a decimal number up to 4294967295, or 0x followed by 1-8 hex digits
  - `sync` — Wait until the change is seen before answering. When the display is running but the change is not seen within 5 s (the window manager refused or adjusted it, or the window was already that way), the call answers 409 `SYNC_TIMEOUT`; the request was still sent.
- `display_WindowRestoreBody` — `{ windowId*: int | string, sync: bool=true }`
  - `sync` — Wait (up to 2 s) until the window manager reports the window as no longer minimized. Defaults to true, unlike the other window actions: the restore request is a message the window manager may ignore, so without waiting the response cannot say whether it worked. A window still minimized after 2 s answers 409 `SYNC_TIMEOUT`.
- `display_WindowIdBody` — `{ windowId*: int | string }`
- `display_WindowRaiseBody` — `{ windowId*: int | string, sync: bool }`
  - `sync` — Wait until the window is the front one of the listed windows (`frontWindowId` of `GET /api/v1/display/windows`) before answering, for at most 3 s after the raise was sent. … When the display is running but the window is not seen in front in time, the call answers 409 `SYNC_TIMEOUT`; the raise was still sent. …
- `display_WindowSearchBody` — `{ pattern*: string, name: bool, class: bool, classname: bool, onlyVisible: bool }`
  - `pattern` — Extended POSIX regular expression, matched case-insensitively. A pattern that does not compile, or that contains a NUL character, is a 400 `VALIDATION_ERROR`.
- `display_WaitUntilBody` — `{ condition*: "window-present" | "window-absent", pattern: string, match: "name" | "class" | "classname"="name", onlyVisible: bool=false, windowId: int | string, timeoutMs: int=10000, pollMs: int=250 }`
  - `pattern` — Extended POSIX regex. Required for `window-present`; for `window-absent` give either this or `windowId`, not both. A pattern that does not compile is a 400, not an empty result, and so is one containing a NUL (it could never reach the subprocess).
  - `onlyVisible` — Restrict the search to windows that are currently viewable. … Sending it alongside `windowId` is rejected: that is an identity check, not a search, so the flag would be silently ignored. …
  - `pollMs` — Gap between observations. An explicit value above `timeoutMs` is rejected; the default is not, so a `timeoutMs` under 250 is a legal request for a single look rather than an error.
- `display_MouseClickBody` — `{ button: int=1, repeat: int=1, delay: int, window: int | string }`
  - `repeat` — Number of clicks. `repeat` x `delay` must not exceed 4000 ms, or the request is rejected with 400 `VALIDATION_ERROR` naming both fields. The count is never silently capped, so `repeat: 100` stays valid at `delay: 40` or less.
- `display_MouseMoveBody` — `{ x*: int, y*: int, window: int | string, screen: int, sync: bool }`
- `display_MouseScrollBody` — `{ direction*: "up" | "down" | "left" | "right", clicks: int=5, delay: int, x: int, y: int }`
  - `clicks` — Wheel clicks. `clicks` x `delay` must not exceed 4000 ms, or the request is rejected with 400 `VALIDATION_ERROR`; `clicks: 100` therefore needs `delay: 40` or less.
  - `x` — Scroll at this point instead of wherever the pointer happens to be. Must be given together with `y`. The move and the wheel events are sent as one chained command, so no other request can move the pointer in between.
  - `y` — Must be given together with `x`.
- `display_KeyboardTypeBody` — `{ text*: string, window: int | string, delay: int, clearModifiers: bool }`
  - `text` — … Each line is typed as one command and must fit its 4000 ms: its characters times `delay` (12 ms when not given; 0 counts as 1 ms), so 333 characters per line at the default delay, more with a lower one. The whole text must fit 25000 ms: all its characters times `delay`, plus 100 ms per line break (200 lines of a few characters fit at the default delay). Text over either bound is a 400 `VALIDATION_ERROR`: the message names the largest `delay` that fits when one does, and otherwise asks you to send at most 4000 characters per line or to split the text into several requests.
- `display_KeyboardKeyBody` — `{ keys*: string[], window: int | string, delay: int, clearModifiers: bool }`
  - `keys` — … Unknown names are a 400 `VALIDATION_ERROR` naming every one (with a very long list the message says "perhaps more" and that some other keys may not have been sent); otherwise the request's other keys, if it had any, were pressed. …
- `display_KeyboardKeyDownBody` — `{ key*: string, window: int | string, holdMs: int }`
  - `key` — Key name (X11 keysym, e.g. Shift_L, ctrl). Letters, digits, `_`, `+`, `-` and `.` only. Names of reserved commands are refused, in any letter case.
- `display_ClickAtBody` — `{ x*: int, y*: int, button: int=1, repeat: int=1, delay: int }`
- `display_TypeAtBody` — `{ x*: int, y*: int, text*: string, delay: int }`
  - `text` — … Each line is typed as one command and must fit its 4000 ms: its characters times `delay` (12 ms when not given; 0 counts as 1 ms), so 333 characters per line at the default delay, more with a lower one. The whole text must fit 25000 ms: all its characters times `delay`, plus 100 ms per line break (200 lines of a few characters fit at the default delay). Text over either bound is a 400 `VALIDATION_ERROR`: the message names the largest `delay` that fits when one does, and otherwise asks you to send at most 4000 characters per line or to split the text into several requests.
- `display_DragBody` — `{ startX*: int, startY*: int, endX*: int, endY*: int, button: int=1, steps: int }`
- `display_SelectBody` — `{ x*: int, y*: int, endX*: int, endY*: int }`
- `display_ActBody` — `{ action*: string, params: object, screenshot: bool=true, screenshotDelay: int=100, screenshotRegion: string, screenshotMaxWidth: int, screenshotMaxHeight: int, screenshotFormat: "png" | "jpeg" | "webp", screenshotQuality: int, screenshotContext: bool }`
  - `action` — Action path. … `act` runs one action, so a rejection here IS a 400 `VALIDATION_ERROR` (inside `/input/batch` the same rejection is reported in the 200 body as `failed.error` instead).
  - `screenshotDelay` — Milliseconds to wait after the action before the screenshot is taken (0-5000)
  - `screenshotRegion` — Crop the screenshot to `x1,y1,x2,y2`, in screen coordinates: minimum 10x10 px, maximum 65535 on each axis, `x2 > x1` and `y2 > y1`; anything else is a 400 `VALIDATION_ERROR`, answered before the action runs. A cropped image carries no `dataUrl`.
  - `screenshotQuality` — Quality of a `jpeg` or `webp` screenshot (default 80); only with `screenshotFormat` jpeg or webp.
- `display_WaitBody` — `{ ms*: int, screenshot: bool=false }`
- `display_BatchBody` — `{ actions*: { action*: string, params: object }[] }`
