// The ready-made Bots in the browser: one stepped card each, with its figure, its name and what it does in a few words, in groups by
// what a Bot is for. A press opens the Bot in a window (OneBot.tsx); which one stands in the address, as do the words of the search and
// the kind, so a link to any of it opens the same. Which Bots there are is New Bot's own shelf (newbot2/offered.ts): one list for both.
// A search ranks and never hides a Bot (runs.ts).
import { SearchField, Select, SR_ONLY, useDrawerParam, useGo, useIsPhone, useSearchParam, useStrings, Button } from '@kit';
import { bestColumns, CardRows, EmptyScene, LookPage, PageLead, Surface, useRoom, type Left } from '@kit/look';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { links } from '../links';
import { offeredBot, onShelf } from '../parts/newbot2/offered';
import shelfWords from '../parts/newbot2/strings.en.json';
import pageStrings from '../strings.en.json';
import { useServerFirst } from './AddReady';
import { BotFigure } from './BotFigure';
import type { ReadyBot } from './catalogue';
import s from './Everyone.module.css';
import { OneBot } from './OneBot';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { answerRuns, isByKind, isParted, kindOptions, type Run } from './runs';
import { lineOf } from './said';

/** How long typing pauses before the cards follow. Nothing is sent: only long enough that they do not flicker. */
const PAUSE_MS = 120;
/** A card's smallest and largest width; under 240 px its words stand under the figure (Everyone.module.css). */
const SIZES = { least: 180, most: 480 };
/** The choice of every kind. It never stands in the address. */
const ANY = 'any';

/** The width of a line the order of the groups is made for. */
const LINE = 5;

/** The groups in an order that fills lines of five cards: beside a small one stands the one that ends its line. What stays open
 *  comes last. It is the same at every width of the window: people remember places. */
export function inLines(runs: readonly Run[]): Run[] {
  const full: Run[] = [], open: Run[] = [], rest = [...runs];
  for (let first = rest.shift(); first; first = rest.shift()) {
    const line = [first];
    let room = Math.max(0, LINE - first.bots.length);
    while (room > 0) {
      const at = rest.findIndex((r) => r.bots.length === room);
      const next = at >= 0 ? at : rest.findIndex((r) => r.bots.length < room);
      if (next < 0) break;
      const [taken] = rest.splice(next, 1);
      if (!taken) break;
      line.push(taken);
      room -= taken.bots.length;
    }
    (room === 0 ? full : open).push(...line);
  }
  return [...full, ...open];
}

/** What `across` columns leave when the groups stand beside each other in this order, each in one piece. */
export function beside(runs: readonly Run[], across: number): Left {
  let holes = 0, rows = 0, free = 0;
  for (const { bots } of runs) {
    if (bots.length > free) {
      holes += free;
      const own = Math.ceil(bots.length / across);
      rows += own;
      free = own * across;
    }
    free -= bots.length;
    // The rest of a last row under a full one belongs to that group: nothing stands beside it.
    if (bots.length > across) { holes += free; free = 0; }
  }
  return { holes: holes + free, rows };
}

/** What `across` columns leave when every group has lines of its own. */
const below = (runs: readonly Run[], across: number): Left => runs.reduce((all, { bots }) => {
  const rows = Math.ceil(bots.length / across);
  return { holes: all.holes + rows * across - bots.length, rows: all.rows + rows };
}, { holes: 0, rows: 0 });

/** The words typed, at once in the field and a moment later in the address. Back brings the earlier words again. */
function useWords(): { typed: string; q: string; type: (words: string) => void } {
  const [value, setValue] = useSearchParam('q');
  const q = value ?? '';
  const [typed, setTyped] = useState(q);
  const written = useRef(q);
  useEffect(() => {
    if (q === written.current) return;
    written.current = q;
    setTyped(q);
  }, [q]);
  useEffect(() => {
    if (typed === written.current) return undefined;
    const timer = window.setTimeout(() => {
      written.current = typed;
      setValue(typed === '' ? undefined : typed, { replace: true });
    }, PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed, setValue]);
  return { typed, q, type: setTyped };
}

function Card({ figure, name, line, onPress }: { figure: string; name: string; line: string; onPress: () => void }) {
  const id = useId();
  return (
    <li className={s.place}>
      <Surface className={s.card}>
        <button type="button" className={s.press} aria-labelledby={`${id}n`} aria-describedby={`${id}l`} onClick={onPress}>
          <BotFigure slug={figure} size={64} air />
          <b id={`${id}n`}>{name}</b>
          <span id={`${id}l`}>{line}</span>
        </button>
      </Surface>
    </li>
  );
}

/** `cards`: how many there are, in `columns`. `beside`: the page's own grid has these columns, and the group takes so many of them. */
function Group({ title, count, text, cards, columns, beside, children }: { title?: string | undefined; count?: number | undefined; text?: string | undefined; cards: number; columns: number | undefined; beside: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section className={s.group} style={beside && columns !== undefined ? { gridColumn: `span ${columns}` } : undefined} {...(title === undefined ? {} : { 'aria-labelledby': id })}>
      {title === undefined ? null : <header className={s.head}><h2 id={id}>{title}</h2>{count === undefined ? null : <span className={s.count}>{count}</span>}{text ? <p>{text}</p> : null}</header>}
      <CardRows {...SIZES} count={cards} columns={columns}>{children}</CardRows>
    </section>
  );
}

export function Everyone() {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const short = useStrings(shelfWords);
  const page = useStrings(pageStrings);
  // Without a server the Bots can be looked at: the head says what they need, and nothing begins a Bot.
  const noServer = useServerFirst();
  const go = useGo();
  const all = onShelf();
  const { typed, q, type } = useWords();
  const [kind = '', setKind] = useSearchParam('kind');
  const [chosen, open, close] = useDrawerParam('bot');
  const runs = useMemo(() => answerRuns(t, own, all, q, kind), [all, kind, own, q, t]);
  const byKind = isByKind(runs);
  const phone = useIsPhone();
  const [box, room] = useRoom<HTMLDivElement>();
  // The groups share one set of columns: kinds stand beside each other and fill their lines together, a search's answers stand
  // one below the other.
  const shown = byKind ? inLines(runs) : runs;
  const across = room === undefined ? undefined : bestColumns(room.width, { ...SIZES, gap: room.gap }, (n) => (byKind ? beside(shown, n) : below(shown, n)));
  const together = byKind ? across : undefined;
  const bot = chosen === undefined ? undefined : offeredBot(chosen);
  const newBot = () => go(links.newBot());
  // On a phone it stands in the head with a short word, never behind the "...".
  const empty = <Button icon="plus" onPress={newBot}>{t('startEmpty')}</Button>;
  if (all.length === 0)
    return (
      <LookPage>
        <PageLead title={t('title')} sign="bot" />
        <EmptyScene scene="bots" title={t('nothing.title')} why={t('nothing.body')} action={noServer?.action ?? <Button variant="primary" onPress={newBot}>{t('startEmpty')}</Button>} />
      </LookPage>
    );

  const lineFor = (b: ReadyBot): string => {
    const key = `short.${b.slug}`;
    return Object.hasOwn(shelfWords, key) ? short(key as keyof typeof shelfWords & `short.${string}`) : lineOf(b);
  };
  const card = (b: ReadyBot) => <Card key={b.id} figure={b.slug} name={b.title} line={lineFor(b)} onPress={() => open(b.id)} />;
  const best = runs[0] && (runs[0].id === 'fits' || runs[0].id === 'near') ? runs[0] : undefined;
  const parted = isParted(runs);
  const kinds = [{ value: ANY, label: t('all') }, ...kindOptions(t, all)];
  return (
    <LookPage>
      {/* Every Bot shown is Hoody's own (catalogue.ts isShown), so who made them is said once, here. */}
      <PageLead title={t('title')} sign="bot" why={noServer ? page('list.noComputer.title') : own('subtitle', { name: all[0]?.author.name ?? '' })} {...(noServer ?? (phone ? { action: empty, short: own('empty.short') } : { more: empty }))}>
        <div className={s.tools}>
          <SearchField label={t('search')} placeholder={t('search')} value={typed} onChange={type} onSubmit={() => { const first = typed === q ? best?.bots[0] : undefined; if (first) open(first.id); }} />
          <Select aria-label={t('kind')} options={kinds} value={kinds.some((k) => k.value === kind) ? kind : ANY} onChange={(next) => setKind(next === ANY ? undefined : next, { replace: true })} />
        </div>
      </PageLead>
      <p role="status" className={SR_ONLY}>{q === '' ? '' : best ? `${best.label}: ${best.bots.map((b) => b.title).join(', ')}` : t('noHit.title')}</p>
      <div ref={box} className={s.groups} style={together === undefined ? undefined : { gridTemplateColumns: `repeat(${together}, minmax(0, 1fr))` }}>
        {shown.map((run) => (
          <Group key={run.id} title={parted ? run.label : undefined} count={parted && run.id !== 'none' ? run.bots.length : undefined} text={run.text} cards={run.bots.length} columns={together === undefined ? across : Math.min(run.bots.length, together)} beside={together !== undefined}>
            {run.bots.map(card)}
          </Group>
        ))}
      </div>
      {bot ? <OneBot key={bot.id} bot={bot} onClose={close} /> : null}
    </LookPage>
  );
}
