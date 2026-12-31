# kit/thing: a named thing is a link to itself, and to its other places

Every computer, Bot, agent, file, note, email, address, program, schedule, script, server and key that a page names is a `ThingLink`: the name opens the thing; a rest on it (or the keyboard's focus) shows a small card with at most four of its places.

**A computer needs none of the props below:** `<ComputerLink name={c.name} id={c.id} />` (kit/controls) has its state, server, places and menu out of the Hub's own list. `variant="nav"` in a table or a fact, `variant="quiet"` where the same name stands on many tiles, the default inside a sentence. Where a row works with a computer without naming it: `<ComputerDots id={c.id} />`.

```tsx
import { ThingLink } from '../../kit/thing';   // from src/pages/<page>/

<ThingLink
  kind="program" name={p.name} href={programs.open(p.id)}
  state={{ tone: 'failed', label: t('failed') }}
  facts={[{ label: t('stopped'), value: when }, p.port ? { label: t('port'), value: String(p.port) } : null]}
  actions={[{ label: t('log'), sign: 'list', href: logsLinkFor({ computer, program: p.id }) }, { label: t('start'), sign: 'bolt', onPress: start }]}
/>
```

| Prop | What |
| --- | --- |
| `kind`, `name` | which sign it gets; the word for the kind is the kit's, in all languages |
| `href` | from the page's own `links.ts`. Left out: it is gone or not theirs to see, plain words without a card |
| `state` | `tone`: `working` green lamp, `needs` yellow "!", `failed` red cross, `on` runs, `rest` off; `label`: the word |
| `line` | one line: a folder, what a Bot is for |
| `facts` | two; what is not known is `null`, never "unknown" |
| `places` | up to four of its places as a row, a sign over a word: `{ label, sign, href }`, or `onPress` for the one thing that can be done now ("Start"). Takes the place of `actions` |
| `actions` | two, each with the menu's sign for where it leads (`terminal`, `folder`, `chat`, `list` for the log, `web`, `bolt` for start); the first is what one most often wants there. The same must stand on the thing's own page: a finger and the keyboard do not reach the card |
| `flag` | the country, before the place |
| `onMenu(at)` | opens the thing's own menu at `at`. With it the card gets "...", and "." on the name opens the menu. A right click on the link stays the browser's own (new tab, copy the address) |
| `extra` | what two facts can't say, two lines at most: how full a server is, the one button for its trouble |
| `dots` | "..." behind the name too: it keeps its room, shows while the pointer or the keyboard is on the row, always under a finger. The row is a `tr`, a `li`, `role="row"` or has `data-thing-row` |
| `colour`, `provider` | a computer's colour, whose AI an agent is |
| `sign={false}` | the row shows the sign already |
| `inText` | in a sentence: a thin line under the name |
| `children` | other words than the name ("its log") |

Around another link than `ThingLink`: `<ThingHover thing={...} dots>` with the same facts. What the Hub lists itself needs only its id: `ComputerHover id name`, `ServerHover computer` (or `server`), `BotHover bot`, `RealmHover realm`, `MailboxHover box` (its address and numbers, which the page has).

Words that are a part of a row's own link or button (the mailbox at the end of an email): the same with `within`. The row's focus then opens the card. On a tile with one link laid over it, that link has `data-front`.

An agent's row gives its facts to `useAgentThing()`. Figures or tiles in several rows of a narrow list: `data-card-beside` on the list, and the card stands beside all of it, never over the next row.

Rules: the card shows only what the page has read already, it asks nothing by itself. No link by guessing: two things of the same name and no id means plain words. Never a link inside a row that is a link itself. One card per name: no `Tooltip` and no `title` beside it. A menu acts on the thing it hangs on, by its id, never on the computer that is chosen.
