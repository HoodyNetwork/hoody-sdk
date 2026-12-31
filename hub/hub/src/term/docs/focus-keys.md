# Focus and keys

A terminal has no DOM event path and no browser focus. The prims in `src/term/prim/focus.ts` supply both.

## The model

- A **focus scope** is a `FocusRoot`. The app has one for the page. Each trapping layer has its own.
- A **focusable** registers with the nearest scope: every `Pressable`, `TextInput`, `FieldInput`, `SecretInput`
  and `Compose`, and anything built with `useFocusable`.
- At most one focusable in a scope has the focus. It is none only until a person has moved it: see "The focus is
  kept and shown" below.
- **Tab order is by region, then drawn position.** A scope can hold regions (`<FocusRegion order={n}>`). Tab goes
  through the regions in their `order`, lowest first, and inside a region by drawn position: top to bottom, then
  left to right. Shift+Tab is the exact reverse. Anything outside every region comes after all regions. A scope with
  no regions orders everything by drawn position. There is no `tabIndex` order.
- `FocusRegion` draws nothing and lays nothing out: it only marks what is inside it. A `FocusRoot` inside a region
  starts with no region, so layers, menus and the Ask dock keep their own order.
- The shell marks three regions (`REGION` in `src/term/shell/TermShell.tsx`): sidebar 0, top bar 1, page 2. That is
  the web's DOM order (`shell/AppShell.tsx`: Sidebar, TopBar, main). Below 100 columns there is no sidebar: top bar,
  then page.

## Where a key goes

In this order. The first to take the key ends it.

1. An open trapping layer (modal or popover). The top one gets every key. The page gets none. See
   [overlays.md](overlays.md).
2. The shell keymap, capture phase: Ctrl+C, Ctrl+Z, the lock, Ctrl chords, Alt chords, page chords.
3. Tab and Shift+Tab move the focus in the scope. F6 and Shift+F6 move it to the first tab stop of the next or
   previous region, wrapping; with nothing focused, F6 enters the last region (the page) and Shift+F6 the first. No
   handler sees these keys, so they work from inside a text field. A scope with fewer than two regions ignores F6
   and Shift+F6, and the key passes on to the handlers below. F6 is the terminal's form of the web's "Skip to
   content" link.
4. The focused thing's own handler (`onKey` of a `Pressable` or a field). A text field takes every printable key. Esc,
   PageUp and PageDown pass through an editing field, so the page, drawer or dialog around it scrolls. Some take the
   Page keys first: a field of several rows that is on the screen and whose text is longer than its box pages its
   text, and passes the key on once the text's end is reached; so does a path field with its list of entries; an open
   Combobox list and the "/" and "@" lists of a message box page their rows.
5. The page scope's typing guard (below): while it is up, a printable key stops here.
6. Shortcut handlers registered with `useKeys`, newest first.
7. The shell keymap, bubble phase: the `g` jumps, `/`, `?`, `[`, `q`, then the page's single keys. While the keyboard is in
   a card that waits for an answer, no page key of one printed character runs (`addWaitingCard`).

A handler takes a key by returning `true`. Returning `false` or nothing passes it on.

A focused thing with a letter key of its own that is also a jump's (`src/shell/keys.pure.ts`) hears the letter after
`g` first (step 4). It asks `jumpTakes` (`src/kit/jumpWait.ts`, the web Hub's too) and passes the key on while a jump
waits. The answer is also yes while a finished jump or `q` settles, and for the rest of a word that began with one (see
"The typing guard"): `glass` typed on a secret shows nothing. The table and the approval card ask, and so do the secret
field, the id chip, the error details, the hand-off, the tab strip, the scroll region, the closed select and the card
grid. The last two also take a `g` typed on them, as the first letter of a name. Enter and Space still press. The case
of a new one goes in `src/term/shell/jump-owns-control.term.test.tsx`. An arrow the control takes in between does not end
the jump, as on the web: the letter after it is still the jump's.

Because a focused text field takes printable keys at step 4, single-key shortcuts do not fire while typing. `q` in
a search field types a q.

A paste goes to the field that has the focus when it arrives, also when a Tab came with it in one read. With no field
focused it goes nowhere.

## The focus is kept and shown

A terminal has no visible "focus nowhere": with nothing focused, every key a person types runs a shortcut. So once
a person has moved the focus in a scope (a key or a click), the scope keeps it somewhere they can see. Before any
input, only an explicit ask fills an empty focus. The rules are the store's (`src/term/prim/focus.ts`): a page
writes no code for them.

- **A removed control hands the focus on.** The focused control unmounts (a row deleted by its own button, Confirm
  swapped for Done): the stop drawn at its place in its region takes the focus, the next one, else the one before
  it. Only once the person has pressed a key or clicked on the page: a focus the page asked for itself on arrival
  and then removed (a view shown while the data loads) is dropped, so nothing is marked that nobody chose. Test:
  `src/term/test/focus-successor.term.test.tsx`.
- **A control that turns disabled keeps the focus.** It is drawn focused and takes no key and no press while it is
  off (a switch whose change is being saved). Tab goes on from it. It works again when it turns on. Test:
  `src/term/test/focus-disabled.term.test.tsx`.
- **An explicit `autoFocus` that mounts after input takes the focus**, as React's does on the web (Show swapped
  for Hide). It never takes it from an enabled text field: a question drawn over a form asks with `focus()` and gives
  the focus back when it is answered (`src/kit/overlays/termDiscardAsk.tsx`). A kit-implied auto focus (a table, a log list) only fills
  an empty focus.
- **A `focus()` asked of a disabled control is kept** and given when the control turns on, unless the person moved
  the focus meanwhile. Test: `src/term/test/focus-offask.term.test.tsx`.
- **A wizard step change** moves the focus to the new step's first stop (`WizardPage`).
- **A tab strip that is drawn again by another layout** after a pick made on it by key takes the focus again, so
  Left and Right go on (`src/kit/controls/Tabs.term.tsx`).
- **A route change forgets a lost focus** (`FocusControl.forget()`): a removal with the old page never focuses the
  new one.
- **A guarded action never takes the keyboard by itself.** A `Pressable` marked `guarded` (the Deny and Allow of a
  card that waits for the person's answer) is never the successor of a removed control, and while one is on screen
  in the region no focus is handed on there at all: the focus goes to nothing and the person moves to what they
  want. Tab and a click reach it as usual. The focus also leaves it when a layer opens over its scope; once the layer
  closes, the next Tab goes back to it. Tests: `src/term/test/focus-successor.term.test.tsx` case 10, the Bots page's
  `botPage.notices.term.test.tsx` and `src/term/app/ask-arrival.term.test.tsx`.
- **A hand-off scrolls and opens nothing nobody asked for.** A successor already on screen scrolls nothing. The
  control handed the focus reports it (`FocusControl.handed()`) until the person does anything: a control that shows
  a note when focused (a held button's reason) keeps it closed for that arrival.
- **A control that turns off under the focus moves nothing.** It keeps an inert focus, its watchers are told again
  with the kind `'off'`, and no scroll follows it. A field that is off draws no caret and takes no paste.
- **A quiet focus** (`focus({ quiet: true })`, the web's `focus({ preventScroll: true })`): the control has the focus
  and the page stays where it is; the first key the control takes brings it into view.
- **Typing is seen.** A text field the page was scrolled away from (PageDown, the wheel) comes back into view with the
  next key it takes, once that key has done its work (an Enter that puts the caret under the fold); a field taller than
  the view brings its caret's row. Test:
  `src/term/test/area-page-keys.term.test.tsx`.
- **A new page starts clean.** `forget()` also drops what the person did on the old page: an `autoFocus` on the new
  page is an opening (it fills an empty focus, takes none and scrolls nothing).
- **The focus is on screen.** A focus a person asked for, or one handed on, is scrolled into view after layout
  (in the active scope: a page under an open layer does not move). A
  focusable with a cursor inside it (a table, a list) reports the cursor's rows (`useFocusable({ rect })`), and the
  scrolls follow those rows, not the box's top. Test: `src/term/test/focus-rect.term.test.tsx`.

`src/term/app/focus-conformance.term.test.tsx` walks recorded key paths on the fixture pages and judges both
rules after every step.

## The arrival guard

When the Hub itself puts the focus on a control, the press already on its way must not act on it. Enter held
down, or pressed twice, would press a control the person never chose: the next row's Remove after a removal, the
first row of a menu the same Enter opened.

- For 300 ms (`ARRIVAL.ms`, `src/term/prim/arrival.ts`) after such a placement, Enter and Space on that control
  are ignored. In a text field only Enter is: a space there is text.
- A key held down stays ignored past that time, until it is let go.
- Any other key, Tab or a click ends the guard.
- The Hub's placements are: the successor of a removed control, an `autoFocus` or a kept `focus()` given after the
  person acted, a wizard's new step, and a trapping layer's opening. Code that places a focus for the person calls
  `FocusControl.arrived()`.
- A focus the person moved is never guarded.

The guard tells a held key from a new one only by time. A replay of recorded steps at machine speed (the page
session of `scripts/term/render.ts`, every `*.term.test.*` through the test preload) holds it off
(`holdArrivalOff`); `src/term/test/focus-arrival.term.test.tsx` turns it on with a clock of its own.

## The typing guard

Keys typed while no field has the focus never quit and never move to another page.

- **Leaving keys settle.** `q` and a completed `g` jump wait 300 ms (`LEAVE_SETTLE_MS`). A printable key that
  no control takes in that time cancels the leave: it was a word. A control that asks `jumpTakes` does
  not act on that letter, nor on the letters after it until `STRAY_MS` pass without one. Space cancels the leave too, and
  still presses the focused button. Any other key cancels it and does its own work.
- **Stray keys raise the guard.** A printable key that reaches nothing, a cancelled leave, a letter after `g` that
  names no page, or a `/` that found no field raises the guard for 1 second (`STRAY_MS`). While it is up, every
  printable key is held back from every shortcut, and the status line says "Nothing here takes typing. Tab moves to a
  field." Tab, F6, Esc, any other key that is not printable, or a field taking a key lowers it.
- Space never raises the guard: it is a press key. Ctrl and Alt chords are never held.
- **An approval card reads its letters itself** (`src/kit/agent/GateCard.term.tsx`, `useAnswerKeys`). `y` and `n` on its
  buttons answer when they stand alone, `GATE_ARM.ms` after the key; the button shows `…` meanwhile, and any other key
  calls the answer off, also one the shell or the focus takes (`useKeySeen`). Enter right after the letter does too, and
  the card then says that the letter answers alone. Text typed or pasted at the card answers nothing, and the card takes
  no answer until `GATE_ARM.textMs` after it. An Enter or Space it refused starts that time again, so a key held down
  answers nothing until it is let go. Tests: `src/term/shell/gate-card-stray.term.test.tsx`.
- **A question card's buttons take Enter and Space the same way** (Send answer, Decline to answer, Cancel): one that ends
  text typed at the card outside its fields, or that came in one read with the Tab, presses nothing. Text in the answer's
  field holds back nothing: Tab and Enter after it send the answer. Tests: `src/kit/agent/GateCard.sendAnswer.term.test.tsx`.

The guard is `keymap.guard` (`src/term/shell/keymap.ts`), given to the page's `FocusRoot`. Test:
`src/term/shell/typed-into-nothing.term.test.tsx`.

## One search for `/`

Every search field registers while it is drawn (`registerSearchTarget` in `src/term/prim/searchPresence.ts`): the
kit `SearchField` and a data table's toolbar search. `/` from any focus that is not a field goes to the newest one
that takes the focus. Only when none does, the shell says "This page has no search field" and raises the typing
guard. In a table's search, Esc with text clears it and stays; Esc again, or Down, goes to the rows when there are
rows.

## Making something pressable

```tsx
<Pressable onPress={() => open(row)} sem={{ name: row.name }}>
  <Text>{row.name}</Text>
</Pressable>
```

- Enter and Space press it. A mouse click presses it and gives it the focus.
- `onPress` receives `{ x, y }` for a mouse press and nothing for a key press.
- While focused, a `Pressable` with plain children paints its box and its `Text`s in the focus colours. In mono it
  is bold and underlined instead.
- `children` may be a function `({ focused }) => node`. Then the `Pressable` paints nothing and you draw the focus.
  `focusPaint={false}` also turns the default paint off.
- `disabled` makes it inert: no focus by Tab or click, no press. A press on it is still consumed, so a clickable
  row around it does not fire. Becoming disabled while focused keeps the focus, inert, until it turns on again.
- `tabStop={false}` is the web's `tabIndex={-1}`: reachable by a click or `focus()`, skipped by Tab.
- `autoFocus` takes the focus when nothing has it, and never scrolls a `Scroll` then. Mounted after the person
  acted, it takes the focus from anything but an enabled text field and is scrolled into view.
- `onKey` handles keys beyond Enter and Space while it is focused.

A control that is disabled but must say why stays focusable and shows its reason while focused. Kit buttons do this
through `SoftPress` in `src/kit/controls/termPress.tsx`. Use the kit `Button`, not a bare `Pressable`, when you need
it.

### One press per read

The engine hands every key of one terminal read to its listeners in one loop, before React draws anything. Two Enters
in one read (a key held a moment too long, a slow connection) would press the same thing twice, the second time with
what the first press did not yet show. One rule for every control, menu, dialog and form, where each key arrives first
(`togetherWith` in `src/term/prim/Overlay.ts`), so a page does nothing for it:

- A press is Enter, or Space outside a text field. In a field of several rows Enter is text, never a press, except in a
  chat's box (`Compose`), where plain Enter sends and is a press.
- Letters and Enter in one read of a chat's box: it draws the letters before anyone gets the Enter, so the message is
  whole, and a list the letters opened ("/", "@") is the one that takes the Enter.
- A second press right behind the first in the same read does nothing. A press of a later read is a new press.
- Any other key after a press waits until what the press did is drawn: Down after the Enter that opened a menu moves
  in the menu, and Tab then Enter presses the next control.
- A kit dialog's primary action and each kit button of a drawer's primary slot also have a latch of their own for the
  whole read (`useOncePerRead` in `src/term/prim/paint.ts`): Enter, another key and Enter still press them once.
- Two clicks in one read are not covered.
- Tests: `src/term/test/keys-together.term.test.tsx`, `src/term/test/keys-together.compose.term.test.tsx`,
  `src/kit/overlays/pressOnce.term.test.tsx`.

## The mouse press rule

One rule for every `Pressable`, every `Box onPress` and every clickable raw HTML element:

- Only the primary button.
- Mouse down on a pressable arms it and is consumed. Enclosing pressables never arm.
- Mouse up on the same box fires the press. Released elsewhere, the press is cancelled.

So a button inside a clickable row never also fires the row.

## Shortcuts in a component

```tsx
useKeys((k) => {
  if (k.name === 'r' && !k.ctrl) { reload(); return true; }
  return false;
});
```

- `useKeys` must be called under a `FocusRoot`. Outside one it registers nothing and reports nothing.
- `k.name` is the engine's key name: `'return'`, `'escape'`, `'space'`, `'tab'`, `'up'`, `'down'`, `'left'`,
  `'right'`, `'home'`, `'end'`, `'pageup'`, `'pagedown'`, `'backspace'`, `'delete'`, or the character. Modifiers are
  `k.ctrl`, `k.shift`, `k.meta` (Alt).
- A page declares its keys with the shared `usePageShortcuts` (`src/shell/pageShortcuts.ts`). The same list drives the
  web and the terminal. Use `useKeys` only for keys that belong to one terminal component.

## Moving and restoring focus

`useFocusControl()` returns:

| Method | Does |
|---|---|
| `current()` | The focused thing's id, or null. |
| `restore(id)` | Gives the focus back to that id. Does nothing when it is gone or disabled. |
| `moveFocus(1 \| -1)` | One Tab or Shift+Tab step. |
| `moveRegion(1 \| -1)` | One F6 or Shift+F6 step. False when the scope has fewer than two regions. |
| `tabInto(box)` | For a Tab of the person's that leads straight to a place: the first tab stop inside the box, a guarded action too. False when there is none. |
| `focusFirst(within?)` | Focuses the first tab stop in reading order, inside a box when given. False when there is none. |
| `containsFocus(box)` | True when the focused thing is drawn inside the box. |
| `blur()` | Nothing has the focus afterwards. |
| `inField()` | True when the focused thing is a text editor. |
| `focusFirstShown(within?)` | As `focusFirst`, but only when that first stop is on screen. |
| `forget()` | A focus lost to an unmount is not handed on (a route change), and the page counts as not acted on yet. |
| `onceUnshown(cb)` | Once the focused thing is laid out: runs `cb` when it was focused without being asked for and is not on screen. |
| `lastMove()` | How the focus last moved: 1 Tab or F6, -1 Shift+Tab, 0 anything else. |
| `arrived()` | The Hub put the focus where it is now: the arrival guard holds Enter and Space back for a moment. |
| `giveBack(id, body)` | After a question that took the focus: back to that id; when it is gone, to the text field used last, else to the first stop inside the box, else to nothing. Never to the button that stands there next. Counts as `arrived()`. |

Pattern for a pane that opens and closes inside the page:

```tsx
const focus = useFocusControl();
const opener = useRef<FocusId | null>(null);
const open = () => { opener.current = focus.current(); setOpen(true); };
const close = () => { setOpen(false); focus.restore(opener.current); };
```

A layer does not need this. The page's scope sees no key while a layer is open, so the opener still has the focus
when the layer closes.

Other hooks: `useFocusWithin(ref, cb)` tells you when the focus enters or leaves a box. `useFocusChange(focused, cb)`
calls back when a flag flips.

## Focus and scrolling

- `<Scroll followFocus>` scrolls the focused thing into view when the focus moves by Tab, a click or `focus()`, or
  is handed on by the store. A focusable that reports a `rect` is followed by those rows.
- A sticky header or footer inside the page's scroll never covers the focused thing: after it comes into view, the
  page scroll (`src/kit/layouts/termScroll.tsx`) moves it clear of the sticky boxes, as little as possible. A thing
  taller than the room left shows its top. This is the web's `scroll-padding`. Code: `stickyPadding` and
  `clearOfSticky` in `src/term/jsx/sticky.ts`. Test: `src/kit/layouts/termScroll.term.test.tsx`.
- A page opened at a section (`revealAnchor`, `landAnchor`, kit `focusSection`) puts the section on the first row that
  the sticky boxes over its columns leave free, as the web's `scroll-margin` does. A sticky rail beside the text takes
  no room. Code: `stickyAbove`. Test: `src/kit/layouts/termScroll.reveal.term.test.tsx`.
- Tab skips a focusable that is fully outside a `Scroll` that does not follow focus. It would land somewhere
  nobody can see.
- Tab skips anything under an invisible ancestor.

## Text fields and keys

- Esc in a text field first goes to the field (a search field clears its text). A second Esc leaves the field:
  focus returns to the last control that was not a field.
- The focus moves in the scope at once but in the engine only when React commits. `FieldInput` handles keys typed
  in between. Do not build a field on the raw engine input: use `FieldInput`.
- The shell's key hints (the top bar's `?`, the status line) ask the focus store whether a field has the focus
  (`editorFocusedIn`): a masked, a read-only and a one-time-code field count as the others do. A control that takes
  printed characters says `editor: true` in its `useFocusable`, or the hints offer keys that it types.
- `useTerminalBlur(cb)` fires when the terminal window loses focus. A revealed secret masks itself then.

## The shell keymap

The terminal binds the same declarations the web binds: the shortcut table in `src/shell/shortcuts.pure.ts`, the
jumps in `src/shell/keys.pure.ts` and each page's `usePageShortcuts` list. The binding is in
`src/term/shell/keymap.ts`. `Mod` is Ctrl. The capture phase is a key listener mounted before the app's `FocusRoot`.
The bubble phase is a `useKeys` handler of that root.

| Key | Does |
|---|---|
| Ctrl+K | Command palette |
| `/` | Search |
| `?` | Key sheet |
| `[` | Sidebar |
| Alt+J | Ask dock: opens it, enters a pane that was left, closes it from inside. The web's Ctrl+J is a line feed in a terminal, so the terminal binds Alt+J (`TERM_CHORDS`). |
| Alt+R | Realm switcher |
| Alt+C | Computer switcher |
| `g` then `h` `c` `b` `a` `p` `s` `l` `n` `t` `m` | Go to Home, Computers, Bots, Apps, Programs, Schedules, Logs, Notifications, Scripts, Mail. The second key must follow within 1 second. |
| Tab, Shift+Tab | Move the focus |
| F6, Shift+F6 | Jump to the next or previous area (sidebar, top bar, page, and the Ask pane while it is open). Listed on the `?` sheet (`TERMINAL_ROWS`, `keys.region`). |
| Enter, Space | Press |
| Esc | Close the top layer, or leave a text field |
| `q` | Quit, unless a text field has the focus. It runs 300 ms after the key, and not at all when it was the first letter of a typed word (the typing guard). Never bind `q` in a component: its hint would invite a press that quits when the focus is elsewhere. |
| Ctrl+C | Asks first when something is at stake. A second press leaves. |
| Ctrl+Z | Suspend |

### What a terminal cannot tell apart

These arrive as the same bytes unless the terminal speaks the Kitty keyboard protocol:

| Pressed | Arrives as |
|---|---|
| Ctrl+M | Enter |
| Ctrl+I | Tab |
| Ctrl+[ | Esc |
| Ctrl+H | Backspace, on many terminals |
| Shift+Enter | Enter, on most terminals |
| Ctrl+Shift+letter | Ctrl+letter |
| Ctrl+S, Ctrl+Q | May be held by the terminal's flow control |

Do not bind a page key to any of them. The palette runs the page keys marked `palette` (`usePageShortcuts`), but a key
that never arrives is no key. The one exception is Ctrl+S in the code editors, which is not in the palette and stands
beside a Save button. The `?` sheet lists the conflicts (`TERMINAL_ROWS` in `src/term/shell/keymap.ts`).

### What the `?` sheet lists

Only keys that work on the page under it. The page's own keys are the ones `usePageShortcuts` has registered, `/` is
there while a search field is drawn, and the keys of lists and tables (`COMPONENT_GROUPS`) each only while something on
screen answers it (`LIST_KEYS` in `src/term/shell/keymap.ts`): j and k when rows are walked, Enter when a row opens,
Space when rows can be selected, `.` when a row has a menu, Esc while a detail is open (also one that fills the page).
Whatever takes such a key says so with `registerList` (from `@term/prim`; `src/term/prim/listPresence.ts`, read when the
sheet opens): the kit data table, a settings page's section menu (j and k), a list page's open detail (Esc) and the Logs
page's own list (Enter; its j and k are page keys already). A page that draws a list of its own registers it. The
Guide's "Keys" section explains every key and lists them all.

## Checks

- A scenario step `{ key: 'tab' }` followed by `expect: { focused: { role: 'button', name: 'Close' } }` proves Tab
  order. See [scenarios.md](scenarios.md).
- `src/term/test/focus-scope.term.test.tsx` and `src/term/test/focus-active.term.test.tsx` hold the scope rules.
- `src/term/test/focus-region.term.test.tsx` holds the region order, F6 and the hidden-focus hand-off inside a
  region; `src/term/app/tab-regions.term.test.tsx` checks it on Notes and AI in the real shell.
