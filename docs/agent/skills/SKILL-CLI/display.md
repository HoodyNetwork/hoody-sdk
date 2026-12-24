> _**CLI skill · `display` namespace** · ~11,323 tokens · hoody-sdk v1.0.8_

# `display` — programmatic GUI desktops with screenshots, input, and windows

## Purpose

Per-computer HTML5 desktop (X11 via proxy): screenshots, input, windows, clipboard.

## When to use

- Click/type/drag/scroll at coords; screenshots/thumbnails for vision; X11 window ops; clipboard r/w.
- **Multiple GUI apps → one display (one `terminal_id`) per app (almost always the right call).** A single X display *can* host many windows, but giving each app its own display (`display: ":N"` paired to a distinct `terminal_id`) gives each its own `display-<N>` kit URL — a dedicated full-surface stream you can screenshot, embed / iframe, and route input to **independently, per window** — with no window-search / focus juggling on a shared display. Pin matching ids (`terminal_id=1`↔`:1`, `terminal_id=2`↔`:2`, …) so the routing stays one-to-one. Whoever has a display URL sees the screen, clicks, types and reads the clipboard: give it only to people the person named. Reuse a single display only when you deliberately want the apps composited together (e.g. a full desktop — see the `desktop-<N>` alias).

## When NOT to use

Not for: shell → `terminal`/`exec`, files → `files`, headless web → `browser`, toasts → `notifications`.

## Prerequisites

- Active X11 display (`DISPLAY=:N`). To render X apps from a terminal into display `:N`, create the terminal session with an explicit string `display: "N"`: the create call takes `display` from the request body only, and no `terminal_id` value ever implies a `DISPLAY`. (A session the terminal kit has to create on demand for a command is configured from the request URL instead, where a `terminal-N` host already supplies `display=N`.) On `hoody terminal sessions create` the flag is `--display-id N`. A create on a display that already runs uses it again, with the windows somebody else has on it, so first look that `N` is not in `hoody --computer "$C" terminal system displays list -o json`.
- Display ID resolution: `*-display-N.*` host (e.g. `https://{projectId}-{computerId}-display-1.{server}.computers.hoody.com` for display `1`) or query override `?displayId=N`.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. See-then-act loop

1. `hoody display screenshots capture` with `base64` on (for vision). One response carries the image (`image.data`) and its metadata (`info.timestamp`, `info.full.width`/`height`).
2. `hoody display input click` / `hoody display input type` at a point picked on that screenshot: a screenshot spans the whole screen, so its pixel (x, y) is the point (x, y) these act on.
3. `hoody display screenshots capture` again to see the result. There is no cheap change check: `hoody display screenshots capture` takes a full new capture as well, and `timestamp` is the capture time in whole seconds, not a "screen changed" marker.

On a phone or a slow link, send `maxWidth` (and `format: jpeg`) (flags `--max-width`, `--image-format jpeg`; there is no `--format`) with the capture so the image is smaller, then convert the point you pick from image pixels to screen points through `image.source` before step 2 (Example 11). `hoody display input act` takes the same options for its screenshot as `screenshotMaxWidth`, `screenshotMaxHeight`, `screenshotFormat` and `screenshotQuality` (`--screenshot-max-width` and so on). On a new display that no viewer has opened yet the screen is 8192x4096, and there every scaled, JPEG or WebP screenshot fails with `500 SCREENSHOT_FAILED`: capture a part of the screen as PNG instead, without a size, quality or format option (PNG is the default; naming it can fail the same way), with `--region 0,0,1280,800`.

### 2. Find and focus a window

1. `hoody display windows list` (`onlyVisible` on).
2. `hoody display windows search` — a `pattern` plus which fields to match (`name`, `class`, `classname`). Add `-o json` to the list and search commands to get the full response, window ids included.
3. `hoody display windows focus` with `sync` on. Read `details.inputFocus` in the response: proceed with keyboard input only when it is `true`. `false` means the window was activated but is not viewable, so keyboard input cannot reach it. `hoody display windows raise` is not a substitute for focusing.
4. To bring the window to the front as well, `hoody display windows raise` with `sync` on: it answers once `frontWindowId` is this window, or `409 SYNC_TIMEOUT` after 3 s.
5. `hoody display windows geometry get` — coords.
6. `hoody display windows active get` — confirms activation only, not keyboard focus.

In step 3, a `409 SYNC_TIMEOUT` after 5 s means the window was not seen becoming active or taking keyboard focus, though the request was sent: do not type until a focus call answers `details.inputFocus: true`.

`hoody display windows list` and `hoody display windows active get` need a window manager on a running display: `409 NO_WINDOW_MANAGER` means none is running, and retrying does not help. (A parked display answers `hoody display windows list` with an empty list and is not started.) Without one, `hoody display windows focus` can still give a viewable window keyboard focus: check `details.inputFocus`, and `details.warning` then says the window was not activated or raised (and `hoody display windows active get` cannot report it); it answers `409 NO_WINDOW_MANAGER` only when the window cannot take focus either. Start a window manager (for example a desktop session), or use `hoody display windows search`, window geometry and name queries, and mouse and keyboard actions, which work without one.

### 3. Drag / select

1. `hoody display mouse move` — optional pre-position.
2. `hoody display input drag` `(sx,sy)`→`(ex,ey)`, optional `steps`.
3. Or `hoody display input select` — click + shift-click.
4. `hoody display input reset` — release stuck buttons.

### 4. Clipboard hand-off

1. `hoody display clipboard set` — `text`, optional `selection`.
2. `hoody display keyboard press` — `["ctrl+v"]` (`["shift+Insert"]` if step 1 set `selection: "primary"`).
3. `hoody display clipboard get` — read back after GUI copy.

### 5. Batch input replay

1. `hoody display input batch act` — an ordered list of actions in one request. It stops at the first failure and still answers 200, so check `success` and `failed`. Add `-o json` to get the full result body. When the body says `success: false`, the command still prints it, then writes `✗ … reported success: false` to stderr and exits 1.
2. `hoody display input wait` — interleave waits.
3. `hoody display screenshots capture` — confirm.

### 6. Press a key or a key combination

1. `hoody display keyboard press` with `keys`, a list of up to 20 combinations pressed in turn: `["Return"]`, `["Escape"]`, `["ctrl+l"]`, `["ctrl+shift+t"]`, `["Tab", "Down", "Return"]`. Names are X keysym names (`Return`, `Escape`, `Tab`, `BackSpace`, `Delete`, `Up`/`Down`/`Left`/`Right`, `Home`, `End`, `Page_Up`, `F1`…) joined to modifiers (`ctrl`, `shift`, `alt`, `super`) with `+`. `hoody display keyboard press --display-id 1 --keys ctrl+l`.
2. To submit typed text, end it with a line break instead: in `hoody display keyboard type` and `hoody display input type`, `\n` presses Return.
3. `hoody display keyboard down` / `hoody display keyboard up` hold and release one key. Give the hold a limit (`--hold-ms 5000`): without it the key stays down, also after your program has ended, until it is released. To release a hold made with a `window` through `hoody display keyboard up`, pass the same `window` (`--window-id`). `hoody display input reset` releases every hold, those made with a `window` included.

### 7. Follow window changes

1. `hoody display windows stream` opens a Server-Sent Events stream: first a `snapshot` of the listed windows with `frontWindowId` and `focusedWindowId`, then `closed`, `opened`, `title_changed`, `raised` and `activated` as they happen (Example 12).
2. Replace your window state with every `snapshot`: the stream has no event ids and no replay, so a reconnect starts from a new snapshot.
3. Open a new stream after an `error` or `end` event; `end` comes after 30 minutes at the latest.

## Quirks & gotchas

- `?displayId=N` overrides `*-display-N.*` host.
- `displayId` `1..999999`, digits only (must match `^\d+$`); over raw HTTP an out-of-range or non-numeric value is silently ignored and the id is taken from the host instead.
- All endpoints except `hoody display health`, the HTML client page at the service root (and the page at `/api/v1/display/` that leads to it) and the OpenAPI document need a displayId or return `400 NO_DISPLAY_CONTEXT`.
- Requests for a screenshot image return binary PNG, or the format asked for with `format` (`--image-format`, capture only); turn `base64` on for JSON. Metadata-only requests and the screenshot list return JSON and take no `base64`.
- `hoody display screenshots get` takes a string containing the capture's `timestamp` (Unix seconds, or milliseconds, microseconds or nanoseconds), a date such as its `timestamp_human`, its file name or stem, or `latest`/`newest`. A file name or stem identifies one capture even when captures share a second. An unparseable value returns `400 VALIDATION_ERROR`.
- **A screenshot pixel is a click coordinate.** A screenshot spans the whole screen at its current size, read from the windows as they are when it is taken, so pixel (x, y) is the point `hoody display input click` and the other pointer calls act on at (x, y). Where no window is, the image is transparent. A `region` crop starts at its `x1,y1`: add them to a point picked on the crop. Take a new screenshot after a viewer attaches: the screen then takes the viewer's size and the windows move. This holds for a full-size PNG only: with `maxWidth`, `maxHeight`, `format` or `quality` the image can be scaled, and image pixel (i, j) is screen point (`source.x + floor((i + 0.5) * source.width / image.width)`, `source.y + floor((j + 0.5) * source.height / image.height)`), where `source` is the screen rectangle the image shows.
- `maxWidth` and `maxHeight` (1-16383) scale to fit without stretching or enlarging the image; `format` (`--image-format`, capture only) is `png`, `jpeg` or `webp`, and `quality` (1-100, default 80) is taken only with `format` `jpeg` or `webp` (with `png` or no `format` it is a `400`). Any one of the four switches the answer to the scaled form: the base64 `image` carries `width`, `height` and `source` and no `dataUrl`; a binary answer carries the headers `X-Hoody-Image-Width`, `X-Hoody-Image-Height` and `X-Hoody-Source-Rect` (`x,y,width,height`). Areas with no window are white in a JPEG. The stored capture stays a full-size PNG, so `hoody display screenshots get` and `hoody display screenshots latest get` return the original. Each option given twice, empty or out of range is a `400 VALIDATION_ERROR` naming it.
- `--capture-context` on `hoody display screenshots capture` (`--screenshot-context` on `hoody display input act`) adds `capture`: `startedAtMs` and `endedAtMs` (Unix milliseconds) around the capture, and `cursorBefore` / `cursorAfter`, the pointer in screen coordinates just before and just after it, or `null` when it could not be read. The interval can include waiting for the display, and the pointer can move inside it. A binary answer carries the same object as the `X-Hoody-Capture` header. It changes nothing else in the answer.
- `hoody display input click` and `hoody display input type` refuse a point with no viewable window with `409 WINDOW_NOT_VIEWABLE` and click nothing. That is a point on the bare desktop between windows, or on a hidden window (for example one minimized in a viewer) (unless an open menu takes the click). Pick a point on a window in a fresh screenshot (restore a hidden window with `hoody display windows restore` first).
- A line break in `text` (`\n`, `\r\n` or `\r`) presses Return in `hoody display keyboard type` and `hoody display input type`, so `"https://example.com\n"` types the address and submits it; `\t` presses Tab. Every other key or combination (Escape, ctrl+l, arrows) goes through `hoody display keyboard press`.
- `409 WINDOW_NOT_VIEWABLE` from `hoody display keyboard type` or `hoody display keyboard press` without a `window` (`--window-id`) means nothing was sent: no viewable window has keyboard focus (nothing focused, or the focused window is hidden); focus one first (Workflow 2). The check is no guarantee: keys pressed over the bare desktop can still reach desktop shortcuts, and keys go unchecked when the check cannot run. A named `window` that no longer exists is `404 WINDOW_NOT_FOUND`.
- `hoody display input click` refuses a point outside the display's current size with `400 VALIDATION_ERROR` instead of clicking the screen edge, and its `details.pointer` reports where the pointer was after the click and the window under it (`x`, `y`, `window`). A `200` means the click was delivered there, not that the program acted on it: take a new screenshot to see the effect.
- Clipboard `selection`: `clipboard` (default), `primary`, `secondary`. PRIMARY ≠ Ctrl+V.
- Clipboard reads and writes can fail with `CLIPBOARD_FAILED` (`details.message`: "The clipboard could not be read or written"); read the clipboard back after a write to confirm it landed.
- Window IDs are accepted as decimal or hex (`0x...`). `hoody display windows list`, `hoody display windows search` and `hoody display windows active get` return decimal numbers, as does `details.windowId` of `hoody display windows restore`; the path-parameter routes (`hoody display windows get`, `hoody display windows geometry get`, `hoody display windows title get`) echo `windowId` exactly as sent, as a string. Compare ids as numbers, not strings.
- `hoody display windows focus` tries to activate the window and then to give it keyboard focus; without a window manager it can give a viewable window keyboard focus without activating it (`details.inputFocus: true` with a `warning`). With a window manager, the keyboard-focus step fails on a window that is not viewable, and the call still answers `success: true` with `details.inputFocus: false` and a `warning`; untargeted keyboard input then does not reach that window. Without a window manager, a non-viewable window's focus refusal answers `409 NO_WINDOW_MANAGER`. `hoody display windows active get` confirms the activation only.
- To know which listed window is in front, read `frontWindowId` from `hoody display windows list`, or each window's `stackPosition` (0 is the bottom of the listed viewable windows, the highest number the front). Ordinary overlapping windows follow this order: a click on an overlap reaches the upper one, and a screenshot normally stacks them this way (it can differ when the capture cannot read the stacking of every window). It covers only the listed windows (at most 200; `onlyVisible` also drops windows marked hidden, which can still be viewable), not a menu or popup that holds the pointer (it takes the click), and it can change right after the read; a browser viewer may stack the windows differently. A window that is not viewable (hidden, for example minimized in a viewer) has `stackPosition: null`; when the order could not be read, every `stackPosition` and `frontWindowId` are `null` (list again). The order of `windows` says nothing about stacking, and `focusedWindowId` is the window manager's active window, which is not always the front one. `hoody display windows raise` asks for a stacking change and does not guarantee activation or keyboard focus, so it does not necessarily change `focusedWindowId` (with a viewer connected it can also make the window active). `hoody display windows focus` does not check the stacking, and neither does `hoody display windows raise` without `sync`: list again and compare `frontWindowId` to confirm. `hoody display windows raise` with `sync` on does the check itself (next bullet). `frontWindowId` can be a window marked hidden that is still viewable (one minimized through `hoody display windows minimize`), so check its `states` too.
- `hoody display windows raise` with `sync` on waits, for at most 3 s after the raise was sent, until the window is `frontWindowId`, and answers `409 SYNC_TIMEOUT` when it is not; the raise was still sent. With no viewer attached the display raises the window itself. With a viewer attached the viewer decides: it may refuse (read-only, or a dialog is open), and raising there also focuses the window; a window that already has the viewer's focus is not raised again, so it can stay behind and answer 409. A `200` confirms one observation; it does not promise keyboard focus or that the order stays. `409 NO_WINDOW_MANAGER` means the display keeps no window list; `429 QUEUE_FULL` means too many such waits run at once (4 per display, 16 in all, shared with `hoody display windows wait`). The wait runs outside the input queue, so other input can run during it. A read of the window order that fails for another reason than time is answered at once (`503`, `409 NO_WINDOW_MANAGER` or `500 INPUT_ACTION_FAILED`). `sync` is also a `window/raise` param in `hoody display input act` and `hoody display input batch act`; in a batch the entry fails inside the HTTP 200 batch answer, with no code: `failed.error` is "Window N was not brought to the front within 3 s", or "Batch timeout exceeded while waiting for the window to come to the front" when the 60 s batch budget ends the wait first, and the later entries are skipped.
- `hoody display windows stream` events: `snapshot` {`display`, `parked`, `frontWindowId`, `focusedWindowId`, `windows`: [{`windowId`, `name`}]}, `opened` {`windowId`, `name`}, `closed` {`windowId`}, `title_changed` {`windowId`, `name`}, `raised` {`previousFrontWindowId`, `frontWindowId`}, `activated` {`previousFocusedWindowId`, `focusedWindowId`}, all with `display`; window ids are numbers. The kit observes about once per second, so a change that lasts less can be missed. `raised` reports a change of the listed front window from one window to another (an order that cannot be read is no raise); `activated` any change of the active window, to or from none (`null`). A `: heartbeat` comment line arrives every 10 s. A parked display is not started by the stream: its snapshot is empty with `parked: true`, and a new `snapshot` follows once something else starts it. The stream ends with an `error` event {`code`, `error`, `details`} when the display stops answering, is stopped, or does not come up within 10 s of being started, and with `end` {`reason`} after 30 minutes (`duration_limit`); when the kit stops, a stream gets `end` with `shutdown` or simply closes, so treat a closed connection like an `end`. At most 8 streams per display and 32 in all (`429 QUEUE_FULL`); a reader more than 1 MiB behind is disconnected. Errors before the stream starts (400, 409, 429, 500, 503) are ordinary JSON answers. The stream is only at `/api/v1/display/events`, with no alias at the root.
- `hoody display screenshots save --out-file <path>` takes a new screenshot and writes the PNG on the computer, not on your machine, replacing a file that is already there; a bare file name, or no `--out-file`, saves under `/hoody/storage/hoody-sdk/screenshots`. To write the image on your own machine, use `--out-file <file>` of the capture command instead.
- `hoody display get` returns display info, a window list (each with per-window `position`/`size`; its `id` is a viewer id that `hoody display windows *` and `hoody display input *` do not take: get theirs from `hoody display windows list` or `hoody display windows search`), and the screenshot list — but NOT the virtual screen dimensions (those live on `hoody display geometry get`).
- `hoody display input reset` clears stuck modifiers/buttons.
- When `hoody display input act` fails only at its screenshot, the action already ran: the answer carries it in `action`, and `details.help` says not to repeat the request. Take a fresh screenshot with `hoody display screenshots capture` instead of sending the action again. A screenshot failure after `hoody display input wait` also carries the completed wait in `action`.
- `hoody display windows wait` answers 200 even when it times out: the body is `success: false, timedOut: true`, so check `timedOut`, not the status. `timeoutMs` is 100-25000 (default 10000). Too many waits at once on one display give `429 QUEUE_FULL`.
- `hoody display windows restore` waits by default (`sync`, up to 2 s) until the window manager reports the window as no longer minimized, unlike the other window actions; a window still minimized after that is `409 SYNC_TIMEOUT`. With `sync: false` the answer's `details.state` is `null`, unless the window was already normal: that no-op answers `details.state: "normal"` with `details.synced: true`.

## Common errors

- `400 NO_DISPLAY_CONTEXT` — supply `?displayId=N` or `*-display-N.*`.
- `503 DISPLAY_NOT_AVAILABLE` — the X server for that `displayId` is unreachable. Returned by the input, clipboard and window routes alike.
- `404 SCREENSHOT_NOT_FOUND` on `hoody display screenshots get` — no stored capture has that timestamp. Refresh by calling `hoody display screenshots capture`, which **takes a fresh screenshot** (with `base64` on, the response carries its `info.timestamp`), then retry `hoody display screenshots get` with the new timestamp. `hoody display screenshots latest get` returns the latest stored image by default; its metadata-only form (`--metadata`) returns only that image's metadata. Neither takes a fresh screenshot, so neither replaces a missed timestamp.
- `404 SCREENSHOT_NOT_FOUND` on `hoody display screenshots latest get` — nothing is stored yet on that display; take a screenshot first.
- `409 WINDOW_NOT_VIEWABLE` — nothing was clicked or typed: no viewable window at the point, or none with keyboard focus (Quirks).
- `404 WINDOW_NOT_FOUND` — the window is gone (on restore: or not managed by the window manager); search for it again.
- `409 NO_WINDOW_MANAGER` — none runs on the display; retrying does not help (Workflow 2).
- `409 SYNC_TIMEOUT` — the `sync` wait ran out, but the request was sent: list the windows again.
- `429 QUEUE_FULL` — too many commands, waits or event streams at once (on that display or in all); wait for one to finish or close a stream, then retry.
- `500 CLIPBOARD_FAILED` — the clipboard read or write failed (Quirks).
- `400 VALIDATION_ERROR` — a malformed parameter, or a click outside the display's current size (not clicked).
- An `hoody display input act` error whose answer carries `action` — the action already ran: take a fresh screenshot, do not resend it (Quirks).

## Related namespaces

`terminal`, `notifications`, `browser`, `files`, `exec`.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `hoody computers get` first. The number in the `display-D` kit hostname is the display id `D`, so `display-1` addresses display 1; `--display-id D` overrides it. The examples pass `displayId=1` explicitly, matching the host. **Display 1 is often the person's own:** the clicks, keys and clipboard writes below land among their windows, so unless they asked for work on it, start your own display with another number (see Prerequisites) and use that number everywhere.

### 1. See-then-act loop — capture, click, re-capture

**Goal:** capture the screen, click a coordinate, capture again — the typical inner loop for vision-driven agents. Each capture with `base64` on returns the image and its metadata in one response, so no separate metadata call is needed. `info.timestamp` is the capture time in whole seconds; two captures in the same second share it, so it cannot tell you whether the screen changed.

**Step 1 — capture a baseline with `base64` so the bytes round-trip in JSON.**

```bash
hoody --computer "$C" display screenshots capture --display-id 1 --base64 -o json > /tmp/before.json
jq -r .info.timestamp /tmp/before.json
jq -r .image.data /tmp/before.json > /tmp/before.b64
```

**Step 2 — click at `(75, 50)`.** `hoody display input click` moves AND clicks in one call; default `button=1` (left).

```bash
hoody --computer "$C" display input click --display-id 1 --x 75 --y 50 --button 1
```

**Step 3 — capture again and give the new image to the vision model.** With `base64` on, `hoody display screenshots capture` returns the fresh image and its metadata. There is no cheaper probe: the metadata-only form (`--metadata`) still takes a full screenshot and only leaves the image bytes out.

```bash
hoody --computer "$C" display screenshots capture --display-id 1 --base64 -o json | jq -r .image.data > /tmp/after.b64
```

### 2. Find a window by name + focus it

**Goal:** locate the `xeyes` window without knowing its decimal `windowId`, then focus and confirm.

**Step 1 — `hoody display windows search` with a regex `pattern`.** The booleans control which X11 fields to match against (`name` = WM_NAME / `_NET_WM_NAME`, `class` / `classname` = WM_CLASS pair). Returns an object whose `windows` field is an array of numeric window ids.

```bash
WID=$(hoody --computer "$C" display windows search --display-id 1 \
  --pattern xeyes --name --class --classname -o json \
  | jq -er '.windows[0] // error("No window matched xeyes")') || exit 1
```

**Step 2 — focus + confirm.** Focus with `sync` on, then read `details.inputFocus` in the focus response. The call answers `success: true` even when it could only activate the window: `inputFocus: false` (with a `warning`) means the window is not viewable (hidden, for example minimized in a viewer), so keyboard input cannot reach it. `hoody display windows active get` reports the active window, which confirms the activation only.

```bash
hoody --computer "$C" display windows focus "$WID" --display-id 1 --sync -o json \
  | jq -r .details.inputFocus        # true = keyboard input will reach the window
hoody --computer "$C" display windows active get --display-id 1 -o json | jq -r .windowId
```

### 3. Click sequence, then type into the focused window

**Goal:** focus an editable field (e.g. a text input at `(120, 80)`), type a string, with a small per-keystroke delay so the target app doesn't drop characters.

```bash
hoody --computer "$C" display input click --display-id 1 --x 120 --y 80 &&   # a refused click must not be followed by typing
hoody --computer "$C" display keyboard type --display-id 1 --text "hello world" --delay 20
```

`hoody display input type` collapses click-then-type into one call for text at one point: `{ x, y, text, delay }`. End `text` with `\n` to press Return after it (to submit a form or an address bar).

### 4. Drag from one position to another

**Goal:** smooth-drag from `(50, 50)` to `(200, 150)` over `steps=20` interpolated mouse positions (raise `steps` if the target app's drag-recogniser misses fast moves; cap is 1000).

```bash
hoody --computer "$C" display input drag --display-id 1 \
  --start-x 50 --start-y 50 --end-x 200 --end-y 150 --button 1 --steps 20
```

If a drag aborts mid-way and the button stays "pressed" (next click misbehaves), see example 10 — `hoody display input reset` releases stuck buttons + modifiers.

### 5. Clipboard hand-off — write text, paste with Ctrl+V

**Goal:** stage text in the X11 CLIPBOARD selection, then send Ctrl+V into the focused window so it's pasted natively. Clipboard calls can fail with `CLIPBOARD_FAILED` (see Quirks), so read the clipboard back after the write.

**Step 1 — `hoody display clipboard set` to the standard CLIPBOARD buffer.** PRIMARY (middle-click paste) is a different selection — Ctrl+V reads CLIPBOARD only.

```bash
hoody --computer "$C" display clipboard set --display-id 1 --text "pasted via hoody" --selection clipboard
hoody --computer "$C" display clipboard get --display-id 1 --selection clipboard
```

**Step 2 — Ctrl+V into the focused window.** `keys` is an array. For an application that pastes from PRIMARY, write and verify the text with `selection: "primary"` in step 1, then pass `["shift+Insert"]`.

```bash
hoody --computer "$C" display keyboard press --display-id 1 --keys ctrl+v
```

### 6. Read window properties (geometry + WM_CLASS + WM_NAME)

**Goal:** for an unknown window id `WID`, read its title, class hints, and pixel rectangle to decide where to click.

```bash
hoody --computer "$C" display windows get "$WID" --display-id 1 -o json | jq '.properties'
hoody --computer "$C" display windows geometry get "$WID" --display-id 1 -o json | jq '{x,y,width,height}'
```

`windowId` accepts decimal or hex (`0x...`). These two path-parameter calls echo `windowId` back exactly as sent, as a string; the list, search and active-window calls return decimal numbers, and `hoody display windows restore` returns `details.windowId` as a number.

### 7. List visible windows with `onlyVisible` filter

**Goal:** list the window manager's windows minus the minimized ones, then pick the one named `xeyes`, no regex. `onlyVisible` only drops windows marked `_NET_WM_STATE_HIDDEN`; it does not test whether a window is actually mapped or viewable (the list is also capped at 200 windows).

```bash
hoody --computer "$C" display windows list --display-id 1 --only-visible -o json \
  | jq '.windows[] | select(.name=="xeyes") | {windowId, name, class, geometry}'
```

Each item carries `windowId`, `pid` (`null` when the window reports none), `name`, `class` (the WM_CLASS instance/class pair when it can be read, otherwise an empty array), `desktop`, a per-window geometry object (the JSON key is "geometry", shaped `{x,y,width,height}`), `focused`, `states`. Use `focusedWindowId` on the parent object to find the active window without a second call. Each item also carries `stackPosition` (its place among the listed viewable windows, 0 at the bottom; `null` when the window is not viewable or, for every window, when the order could not be read), and the parent object `frontWindowId`, the listed viewable window in front (`null` then too). Do not read the stacking from the order of `windows`.

### 8. Batch input replay — one POST, many actions

**Goal:** replay a recorded interaction (move → wait → click → wait → type) in one request. `actions[]` cap is 50, each item is `{ action, params }`. `action` is the action's route path, whatever mode you call from (`keyboard/key`, not `keyboard/press`), and `params` its body; the clipboard pair is `clipboard/read` (its one optional param names the selection) and `clipboard/write` (params: the body of `hoody display clipboard set`). The names: `mouse/` + `click`, `double-click`, `move`, `move-relative`, `down`, `up`, `scroll`; `keyboard/` + `type`, `key`, `key-down`, `key-up`; `input/` + `click-at`, `type-at`, `drag`, `select`, `wait` (here with `ms` only); `clipboard/` + `read`, `write`; `window/` + `focus`, `raise`, `minimize`, `restore`, `move`, `resize`, `close`, `search`. Any other name is reported in `failed`. `window/close`, like `hoody display windows close`, destroys the window without asking the program: unsaved work is lost. The actions run in order and the batch stops at the first failure; nothing is rolled back, so actions before it have already taken effect. A failed action is still HTTP 200: check `success`, then `completed` (the actions that ran), `failed` (`{index, action, error}`) and `skipped`.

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
hoody --computer "$C" display input batch act --display-id 1 --actions @/tmp/actions.json -o json \
  | jq '{success, failed, skipped}'
```

`hoody display input wait` standalone (`{ ms, screenshot }`) is the right way to insert pauses between separate calls if you don't want to use `hoody display input batch act`. `ms` floor 50, ceiling 30 000.

### 9. Get display information — geometry, screenshots, X server status

**Goal:** one call that returns the running PID/session-name, connected clients, the window list, and the recent screenshot list — then pair it with `hoody display geometry get` for the X server's pixel size. Useful as a one-shot diagnostic before driving input.

```bash
hoody --computer "$C" display get --display-id 1 -o json
hoody --computer "$C" display geometry get --display-id 1 -o json
```

Note: the geometry is the display's current virtual screen size. It may start at `8192x4096`; a viewer can resize it, and the resized size can persist after the viewer detaches. Read it again after a viewer attaches or resizes. Pointer coordinates (`hoody display input click` and the rest) are in this screen space. An uncropped full-screen screenshot uses the same coordinates; for a screenshot captured with `region`, add the region's `x1` and `y1` to image coordinates before using them as pointer coordinates.

### 10. Reset stuck modifiers / buttons after a misfired drag

**Goal:** after an aborted drag or a `hoody display keyboard down` you forgot to release, the X server still thinks Shift / Ctrl / Button-1 is held. Symptom: every subsequent click acts as Shift-click; typed letters arrive uppercase. `hoody display input reset` releases, in one call, every key and button held through this API (a hold made with a `window` is released to that window as well), the Shift / Ctrl / Alt / Super / Meta keys, and mouse buttons 1-5. A button 6 or 7 that something else left pressed is not among them: release it with a mouse up on that button.

```bash
hoody --computer "$C" display input reset --display-id 1
```

Safe to call any time, even when nothing is stuck. Pair it with the start of every new automation run as a defensive default.

### 11. Small screenshots for a phone, and clicking from them

**Goal:** keep each screenshot small over a mobile link, then click a point picked on the scaled image. This works once a viewer has opened the display; before that it fails with `500 SCREENSHOT_FAILED` (Workflow 1). `--max-width 800` fits the image inside 800 pixels of width without enlarging it; `--image-format jpeg` with `--quality 70` makes it lighter still. The answer's `image.source` is the screen rectangle the image shows (the whole screen here), and `image.width` / `image.height` its size, so a point (i, j) on the image is screen point (`source.x + floor((i + 0.5) * source.width / image.width)`, `source.y + floor((j + 0.5) * source.height / image.height)`). `--capture-context` adds when the capture ran and where the pointer was, in screen coordinates.

```bash
hoody --computer "$C" display screenshots capture --display-id 1 --base64 --max-width 800 --image-format jpeg --quality 70 --capture-context -o json > /tmp/small.json
jq '.image | {mimeType, width, height, source}' /tmp/small.json
jq .capture /tmp/small.json
```

`hoody display input act` takes the same options for the screenshot it takes after its action: `screenshotMaxWidth`, `screenshotMaxHeight`, `screenshotFormat`, `screenshotQuality` and `screenshotContext`, answered under `screenshot` (`screenshot.image.source`, `screenshot.capture`).

### 12. Follow window changes, and raise a window with confirmation

**Goal:** react when a window opens, closes, changes its title or comes to the front, without polling `hoody display windows list`; then bring one window to the front and know that it got there. The stream's first event is a `snapshot`; later events are the changes. Raising with `sync` answers only once the window is `frontWindowId`, or `409 SYNC_TIMEOUT` after 3 s.

```bash
# One shell: follow the stream (Ctrl+C to stop)
hoody --computer "$C" display windows stream --display-id 1
# Another shell: raise the editor and wait until it is in front
hoody --computer "$C" display windows raise 4194307 --display-id 1 --sync
```

A stream from a display that has not been used yet starts with `parked: true` and an empty list, and sends a new `snapshot` when something else starts the display.

## Reference

### `hoody display` (51) — Display control — screenshots, input, windows, clipboard

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody display clipboard get` | read | Read clipboard text | `display.clipboard.get` | `hoody display clipboard get --display-id 10 --selection clipboard` |
| `hoody display clipboard set` | write | Write clipboard text | `display.clipboard.set` | `hoody display clipboard set --display-id 10 --text Hello --selection clipboard` |
| `hoody display geometry get` | read | Get display dimensions | `display.getGeometry` | `hoody display geometry get --display-id 10` |
| `hoody display get` | read | Get display information and screenshots | `display.get` | `hoody display get --display-id 10` |
| `hoody display health` | read | Service health check | `display.kit.getHealth` | `hoody display health` |
| `hoody display input act` | write | Execute one action with optional screenshot | `display.input.act` | `hoody display input act --display-id 10 --action mouse/click --screenshot-delay 100` |
| `hoody display input batch act` | write | Execute a sequence of actions | `display.input.actMany` | `hoody display input batch act --display-id 10 --actions @actions.json` |
| `hoody display input click` | write | Move cursor and click | `display.input.click` | `hoody display input click --display-id 10 --x 10 --y 10 --button 1` |
| `hoody display input drag` | write | Drag from one position to another | `display.input.drag` | `hoody display input drag --display-id 10 --start-x 10 --start-y 10 --end-x 10 --end-y 10 --button 1` |
| `hoody display input reset` | write | Emergency release all inputs | `display.input.reset` | `hoody display input reset --display-id 10` |
| `hoody display input select` | write | Select a range via click + shift-click | `display.input.select` | `hoody display input select --display-id 10 --x 10 --y 10 --end-x 10 --end-y 10` |
| `hoody display input type` | write | Move, click, and type in one operation | `display.input.type` | `hoody display input type --display-id 10 --x 10 --y 10 --text Hello` |
| `hoody display input wait` | write | Wait for a duration with optional screenshot | `display.input.wait` | `hoody display input wait --display-id 10 --ms 100 --screenshot` |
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
| `hoody display windows resize` | write | Resize a window | `display.windows.resize` | `hoody display windows resize 100 --display-id 10 --width 10 --height 10 --sync` |
| `hoody display windows restore` | write | Restore (un-minimize) a window | `display.windows.restore` | `hoody display windows restore 100 --display-id 10 --sync` |
| `hoody display windows search` | read | Search for windows by pattern | `display.windows.search` | `hoody display windows search --display-id 10 --pattern Firefox --name` |
| `hoody display windows stream` | read | Follow window changes as they happen (Server-Sent Events) | `display.windows.stream` | `hoody display windows stream --display-id 10` |
| `hoody display windows title get` | read | Get window title | `display.windows.getTitle` | `hoody display windows title get 1 --display-id 10` |
| `hoody display windows wait` | read | Wait for a window to appear or disappear | `display.windows.wait` | `hoody display windows wait --display-id 10 --condition window-present --pattern Firefox` |

