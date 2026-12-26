# The terminal shell

The shell is everything around a page: the top bar, the sidebar, the key hint line, and the surfaces that open over
the page. It is `src/term/shell/TermShell.tsx`, the terminal form of the web's `AppShell`.

A port of a page or a kit component does not touch the shell. Read this page to know what your page sits in.

## The frame

| Region | What |
|---|---|
| Top bar (row 0) | The brand cell (the Hoody mark, HOODY, and HUB where the sidebar shows), the page title (only on a page that draws no page header of its own, `shell/headerShown.ts`), the realm switcher, the computer switcher, the account, a key hint ("Ctrl+K commands · ? keys", "^K · ?" below 110 columns). The hint shows only while both keys work: its cells are empty while a layer takes the keys and while a text field has the focus (`TopHint`). Where no sidebar shows, "! AI, waiting for you" stands before the realm while an agent waits for the person (`AskWaits`); with less room the short words ("! AI needs you", `top.askShort`), and with none only the mark. The words are never cut. |
| Sidebar | The navigation groups. Shown from 100 columns, 24 columns wide. Below that, `[` opens the page list as a menu. Both show the pages' badges (`useBadge`): unread counts, the Bots waiting, and "Waiting for you" beside AI while an agent waits (`useAskWaiting`, `src/ask/dockState.ts`). In the sidebar a badge is never cut: where both do not fit, the page's name is. Main and Build scroll; Account, the foot (Rent servers, Help) and, when the host gave a web origin, the web Hub's address (a terminal hyperlink to the whole address) are pinned at the bottom (`src/term/shell/Sidebar.tsx`). |
| Page | The page host, in the content pane (a `PaneSize`). |
| Status line (last row) | One line: a realm switch in progress, a short note, a pending `g`, else the keys of what gets them now (see "Key hints"). |

Over the frame, all on the overlay layer: the palette (Ctrl+K), the key sheet (`?`), the menus, the quit and lock
prompts, the leave and sign-out confirms, the one-time-code dialog, and the toasts.

The page's `FocusRoot` is inactive while any layer is open.

The palette's and the menus' lists (`PickList`, `src/term/shell/layer.tsx`): in the semantics tree a list is a
`listbox` of `option`s and its search line a `searchbox`.

Not in the terminal shell, though the web has them: core notices, browser alerts, the sidebar resize handle, the
Theme and Performance menus.

Keys are in [focus-keys.md](focus-keys.md).

## Key hints

The status line names the keys of whatever gets them now. A surface publishes its keys with `useKeyHint`
(`src/term/prim/hintScope.ts`); it never writes to the status line itself.

**Usage (the stable API for kit overlays, tables and pages).** Import `useKeyHint` and the `KeyHint` type: a kit
file from `@term/kit` (`src/term/prim/kit.ts`), the shell from `src/term/prim/hintScope.ts`. Nothing else there is
for callers (`hintFor`, `useHintVersion`, `hintWords`, `joinHint` and `useKeySource` are the status line's own). Call `useKeyHint(hint, active)` in a component drawn INSIDE the surface
(inside the `Layer` for a dialog, drawer or menu; inside the table for a table), with localized phrases from the
surface's own strings, and `active` true while the surface has the keys (a table: while it has the focus). Pass
`null` to publish nothing. It is filed where it is drawn, so there is nothing to clear on close and no layer id to
pass.

```tsx
useKeyHint({ keys: [t('hint.save'), t('hint.close')], typing: [t('hint.typing'), t('hint.close')] }, focusedWithin);
```

- **Each entry is one phrase**: a key and what it does ("Enter save", "Esc close"), already in the reader's words.
  The line joins them with " · ". `typing`, when given, holds while a text field has the focus.
- **A hint belongs to where it is drawn.** It is filed under the caller's key source (`useAppContext().keyHandler`):
  inside a layer that is the layer's own, on the page it is the page's. The line reads the source that gets the
  keys now, so a hint never outlives its layer or shows for a layer that is not on top. No `Overlay.ts` change.
- **In a layer** the phrases are the whole line: the layer takes every key except Ctrl+C and Ctrl+Z. A layer that
  publishes nothing gets the neutral line, "Page shortcuts paused" (typing: "Typing · page shortcuts paused"). It names no key: layers differ (a kit menu closes on Tab, some dialogs take no Esc), and
  Ctrl+K, `?` and `q` are the layer's own while it is open. The shell's own modals (palette, `?` sheet,
  menus, prompts) publish their footer line through `Modal` (the palette none while it has no rows). The Ask dock publishes its own: the entered pane "Tab
  move · Esc back to the page · Alt+J close · Ctrl+K commands" (there Esc leaves the pane, only Alt+J closes it), the
  sheet "Tab move · Esc close · Ctrl+K commands"; both forward Ctrl+K to the shell. While typing in Ask the line is
  "Typing · Alt+J close": the composer takes Ctrl+K itself (a line edit there), so it is not offered.
- **On the page** the phrases replace only the local part ("Tab move · Enter open"); "Ctrl+K commands · ? keys ·
  q quit" stays after them, and while typing (the surface's `typing` phrases) only "Ctrl+K commands", since `?` and
  `q` are text then. With nothing published, the line is exactly as before. A page surface (a table: its registration
  is still to come) publishes only while it has the focus (`active`), so its words go when the focus
  leaves it.
- **The newest active one wins** per key source. Changed words keep the registration's place; one that turns
  inactive drops out and is the newest again when it comes back.
- Notes still win: a realm switch, a transient note ("Press Ctrl+C again to leave") and a pending `g`.
- Tests: `src/term/shell/hint-scope.term.test.tsx`.

## A terminal too small

`src/term/shell/TooSmall.tsx`. The frame needs 80 columns and 24 rows (`MIN_COLS`, `MIN_ROWS`). In a smaller
terminal it is not squeezed in. A full-screen layer says how large the terminal is and how large it must be, under the
small Hoody mark (left out where the rows are few, so the title stays on the first one).

- The page stays mounted under it. Typed text, an open palette or drawer, and the focus are there again once the
  terminal is large enough. A scroll position can move, because the page is laid out at the small size meanwhile.
- It takes every key, paste and click. `q` leaves, as everywhere, except while the Hub is locked. Ctrl+C and Ctrl+Z
  keep their rules. The Ctrl+C note is drawn on the last row, above it.
- A layer opened after it, such as the quit question, is drawn above it.
- Its last line is the web Hub's address, for a phone: whole, or not at all where it does not fit (none when the host gave no web origin).
- Tests: `src/term/shell/too-small.term.test.tsx`, `src/term/shell/too-small-address.term.test.tsx`. Every other test that draws the shell uses 80x24 or larger.

## The Ask dock

`src/term/shell/AskDock.tsx`.

- **Where it draws.** From 120 columns (`ASK_PANE_MIN_COLS`) it is a pane on the right of the page. The page
  shrinks and never unmounts. The page always keeps at least 48 columns (`ASK_PAGE_MIN_COLS`). Below 120 columns it
  is a full-screen sheet on the overlay layer.
- **Open state.** The kit's `useAskDock()`: the same store as the web.
- **The key.** Alt+J opens it, enters a pane that is open but was left, and closes it from inside. The web's Ctrl+J is a line feed in a terminal. The chord is in the `?`
  sheet and in the palette ("Go to Agent, or back to the page", found by "open" and "close" too).
- **Focus.** The dock is its own `FocusRoot`. Opening moves the focus in: to where it was left, else to the first
  tab stop. In the pane, Esc goes back to the page and the dock stays open. A click in the pane goes back in.
  In the sheet, Esc closes.
- **An area of the Tab cycle.** An open pane is the fourth area for Tab and F6, after the sidebar, the top bar and
  the page. Tab past the page's last stop, or F6, enters it at its first stop; Shift+Tab from the screen's first
  stop enters it at its last. Tab past the pane's last stop goes on to the next area. Esc after such an entry gives
  the focus back to the page control it came from. A stop that draws nothing stands for the pane in the page's
  scope (`DockDoor`). Test: `src/term/shell/ask-door.term.test.tsx`.
- **Width.** Stored under the pane-width key `hub.v3.pane.shell.ask` in web px, between `DOCK_MIN` and `DOCK_MAX`.
  The rule on its left is a pane separator.
- **Content.** The `AskPanel` of `src/ask`, loaded lazily. `loadAsk()` imports it once at shell start, after the
  host environment. A panel that throws shows "Agent could not load here". A test supplies its own content with
  `provideAskDock(render)`.
- **Inside the dock**, `useAskDockFrame()` returns `{ mode: 'pane' | 'sheet', entered, leave() }`.
- **Tests.** `src/term/app/askdock.term.test.tsx`.


## Leaving

- `q` asks first when work is running, something is unsaved or words stand in a Bot's message box. It does nothing while a text field has the focus.
- Ctrl+C asks the same. A second Ctrl+C soon after leaves without asking.
- Ctrl+Z suspends.
