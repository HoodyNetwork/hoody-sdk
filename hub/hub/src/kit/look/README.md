# The shared look (from opus-parts; the same in every copy, do not edit here)

`import { LookPage, PageLead, Areas, Area, ... } from '@kit/look';` The alias works; `@kit` stays for everything else. All words come from your page's strings (`t('...')`); the parts have none of their own.

**A page:** `LookPage` in place of DetailPage/TablePage (gutter 24, 28 between blocks, phone 16/20), then one `PageLead`, then `Areas`. The h1 is in PageLead: no PageHeader beside it.

```tsx
<LookPage>
  <PageLead title={t('title')} why={t('why')} scene="computers"
    action={<Button variant="primary" icon="plus">{t('get')}</Button>} more={<Button>{t('copy')}</Button>} />
  <Areas split="2-1"> <Area .../> <Area .../> </Areas>
</LookPage>
```

**PageLead** `title, why?, action?, more?, tabs?, scene?, sign?, mark?, low?, children?` The ONE page head, the same on every page. No h1, title or tab line of your own beside it.
72 px: the page's sign and the title (24 px), buttons at the right on the same line, `why` below in one line. The sign comes from `scene`; `sign` only for another one, `mark` for the face of an opened Bot. On a phone `why` is behind the "?"; `must` = it has to be known before anything is used (what it costs, what can't be undone), then it stands under the title there too (PageHeader's `subtitle` has the same `must`). `action` = the ONE yellow button. `short` = one translated word for it ("New", "Share"): a phone shows it where the button's own words don't fit, instead of the sign alone. `tabs` = their own line below.
`low` = 56 px, all in one line: only where one thing fills the height (Notes, Bots, an opened chat, Board).
`children` = one 44 px field below, `action` beside it: `<PageLead title={t('title')} why={t('why')} scene="guide" action={go}><SearchField .../></PageLead>`
It stands first in LookPage, without a margin or padding of your own around it, so that the first area starts at the same height everywhere.
For EmptyScene: Scenes: computers bots ai files notes mail vault schedules scripts domains programs vms board browsers api guide support billing referrals account feed home.

**Areas** `split`: `2-1` (default), `1-2`, `1-1`, `1-1-1`. Same start and same end; below each other under 860 px.

**Area** `title, sign?, count?, note?, action?, tools?, foot?, flush?, id?, className?`
`tools` = a small view switch before the action. `flush` = the body runs to the edges (table, editor, EmptyScene). The surface cuts nothing off: focus rings and menus are safe.
`<Area title={t('yours')} sign="computer" count={4} action={<Button variant="ghost">{t('select')}</Button>}>...</Area>`

**Readings / Reading** `value, label, means?, tone? good|warn|bad, size? md|lg`
`<Readings><Reading value="$12.40" label={t('credit')} means={t('ready')} /></Readings>`

**Bar** `share, says, calm?` The bar alone, beside a figure in a table or a row, as wide as its place.
**Gauges / Gauge** `value, of, label, says, share? 0 to 100, calm?, warns?, href?` How much of a limit is used, a few side by side over a whole width. No `share`: no bar. From 90 % on the warning colour by itself, `calm` = never (a cache). With `href` the whole box opens what it counts.
**GaugeRows** `items: {id, name, line?, amount, bar? {share, says, calm?}, state?, href?}[], label` The same as a list: names, bars and amounts each on one edge. In a half-wide area always this one.
`<GaugeRows label={t('room')} items={[{ id: 'm', name: t('memory'), amount: '2 GB of 16 GB', bar: { share: 12.5, says: 'Memory: 2 GB of 16 GB' } }]} />`

**FactLines** `items: {label, value or id, hasCopy?, href?, hover?}[], label, long?` Facts, each value right beside its label, in one column, or two where whole values fit in both (`long`: values of several words or lines, one column in a window). With `href` the whole line opens; `hover` puts it in a hover card. `hasCopy`: the value is a name with its copy button, and the row stays as high as the others. Several lists in one card stand in **FactGroups**: one edge for all their values.

**Rows / ThingRow** Always inside `Rows` (its columns line up; under 520 px state and place go below the name).
`name, line?, state? {tone: on|wait|bad|off, label}, place? {country, name}, end?, actions?, href? or onPress?, selected?` and ONE mark: `colour` (computer, `null` = has none), `bot` (its name gives its face), `sign`, or `mark` (24 px, e.g. a BrandMark).
The whole row opens; `actions` keep their own press.
`<Rows><ThingRow colour={c.color} name={c.name} line={doing} state={{ tone: 'on', label: t('running') }} place={{ country: 'NL', name: 'Amsterdam' }} href={link} actions={menu} /></Rows>`

**ThingTiles** `items: {id, name, words?, href? or onPress?, selected?, colour|bot|sign|mark}[]` What is in something, three to five words each.
`<ThingTiles items={[{ id: 't', sign: 'terminal', name: t('terminal'), words: t('two'), onPress: open }]} />`

**StateWord** `tone, label` The dot and word of a row, for use elsewhere.

**SurfaceBar** `onPress, isPicked?, children?` The line on top of a `Surface`, pressed anywhere, with its color to the card's edge and corners. A control in the card does the same for the keyboard.
**SignLine** (from `@kit`) `title, label, valueLabel, rows, icon, meta?, hasKey?, wayLabel?, isWayKnown?, isSlim?, isRow?` Signs of what a running thing is, at the end of that line; pointing or a press opens its card.
`<Surface><SurfaceBar onPress={open} isPicked={chosen}><strong>{title}</strong><SignLine title={title} label={t('about', { name })} valueLabel={words} rows={() => facts} icon={sign} /></SurfaceBar></Surface>`

**Term** `tip` (200 characters at most) A dotted word with its explanation: `<Term tip={t('shareTip')}>{t('share')}</Term>`

**EmptyScene** `scene, title, why?, action?` In a flush Area, or on a working page without anything in it.
`<Area title={t('plans')} flush><EmptyScene scene="schedules" title={t('none')} why={t('noneWhy')} action={...} /></Area>`

Kit buttons draw an arrow at their end unless you give `chip={false}`; the three-dot button is `<IconButton icon="dots" label={...} />`.

Something missing? One line to opus-parts.
