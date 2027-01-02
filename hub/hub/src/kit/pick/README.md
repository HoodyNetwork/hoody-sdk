# kit/pick: the one dropdown of the Hub

The owner's form "More air". Closed: name and one more fact. Open: the list at the left, everything about the row under the pointer at the right.
On the phone a full sheet, the detail folded under its row. Never a `<select>`, never a list of your own.
Owner: `opus-lists` (`alt-lists`). Something missing: write to them, don't change these files in your copy (they are overwritten).

```tsx
import { ComputerPick, ServerPick } from '../../kit/pick';   // from src/pages/<page>/
```

| Part | For | Must have |
| --- | --- | --- |
| `ComputerPick` | one computer | `label computers value onChange` |
| `ComputersPick` | several computers | `label computers values onChange(ids)` |
| `ServerPick` | "Where it runs" | `label servers value onChange` |
| `ProjectPick` | a project (ProjectPicker's rows, and `realm computers people role`) | `label projects value onChange` |
| `RealmPick` | a realm; `all="all"` puts "All realms" on top | `label realms value onChange` |
| `BotPick` | a Bot: `state tone computer model waits` | `label bots value onChange` |
| `ModelPick` | model and thinking level together | `label models value level onChange(spec, level)` |
| `ProgramPick` | program or port (ProgramPicker's rows, and `port computer address access sign`) | `label programs value onChange` |
| `FolderPick` | one folder or file on a computer; `mode` folder, file, any. `home project places` = the places at the left, `refuse(path)` = why one can't be chosen, `off` = why nothing can be read, `onClear` = "No folder" where one may be left out, a window that asks for a folder draws the same list with `FolderBrowse` (its button is the window's, fed by `onState`), `allowMissing` = a typed path that isn't there can be chosen too (without it only one that can't be opened or judged), `makeFolder` = "New folder" (the reads of `useFileChooserHost` bring the home folder and this by themselves), `absolute` = full paths ("/home/dev") in and out | `label value onChange reads` (FileChooser's `{ folder, want }` or PathField's reads as they are; null: a path is typed) |
| `PlacePick` | a city or a country: `{ id, country: 'NL', city, figure }` | `label places value onChange` |
| `MailboxPick`, `DomainPick` | rows of kit/pickers `mailboxChoice`, `domainChoice` | `label mailboxes` or `domains`, `value onChange` |
| `PlainPick` | a few simple values; Select's `options` as they are; `usual` | `label options value onChange` |
| `Pick` | any other list | `label rows value onChange` or `multiple values onChangeMany` |
| `PickTiles` | 2 to 5 choices in sight, no dots; RadioGroup's `options` (also `reveal`, `sign`, `mark`, `disabledReason`); `stacked` | `label options value onChange` |
| `DatePick`, `TimePick` | DateField's and TimeField's values; `minValue maxValue`, `step` | `label value onChange` |
| `DateTimePick` | DateTimeField's value (ms or null); `quick={[{ label, at }]}` = moments worth one press | `label value onChange` |
| `ColorPick` | ColorPicker's values, `presets`, `accepts` | `label value onChange` |
| `PickField` | the drawn label, help and error around any part | `label`, `{(field) => <DatePick {...field} ... />}` |

**One for one:** Select = `PlainPick`, RadioGroup = `PickTiles`, DateField = `DatePick`, TimeField = `TimePick`, DateTimeField = `DateTimePick`,
ColorPicker = `ColorPick`; `label description errorMessage` move to `PickField`, `triggerRef` is `fieldRef`, `isRequired` is your own check
with an `errorMessage`. ChoiceCards = `PickTiles` (name = label, line = description, detail = reveal, cue = `aside.text`). An optional day, time
or colour needs `canClear`. A file: the kit's `FileButton`.

`add={{ onPress }}` = the foot's "New ..." (ProgramPick, PlacePick and PlainPick need its `label` too).
**A model: never `ModelPick` in a page, but the part that brings the computer's models, sign-in and level along:** `StartModelPick` or `StartModelBox`
(a chat or run not started yet, with `useStartModel().controls.field`; `controls.show()` opens the list from a line of text), `ChatModelBox` (a chat that
runs), `BotModel` and `RowModel` (a Bot, a small row of its settings), `ReviewModel` (a role), `ModelField` (everything else: `rules purpose catalogue`).
All draw the same window: Hoody, Claude, OpenAI and Google on top, a short list, a search over every model, "All models" as the last line.
The full list has "Filters" by itself from 13 models on (what a model can do, price, context, ready, provider); a page passes nothing for it.
Underneath, `ModelPick`: `plans={[{ id: 'claude'|'openai'|'google', connected, plan, left, resets, onConnect }]}`: the three always stand there, equal;
what isn't known is left out, `left: 0` reads "Limit reached", `onConnect` gives "Sign in". A model that can't be taken here keeps its row with
`disabledReason` and a `way` (a new chat, a sign-in). A press on a level sets model and level; a family's bare name is its newest version's row.

**All take:** `placeholder`, `status={{ error, onRetry }}` (failed), `more` (the rest still loads), `recent` (ids, last used first; without it
the picks of this visit count), `isDisabled`, `isInvalid`, `aria-describedby`, `className`. Rows `undefined` = loading, `[]` = empty.
The label above the field is yours; `label` is its spoken name and the sheet's title.

**ComputerPick.** `computers` are the rows of today's ComputerPicker (`useComputerChoice()`, `listedChoice()`), and whatever else you
know: `server country cores memoryGb diskGb hardware('shared'|'metal') project{name} filesGb`. Give all you have: the detail shows only
what it gets. `disabledReason` keeps a row in the list and says why. `current` = the id marked "Current" (default: the top bar's).
`note={(c) => ...}` = one sentence on what choosing it does. `onStart={(c) => ...}` = "Start it" in the row of a stopped one. `add` = `useNewComputer()`. `size="toolbar"` = 36 px, name only.

**ServerPick.** `servers` are the Computers page's `Server[]` as they are. Full servers stay in sight, last, with the reason.
`computers` (all of the account) counts those on servers without a limit; `inRealm` hides counts. `whyNot={(s) => ...}` turns servers
off for this task ("Virtual machines need bare metal"). `add={{ onPress }}` = "Get a new server", and "Get another" in a full one's row.

**Pick, a row:** `id name`, `mark` (20 px) or `flag` ("NL"), `mono`, `tag`, `bits` (1 to 3 short facts: `{ text, tone, flag }`), `figure` (at the
row's end), `facts` (`{ label, value, flag, mark, tone, mono, meter, tip, big }`; `big` = large on top, at most three sizes), `title` (the detail's
head, where it isn't the name), `note`, `more` (own content in the detail), `place` (country: the
detail shows the map) or `sign` (pixel sign), `group`, `keywords`, `disabledReason`, `way` (`{ label, onPress, stays }`: the way out of a row that can't be picked). No row with facts, note or more: no detail side.

Rules: a fact is a label and a value, never words with dots between; "Linux", never a version; tones `ok wait bad off` with the word; flags only through `flag` (20 x 14).
The list opens 8 px under the field. `detail="below"`: 420 px wide, for narrow places. Width: 640 px whatever the field has; without a detail side as wide as the field. All 12 languages.
