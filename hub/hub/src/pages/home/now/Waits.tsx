// What waits for the person, each thing once and by its name, with the one press that settles it. A line that comes or goes under the hand
// does not put another one's button there, and the focus of a line that was settled goes to the next one.
import { Button, ComputerLink, ComputerWait, LinkButton, PixelSign, Skeleton, SR_ONLY, useShellData, useStringParts, useStrings, type PixelSignName } from '@kit';
import { hostEnv } from '@core';
import { Face } from '@kit/chat/Face';
import { ComputerSign } from '@kit/data/ComputerSign';
import { Steady } from '@kit/hold';
import { Suspense, useContext, useLayoutEffect, useRef, useState, type FocusEvent } from 'react';
import { AnswerHere } from '../../bots/links';
import type { Overview } from '../data';
import { contextState, noticeItem, survivorAfter, whoItem, type NeedItem, type NeedKey, type NewVersion, type Waiting } from '../logic';
import { QuietRows } from '../parts/contributions';
import { visibleHeaderControl } from '../parts/focus';
import { useNeedAction, useNeedNote, useNeedSentence, useNeedsTitle } from '../parts/needsWords';
import { stillAsked, useVersionItems, type VersionItem } from '../parts/useVersions';
import { Later, useVersionRestart, VersionsEnd } from '../parts/VersionEnd';
import homeStrings from '../strings.en.json';
import type { Facts, Talk } from './facts';
import { At, Few, Here, isCode, Line, Sect, Tile, useHigh } from './pieces';
import strings from './strings.en.json';
import s from './now.module.css';

/** One thing that waits. Its key is the thing's own, so its line stays the same one when those above it are settled. */
export interface Wait {
  readonly key: string;
  readonly item: NeedItem;
  /** Whose program the chat runs in, for its face. */
  readonly provider?: Talk['provider'];
  /** The computer it is on; none: it belongs to the account. */
  readonly home?: string;
  /** A chat that asks, whose name is still being read: a quiet line stands in its place, with nothing to press. */
  readonly soon?: boolean;
}

/** Everything that waits, each by its name: "2 more need you" gives way to those it counted (`all`: the Bots and chats that wait). What
 *  is left of it are Bots and chats of a computer that has said how many wait, not yet who. */
export function useWaits(ov: Overview, items: readonly NeedItem[], all: readonly Waiting[], facts: Facts): Wait[] {
  const { waitingChats = [], needNotices = [], counting } = useShellData();
  const told = new Set<string>(items.map((i) => i.key));
  const whole = items.flatMap((i): NeedItem[] => {
    if (i.key !== 'others') return [i];
    const named = [...all.map(whoItem), ...needNotices.map(noticeItem)].filter((x) => !told.has(x.key));
    const count = i.count - named.length;
    return count > 0 ? [...named, { ...i, count }] : named;
  });
  const lines = whole.map((item): Wait => {
    const { who } = item;
    const talk = who && facts.talks.find((x) => x.ref === who.id && (!who.on || x.computer === who.on));
    const home = !who ? ov.computers.find((c) => c.handle === item.handle)?.id : talk?.computer ?? who.on ?? (who.kind === 'bot' ? who.id.split('~')[0] : waitingChats.find((c) => `${c.realm}/${c.sid}` === who.id)?.id);
    // What asks is known before the list with its name. Once every list has answered, or was waited for long enough, it is just "A chat".
    const soon = who?.kind === 'chat' && who.name === '' && !talk && counting === true;
    return { key: item.key, item, ...(talk?.provider ? { provider: talk.provider } : {}), ...(home ? { home } : {}), ...(soon ? { soon } : {}) };
  });
  // The most urgent first: what has failed or stops by itself, then who waits for an answer, then the rest, each in its own order.
  return [...lines.filter((w) => STOPS.has(w.key)), ...lines.filter((w) => w.item.who), ...lines.filter((w) => !w.item.who && !STOPS.has(w.key))];
}

/** A computer that has to restart for its update, one that needs a look, a full disk, a payment that is due: with these the Bots on it
 *  stop too, or not everything of them works. */
const STOPS: ReadonlySet<string> = new Set<NeedKey>(['version', 'computers', 'room', 'due', 'due:also']);

/** How many things wait: the number of the part and of the menu. What a Bot reported is news, it waits for nobody. */
export const countOf = (waits: readonly Wait[]): number => waits.reduce((n, w) => n + (w.key === 'reports' ? 0 : w.item.count), 0);

/** Said once to who hears the page, whenever it changes: what waits, in its order. A name alone says nothing, nor does a payment. */
export function Spoken({ items }: { items: readonly NeedItem[] }) {
  const sentence = useNeedSentence();
  const note = useNeedNote();
  const said = items.map(stillAsked).filter((i) => i !== null).map((i) =>(i.who || i.key.startsWith('due') ? `${sentence(i)}: ${note(i)}` : sentence(i)));
  return <span className={SR_ONLY} role="status" aria-live="polite">{said.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ')}</span>;
}

/** The lines before "Show 3 more". */
const LINES = 5;
/** Beside the panel, which is higher than five of them; and in a high window (pieces.tsx useHigh). */
const DESK_LINES = 8;
const HIGH_LINES = 11;
/** So many lines the Feed draws of its own at most (feed/widget.tsx); they count among those. */
const FEEDS = 3;
/** The button of a list that shows only its first lines (pieces.tsx Few). */
const MORE = 'button[aria-expanded]';

/** Calls `then` whenever other lines are drawn. It stands with them in Steady, which keeps the old ones between press and click: outside
 *  it the call would come while they still stand there, and not again when they go. */
function Drawn({ keys, then }: { keys: string; then: () => void }) {
  // keys is the identity of the lines; `then` reads them through it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(then, [keys]);
  return null;
}

/** The part of the page. `feeds`: what the Feed asks. It stays without a line too, unseen and without its title: what the Feed asks is
 *  read in it, and the focus of its last line has to go somewhere. */
export function WaitsPart({ waits, feeds, ov, desk = false }: { waits: readonly Wait[]; feeds: number; ov: Pick<Overview, 'computers'>; /** It is the main column, with the panel beside it. */ desk?: boolean }) {
  const h = useStrings(homeStrings);
  const news = useNeedsTitle(waits.map((w) => w.item));
  const high = useHigh();
  const count = countOf(waits) + feeds, none = waits.length + feeds === 0;
  const root = useRef<HTMLDivElement>(null);
  const held = useRef<{ key: string; order: string[] } | null>(null);
  /** The line whose question stands open under it: one at a time. */
  const [asked, setAsked] = useState('');
  const follow = () => {
    const was = held.current;
    // Asked of the page: a line can also have gone behind "3 more", and that button goes when the list is short enough.
    if (!was || root.current?.querySelector(was.key ? `[data-need="${CSS.escape(was.key)}"]` : MORE)) return;
    held.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    // Only a line that has something to press can take it: its button (pieces.tsx Line), not a name in its words that is a link too.
    const action = (key: string) => root.current?.querySelector<HTMLElement>(`[data-need="${CSS.escape(key)}"] [data-act] :is(a[href], button)`) ?? null;
    const drawn = waits.map((w) => w.key).filter((k) => action(k));
    const next = was.key ? survivorAfter(was.order, was.key, drawn) : drawn.at(-1);
    (next ? action(next) : visibleHeaderControl())?.focus();
  };
  const onFocus = (e: FocusEvent) => {
    const at = e.target as HTMLElement;
    const key = at.closest<HTMLElement>('[data-need]')?.dataset.need ?? (at.closest(MORE) ? '' : undefined);
    held.current = key === undefined ? null : { key, order: waits.map((w) => w.key) };
  };
  const onBlur = (e: FocusEvent) => {
    // Focus that leaves the part (not lost with a removed line) forgets it.
    if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) held.current = null;
  };
  return (
    <div ref={root} className={s.waits} hidden={none} onFocus={onFocus} onBlur={onBlur}>
      <Sect lit={count > 0} title={none ? undefined : feeds > 0 ? h('needs.title') : news} count={count}>
        <Steady>
          <Few most={(!desk ? LINES : high ? HIGH_LINES : DESK_LINES) - Math.min(feeds, FEEDS)} last={<QuietRows />}>{waits.map((w) => <WaitLine key={w.key} wait={w} ov={ov} open={asked === w.key} onOpen={() => setAsked(asked === w.key ? '' : w.key)} />)}</Few>
          <Drawn keys={waits.map((w) => w.key).join()} then={follow} />
        </Steady>
      </Sect>
    </div>
  );
}

const signOf = (item: NeedItem): PixelSignName =>
  item.who || item.key === 'chats' ? 'chat' : item.key === 'computers' || item.key === 'room' || item.key === 'version' ? 'computer' : item.key.startsWith('due') ? 'wallet' : item.own?.sign ?? 'signal';

/** A sentence without its last stop and its capitals: whether two of them say the same. */
const bare = (x: string): string => x.trim().replace(/[.!?。]$/, '').toLocaleLowerCase();

function WaitLine(p: { wait: Wait; ov: Pick<Overview, 'computers'>; open: boolean; onOpen: () => void }) {
  return p.wait.item.versions?.length ? <VersionLines item={p.wait.item} /> : <AskLine {...p} />;
}

/** By its computer: the restart that was pressed belongs to one of them. */
function VersionLines({ item }: { item: NeedItem }) {
  return <>{useVersionItems(item).map((x) => x.several ?<VersionsLine key="several" item={x} of={x.versions!} /> : <VersionLine key={x.versions![0]!.id} item={x} of={x.versions![0]!} />)}</>;
}

/** A new version for one computer: Restart asks first, and once it is pressed the computer at work takes the line's place. */
function VersionLine({ item, of }: { item: NeedItem; of: NewVersion }) {
  const { computers } = useShellData();
  const says = useVersionRestart(of);
  const name = useNeedSentence()(item), note = useNeedNote()(item);
  if (says.wait) return <li className={s.waiting} data-need={item.key}><ComputerWait form="line" name={of.name} wait={says.wait} action={says.wayOut} /></li>;
  const line = says.at === 'ask' ? note : says.line;
  return (
    <Line
      need={item.key} tone="waits" name={name} title={name} says={line} ours whole tip={line ?? undefined}
      mark={<ComputerSign color={computers.find((c) => c.id === of.id)?.color} size={24} />}
      end={<span className={s.two}>{says.at === 'ask' && <Later of={[of]} name={name} />}{says.action}</span>}
    />
  );
}

/** For several: which of them restart is ticked in the window of the Computers page. */
function VersionsLine({ item, of }: { item: VersionItem; of: readonly NewVersion[] }) {
  const name = useNeedSentence()(item), note = useNeedNote()(item);
  return (
    <Line
      need={item.key} tone="waits" name={name} title={name} says={note} ours whole tip={note}
      mark={<Tile><PixelSign name={signOf(item)} size={22} /></Tile>}
      end={<span className={s.two}><VersionsEnd of={of} name={name} next={item.next} /></span>}
    />
  );
}

/** A Bot or a chat that asks is answered here, under its line; its name leads to the conversation. */
function AskLine({ wait: { item, provider, home, soon }, ov, open, onOpen }: { wait: Wait; ov: Pick<Overview, 'computers'>; open: boolean; onOpen: () => void }) {
  const np = useStringParts(strings);
  const h = useStrings(homeStrings);
  const { computers: colors } = useShellData();
  const here = useContext(Here);
  // A Bot asks in its own words; of a chat, and of what says nothing else, the grey line says where it is.
  const there = item.who && (home !== here || item.who.kind !== 'bot') ? ov.computers.find((c) => c.id === home)?.name : undefined;
  const far = item.who?.elsewhere;
  const near = there ? np('on', { name: <At name={there} id={home} /> }) : undefined;
  const on = far ? <>{near}{near && ' '}{h('needs.scope.realm', { realm: far })}</> : near;
  const tp = useStringParts(homeStrings);
  const sentence = useNeedSentence();
  const note = useNeedNote();
  const action = useNeedAction(item);
  // What waits in another realm is not read here, so its press leads to its own page and takes the Hub to that realm.
  const spot = hostEnv().browserPage === true && !!action && item.who?.why === 'answer' && !far;
  // "ember needs a look" alone does not say what is wrong: the word for its state does, where there is a plainer one.
  const ill = item.key === 'computers' && item.name ? ov.computers.find((c) => c.handle === item.handle)?.displayState : undefined;
  // A single computer is shown by its own sign, in its colour.
  const one = item.key === 'computers' && item.name ? ov.computers.find((c) => c.handle === item.handle)?.id : undefined;
  const name = sentence(item), noted = item.key === 'changes' ? h('needs.changes.body', { count: item.count }) : ill && ill !== 'attention' ? h(contextState(ill).key) : note(item);
  // A chat that waits has nothing to say but that, and its button says it; a note that only says its title again is not said twice.
  const says = (item.who && item.who.kind !== 'bot') || !noted || bare(noted) === bare(name) ? undefined : noted;
  if (soon) return <Line need={item.key} tone="waits" name={name} named={<span className={s.soonName}><span className={SR_ONLY}>{name}</span></span>} where={on} mark={<Tile><PixelSign name={signOf(item)} size={22} /></Tile>} />;
  return (
    <Line
      need={item.key} tone="waits" name={name} href={action?.href}
      title={item.key === 'computers' && item.name ? tp('needs.computer', { name: <ComputerLink variant="quiet" sign={false} dots={false} name={item.name} {...(item.handle ? { handle: item.handle } : {})} /> }) : undefined}
      where={on ?? (item.scope === 'account' ? h('needs.scope.account') : undefined)} says={says} ours={!item.who && !item.key.startsWith('notice:')} tip={says} code={isCode(says)} whole={STOPS.has(item.key)}
      mark={item.who?.kind === 'bot' ? <Face kind="bot" size={32} name={item.who.name} state="needs" /> : provider ? <Face kind="agent" size={32} provider={provider} state="needs" /> : one ? <ComputerSign color={colors.find((c) => c.id === one)?.color} size={24} /> : <Tile><PixelSign name={signOf(item)} size={22} /></Tile>}
      below={spot && open && <Suspense fallback={<Skeleton rows={3} />}><AnswerHere who={item.who!.id} on={item.who!.on} /></Suspense>}
      end={spot ? <Button variant="secondary" size="xs" aria-expanded={open} aria-label={`${action!.label}: ${item.who!.name}`} onPress={onOpen}>{action!.label}</Button> : action && <LinkButton variant="secondary" size="xs" href={action.href} {...(item.who?.name ? { 'aria-label': `${action.label}: ${item.who.name}` } : {})}>{action.label}</LinkButton>}
    />
  );
}
