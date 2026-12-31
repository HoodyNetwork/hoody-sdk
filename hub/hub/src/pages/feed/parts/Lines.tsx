// The lines around the card: the head and the tabs of a wide page, the one top line of a phone, the note below the card
// (what the last answer led to) and the line that says what runs or stands still now.
import { ActionMenu, Button, IconButton, Link, TextButton, Tooltip, hubLanguage, hubLocale, useNow, useRowFit, useStringParts, useStrings, type MenuEntry, type RowNeed } from '@kit';
import { PageLead } from '../../../kit/look';
import { useRef, type ReactElement, type ReactNode } from 'react';
import { dayName, type Last } from '../away';
import { sinceThen } from '../back';
import { useChecksOut } from '../checksOut';
import { useNewFeeds, type At } from '../data';
import type { DeckState, Outgoing, Press, Seen } from '../deck';
import { links, type FeedSheet } from '../links';
import { money } from '../money';
import { ledLine } from '../led';
import { useMended } from '../mended';
import { useLines, useRoom } from '../room';
import { useService } from '../service';
import { LAST, VIA, WISHES, backKey, botWorks, oneStop, saidShort, untilWhen, type Key } from '../words';
import { newestOf } from '../stage';
import type { Feed, Item, Made, Place, Problem, Undone } from '../types';
import { hasNewer, newestFor } from '../versions';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { BetaTag } from './BetaTag';
import d from './Desk.module.css';
import first from './First.strings.en.json';
import { useBegunActions, useFeedMenu, type FeedGone } from './SettingsSheet';
import { useNotice } from './notices';
import { Said } from './Said';
import tips from './Tips.strings.en.json';

// ── a wide page: its name, what counts for the whole Feed, one tab per Feed ─────────

export interface HeadProps {
  at: At;
  onGone: FeedGone;
  onClear?: (drop: boolean) => void;
  busy?: boolean;
  canReset?: boolean;
  /** Something is there to be thrown away, or there is a place to go back to. */
  canDrop?: boolean;
  feeds: readonly Feed[];
  current: string;
  onFeed: (id: string) => void;
  /** `bot`: goes on with the new Feed that is begun for this Bot. */
  onNewFeed: (bot?: string) => void;
  /** The new Feed whose questions are open, by the Bot it is begun for ('' for none). */
  making?: string;
  children?: ReactNode;
}

/** Before a Bot's id: the new Feed that is begun for it. */
const MAKING = '~new~';

/** The head of a Feed that is not started, as that of one that runs: the other Feeds are behind its name, for below it the Bots are the
 *  tabs, and two rows of tabs would say nothing about which belongs to which. */
export function Head({ at, onGone, onClear, busy, canReset, canDrop, feeds, current, onFeed, onNewFeed, making, children }: HeadProps) {
  const t = useStrings(strings);
  const tf = useStrings(first);
  const { begun, clear } = useBegunActions(at);
  const news = making === undefined || begun.some((b) => b.bot === making) ? begun : [...begun, { bot: making, said: [] }];
  const { rows, dialog } = useFeedMenu(at, onGone, feeds);
  const open = feeds.find((f) => f.id === current);
  const works = open !== undefined && botWorks(open);
  const menu = (id: string): MenuEntry[] => {
    const feed = feeds.find((f) => f.id === id);
    if (feed) return rows(feed);
    const item = news.find((b) => `${MAKING}${b.bot}` === id);
    if (!item) return [];
    const reset = (drop: boolean): void => {
      if (item.bot === making) onClear?.(drop);
      else {
        clear(item.bot);
        if (!drop) onNewFeed(item.bot);
      }
    };
    const locked = item.bot === making && !!busy;
    return [
      { id: 'restart', label: t('set.over'), icon: 'reload', isDisabled: locked || (item.bot === making && !canReset), onAction: () => reset(false) },
      { id: 'drop', label: tf('drop'), icon: 'trash', isDisabled: locked || (item.bot === making && !canDrop), onAction: () => reset(true) },
    ];
  };
  const here = making === undefined ? current : `${MAKING}${making}`;
  const name = making === undefined ? open?.name ?? '' : t('top.newFeed');
  const entries = menu(here);
  const others: MenuEntry[] = [
    ...feeds.filter((f) => f.id !== here).map((f): MenuEntry => ({
      id: f.id, label: f.name, icon: 'page-feed', onAction: () => onFeed(f.id),
      ...(f.state === 'new' ? { description: t('top.notStarted') } : f.counts.waiting > 0 ? { description: t('top.waits', { count: f.counts.waiting }) } : {}),
    })),
    ...news.filter((b) => b.bot !== making).map(({ bot, said }): MenuEntry => ({ id: `${MAKING}${bot}`, label: tf('begunNew', { n: said.length }), icon: 'plus', onAction: () => onNewFeed(bot) })),
    ...(making === undefined ? [{ id: 'new', label: tf('choose'), icon: 'plus', onAction: () => onNewFeed() } satisfies MenuEntry] : []),
  ];
  return (
    <>
      <PageLead
        title={t('title')} scene="feed"
        why={<>{!others.length && making === undefined && <span className={d.whose} data-literal="">{name}</span>}{t(works ? 'desk.lead' : 'desk.leadAlone')}<span className={d.beta}><BetaTag about={t('what')} /></span></>}
        more={(
          <>
            {children}
            {others.length > 0 && (
              <ActionMenu label={t('top.feeds')} items={others} placement="bottom end"
                trigger={<Button chip={false} literal={making === undefined} shrink iconEnd="chevron-down">{name}</Button>} />
            )}
            {entries.some((x) => x !== '-' && !('isDisabled' in x && x.isDisabled)) && (
              <ActionMenu label={t('set.more')} title={name} titleIsData={making === undefined} placement="bottom end" items={entries}
                trigger={<IconButton icon="dots" label={t('set.more')} />} />
            )}
          </>
        )}
      />
      {dialog}
    </>
  );
}

// ── a phone: one line ────────────────────────────────────────────────────────────

export interface TopLineProps {
  feed: Feed;
  /** "1 needs you"; null while nothing waits. */
  needs: ReactNode;
  /** How many made things there are to open, seen or not. */
  things: number;
  others: readonly Feed[];
  onSheet: (sheet: FeedSheet) => void;
  onFeed: (id: string) => void;
  /** `bot`: goes on with the new Feed that is begun for this Bot. */
  onNewFeed: (bot?: string) => void;
  /** Beside a Bot: a new Feed is begun for it, and only that one is named here. */
  forBot?: string | undefined;
  onPause: () => void;
  onGoOn: () => void;
}

/** So much of a Feed's name is always read, in pixels, before a word stands after it. */
const NAME_LEAST = 88;
const nameNeed: RowNeed = (el) => {
  const words = [...el.querySelectorAll<HTMLElement>('[data-shrink] > *')];
  return el.scrollWidth + Math.max(0, ...words.map((x) => Math.min(x.scrollWidth, NAME_LEAST) - x.clientWidth));
};

export function TopLine({ feed, needs, things, others, onSheet, onFeed, onNewFeed, forBot, onPause, onGoOn }: TopLineProps) {
  const t = useStrings(strings);
  const tf = useStrings(first);
  const begun = useNewFeeds().filter((b) => forBot === undefined || b.bot === forBot);
  const tip = useStrings(tips);
  // "1 needs you" on a small phone leaves the name little room: then the name keeps all of it. The menu says BETA there too.
  const name = useRef<HTMLSpanElement>(null);
  const roomy = useRowFit(name, 1, feed.name, true, nameNeed) === 0;
  const fresh = feed.counts.new;
  const items: MenuEntry[] = [
    { id: 'map', label: t('top.map'), icon: 'board', onAction: () => onSheet('map') },
    { id: 'made', label: fresh > 0 ? t('top.madeNew', { count: fresh }) : t('top.made'), icon: 'file', onAction: () => onSheet('made') },
    { id: 'learned', label: t('top.learned'), icon: 'check', onAction: () => onSheet('learned') },
    { id: 'settings', label: t('top.settings'), icon: 'settings', onAction: () => onSheet('settings') },
    '-',
    ...others.map((f): MenuEntry => ({ id: `feed-${f.id}`, label: f.name, icon: 'page-feed', onAction: () => onFeed(f.id) })),
    ...begun.map(({ bot, said }): MenuEntry => ({ id: `begun-${bot}`, label: tf('begunNew', { n: said.length }), icon: 'plus', onAction: () => onNewFeed(bot) })),
    ...(begun.some((b) => b.bot === (forBot ?? '')) ? [] : [{ id: 'new', label: tf('choose'), icon: 'plus' as const, onAction: () => onNewFeed() }]),
    ...(needsStart(feed) ? [{ id: 'go-on', label: t('top.goOn'), icon: 'play' as const, onAction: onGoOn }]
      : feed.state === 'running' ? [{ id: 'pause', label: t('top.pause'), icon: 'pause' as const, onAction: onPause }] : []),
  ];
  return (
    <div className={s.top} role="group" data-bare-words="" aria-label={t('top.label')}>
      <span ref={name} className={s.name}>
        <ActionMenu label={t('top.menu', { name: feed.name })} about={{ name: feed.name, sign: 'feed' }} title={feed.name} titleIsData placement="bottom start" items={items} trigger={<Button variant="ghost" iconEnd="chevron-down" literal shrink aria-label={t('top.menu', { name: feed.name })}>{feed.name}</Button>} />
        {roomy && <BetaTag />}
      </span>
      {/* One of the two has room beside the name. How many of the things are new stands in the menu. */}
      {needs ?? (things > 0 && <Tooltip content={tip('things')} placement="bottom"><Button size="sm" chip={false} onPress={() => onSheet('made')}>{t('top.things', { count: things })}</Button></Tooltip>)}
      <Tooltip content={tip('improve')} placement="bottom"><Button size="sm" chip={false} onPress={() => onSheet('improve')}>{t('top.improve')}</Button></Tooltip>
    </div>
  );
}

// ── what stands still, and what runs ─────────────────────────────────────────────

/** What said that no question came counts only while no card is left. */
const ONLY_WITHOUT_CARDS: ReadonlySet<string> = new Set(['busy', 'ask_failed', 'nothing_new']);

/** It went out and came back: `notBefore` is set only then (deck.ts resend). */
const cameBack = (o: Outgoing): boolean => o.tries > 0 && o.notBefore > 0;

/** What the agent says is wrong. That the last question to the model failed counts only while no card is left: a card that
 *  came back here meanwhile (Undo) can be answered, and nothing is wrong then. */
export function problemNow(feed: Feed, { shown, stock }: Pick<DeckState, 'shown' | 'stock'>): Problem | null {
  const { problem } = feed;
  const waits = stock.length > 0 || (shown?.type === 'card' && shown.settled === null);
  return waits && problem !== null && ONLY_WITHOUT_CARDS.has(problem.code) ? null : problem;
}

/** The one line for what stands still now, and its way on; null while all goes on. No connection goes before all: nothing
 *  else can be known. An answer the agent refused for a reason that passes goes out again by itself, and that is said too. */
export function useStanding(of: StandingOf): Standing | null {
  const t = useStrings(strings);
  const { state } = of;
  const mended = useMended(of.feed);
  const service = useService(of.feed, of.backAgain === true);
  const now = useNow(of.feed.problem?.until != null, 30_000);
  const checks = useChecksOut(of.feed, t);
  const notice = useNotice(of.feed, { folder: of.onFolder ?? of.onSettings, level: of.onSettings });
  const count = state.stock.length + (state.shown?.type === 'card' ? 1 : 0);
  const answers = state.outbox.filter((o) => o.type === 'answer');
  if (!state.connected) return quiet(answers.length > 0 ? t('stand.offlineWaits', { count: answers.length }) : t('stand.offline', { count }));
  // Nothing stands still for it, so whatever does goes before it.
  const noChecks = checks && !checks.isRead ? quiet(`${checks.text} ${t('checks.skip')}`, <TextButton onPress={checks.done}>{t('checks.ok')}</TextButton>) : null;
  const goesOn = noChecks ?? (notice && quiet(notice.text, notice.button));
  const stands = whatStands(of, mended, count, now, t, service === null ? '' : t(VIA[service])) ?? (of.feed.state === 'running' ? goesOn : null);
  const refused = answers.filter(cameBack).length;
  if (refused === 0) return stands;
  const waits = t('stand.waiting', { count: refused });
  return stands ? { ...stands, more: [stands.more, waits].filter(Boolean).join(' ') } : { ...quiet(waits), isSentAgain: true };
}

export interface Standing {
  /** `stopped`: nothing new is written until somebody mends it. `paused`: the same, and nothing is wrong. `quiet`: it goes on by
   *  itself, or there is nothing to do. */
  look: 'stopped' | 'paused' | 'quiet';
  /** The sentence can include the way to the open questions. */
  words: string | ReactElement;
  /** The same for the smallest width, where the words can be longer than two lines. */
  short?: string;
  /** More about it, where there is room for it. */
  more: string;
  /** The one thing to do now: it mends the cause, or, once that is gone, lets the Feed go on. */
  button: ReactNode;
  /** The search belongs under the empty Feed, even when no questions remain on the Map. */
  search?: ReactNode;
  /** That button lets the Feed go on. Where it does not, "Go on" stands at the top of the page: a model that was changed before
   *  a reload is not known to this page, and a Feed that stands still never says Pause. */
  starts: boolean;
  /** All it says is that the agent did not take an answer yet, and that the answer goes out again. */
  isSentAgain?: true;
}
/** The Hub's signs of a state, one meaning each. */
export type Sign = 'works' | 'needs' | 'failed' | 'off' | 'soon' | 'unsure';
/** With a button only the person can mend it. What is quiet goes on by itself or has nothing to say. */
export const signOf = ({ look, button }: Standing): Sign | null => (look === 'paused' ? 'off' : look === 'quiet' ? null : button ? 'needs' : 'failed');
const quiet = (more: string, button: ReactNode = null): Standing => ({ look: 'quiet', words: '', more, button, starts: false });

interface StandingOf { feed: Feed; state: DeckState; busy: boolean; backAgain: boolean | null; onMap: () => void; onStart: () => void; onSettings: () => void; onSignIn: (() => void) | null; onNewFeed?: () => void;
  /** To the folder in the settings; `onSettings` goes to the model. */
  onFolder?: () => void;
  /** The Bot that still has something of the person's; '' where none has. */
  atWork?: string }

/** What the agent does not take up again by itself: the person mends it, or not, and says Go on. */
const NEEDS_START: ReadonlySet<string> = new Set(['used_up', 'signed_out', 'daily_limit', 'feed_model_missing', 'other']);
export const needsStart = (feed: Feed): boolean => feed.state === 'paused' || (feed.problem !== null && NEEDS_START.has(feed.problem.code));

/** What the agent allows a day where the person set no amount (`set.limit.autoHelp` names it). */
const LIMIT_USD = 0.5;

/** The number stays with its noun, wherever the row ends. */
const joined = (says: string): string => says.replace(/(\p{N}) (?=\p{L})/u, '$1\u00a0');

/** One button at a time: what mends the cause, and "Go on" only once that is gone, for before it the Feed would stop again at
 *  the same place. `service`: the name of the AI service it is about; '' where that is not known (service.ts). */
function whatStands({ feed, state, busy, backAgain, onMap, onStart, onSettings, onSignIn, onNewFeed, atWork }: StandingOf, mended: boolean, count: number, now: number, t: T, service: string): Standing | null {
  const problem = problemNow(feed, state);
  const press = (key: Key, run: () => void, isBusy = false): ReactNode => <Button size="sm" chip={false} busy={isBusy} onPress={run}>{t(key)}</Button>;
  const cards = count > 0 ? joined(t('stand.cards', { count })) : '';
  const goOn = press('stand.paused.do', onStart, busy);
  const stopped = (words: string, button: ReactNode, more = cards): Standing => ({ look: 'stopped', words, more, button, starts: button === goOn });
  const model = press('stand.model.do', onSettings);
  // The person's own pause goes before a trouble of the agent's: "Go on" ends it, and what is still wrong is said again then.
  if (feed.state === 'paused') return { look: 'paused', words: t('stand.paused'), more: [atWork ? t('stand.pausedWorks', { bot: atWork }) : '', cards].filter(Boolean).join(' '), button: goOn, starts: true };
  if (!problem) return null;
  const { code, until, message } = problem;
  // The agent does not look by itself whether the time it named is past.
  const isPast = until !== null && until <= now;
  const time = until === null ? '' : untilWhen(until, now);
  switch (code) {
    case 'used_up':
      if (isPast) return { ...stopped(service ? t('stand.namedUsedUpPast', { service, time }) : t('stand.usedUpPast', { time }), goOn), short: t('stand.mended') };
      if (mended) return stopped(t('stand.mended'), goOn);
      return until === null ? { ...stopped(service ? t('stand.namedUsedUp', { service }) : t('stand.usedUp'), model), short: t('stand.usedUpShort') }
        : { ...stopped(service ? t('stand.namedUsedUpUntil', { service, time }) : t('stand.usedUpUntil', { time }), model), short: t('stand.usedUpUntilShort', { time }) };
    case 'signed_out':
      // Nobody knows yet, for a moment: then nothing is said, rather than what was true before somebody signed in.
      if (backAgain === null) return stopped('', null, '');
      // Where the sign-ins cannot be opened from here, another model is the other way.
      return backAgain ? stopped(service ? t('stand.namedSignedIn', { service }) : t('stand.signedIn'), goOn) : stopped(service ? t('stand.namedSignedOut', { service }) : t('stand.signedOut'), onSignIn ? press('stand.signedOut.do', onSignIn) : model);
    case 'daily_limit': {
      if (mended || isPast) return stopped(t('stand.mended'), goOn);
      // No time stands there: the price of the model is not known, so no new day helps, and "Go on today" does not either.
      if (until === null) return stopped(t('stand.noPrice'), model, t('stand.noPriceMore'));
      const amount = feed.today.limitUsd ?? 0;
      // Each press allows the plain amount once more, and today's own holds what earlier presses allowed.
      const more = feed.settings.limit === 'amount' ? feed.settings.limitUsd : LIMIT_USD;
      const go = amount > 0 ? <Button size="sm" chip={false} busy={busy} onPress={onStart}>{t('stand.limit.doUpTo', { amount: money(more, t) })}</Button> : press('stand.limit.do', onStart, busy);
      return { ...stopped(amount > 0 ? t('stand.limit', { amount: money(amount, t) }) : t('stand.limitPlain'), go, [cards, botWorks(feed) ? t('stand.limitBots') : ''].filter(Boolean).join(' ')), short: t('stand.limitShort'), starts: true };
    }
    case 'feed_model_missing': return mended ? stopped(t('stand.mended'), goOn) : stopped(t('stand.model'), model);
    // Why is known to the agent alone, in English: that a sign-in is over, say, which no new try mends.
    case 'ask_failed': return stopped(t('stand.askFailed'), press('stand.askFailed.do', onStart, busy), message !== '' && hubLanguage() === 'en' ? message : cards);
    // The Map is full: trying again does not help, a new Feed does.
    case 'too_many': return stopped(t('stand.tooMany'), onNewFeed ? press('stand.tooMany.do', onNewFeed) : null, t('stand.tooManyMore'));
    case 'busy': return quiet(t('stand.busy'));
    // No failure: the model has nothing more to ask. The way on is the same call as Start.
    case 'nothing_new': {
      const { open } = feed.counts;
      return {
        ...quiet(''),
        words: open > 0 ? <OpenQuestions feed={feed.id} count={open} onMap={onMap} /> : '',
        search: <TextButton busy={busy} onPress={onStart}>{t('stand.nothingNew.do')}</TextButton>,
      };
    }
    // A trouble this page has no word for: nobody can say here what mends it, so trying again is the one way there is.
    case 'other': return stopped(message !== '' && hubLanguage() === 'en' ? message : t('stand.failed'), goOn);
  }
}

// A normal click opens the local sheet, also beside a Bot. A new tab has its own address.
// The translations keep the number with its noun with a no-break space, as joined does for plain text.
function OpenQuestions({ feed, count, onMap }: { feed: string; count: number; onMap: () => void }) {
  const t = useStrings(strings);
  const parts = useStringParts(strings);
  const map = (
    <span onClickCapture={(e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onMap();
    }}>
      <Link href={links.sheet(feed, 'map')} underlined>{t('stand.map')}</Link>
    </span>
  );
  return parts('stand.nothingNewOpen', { count, map });
}

/** What stands still: a dot, a few dark words and one framed button. More is said where two lines have room for it, and where
 *  they have none for the words either, their shortest form. Who hears the page hears all of it at every width. */
function Stands({ standing }: { standing: Standing }) {
  const { look, words, short, more, button } = standing;
  const sign = words || more ? signOf(standing) : null;
  const el = useRef<HTMLSpanElement>(null);
  /** 1: without what is more; 2: the shortest form. A quiet line goes on by itself and may be long. */
  const cut = useLines(el, look === 'quiet' ? 0 : short ? 2 : 1, `${typeof words === 'string' ? words : ''} ${more}`);
  return (
    <>
      {sign && <i className={s.standDot} data-sign={sign} aria-hidden="true" />}
      <span ref={el} className={s.standText}>
        {cut < 2 ? words : <><span aria-hidden="true">{short}</span><span className={s.srOnly}>{words}</span></>}
        {more && <span className={cut > 0 ? s.srOnly : s.standMore}>{words && ' '}{more}</span>}
      </span>
      {button}
    </>
  );
}

/** The same line where no work stands beside the question: below the card of a phone, or above a card that stands alone. */
export const StandLine = ({ standing }: { standing: Standing }) => (
  <div className={s.stand} data-look={standing.look} role="status" /* reason: why nothing new is being written, one line at the card; nothing of what was pressed failed */><Stands standing={standing} /></div>
);

/** On a wide page, above the work: what stands still, or what runs now by name; and the page there is, with the way to it.
 *  `first`: no draft stands below it, so it says what brings the first one. */
export function NowLine({ feed, standing, page, first, onOpen }: { feed: Feed; standing: ReturnType<typeof useStanding>; page: Made | undefined; first: boolean; onOpen: (made: string) => void }) {
  const t = useStrings(strings);
  const running = feed.working.map((w) => (w.kind === 'draft' ? w.title : t('now.cards'))).join(' · ');
  const nothing = first ? 'made.empty' : feed.counts.decided === 0 && feed.counts.new === 0 ? 'now.first' : 'now.nothing';
  return (
    <div className={s.now} data-look={standing?.look} role="status" /* reason: the one line under the card that names what is being written right now */>
      {standing ? <Stands standing={standing} /> : (
        <>
          {running !== '' && <i className={s.live} aria-hidden="true" />}
          <span className={s.nowText}>{running !== '' ? t('now.running', { names: running }) : page ? t('result.title', { title: page.title }) : t(nothing)}</span>
          {page && <Button size="sm" chip={false} aria-label={running === '' ? t('made.openWhat', { title: page.title }) : undefined} onPress={() => onOpen(page.id)}>{t(running === '' ? 'made.open' : 'now.openPage')}</Button>}
        </>
      )}
    </div>
  );
}

// ── the note below the card ──────────────────────────────────────────────────────

export interface NoteProps {
  feed: Feed;
  state: DeckState;
  /** The card one went back to. */
  before: Seen | undefined;
  /** It was skipped last and can be answered like the first time. */
  reopened: boolean;
  places: readonly Place[] | undefined;
  /** Whether Undo still works for the press with this key. */
  canUndo: (key: string | null) => boolean;
  onUndo: () => void;
  /** Take back what was answered for the person. */
  onUndoItem: (item: Item) => void;
  /** Decide a place anew; `text`: what was written there in one's own words. */
  onChange: (place: string, text?: string) => void;
  onMap: () => void;
  made: readonly Made[] | undefined;
  /** The last answer, when it was long ago as the page was opened: then its day stands with it. */
  last: Last | undefined;
  /** How many places are decided and how many are open. */
  counts: Feed['counts'];
  /** Make the things again that were made from an answer that was changed since. */
  again: { busy: boolean; run: (made: readonly Made[]) => void };
}

/** `what`: a small line over it that says what this is ("You decided: First line"). `strong` stands before the text, bold. */
interface NoteRow { key: string; what?: string; strong?: string; text?: string; action?: ReactNode; quiet?: boolean }

/** What the last answer led to, with Undo; else the last place decided, with Change. At most two rows, with little height one. */
export function Note(p: NoteProps) {
  const t = useStrings(strings);
  const { low } = useRoom();
  const all = p.before ? [backRow(p, p.before, t)] : noteRows(p, t);
  // With room for one row, an answer that was not taken comes before what the latest press led to: its words are nowhere else.
  const lost = low && !p.before && p.state.note?.type === 'dropped' ? all.find((r) => r.key === 'note') : undefined;
  const rows = lost ? [lost] : all.slice(0, low ? 1 : 2);
  return (
    <div className={s.note} data-feed-note="" role="status" /* reason: what the last press led to, with Undo beside it; it is read out, nothing failed */>
      {rows.map((r) => (
        <div key={r.key} className={s.noteRow} data-quiet={r.quiet ? '' : undefined} data-stands={r.key === 'last' ? '' : undefined}>
          <div className={s.noteText}>
            {r.what && <span className={s.noteWhat} data-literal=""><Said>{r.what}</Said></span>}
            <span className={s.noteWords}>
              {r.strong && <><b className={s.strong} data-literal=""><Said>{r.strong}</Said></b>{r.text && ' '}</>}
              {r.text && <span data-literal="">{r.text}</span>}
            </span>
          </div>
          {r.action}
        </div>
      ))}
    </div>
  );
}

/** What one can do about it: a small framed button, one look for all of them. */
const Act = ({ says, busy, onPress, children }: { says?: string; busy?: boolean; onPress: () => void; children: string }) => <Button size="sm" chip={false} aria-label={says} busy={busy} onPress={onPress}>{children}</Button>;

type T = ReturnType<typeof useStrings<typeof strings>>;

/** Where the press with this key was made: the card's place on the Map. */
const placeOfPress = (state: DeckState, places: readonly Place[] | undefined, key: string): Place | undefined => {
  const was = state.seen.find((x) => x.key === key)?.shown;
  return was?.type === 'card' && was.card.place ? places?.find((x) => x.id === was.card.place) : undefined;
};

/** What is said about the card one went back to, and the way to change it (back.ts: the place decides, not the press). */
function backRow({ places, reopened, canUndo, onUndo, onChange }: NoteProps, { press, shown, key }: Seen, t: T): NoteRow {
  const card = shown.type === 'card' ? shown.card : null;
  const place = card?.place ? places?.find((x) => x.id === card.place) : undefined;
  const since = card ? sinceThen(card, press, place, canUndo(key)) : 'same';
  const row = (text: string, action: 'back.change' | 'back.answerNow', run: (() => void) | null): NoteRow => ({ key: 'back', text, action: run && <Act onPress={run}>{t(action)}</Act> });
  const onMap = (text?: string) => (place ? () => onChange(place.id, text) : null);
  if (place && since === 'decided') return row(t(place.state === 'for_you' ? 'back.forYou' : 'back.decided', { value: saidShort(place) }), 'back.change', onMap());
  if (since === 'open') return row(t('back.open'), 'back.answerNow', onMap());
  if (press?.kind === 'skip') {
    // The agent takes no answer to a card skipped longer ago; its place on the Map takes one.
    return card?.kind === 'question' ? row(t('back.skipped'), 'back.answerNow', reopened ? null : onMap()) : row(t('back.passed'), 'back.change', null);
  }
  const mine = press?.kind === 'own' ? press.text : undefined;
  const answered = press?.kind === 'choice' || press?.kind === 'own';
  return row(t(mine === undefined ? backKey(press) : 'back.wrote', { value: press?.value ?? press?.text ?? '' }), 'back.change', canUndo(key) ? onUndo : answered ? onMap(mine) : null);
}

/** What is promised for a wish in one's own words. New ones "in a few seconds" only while they are being written; while
 *  nothing can be written it is kept, and the line that says what stands still has the reason (useStanding). */
function wishKey(feed: Feed, state: DeckState): 'line.readKept' | 'line.readNow' | 'line.read' {
  const problem = problemNow(feed, state);
  // "busy": the Feed asks again by itself, so new ones do follow.
  if (!state.connected || feed.state !== 'running' || (problem !== null && problem.code !== 'busy')) return 'line.readKept';
  return feed.working.some((x) => x.kind === 'cards') ? 'line.readNow' : 'line.read';
}
/** What the line says once a wish was taken. `preset`: the key of one of the ready ones, null for own words. */
export function wishWords(feed: Feed, state: DeckState, { text, preset }: { text: string; preset: string | null }, t: T): string {
  const ready = WISHES.find((w) => w.key === preset);
  return ready ? t('line.wish', { wish: lower(t(ready.key)) }) : t(wishKey(feed, state), { wish: text });
}

/** A message to a Bot that is still here: null once the agent took it, and for the moment it is on its way. */
function heldKey({ press, key }: { press: Press; key: string }, { outbox, connected }: DeckState): 'line.repairKept' | 'line.repairAgain' | null {
  const held = press.kind === 'repair' ? outbox.find((o) => o.type === 'answer' && o.key === key) : undefined;
  if (!held) return null;
  return !connected ? 'line.repairKept' : cameBack(held) ? 'line.repairAgain' : null;
}

function noteRows({ feed, state, places, canUndo, onUndo, onUndoItem, onChange, onMap, made, last: away, counts, again }: NoteProps, t: T): NoteRow[] {
  const { line, note, forYou } = state;
  const out: NoteRow[] = [];
  const undo = <Act onPress={onUndo}>{t('line.undo')}</Act>;
  /** What was made from what a place said before, and whether its new version is being written. */
  const outOfDate = (place: Place | undefined): readonly Made[] => (place ? (made ?? []).filter((m) => m.stale && m.restsOn.includes(place.id)) : []);
  const isWritten = (m: Made): boolean => newestFor(m.id, made ?? [])?.state === 'writing' || feed.working.some((w) => w.kind === 'draft' && w.made === m.id);
  /** The way on with those; the line below it says so once it was pressed. */
  const againFor = (place: Place | undefined): ReactNode => {
    // While the Feed is paused the agent makes nothing, and what has a newer version is dealt with.
    const old = feed.state === 'running' ? outOfDate(place).filter((m) => !hasNewer(m, made ?? []) && !isWritten(m)) : [];
    return old.length > 0 ? <Act busy={again.busy} onPress={() => again.run(old)}>{t('made.again')}</Act> : null;
  };
  const writtenFor = (place: Place | undefined): NoteRow[] => outOfDate(place).filter(isWritten).slice(0, 1).map((m) => ({ key: 'written', text: t('own.drafting', { title: m.title }), quiet: true }));
  if (line?.type === 'pressed') {
    const { press, items, cardKind, said, led, onlySuggested } = line;
    // One's own words can be long: what was taken from them is the place's value on the Map.
    const place = placeOfPress(state, places, line.key);
    const value = press.kind === 'own' && place?.state === 'decided' && place.value ? saidShort(place) : press.value ?? press.text ?? '';
    const { strong, text } = ledLine({ press, cardKind, items, led, onlySuggested, said, value }, t, hubLanguage() === 'en');
    // Not while something is written for this answer. An agent that says only the first part names what fell away before what
    // is out of date.
    const redo = led.some((x) => x.what === 'started' || x.what === 'waits') || (led.length > 0 && !led.some((x) => x.what === 'out_of_date' || x.what === 'fell_away')) ? null : againFor(place);
    const held = heldKey(line, state);
    // What the press began is finished by now: Undo beside "is being written" would throw a finished draft away unseen.
    const begun = led.find((x) => x.what === 'started' && x.title !== '');
    const done = begun && !feed.working.some((w) => w.title === begun.title) ? (made ?? []).find((m) => m.title === begun.title && m.state === 'draft' && !hasNewer(m, made ?? [])) : undefined;
    out.push({ key: 'line', ...(strong ? { strong, ...(place ? { what: t('line.decided', { question: place.question }) } : {}) } : {}), text: held ? t(held) : done ? t('result.title', { title: done.title }) : text, action: <>{redo}{line.undo && canUndo(line.key) && undo}</> });
    if (!led.some((x) => x.what === 'started' || x.what === 'waits')) out.push(...writtenFor(place));
  }
  if (line?.type === 'undone') out.push({ key: 'undone', strong: t('undone.plain'), text: undoneText(line.undone, line.all, t) });
  if (line?.type === 'wish') {
    out.push({ key: 'wish', text: wishWords(feed, state, line, t), ...(line.id !== '' ? { action: undo } : {}) });
  }
  if (note?.type === 'undone') out.push({ key: 'note', strong: t('undone.plain'), text: undoneText(note.undone, 0, t) });
  else if (note?.type === 'dropped' && note.open && places?.find((x) => x.id === note.open?.place)?.state === 'open') {
    // Its card was put away before the answer came. Nobody has answered the question, and the Map still takes the same words.
    const { place, said } = note.open;
    out.push({ key: 'note', text: t('line.notTaken', { title: note.title }), action: <Act onPress={() => onChange(place, said)}>{t('back.answerNow')}</Act> });
  } else if (note) out.push({ key: 'note', text: t(note.type === 'comes_back' ? 'line.comesBack' : note.why === 'closed' ? 'line.closed' : 'line.gone', { title: note.title }) });
  // The newest one; the others stand on the Map. The card that shows them all needs no line.
  const i = state.shown?.type === 'card' && state.shown.card.kind === 'for_you' ? undefined : forYou.at(-1);
  if (i) {
    out.push({
      key: `you-${i.place}`, text: oneStop(t('line.forYou', { value: i.value })),
      action: <>{forYou.length > 1 && <Act onPress={onMap}>{t('line.forYouMore', { count: forYou.length - 1 })}</Act>}<Act says={t('card.undoItem', { question: i.question })} onPress={() => onUndoItem(i)}>{t('line.undo')}</Act></>,
    });
  }
  const last = newestOf(places)[0];
  const lastRow = (what: string): NoteRow[] => (last ? [{ key: 'last', what, strong: saidShort(last), action: <>{againFor(last)}<Act says={t('map.changeWhat', { question: last.question })} onPress={() => onChange(last.id)}>{t('back.change')}</Act></> }] : []);
  // After a while away the last answer comes first, also before what was answered for the person meanwhile: it says where one
  // left off. As soon as something is pressed or decided the note is about that.
  if (last && away?.place === last.id && away.at === last.at && line === null && note === null) return [...lastRow(t(LAST[away.day], { day: dayName(away.at, away.day, away.now, hubLocale()) })), ...out, ...writtenFor(last)];
  if (out.length > 0) return out;
  if (last) return [...lastRow(t('line.decided', { question: last.question })), ...writtenFor(last)];
  // No card yet: the first questions are only being written, said only while that is known.
  if (state.shown === null) return state.connected && feed.working.some((x) => x.kind === 'cards') ? [{ key: 'first', text: t('own.asking'), quiet: true }] : [];
  // Nothing is decided yet: the question has the page for itself.
  if (counts.decided === 0) return [];
  return [{ key: 'counts', text: t('own.wholeBody', { decided: counts.decided, open: counts.open }), action: <Act onPress={onMap}>{t('top.map')}</Act> }];
}

/** What went with an answer that was taken back, as the agent said it; else how many questions of "Take all" are open again. */
function undoneText(undone: Undone | null, all: number, t: T): string {
  if (undone && undone.what !== 'nothing') {
    const { what, title, count } = undone;
    if (count > 1 || title === '') return t(what === 'stopped' ? 'undone.stoppedMany' : 'undone.goneMany', { count: Math.max(1, count) });
    return t(what === 'stopped' ? 'undone.stopped' : 'undone.gone', { title });
  }
  return all === 0 ? '' : all === 3 ? t('undone.allThree') : t('undone.all', { count: all });
}

/** Behind the colon English goes on small; another language writes its words as they are. */
const lower = (v: string): string => (hubLanguage() === 'en' ? v.charAt(0).toLowerCase() + v.slice(1) : v);
