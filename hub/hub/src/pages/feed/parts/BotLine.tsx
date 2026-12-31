// The one line about the Bot: what was sent, that the Bot works on it, what became of it. They take each other's place here, and
// nothing of it stands anywhere else on the page. Which of them it is, is decided in work.ts; what stands still (Lines.tsx
// useStanding) and a Bot that waits for a yes go before them, and what can still be taken back before everything.
import { Button, TextButton, useStrings } from '@kit';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Feed } from '../types';
import { endedOf, type Looks, type Say } from '../work';
import { signOf, type Sign, type Standing } from './Lines';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** How long something new stands before the line goes on with what is on its way by now. */
const FRESH_MS = 7000;
/** So long after the Bot began it is "still" working. */
const STILL_MS = 120_000;
const NOTHING: readonly string[] = [];

/** So long after the line went from one card to another a press was still meant for the one before. */
const MEANT_MS = 600;

/** What has ended while somebody was here, for a moment. What had ended before the visit is no news. `first`: what the line says now;
 *  what ends meanwhile waits for its turn, so nothing changes under a finger that is on its way to "Show it". */
export function useFresh(feed: Feed | null): Required<Pick<Looks, 'fresh' | 'first'>> {
  const known = useRef<ReadonlySet<string> | null>(null);
  const [{ first, later }, setFresh] = useState({ first: NOTHING, later: NOTHING });
  const ended = endedOf(feed).join('\n');
  const isRead = feed !== null;
  useEffect(() => {
    if (!isRead) return;
    const all = ended === '' ? [] : ended.split('\n');
    const was = known.current;
    known.current = new Set([...(was ?? []), ...all]);
    const now = was ? all.filter((x) => !was.has(x)) : [];
    if (now.length > 0) setFresh((x) => (x.first.length === 0 ? { first: now, later: NOTHING } : { ...x, later: [...x.later, ...now] }));
  }, [ended, isRead]);
  useEffect(() => {
    if (first.length === 0) return undefined;
    const timer = setTimeout(() => setFresh((x) => ({ first: x.later, later: NOTHING })), FRESH_MS);
    return () => clearTimeout(timer);
  }, [first]);
  return { first, fresh: [...first, ...later] };
}

/** Whether this moment is past; it says so by itself when it comes. 0: never. */
function usePast(when: number): boolean {
  const [isPast, setIsPast] = useState(when > 0 && Date.now() >= when);
  useEffect(() => {
    const left = when - Date.now();
    setIsPast(when > 0 && left <= 0);
    if (when === 0 || left <= 0) return undefined;
    const timer = setTimeout(() => setIsPast(true), left);
    return () => clearTimeout(timer);
  }, [when]);
  return isPast;
}

export interface BotLineProps {
  bot: string;
  /** Whose card was just ignored, or took no answer any more: with several Bots in a Feed that is not always the one that gets the answers. */
  cardBot: string;
  /** Who hears the answer the line speaks of. */
  sentTo: string;
  standing: Standing | null;
  /** What waits at the Bots for the person, in words, and the way there. */
  yes: { words: string; way: ReactNode } | null;
  say: Say | null;
  /** The card on the screen is another matter than what the Bot is at: the line says "Meanwhile". */
  isMeanwhile: boolean;
  /** Whose question is open, here or further on; '': none is. */
  asker: string;
  /** That question stands behind the card on the screen, which asks for nothing itself. */
  isFurtherOn: boolean;
  /** Its agent makes no card of what is finished, so none is promised. */
  isOlder: boolean;
  /** How many answers are on their way: from two on the line says that, and no longer how it stands with the last one. */
  onTheWay: number;
  /** The answer that can be taken back, in words. */
  answer: string;
  onUndo: (key: string) => void;
  /** Takes back what was said in Improve. */
  onUnwish: (wish: string) => void;
  /** Opens the Bot's chat, at this line where it is known. undefined: the chat stands beside it. */
  onChat: ((reply: number | null) => void) | undefined;
  onAddBot: () => void;
  /** The way to a card that is still to come, or to one whose answer was refused; undefined where there is none. */
  onCard: (card: string) => (() => void) | undefined;
  /** The Bot has no sign-in: the way to it, and once the person was there, to send the same again. */
  signIn: { wasThere: (news: string) => boolean; onOpen: (news: string) => void; onAgain: () => void; isBusy: boolean };
}

type Look = 'sent' | 'stopped' | 'new' | 'working' | 'nothing';

export function BotLine({ bot, cardBot, sentTo, standing, yes, say, isMeanwhile, asker, isFurtherOn, isOlder, onTheWay, answer, onUndo, onUnwish, onChat, onAddBot, onCard, signIn }: BotLineProps) {
  const t = useStrings(strings);
  const isLong = usePast(say?.is === 'working' && say.since > 0 ? say.since + STILL_MS : 0);
  const line = (look: Look, sign: Sign | null, text: ReactNode, action?: ReactNode, whole = false): ReactNode => (
    <div className={s.line} data-feed-line={look} data-sign={sign ?? undefined} role="status" /* reason: the one line about the Bot; it is read out as it changes, nothing failed */>
      <div className={s.message}>
        {sign && <i className={s.dot} aria-hidden="true" />}
        <span className={s.lineText} data-literal="" data-whole={whole ? '' : undefined}>{text}</span>
      </div>
      {action && <div className={s.ways}>{action}</div>}
    </div>
  );
  const chat = (reply: number | null): ReactNode => onChat && <TextButton onPress={() => onChat(reply)}>{t('line.chat')}</TextButton>;
  const show = (card: string): ReactNode => onCard(card) && <Show card={card} onCard={onCard} />;
  const many = onTheWay > 1 ? t('line.many', { count: onTheWay }) : '';
  const sent = many || t(isOlder ? 'line.sent' : 'line.sentCard', { bot: sentTo });
  const ignored = t('line.ignoredHere');
  // Over a finished card "is waiting for your answer" would read as if that card asked for one.
  const waits = t(isFurtherOn ? 'line.waitsBehind' : 'line.waits', { bot: asker });
  const takeBack = (key: string, until: number | null): ReactNode => <Undo key={key} until={until} label={t('line.undoWhat', { answer })} onPress={() => onUndo(key)} />;
  // Before everything else, for nothing else is known then.
  if (say?.is === 'offline') return line('stopped', 'unsure', say.count > 0 ? t('line.offlineKept', { count: say.count }) : t('line.offline'), say.undo !== null && takeBack(say.undo, null));
  if ((say?.is === 'sent' || say?.is === 'noted' || say?.is === 'ignored') && say.undo !== null) {
    // The agent did not take it yet: it is not "Noted", and it can be taken back all the same.
    if (standing?.isSentAgain) return line('nothing', null, standing.more, takeBack(say.undo, say.until), true);
    // It is with the agent, and the Bot can't be reached: that stays in sight while it can be taken back.
    if (say.trouble !== undefined) return line('stopped', 'soon', say.trouble === '' ? t('line.trouble', { bot: sentTo }) : say.trouble, takeBack(say.undo, say.until), true);
    return line('sent', say.is === 'sent' ? 'soon' : null, say.is === 'ignored' ? ignored : say.is === 'noted' ? t('line.noted') : sent, takeBack(say.undo, say.until));
  }
  if (say?.is === 'later' || say?.is === 'next') return line('sent', null, t(`line.${say.is}`));
  // Also while the Feed stands still: it says that the wish is kept, and what stands still is said again after it.
  if (say?.is === 'wish') return line('sent', null, say.text, say.wish !== '' && <TextButton aria-label={t('line.undoWhat', { answer: say.text })} onPress={() => onUnwish(say.wish)}>{t('line.undo')}</TextButton>);
  if (standing) {
    const { words, more, look, button } = standing;
    if (standing.search && !words && !more) return null;
    // While the sign-in is being checked the line keeps its place without a warning.
    const warn = look === 'stopped' && (words !== '' || more !== '');
    return line(warn ? 'stopped' : 'nothing', words || more ? signOf(standing) : null, <>{words}{words && more && ' '}{more}</>, button, true);
  }
  if (yes) return line('stopped', 'needs', yes.words, yes.way);
  switch (say?.is) {
    // An agent that says nothing of its Bot's work: the open question is known all the same.
    case undefined: return asker === '' ? null : line('nothing', 'needs', waits);
    case 'sent': return line('sent', 'soon', sent);
    case 'noted': return line('sent', null, t('line.noted'));
    case 'ignored': return line('sent', null, ignored);
    case 'working': return line('working', 'works', many || t(isMeanwhile ? 'line.whileWorking' : isLong ? 'line.still' : 'line.working', { bot }));
    // Also when several are on their way: this says more than how many.
    case 'making': return line('working', 'works', t(isMeanwhile ? 'line.whileMaking' : 'line.making', { bot, what: say.what }));
    case 'helps': return line('working', 'works', many || t(isMeanwhile ? 'line.whileWorking' : 'line.helps', { bot }));
    case 'done':
    case 'not_done': {
      const words = say.is === 'done' ? (say.title === '' ? t('line.donePlain', { bot }) : t('line.done', { title: say.title })) : say.title === '' ? t('line.notDonePlain', { bot }) : t('line.notDone', { title: say.title });
      return line('new', say.is === 'done' ? 'works' : 'failed', say.more > 0 ? t('line.andMore', { words, count: say.more }) : words, show(say.card));
    }
    case 'asks': return line('new', 'needs', say.title === '' ? t('line.asksPlain', { bot }) : t('line.asks', { bot, title: say.title }), show(say.card));
    case 'answered': return line('new', null, say.text === '' ? t('line.answeredPlain', { bot }) : t('line.answered', { bot, text: say.text }), chat(say.reply));
    case 'keeps': return line('new', null, say.text);
    // Said until its card was seen: its own words stand on it still.
    // Only its files are missing: the card's own words, and it is open again.
    case 'refused': return line('stopped', 'needs', t(say.why ? `card.${say.why}` : 'card.refused', { bot: cardBot }), show(say.card));
    // That somebody was at the sign-in says not that it is done, so the way there stays, first and as a button: before it "Send again"
    // helps nobody.
    case 'over': return say.why === 'signed_out'
      ? line('stopped', 'needs', t('line.signedOut', { bot }), <>
        <Button size="sm" chip={false} onPress={() => signIn.onOpen(say.news)}>{t('line.signIn')}</Button>
        {signIn.wasThere(say.news) && <TextButton isDisabled={signIn.isBusy} disabledReason={t('line.againBusy')} onPress={signIn.onAgain}>{t('line.again')}</TextButton>}
      </>)
      : line('stopped', say.why === 'limit' || say.why === 'failed' ? 'failed' : 'unsure', t(say.why === 'limit' ? 'line.limit' : say.why === 'failed' ? 'line.failed' : 'line.over', { bot }), chat(null));
    // Never silence after an answer, and never an alarm: other cards are there.
    case 'no_card': return line('nothing', null, say.code === 'other' ? say.message : t(say.code === 'fell' ? 'line.noCardFell' : say.code === 'failed' ? 'line.noCardFailed' : 'line.noCardNothing'));
    case 'trouble': return line('stopped', 'soon', say.text === '' ? t('line.trouble', { bot }) : say.text);
    case 'no_bot': return line('stopped', 'needs', t('line.noBot'), <TextButton onPress={onAddBot}>{t('line.addBot')}</TextButton>);
    case 'off': return line('nothing', 'off', t('line.off'));
    case 'none':
    case 'rest': return line('nothing', asker === '' ? null : 'needs', asker === '' ? t('line.rest', { bot }) : waits);
  }
}

/** "Show it" opens the card the line names. Where the words have only just gone over to another card, the finger was on its way to the
 *  one before: that one is opened, or nothing where it is on the screen already, and never one whose name nobody has read yet. */
function Show({ card, onCard }: { card: string } & Pick<BotLineProps, 'onCard'>) {
  const t = useStrings(strings);
  const named = useRef({ card, before: '', since: 0 });
  useLayoutEffect(() => {
    if (named.current.card !== card) named.current = { card, before: named.current.card, since: Date.now() };
  }, [card]);
  const open = (): void => {
    const { before, since } = named.current;
    onCard(Date.now() - since < MEANT_MS ? before : card)?.();
  };
  return <TextButton onPress={open}>{t('line.show')}</TextButton>;
}

/** Undo, and under it a stroke that runs out when the answer goes to the Bot. The agent says when that is; the page never counts
 *  seconds of its own. */
function Undo({ until, label, onPress }: { until: number | null; label: string; onPress: () => void }) {
  const t = useStrings(strings);
  const runs = useMemo(() => (until === null ? 0 : Math.max(0, Math.min(60_000, until - Date.now()))), [until]);
  return (
    <span className={s.undo}>
      <TextButton aria-label={label} onPress={onPress}>{t('line.undo')}</TextButton>
      {/* Only the stroke begins anew with another time. The button stays the one it was: a press that has begun on it counts. */}
      {runs > 0 && <i key={until} className={s.stroke} style={{ '--runs': `${runs}ms` } as CSSProperties} aria-hidden="true" />}
    </span>
  );
}
