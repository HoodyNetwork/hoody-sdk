> _**CLI skill · `display` namespace** · ~8,785 tokens · hoody-sdk v1.0.13_

# `display` — programmatic GUI desktops with screenshots, input, and windows

## Purpose

Per-computer HTML5 desktop (X11 via proxy): screenshots, input, windows, clipboard.

## When to use

- Start a desktop program and show it to a person (workflow 1).
- Click/type/drag/scroll at coords; screenshots/thumbnails for vision; X11 window ops; clipboard r/w.

## When NOT to use

Not for: opening an app for a person to use in the browser → `run` (workflow 1 there starts it with a screen and prints the address), shell → `terminal`/`exec`, files → `files`, headless web → `browser`, toasts → `notifications`.

## Prerequisites

- An X11 display with a program on it: workflow 1 makes both. No `terminal_id` value ever implies a display in `hoody terminal sessions create`: name it, as a string (the flag is `--display-id N`).
- Display ID resolution: `*-display-N.*` host (e.g. `https://{projectId}-{computerId}-display-1.{server}.computers.hoody.com` for display `1`) or query override `?displayId=N`.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`C` is the computer id. Every command needs `--display-id`: without it the CLI takes display 1, often the person's own. The commands below are complete: look into the Reference only for a job that is not here.

### 1. Start a desktop program, see it, show it to the person

Takes a number that is free, here 10, for the terminal and its display:

```bash
hoody --computer "$C" terminal system displays list -o json | jq -e 'all(.[]; (.display|tostring) != "10")' &&   # false: display 10 is in use, take another number everywhere
hoody --computer "$C" terminal sessions create --terminal-id 10 --display-id 10 --exclusive &&   # 409 SESSION_EXISTS: the same
hoody --computer "$C" terminal commands run --terminal-id 10 --command 'gimp &' --wait -o json &&
hoody --computer "$C" display windows wait --display-id 10 --condition window-present --match class --pattern gimp --timeout-ms 25000 -o json | jq -e .success &&   # false: no window yet, it stops here
hoody --computer "$C" display screenshots capture --display-id 10 --region 0,0,1280,800 --out-file /tmp/gimp.png &&
hoody --computer "$C" display open 10 --url   # prints the link for the person and opens nothing
```

- **It stopped because no window came?** `gimp &` gives the shell back at once, so its command does not fail when the program does. Do not hand out the link yet. Read what the program wrote in its terminal: `hoody --computer "$C" terminal sessions snapshot get 10`. `command not found`: it is not installed, ask before you install it. No message: it may be slow or its window has another class; look at `hoody display windows list` and go on from the wait step (the steps before it are done). Do not start it a second time before that.
- **Whoever has the link sees the screen, clicks, types and reads the clipboard,** and, without access rules, can reach the whole computer (terminal, files) from it. Give it only to people the person trusts with all of that.
- The `region` is there because a display that no viewer has opened yet is 8192x4096: scaled down as a whole, the window is very small in it. When the window is not in that part, `hoody display windows geometry get` says where it is (workflow 3 finds its id), or look at the whole screen once with `--max-width 1600` in place of the `region`.
- One program, one number: each display then has its own link and its own pictures and input. Put programs on one display only when they shall be seen together.
- A whole desktop instead of one program: see "Open a program on "desktop 1"" below.
- To end what you started: find the pid of the program you started (check its `user` and `ppid`: the person may have one open too) with `hoody --computer "$C" terminal processes list --filter gimp -o json`, send `hoody --computer "$C" terminal processes signal --pid <pid> --signal SIGTERM`, then `hoody --computer "$C" terminal sessions delete 10 -y` and `hoody --computer "$C" terminal system displays stop 10 -y`. Unsaved work in the program is lost. The last step ends every program on that display: only when nothing else uses it. Signal the pid, never the name: a name reaches every such program on the computer.

### Open a program on "desktop 1"

Desktop N is display and terminal `1600 + N`: desktop 1 is **1601**, never display 1. The first call starts the desktop, or leaves a running one as it is.

```bash
hoody --computer "$C" terminal sessions create --terminal-id 1601 --display-id 1601 --desktop --desktop-env xfce &&
hoody --computer "$C" display windows wait --display-id 1601 --condition window-present --match class --pattern 'xfce4-panel|mate-panel' --timeout-ms 25000 -o json | jq -e .success &&   # the desktop is up
hoody --computer "$C" terminal commands run --terminal-id 1601 --command 'soffice --calc /home/user/table.ods &' --wait &&
hoody --computer "$C" display windows wait --display-id 1601 --condition window-present --match name --pattern 'table\.ods' --timeout-ms 25000 -o json | jq -e .success &&   # its window is there
hoody --computer "$C" open desktop 1 --url   # only prints the link for the person
```

- Never start a screen of your own for it (`Xvfb`, `startxfce4`).
- Never delete terminal 1601 or stop display 1601 to tidy up: that closes programs the person may be using, and unsaved work is lost. End only the program you started, by its pid.
- The desktop doesn't come up, and the first call said `already_active`? Its screen was stopped, or terminal 1601 was started without a desktop. Ask the person first, also with `display_ready: false`: programs may be running in its shell. Then delete terminal 1601 and run the first call again.
- Say that it is open on desktop 1 only when the last wait answered `true`. Otherwise say that it is not, and what you did try.
- No window? Take a screenshot of display 1601: the program may be asking something first. Or it was already open on another screen and opened the file there (LibreOffice does).

### 2. See, act, see again

```bash
hoody --computer "$C" display screenshots capture --display-id 10 --out-file /tmp/before.png   # or --base64 -o json: .image.data
# Look at the picture first, then put a point of your own window in place of 120, 80:
# Only a click: hoody --computer "$C" display input click --display-id 10 --x 120 --y 80. Not before typing: type clicks the point itself
hoody --computer "$C" display input type --display-id 10 --x 120 --y 80 --text $'hello world\n' &&   # clicks there, types, \n presses Return
hoody --computer "$C" display screenshots capture --display-id 10 --out-file /tmp/after.png
```

- **A pixel of a full PNG screenshot is a click coordinate.** With a `region`, add its `x1` and `y1`. A scaled image needs its `source` rectangle (Example 2).
- A `200` means that the click was delivered, not that the program acted on it: look again. There is no cheap change check: every capture is a full new one, and its `timestamp` is only the time in seconds.
- `hoody display keyboard type` types into the window that has the focus; add a `delay` (0 to 1000 ms per key; in all at most 4 s per line and 25 s per request, else a 400) when a program drops characters.

### 3. Find a window, focus it, press keys

```bash
WID=$(hoody --computer "$C" display windows search --display-id 10 --pattern 'Notes' --name -o json | jq -er '.windows | select(length == 1)[0]') &&   # goes on only with exactly one match
hoody --computer "$C" display windows focus "$WID" --display-id 10 --sync -o json | jq -e '.details.inputFocus' &&   # false or an error: do not type
hoody --computer "$C" display keyboard press --display-id 10 --keys ctrl+Home   # goes to that window; several in turn: --keys Tab,Down,Return
```

- `pattern` is a regular expression; `name` (the title), `class` and `classname` pick what it is matched against. No match, or several: `hoody display windows list` shows the windows (at most 200) with their ids, titles and places; take the id from there.
- `inputFocus: false` means that the window is hidden, for example minimized: `hoody display windows restore` it, then focus again. `409 SYNC_TIMEOUT` after 5 s: the focus was not seen, do not type either. `hoody display windows active get` and `hoody display windows raise` are no substitute for this check.
- Keys: up to 20 combinations, pressed in turn: `Return`, `Escape`, `Tab`, `BackSpace`, `Delete`, `Up`/`Down`/`Left`/`Right`, `Home`, `End`, `Page_Up`, `F1`…, joined to `ctrl`, `shift`, `alt`, `super` with `+` (X keysym names, upper and lower case count). Focus the window as above even when you name it with `window` (`--window-id`): without the focus the keys are only simulated, which many programs ignore (`details.warning` says so).
- `409 NO_WINDOW_MANAGER` from `hoody display windows list` or `hoody display windows active get`: none runs there, and retrying does not help. `hoody display windows search`, geometry, mouse and keyboard work without one, and so does `hoody display windows focus` on a window that can be seen.

### 4. Drag / select

`hoody --computer "$C" display input drag --display-id 10 --start-x 50 --start-y 50 --end-x 200 --end-y 150 --steps 20`.

- `hoody display input drag`: more `steps` (at most 1000) help when a program misses fast moves. `hoody display input select` clicks one point and shift-clicks the other.
- After a drag that broke off, or when clicks act as if Shift were held, `hoody display input reset` releases every key and button (Quirks).

### 5. Clipboard hand-off

```bash
hoody --computer "$C" display clipboard set --display-id 10 --text 'pasted text' &&
hoody --computer "$C" display clipboard get --display-id 10 -o json | jq -e '.text == "pasted text"' &&   # false: the write failed, it stops here
hoody --computer "$C" display keyboard press --display-id 10 --keys ctrl+v   # into the window with the focus (workflow 3)
```

- A program that pastes from the primary selection needs `selection` `primary` in `hoody display clipboard set` and `hoody display clipboard get`, and the keys `shift+Insert`.

### 6. Batch input replay

- `hoody display input batch act` sends up to 50 actions in one request (Example 1). It stops at the first failure and still answers 200, so check `success` and `failed`. With `success: false` the command prints the body, writes `✗ … reported success: false` to stderr and exits 1.

### 7. Hold a key or a button

- `hoody display keyboard down` / `hoody display keyboard up` hold and release one key. Give the hold a limit (`--hold-ms 5000`): without it the key stays down, also after your program has ended, until it is released. To release a hold made with a `window`, pass the same `window` (`--window-id`) to `hoody display keyboard up`.

### 8. Follow window changes

`hoody display windows stream` opens a Server-Sent Events stream: first a `snapshot` of the listed windows, then `closed`, `opened`, `title_changed`, `raised` and `activated` as they happen (Example 3). Replace your window state with every `snapshot`: there is no replay. Open a new stream after an `error` or `end` event; `end` comes after 30 minutes at the latest.

## Quirks & gotchas

- `?displayId=N` overrides `*-display-N.*` host.
- `displayId` `1..999999`, digits only (must match `^\d+$`); over raw HTTP an out-of-range or non-numeric value is silently ignored and the id is taken from the host instead.
- Requests for a screenshot image return binary PNG, or the format asked for with `format` (`--image-format`, capture only; there is no `--format`); turn `base64` on for JSON: `image.data`, with `info.timestamp` and `info.full.width`/`height`. The metadata-only form still takes a full capture and only leaves the image out.
- `hoody display screenshots get` takes a string containing the capture's `timestamp` (Unix seconds, or milliseconds, microseconds or nanoseconds), a date such as its `timestamp_human`, its file name or stem, or `latest`/`newest`. A file name or stem identifies one capture even when captures share a second. An unparseable value returns `400 VALIDATION_ERROR`.
- A screenshot spans the whole screen at its current size, and where no window is, the image is transparent. Take a new one after a viewer attaches: the screen then takes the viewer's size, the windows move, and the size can stay after the viewer has gone. `hoody display geometry get` returns the size.
- `maxWidth` and `maxHeight` (1-16383) scale to fit without stretching or enlarging the image; `format` (`--image-format`) is `png`, `jpeg` or `webp`, and `quality` (1-100, default 80) is taken only with `format` `jpeg` or `webp` (with `png` or no `format` it is a `400`). Any one of the four switches the answer to the scaled form: the base64 `image` carries `width`, `height` and `source` and no `dataUrl`; a binary answer carries the headers `X-Hoody-Image-Width`, `X-Hoody-Image-Height` and `X-Hoody-Source-Rect` (`x,y,width,height`). Areas with no window are white in a JPEG. The stored capture stays a full-size PNG, so `hoody display screenshots get` and `hoody display screenshots latest get` return the original. A `webp` image larger than 7680x2160 pixels in all (`quality` 100: 5120x2880) is a `400 VALIDATION_ERROR`: take PNG or JPEG, or set `maxWidth`.
- `--capture-context` on `hoody display screenshots capture` (`--screenshot-context` on `hoody display input act`) adds `capture`: `startedAtMs` and `endedAtMs` (Unix milliseconds) around the capture, and `cursorBefore` / `cursorAfter`, the pointer in screen coordinates just before and just after it, or `null` when it could not be read. A binary answer carries the same object as the `X-Hoody-Capture` header.
- `hoody display input click` and `hoody display input type` refuse a point with no viewable window with `409 WINDOW_NOT_VIEWABLE` and click nothing: the bare desktop between windows, or a hidden window (unless an open menu takes the click). A point outside the display's current size is `400 VALIDATION_ERROR`. After a click, `details.pointer` reports where the pointer was and the window under it (`x`, `y`, `window`).
- A line break in `text` (`\n`, `\r\n` or `\r`) presses Return in `hoody display keyboard type` and `hoody display input type`; `\t` presses Tab. Every other key goes through `hoody display keyboard press`.
- `409 WINDOW_NOT_VIEWABLE` from `hoody display keyboard type` or `hoody display keyboard press` without a `window` (`--window-id`) means nothing was sent: no viewable window has keyboard focus; focus one first (workflow 3). The check is no guarantee: keys pressed over the bare desktop can still reach desktop shortcuts, and keys go unchecked when the check cannot run. A named `window` that no longer exists is `404 WINDOW_NOT_FOUND`.
- Clipboard `selection`: `clipboard` (default), `primary`, `secondary`. PRIMARY ≠ Ctrl+V.
- Window IDs are accepted as decimal or hex (`0x...`). `hoody display windows list`, `hoody display windows search` and `hoody display windows active get` return decimal numbers; the path-parameter routes (`hoody display windows get`, `hoody display windows geometry get`, `hoody display windows title get`) echo `windowId` exactly as sent, as a string. Compare ids as numbers, not strings.
- `hoody display windows focus` answers `success: true` also when it could only activate the window: `details.inputFocus: false`, with a `warning`. `hoody display windows active get` confirms the activation only.
- `hoody display windows close` (and `window/close` in a batch) destroys the window without asking the program: unsaved work is lost.
- `hoody display windows list` returns at most 200 windows, each with `windowId`, `pid`, `name`, `class`, `desktop`, `geometry` (`{x,y,width,height}`), `focused`, `states` and `stackPosition`. The window in front is the parent object's `frontWindowId` (the highest `stackPosition`), not the first one of the list and not always `focusedWindowId`, the active one. `frontWindowId` and every `stackPosition` are `null` when the order could not be read: list again. `focusedWindowId` is `null` when no window is active. A window that cannot be seen has `stackPosition` `null`, but a minimized one can keep its position and even be `frontWindowId`: its `states` then carry `_NET_WM_STATE_HIDDEN`, and `onlyVisible` leaves it out. A menu or popup is not in the list. A display that no program has used yet answers with an empty list and is not started by it.
- `hoody display windows raise` with `sync` on answers once the window is `frontWindowId`, or `409 SYNC_TIMEOUT` after 3 s; the raise was still sent. Any other failure comes at once (`503`, `409 NO_WINDOW_MANAGER` or `500 INPUT_ACTION_FAILED`). Without `sync` nothing is checked. It promises no keyboard focus. With a viewer attached the viewer decides and may refuse (read-only, or a dialog is open); a window that already has the viewer's focus is not raised again and can stay behind (`409`). `429 QUEUE_FULL`: too many such waits at once (4 per display, 16 in all, shared with `hoody display windows wait`). In a batch the entry fails inside the HTTP 200 answer, and the later entries are skipped.
- `hoody display windows stream` events: `snapshot` {`display`, `parked`, `frontWindowId`, `focusedWindowId`, `windows`: [{`windowId`, `name`}]}, `opened` {`windowId`, `name`}, `closed` {`windowId`}, `title_changed` {`windowId`, `name`}, `raised` {`previousFrontWindowId`, `frontWindowId`}, `activated` {`previousFocusedWindowId`, `focusedWindowId`}, all with `display`; `error` {`code`, `error`, `details`}; `end` {`reason`}. It looks about once per second, so a shorter change can be missed. A `: heartbeat` comment line arrives every 10 s. A display that no program has used yet is not started by the stream: its snapshot is empty with `parked: true`, and a new one follows once something starts it. Treat a closed connection like an `end`. At most 8 streams per display and 32 in all (`429 QUEUE_FULL`).
- `hoody display screenshots save --display-id 10 --out-file <path>` takes a new screenshot and writes the PNG on the computer, replacing a file that is already there; a bare file name, or no `--out-file`, saves under `/hoody/storage/hoody-sdk/screenshots`. The `--out-file` of the capture command writes on the machine you run it on.
- `hoody display get` returns display info, a window list (its `id` is a viewer id that `hoody display windows *` and `hoody display input *` do not take: get theirs from `hoody display windows list` or `hoody display windows search`) and the screenshot list, but NOT the screen's size: that is `hoody display geometry get`.
- `hoody display input reset` releases, in one call, every key and button held through this API, Shift / Ctrl / Alt / Super / Meta and the mouse buttons 1-5, and is safe when nothing is stuck. A button 6 or 7 that something else left pressed needs a mouse up on that button.
- When `hoody display input act` fails only at its screenshot, the action already ran: the answer carries it in `action`, and `details.help` says not to repeat the request. Take a fresh screenshot with `hoody display screenshots capture` instead of sending the action again. A screenshot failure after `hoody display input wait` also carries the completed wait in `action`.
- `hoody display windows wait` answers 200 even when it times out: the body is `success: false, timedOut: true`, so check `timedOut`, not the status. `timeoutMs` is 100-25000 (default 10000).
- `hoody display windows restore` waits by default (`sync`, up to 2 s) until the window manager reports the window as no longer minimized, unlike the other window actions; a window still minimized after that is `409 SYNC_TIMEOUT`. With `sync: false` the answer's `details.state` is `null`, unless the window was already normal: that no-op answers `details.state: "normal"` with `details.synced: true`.

## Common errors

- `400 NO_DISPLAY_CONTEXT` — supply `?displayId=N` or `*-display-N.*`.
- `503 DISPLAY_NOT_AVAILABLE` — the display does not run or did not answer in time. A computer has none until a terminal session starts one (workflow 1). `details` can say more: `state` `x-live` means that programs and input work, but the viewer and screenshots do not; `reason` `dependency_missing` means that software is missing on the computer, and trying again does not help. When the message says that the display is still starting, try again in a few seconds.
- `500 SCREENSHOT_FAILED` — the picture could not be taken or converted; `details.message` says which. If only the smaller or converted image failed, ask for the PNG without a size, quality or format option. If it timed out (`details.help` says so), try again in a few seconds; if it happens again, open the display once in a browser, which makes its screen smaller. `503 COMMAND_DEADLINE_EXCEEDED` on a screenshot: others of a large screen were still being converted, ask again.
- `404 SCREENSHOT_NOT_FOUND` on `hoody display screenshots get` or `hoody display screenshots latest get` — no stored capture has that timestamp, or none is stored yet on that display. Take a new one with `hoody display screenshots capture`: `hoody display screenshots latest get` returns the latest stored image and takes none.
- `409 WINDOW_NOT_VIEWABLE` — nothing was clicked or typed: no viewable window at the point, or none with keyboard focus (Quirks).
- `404 WINDOW_NOT_FOUND` — the window is gone (on restore: or not managed by the window manager); search for it again.
- `409 NO_WINDOW_MANAGER` — none runs on the display; retrying does not help (workflow 3).
- `409 SYNC_TIMEOUT` — the `sync` wait ran out, but the request was sent: list the windows again.
- `429 QUEUE_FULL` — too many commands, waits or event streams at once (on that display or in all); wait for one to finish or close a stream, then retry.
- `500 CLIPBOARD_FAILED` — the clipboard could not be read or written; read it back after a write.
- `400 VALIDATION_ERROR` — a malformed parameter, or a click outside the display's current size (not clicked).
- An `hoody display input act` error whose answer carries `action` — the action already ran: take a fresh screenshot, do not resend it (Quirks).

## Related namespaces

`terminal`, `notifications`, `browser`, `files`, `exec`.

## Examples

`P`, `C` and `N` are the project id, the computer id and the server name, from `hoody computers get`. The examples use display 10, made with workflow 1. Clicks, keys and clipboard writes on display 1 land among the person's windows: use it only when they asked for that.

### 1. Batch input replay — one POST, many actions

**Goal:** move, wait, click, wait and type in one request. Each item of `actions` (at most 50) is `{ action, params }`. `action` is the action's route path, whatever mode you call from (`keyboard/key`, not `keyboard/press`), and `params` its body. The names: `mouse/` + `click`, `double-click`, `move`, `move-relative`, `down`, `up`, `scroll`; `keyboard/` + `type`, `key`, `key-down`, `key-up`; `input/` + `click-at`, `type-at`, `drag`, `select`, `wait` (here with `ms` only); `clipboard/` + `read` (its one optional param names the selection), `write` (params: the body of `hoody display clipboard set`); `window/` + `focus`, `raise`, `minimize`, `restore`, `move`, `resize`, `close`, `search`. The batch stops at the first failure and nothing is rolled back. A failed action is still HTTP 200: check `success`, then `completed` (the actions that ran), `failed` (`{index, action, error}`) and `skipped`.

```bash
# --actions takes a file holding the actions ARRAY (not the {"actions": ...} wrapper):
cat > /tmp/actions.json <<'JSON'
[
  {"action":"mouse/move",   "params":{"x":120,"y":80}},
  {"action":"input/wait",   "params":{"ms":150}},
  {"action":"mouse/click",  "params":{"button":1}},
  {"action":"input/wait",   "params":{"ms":150}},
  {"action":"keyboard/type","params":{"text":"replayed","delay":15}}
]
JSON
hoody --computer "$C" display input batch act --display-id 10 --actions @/tmp/actions.json -o json \
  | jq '{success, failed, skipped}'
```

`hoody display input wait` alone (`ms` 50 to 30000) pauses between separate calls.

### 2. Small screenshots for a phone, and clicking from them

**Goal:** keep each screenshot small over a slow link, then click a point picked on the scaled image. On a display that no viewer has opened yet the screen is 8192x4096: add a `region` (workflow 1), or the window is too small to read. `image.source` is the screen rectangle the image shows and `image.width` / `image.height` its size, so a point (i, j) on the image is screen point (`source.x + floor((i + 0.5) * source.width / image.width)`, `source.y + floor((j + 0.5) * source.height / image.height)`).

```bash
hoody --computer "$C" display screenshots capture --display-id 10 --base64 --max-width 800 --image-format jpeg --quality 70 -o json > /tmp/small.json
# Point (400, 200) on the image, as a screen point:
jq '.image as $i | {x: ($i.source.x + ((400 + 0.5) * $i.source.width / $i.width | floor)), y: ($i.source.y + ((200 + 0.5) * $i.source.height / $i.height | floor))}' /tmp/small.json
```

`hoody display input act` takes the same options for the screenshot it takes after its action: `screenshotMaxWidth`, `screenshotMaxHeight`, `screenshotFormat`, `screenshotQuality` and `screenshotContext` (`--screenshot-max-width` and so on), answered under `screenshot`.

### 3. Follow window changes, and raise a window with confirmation

**Goal:** react when a window opens, closes, changes its title or comes to the front, without polling `hoody display windows list`; then bring one window to the front and know that it got there.

```bash
# One shell: follow the stream (Ctrl+C to stop)
hoody --computer "$C" display windows stream --display-id 10
# Another shell: raise the editor and wait until it is in front
hoody --computer "$C" display windows raise 4194307 --display-id 10 --sync
```

## Reference

### `hoody display` (51) — Display control — screenshots, input, windows, clipboard

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody display clipboard get` | read | Read clipboard text | `display.clipboard.get` | `hoody display clipboard get --display-id 10 --selection clipboard` |
| `hoody display clipboard set` | write | Write clipboard text | `display.clipboard.set` | `hoody display clipboard set --display-id 10 --text Hello --selection clipboard` |
| `hoody display geometry get` | read | Get display dimensions | `display.getGeometry` | `hoody display geometry get --display-id 10` |
| `hoody display get` | read | Get display information and screenshots | `display.get` | `hoody display get --display-id 10` |
| `hoody display health` | read | Service health check | `display.kit.getHealth` | `hoody display health` |
| `hoody display input act` | write | Do one mouse or keyboard action and take a screenshot. The picture is only in -o json (`screenshot.image.data`) | `display.input.act` | `hoody display input act --display-id 10 --action mouse/click --screenshot-delay 100` |
| `hoody display input batch act` | write | Execute a sequence of actions | `display.input.actMany` | `hoody display input batch act --display-id 10 --actions @actions.json` |
| `hoody display input click` | write | Move cursor and click | `display.input.click` | `hoody display input click --display-id 10 --x 10 --y 10 --button 1` |
| `hoody display input drag` | write | Drag from one position to another | `display.input.drag` | `hoody display input drag --display-id 10 --start-x 100 --start-y 100 --end-x 400 --end-y 100 --button 1` |
| `hoody display input reset` | write | Emergency release all inputs | `display.input.reset` | `hoody display input reset --display-id 10` |
| `hoody display input select` | write | Select a range via click + shift-click | `display.input.select` | `hoody display input select --display-id 10 --x 100 --y 100 --end-x 400 --end-y 100` |
| `hoody display input type` | write | Move, click, and type in one operation | `display.input.type` | `hoody display input type --display-id 10 --x 10 --y 10 --text Hello` |
| `hoody display input wait` | write | Wait for a duration. With --screenshot the picture is only in -o json (`screenshot.image.data`) | `display.input.wait` | `hoody display input wait --display-id 10 --ms 100 --screenshot` |
| `hoody display keyboard down` | write | Hold a key down | `display.keyboard.down` | `hoody display keyboard down --display-id 10 --key Shift_L --hold-ms 100` |
| `hoody display keyboard press` | write | Press key combinations | `display.keyboard.press` | `hoody display keyboard press --display-id 10 --keys ctrl+l --clear-modifiers` |
| `hoody display keyboard type` | write | Type a string of text | `display.keyboard.type` | `hoody display keyboard type --display-id 10 --text Hello --clear-modifiers` |
| `hoody display keyboard up` | write | Release a held key | `display.keyboard.up` | `hoody display keyboard up --display-id 10 --key Shift_L` |
| `hoody display mouse click` | write | Click a mouse button | `display.mouse.click` | `hoody display mouse click --display-id 10 --button 1` |
| `hoody display mouse click` | write | Double-click a mouse button | `display.mouse.doubleClick` | `hoody display mouse click --double --display-id 10 --button 1` |
| `hoody display mouse down` | write | Press and hold a mouse button | `display.mouse.down` | `hoody display mouse down --display-id 10 --button 1` |
| `hoody display mouse move` | write | Move the cursor to an absolute position | `display.mouse.move` | `hoody display mouse move --display-id 10 --x 10 --y 10 --sync` |
| `hoody display mouse move` | write | Move the cursor by an offset from its current position | `display.mouse.moveBy` | `hoody display mouse move --relative --display-id 10 --x 10 --y 10 --sync` |
| `hoody display mouse position get` | read | Get cursor position | `display.mouse.getPosition` | `hoody display mouse position get --display-id 10` |
| `hoody display mouse scroll` | write | Scroll in a direction | `display.mouse.scroll` | `hoody display mouse scroll --display-id 10 --direction up --clicks 5` |
| `hoody display mouse up` | write | Release a mouse button | `display.mouse.up` | `hoody display mouse up --display-id 10 --button 1` |
| `hoody display open` | action | Open the Display kit service in your browser |  | `hoody display open` |
| `hoody display screenshots capture` | read | Capture a new screenshot | `display.screenshots.capture` | `hoody display screenshots capture --base64 --display-id 10` |
| `hoody display screenshots capture` | read | Capture a screenshot and return only its metadata | `display.screenshots.capture` | `hoody display screenshots capture --metadata --display-id 10` |
| `hoody display screenshots get` | read | Retrieve a specific screenshot by timestamp | `display.screenshots.get` | `hoody display screenshots get 1749541160 --base64 --display-id 10` |
| `hoody display screenshots latest get` | read | Retrieve the most recent screenshot | `display.screenshots.getLatest` | `hoody display screenshots latest get --base64 --display-id 10` |
| `hoody display screenshots latest get` | read | Get only the metadata of the most recent screenshot | `display.screenshots.getLatest` | `hoody display screenshots latest get --metadata --display-id 10` |
| `hoody display screenshots list` | read | List all available screenshots | `display.screenshots.list` | `hoody display screenshots list --display-id 10` |
| `hoody display screenshots save` | action | Capture a display screenshot and save it to a file in the computer | `display.screenshots.save` | `hoody display screenshots save --display-id 10 -o json` |
| `hoody display thumbnails capture` | read | Capture a new screenshot thumbnail | `display.thumbnails.capture` | `hoody display thumbnails capture --base64 --display-id 10` |
| `hoody display thumbnails get` | read | Retrieve a specific thumbnail by timestamp | `display.thumbnails.get` | `hoody display thumbnails get 1749541160 --base64 --display-id 10` |
| `hoody display thumbnails latest get` | read | Retrieve the most recent thumbnail | `display.thumbnails.getLatest` | `hoody display thumbnails latest get --base64 --display-id 10` |
| `hoody display windows active get` | read | Get the active window ID | `display.windows.getActive` | `hoody display windows active get --display-id 10` |
| `hoody display windows close` | write | Close a window | `display.windows.close` | `hoody display windows close 100 --display-id 10` |
| `hoody display windows focus` | write | Focus/activate a window | `display.windows.focus` | `hoody display windows focus 100 --display-id 10 --sync` |
| `hoody display windows geometry get` | read | Get window position and size | `display.windows.getGeometry` | `hoody display windows geometry get 1 --display-id 10` |
| `hoody display windows get` | read | Get extended properties for a window | `display.windows.get` | `hoody display windows get 1 --display-id 10` |
| `hoody display windows list` | read | List windows on the current display | `display.windows.list` | `hoody display windows list --display-id 10 --only-visible` |
| `hoody display windows minimize` | write | Minimize a window | `display.windows.minimize` | `hoody display windows minimize 100 --display-id 10 --sync` |
| `hoody display windows move` | write | Move a window | `display.windows.move` | `hoody display windows move 100 --display-id 10 --x 10 --y 10 --sync` |
| `hoody display windows raise` | write | Raise a window to the top | `display.windows.raise` | `hoody display windows raise 100 --display-id 10 --sync` |
| `hoody display windows resize` | write | Resize a window | `display.windows.resize` | `hoody display windows resize 100 --display-id 10 --width 800 --height 600 --sync` |
| `hoody display windows restore` | write | Restore (un-minimize) a window | `display.windows.restore` | `hoody display windows restore 100 --display-id 10 --sync` |
| `hoody display windows search` | read | Search for windows by pattern | `display.windows.search` | `hoody display windows search --display-id 10 --pattern Firefox --name` |
| `hoody display windows stream` | read | Follow window changes as they happen (Server-Sent Events) | `display.windows.stream` | `hoody display windows stream --display-id 10` |
| `hoody display windows title get` | read | Get window title | `display.windows.getTitle` | `hoody display windows title get 1 --display-id 10` |
| `hoody display windows wait` | read | Wait for a window to appear or disappear | `display.windows.wait` | `hoody display windows wait --display-id 10 --condition window-present --pattern Firefox` |

