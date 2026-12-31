// The Bots lead the Feed's own page: a row of them, each with what it asks, does or has done. The chosen one opens under its place into
// its question on the left and what was made from the answers on the right. Run.tsx knows the state and hands it in.
import { useRef, type ReactNode } from 'react';
import { Button, ErrorState, Icon, Link, Skeleton, TextButton, formatDateTime, formatTime, useGo, useStrings } from '@kit';
import { PixelSign } from '@kit';
import { Figure } from '@kit/chat/Figure';
import { PressWords } from '@kit/controls/PressWords';
import { SoftRow } from '@kit/controls/SoftRow';
import { Rows, StateWord, ThingRow } from '@kit/look';
import { links as botLinks } from '../../bots/links';
import { useContent, useDeck, type At } from '../data';
import { useBox } from '../room';
import type { Card, Feed, Made, Place, Ready, Working } from '../types';
import { currentOf, hasText } from '../versions';
import { isAtWork } from '../work';
import { MADE, canOpen, saidShort } from '../words';
import pageStrings from '../strings.en.json';
import { Real, useReady, type Thing } from './Real';
import { Said } from './Said';
import type { TrailRow } from './Desk';
import strings from './Bots.strings.en.json';
import s from './Bots.module.css';

export type TileState = 'asks' | 'yes' | 'works' | 'done' | 'notDone' | 'draft' | 'rest';
export interface BotTile {
  /** '': the Feed itself, for cards no Bot of it asks. */
  id: string;
  name: string;
  /** No Bot stands here: the Feed itself, with its own sign. */
  isFeed: boolean;
  state: TileState;
  /** The question it asks, the thing it makes, or what it has done; ''. */
  title: string;
  /** How many of its cards wait. */
  waits: number;
  /** A draft without an answer in it: only its name is said. */
  isPlain?: boolean;
}

/** From so many on the places are small, and stand in as many rows as they need. */
const MANY = 6;
const TONE = { asks: 'wait', yes: 'wait', works: 'on', done: 'on', notDone: 'wait', draft: 'on', rest: 'off' } as const;

/** `slim`: small places in one line that can be pushed, on a phone. `isKnown`: the cards were read, so a Bot without one asks nothing. */
export function BotRow({ tiles, chosen, panel, slim, isKnown, onChoose }: { tiles: readonly BotTile[]; chosen: string; panel: string; slim: boolean; isKnown: boolean; onChoose: (bot: string) => void }) {
  const t = useStrings(strings);
  /** The open one's question stands large under it, so its place only counts, on its mark. */
  const says = ({ id, state, title, isPlain }: BotTile): string => {
    switch (state) {
      case 'asks': return id === chosen ? '' : title ? t('asks', { title }) : t('asksSome');
      case 'yes': return t('yes');
      case 'works': return title ? t('worksOn', { title }) : t('works');
      case 'done':
      case 'notDone': return title;
      case 'draft': return isPlain ? title : t('used', { title });
      case 'rest': return title ? t('used', { title }) : t('rest');
    }
  };
  const isMany = tiles.length >= MANY;
  /** A small place has no room for a sentence: one short word says what its Bot does. */
  const isSmall = slim || isMany;
  return (
    <div className={s.row} role="group" aria-label={t('row')} data-many={isMany ? '' : undefined} data-feed-bots="">
      {tiles.map((tile) => {
        const isOpen = tile.id === chosen;
        return (
          <PressWords key={tile.id} className={s.bot} aria-pressed={isOpen} aria-controls={isOpen ? panel : undefined} data-open={isOpen ? '' : undefined} data-state={tile.state} data-feed-bot={tile.id} onPress={() => onChoose(tile.id)}>
            <span className={s.figure}>{tile.isFeed ? <PixelSign name="feed" size={24} /> : <Figure name={tile.name} />}</span>
            <span className={s.words}>
              <span className={s.name} data-literal="">{tile.name}</span>
              {says(tile) !== '' && <span className={s.says} data-literal=""><Said>{says(tile)}</Said></span>}
              {(tile.state !== 'rest' || (isSmall && isKnown)) && (
                <span className={s.mark} data-yellow={isOpen && (tile.state === 'asks' || tile.state === 'yes') ? '' : undefined}>
                  <StateWord tone={TONE[tile.state]} label={isOpen && !isSmall && tile.state === 'asks' ? t('questions', { count: tile.waits }) : t(`mark.${tile.state}`)} />
                </span>
              )}
            </span>
          </PressWords>
        );
      })}
    </div>
  );
}

/** Among many small places the open one is not joined to its panel, so the panel begins with who asks and how many questions wait. */
export function Whose({ tiles, chosen }: { tiles: readonly BotTile[]; chosen: string }) {
  const t = useStrings(strings);
  const tile = tiles.find((x) => x.id === chosen);
  if (!tile || tiles.length < MANY) return null;
  return (
    <div className={s.whose} data-feed-lead="">
      <span className={s.figure}>{tile.isFeed ? <PixelSign name="feed" size={24} /> : <Figure name={tile.name} />}</span>
      <span className={s.name} data-literal="">{tile.name}</span>
      {tile.state === 'asks' && <span className={s.mark}><StateWord tone="wait" label={t('questions', { count: tile.waits })} /></span>}
    </div>
  );
}

/** So many Bots can be chosen in the row of a new Feed. */
const CHOICE = 4;

/** Above a new Feed: the Bots of this computer, and the chosen one asks. Without a Bot the Feed itself asks, and one can be made. */
export function BotChoice({ list, chosen, computer, panel, slim, onChoose }: { list: readonly { id: string; name: string }[]; chosen: string | null; computer: string; panel: string; slim: boolean; onChoose: (bot: string) => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const first = list.slice(0, CHOICE);
  const own = list.find((b) => b.id === chosen);
  const shown = own && !first.includes(own) ? [...first.slice(0, CHOICE - 1), own] : first;
  const place = (id: string, name: string, sign: ReactNode, says: string, isOpen: boolean, onPress: () => void): ReactNode => (
    <PressWords key={id} className={s.bot} aria-pressed={isOpen} aria-controls={isOpen ? panel : undefined} data-open={isOpen ? '' : undefined} data-feed-bot={id} onPress={onPress}>
      <span className={s.figure}>{sign}</span>
      <span className={s.words}>
        <span className={s.name} data-literal="">{name}</span>
        <span className={s.says}>{says}</span>
      </span>
    </PressWords>
  );
  const row = (
    <div className={s.row} role="group" aria-label={t('choice')} data-feed-bots="">
      {shown.map((b) => place(b.id, b.name, <Figure name={b.name} />, t(b.id === chosen ? 'begins' : 'canBegin'), b.id === chosen, () => { if (b.id !== chosen) onChoose(b.id); }))}
      {own === undefined && place('', t('noBot'), <PixelSign name="feed" size={24} />, t('begins'), true, () => undefined)}
      {list.length === 0 && (
        <PressWords className={s.bot} onPress={() => go(botLinks.newBot(computer))}>
          <span className={s.figure}><Icon name="plus" /></span>
          <span className={s.words}><span className={s.name}>{t('newBot')}</span><span className={s.says}>{t('newBotText')}</span></span>
        </PressWords>
      )}
    </div>
  );
  return slim ? <SoftRow as="div" className={s.slim} current={chosen ?? ''} selector="[aria-pressed='true']">{row}</SoftRow> : row;
}

/** The agent sends the first cards of all Bots together. The open one's own are asked for beside them, as beside its chat, so that a Bot
 *  far down the line has its questions here too. */
export function CardsOf({ at, feed, bot }: { at: At; feed: Feed; bot: string }) {
  useDeck(at, feed, bot);
  return null;
}

/** What stands in a Bot's place. `cards`: those of it that wait and ask, as far as the page has them, and `count` all of them; `waits`:
 *  its chat or a task needs a yes. `finished`: the card of a draft that nobody has looked at yet. */
export function tileOf({ id, name, isFeed, feed, worker, cards, finished, count, waits, isStopped, made, places, ready }: {
  id: string; name: string; isFeed: boolean; feed: Feed; worker: string; cards: readonly Card[]; finished?: Card | undefined; count: number; waits: boolean; isStopped: boolean;
  made: readonly Made[] | undefined; places: readonly Place[] | undefined; ready: readonly Ready[];
}): BotTile {
  const tile = (state: TileState, title = ''): BotTile => ({ id, name, isFeed, state, title, waits: count });
  const [card] = cards;
  if (card?.kind === 'approval' || waits) return tile('yes');
  if (!card && finished) return { ...tile('draft', finished.title), isPlain: finished.restsOn.length === 0 };
  if (card || count > 0) return tile('asks', card?.title);
  const work = !isStopped && feed.work?.bot === id ? feed.work : null;
  if (work && (work.making || isAtWork(work))) return tile('works', work.making?.what ?? '');
  // The agent does not say who finished a thing: it is the Bot whose question it answers, else the one that does the work.
  const doneBy = ({ outcome }: Ready): string => places?.find((x) => x.question === outcome.question)?.bot || worker;
  const last = ready.find((r) => doneBy(r) === id)?.outcome;
  if (last) return tile(last.state === 'not_done' ? 'notDone' : 'done', last.title);
  // The newest draft that has an answer to one of its questions.
  const its = new Map((places ?? []).filter((x) => x.bot === id && x.state === 'decided').map((x) => [x.id, x.at]));
  const draft = currentOf(made ?? [], hasText).sort((a, b) => b.at - a.at).find((m) => !m.stale && m.restsOn.some((x) => (its.get(x) ?? Infinity) <= m.at));
  if (draft) return tile(draft.seen ? 'rest' : 'draft', draft.title);
  return tile('rest');
}

/** The open Bot has nothing more, and another one asks. */
export function NextBot({ tile, onChoose }: { tile: BotTile; onChoose: (bot: string) => void }) {
  const t = useStrings(strings);
  return (
    <div className={s.next}>
      <span data-literal="">{tile.title ? t('nextAsksWhat', { bot: tile.name, title: tile.title }) : t('nextAsks', { bot: tile.name })}</span>
      <Button variant="primary" literal onPress={() => onChoose(tile.id)}>{t('next', { bot: tile.name })}</Button>
    </div>
  );
}

/** From a Bot's question to its other places. */
export function BotPlaces({ botKey, bot, back }: { botKey: string; bot: string; back: string }) {
  const t = useStrings(strings);
  return (
    <nav className={s.places} aria-label={t('places', { bot })}>
      <Link href={`${botLinks.item(botKey)}${back}`}>{t('chat')}</Link>
      <Link href={`${botLinks.tab(botKey, 'work')}${back}`}>{t('tasks')}</Link>
      <Link href={`${botLinks.tab(botKey, 'files')}${back}`}>{t('files')}</Link>
    </nav>
  );
}

// ── what was made ─────────────────────────────────────────────────────────────────
type Item = { key: string; title: string; made: Made; ready?: undefined } | { key: string; title: string; ready: Ready; made?: undefined };

/** What the Bots finished, the newest first, then the Feed's own drafts. One that failed stands behind those that can be looked at, and
 *  among those already looked at a page goes before a text: it says more at a glance. */
export function itemsOf(ready: readonly Ready[], made: readonly Made[] | undefined): Item[] {
  const rank = (m: Made): number => (!hasText(m) ? 0 : !m.seen ? 3 : m.kind === 'page' ? 2 : 1);
  const drafts = currentOf(made ?? [], canOpen).sort((a, b) => rank(b) - rank(a) || b.at - a.at);
  return [
    ...ready.map((r): Item => ({ key: `${r.card}.${r.outcome.point}.${r.file}`, title: r.name || r.outcome.title, ready: r })),
    ...drafts.map((m): Item => ({ key: m.id, title: m.title, made: m })),
  ];
}

const when = (at: number): string => (new Date(at).toDateString() === new Date().toDateString() ? formatTime(at) : formatDateTime(at));

export interface MadeOfProps {
  feed: Feed;
  made: readonly Made[] | undefined;
  /** The list could not be read. That is not "nothing made": its window says why, and tries again. */
  unread?: boolean;
  ready: readonly Ready[];
  places: readonly Place[] | undefined;
  running: readonly Working[];
  /** The last answers of this visit, the newest first. */
  answers: readonly TrailRow[];
  /** The same, and before the first one of this visit the newest from the Map: what stands here while nothing was made of them. */
  known: readonly TrailRow[];
  /** What the open Bot asks after this. */
  ahead: readonly { id: string; title: string }[];
  /** The open Bot; null: the Feed itself. */
  bot: string | null;
  onAll: () => void;
  onOpen: (made: string) => void;
  onReady: (ready: Ready) => void;
  onFolder: () => void;
}

export function MadeOf({ feed, made, unread = false, ready, places, running, answers, known, ahead, bot, onAll, onOpen, onReady, onFolder }: MadeOfProps) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const items = itemsOf(ready, made);
  const [first, ...others] = items;
  const job = running.find((w) => w.kind === 'draft');
  const open = (x: Item): void => { if (x.ready) onReady(x.ready); else onOpen(x.made.id); };
  /** Answers were given and no draft came of them: then those stand here, never "Nothing made yet". */
  const isTold = !first && !unread && !job && known.length > 0;
  const title = isTold ? p('desk.answers') : t('made');
  return (
    <section className={s.made} aria-label={title} data-feed-made="">
      <div className={s.madeHead}>
        <h2 className={s.madeTitle}>{title}</h2>
        {items.length > 1 && <Button size="sm" literal chip={false} onPress={onAll}>{t('all',{ count: items.length })}</Button>}
        {feed.folder && <span className={s.folder}><TextButton literal shrink onPress={onFolder}>{t('folder', { folder: feed.folder })}</TextButton></span>}
      </div>
      {first ? (
        <>
          <Cause item={first} places={places} job={job} answers={answers} />
          <Large key={first.key} feed={feed} item={first} onOpen={() => open(first)} />
          {others.length > 0 && (
            <div className={s.small}>
              {others.slice(0, 3).map((x) => <Small key={x.key} item={x} onOpen={() => open(x)} />)}
            </div>
          )}
        </>
      ) : unread && !job ? (
        <div className={s.none} data-feed-unread="">
          <strong>{t('unread')}</strong>
          <span><Button size="sm" chip={false} onPress={onAll}>{t('open')}</Button></span>
        </div>
      ) : (
        <>
          {!isTold && (
            <div className={s.none} data-low={ahead.length > 0 ? '' : undefined}>
              {bot !== null && <span className={s.figure}><Figure name={bot} /></span>}
              <strong>{job ? t('making', { title: job.title }) : t('none')}</strong>
              {!job && <span>{t('noneText')}</span>}
            </div>
          )}
          {(isTold || ahead.length > 0) && <Told rows={isTold ? known : []} ahead={ahead} />}
        </>
      )}
    </section>
  );
}

/** As high as a row of two lines, a row of one, and the word over the rows with the space around it. */
const [ROW, LINE, HEAD] = [56, 44, 40];
/** The last answers with what became of each, then what the Bot asks next: whole rows, as many as there is room for. */
function Told({ rows, ahead }: { rows: readonly TrailRow[]; ahead: MadeOfProps['ahead'] }) {
  const p = useStrings(pageStrings);
  const box = useRef<HTMLDivElement>(null);
  const { h } = useBox(box);
  const own = h > 0 ? Math.floor(h / ROW) : rows.length;
  const left = h - Math.min(rows.length, own) * ROW - HEAD;
  const next = ahead.slice(0, h > 0 ? Math.max(0, Math.floor(left / LINE)) : ahead.length);
  return (
    <div ref={box} className={s.told}>
      {rows.length > 0 && <Rows label={p('desk.answers')}>{rows.slice(0, own).map((r) => <ThingRow key={r.key} name={r.value} line={r.question} end={r.state && <StateWord {...r.state} />} onPress={r.onPress} />)}</Rows>}
      {next.length > 0 && (
        <>
          <h3>{p('desk.ahead')}</h3>
          <Rows label={p('desk.ahead')}>{next.map((c) => <ThingRow key={c.id} name={c.title} />)}</Rows>
        </>
      )}
    </div>
  );
}

/** On a phone: the last answer and what became of it, in one place under the question. A press opens the thing itself. */
export function MadeLine({ made, ready, places, running, answers, known, onOpen, onReady }: Pick<MadeOfProps, 'made' | 'ready' | 'places' | 'running' | 'answers' | 'known' | 'onOpen' | 'onReady'>) {
  const t = useStrings(strings);
  const [first] = itemsOf(ready, made);
  const [last] = known;
  if (!first) return last ? (
    <section className={s.strip} aria-label={t('you', { answer: last.value })} data-feed-told="">
      <p className={s.cause}><b data-literal=""><Said>{t('you', { answer: last.value })}</Said></b><span data-literal="">{last.question}</span></p>
      {last.state && <StateWord {...last.state} />}
    </section>
  ) : null;
  return (
    <section className={s.strip} aria-label={t('made')} data-feed-made="">
      <div className={s.stripWords}>
        <Cause item={first} places={places} job={running.find((w) => w.kind === 'draft')} answers={answers} />
        <span className={s.stripTitle} data-literal="">{first.title}</span>
      </div>
      <Button size="sm" chip={false} aria-label={t('openWhat', { title: first.title })} onPress={() => { if (first.ready) onReady(first.ready); else onOpen(first.made.id); }}>{t('open')}</Button>
    </section>
  );
}

/** One answer and what became of it, right over the thing itself. */
function Cause({ item, places, job, answers }: { item: Item; places: readonly Place[] | undefined; job: Working | undefined; answers: readonly TrailRow[] }) {
  const t = useStrings(strings);
  const line = (answer: string, became: ReactNode): ReactNode => (
    <p className={s.cause} role="status" /* reason: what the last answer changed; it is read out as it changes */ data-feed-cause="">
      <b data-literal=""><Said>{t('you', { answer })}</Said></b><span data-literal="">{became}</span>
    </p>
  );
  const last = answers.find((x) => x.question !== '');
  // The answer of a moment ago goes first: where it is now.
  if (last && job) return line(last.value, t('goes', { title: job.title }));
  if (last?.state && item.ready?.outcome.question !== last.question) return line(last.value, last.state.label);
  if (item.ready) return item.ready.outcome.value ? line(item.ready.outcome.value, item.ready.outcome.title) : null;
  const { made } = item;
  const from = (places ?? []).filter((x) => made.restsOn.includes(x.id) && x.state === 'decided' && x.value !== '').sort((a, b) => b.at - a.at)[0];
  if (!from) return null;
  return line(saidShort(from), made.stale || from.at > made.at ? t('notYet', { title: made.title }) : t('in', { title: made.title, time: when(made.at) }));
}

function Large({ feed, item, onOpen }: { feed: Feed; item: Item; onOpen: () => void }) {
  return item.ready ? <LargeReady feed={feed.id} ready={item.ready} title={item.title} onOpen={onOpen} /> : <LargeDraft feed={feed.id} made={item.made} onOpen={onOpen} />;
}
function LargeReady({ feed, ready, title, onOpen }: { feed: string; ready: Ready; title: string; onOpen: () => void }) {
  return <Framed title={title} line={ready.outcome.files[ready.file]?.path ?? ''} thing={useReady(feed, ready)} onOpen={onOpen} />;
}
function LargeDraft({ feed, made, onOpen }: { feed: string; made: Made; onOpen: () => void }) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const has = hasText(made);
  const read = useContent(feed, made.id, has);
  const line = has ? t('draft', { time: when(made.at) }) : p(MADE[made.state]);
  if (!has) return <div className={s.none}><strong data-literal="">{made.title}</strong><span data-literal="">{made.why || line}</span><Button size="sm" chip={false} onPress={onOpen}>{t('again')}</Button></div>;
  if (read.isError && !read.data) return <ErrorState size="sm" title={p('made.failed')} error={read.error} onRetry={() => void read.refetch()} />;
  const text = read.data?.content ?? '';
  return <Framed title={made.title} line={line} thing={read.data ? { kind: made.kind === 'page' ? 'page' : 'text', text } : undefined} onOpen={onOpen} />;
}
/** `thing` undefined: it is being read. null: there is nothing to show of it. */
function Framed({ title, line, thing, onOpen }: { title: string; line: string; thing: Thing | null | undefined; onOpen: () => void }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div className={s.large}>
      <div ref={box} className={s.frame}>{thing ? <Real show={thing} onOpen={onOpen} /> : thing === undefined ? <Skeleton variant="card" /> : null}</div>
      <div className={s.under}>
        <span className={s.underWords}><b data-literal="">{title}</b><span data-literal="">{line}</span></span>
        <Button size="sm" chip={false} aria-label={t('openWhat', { title })} onPress={onOpen}>{t('open')}</Button>
      </div>
    </div>
  );
}

function Small({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const line = item.ready ? item.ready.outcome.files[item.ready.file]?.path ?? '' : hasText(item.made) ? t('draft', { time: when(item.made.at) }) : p(MADE[item.made.state]);
  return (
    <PressWords className={s.thing} onPress={onOpen}>
      <PixelSign name={item.made?.kind === 'page' ? 'web' : 'list'} size={20} />
      <span className={s.thingWords}><b data-literal="">{item.title}</b><span data-literal="">{line}</span></span>
    </PressWords>
  );
}
