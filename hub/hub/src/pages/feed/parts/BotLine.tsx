// The one line about the Bot: what was sent, that the Bot works on it, what became of it. They take each other's place here, and
// nothing of it stands anywhere else on the page. Which of them it is, is decided in work.ts; what stands still (Lines.tsx
// useStanding) and a Bot that waits for a yes go before them, and what can still be taken back before everything.
import { TextButton, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Feed } from '../types';
import { endedOf, type Say } from '../work';
import type { Standing } from './Lines';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** How long something new stands before the line goes on with what is on its way by now. */
const FRESH_MS = 7000;
/** So long after the Bot began it is "still" working. */
const STILL_MS = 120_000;
const NOTHING: readonly string[] = [];

/** What has ended while somebody was here, for a moment. What had ended before the visit is no news. */
export function useFresh(feed: Feed | null): readonly string[] {
  const known = useRef<ReadonlySet<string> | null>(null);
  const [fresh, setFresh] = useState<readonly string[]>(NOTHING);
  const ended = endedOf(feed).join('\n');
  const isRead = feed !== null;
  useEffect(() => {
    if (!isRead) return;
    const all = ended === '' ? [] : ended.split('\n');
    const was = known.current;
    known.current = new Set([...(was ?? []), ...all]);
    const now = was ? all.filter((x) => !was.has(x)) : [];
    if (now.length > 0) setFresh(now);
  }, [ended, isRead]);
  useEffect(() => {
    if (fresh.length === 0) return undefined;
    const timer = setTimeout(() => setFresh(NOTHING), FRESH_MS);
    return () => clearTimeout(timer);
  }, [fresh]);
  return fresh;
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
  standing: Standing | null;
  /** What waits at the Bots for the person, in words, and the way there. */
  yes: { words: string; way: ReactNode } | null;
  say: Say | null;
  /** The card on the screen is another matter than what the Bot is at: the line says "Meanwhile". */
  isMeanwhile: boolean;
  /** Whose question is open, here or further on; '': none is. */
  asker: string;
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

export function BotLine({ bot, standing, yes, say, isMeanwhile, asker, isOlder, onTheWay, answer, onUndo, onUnwish, onChat, onAddBot, onCard, signIn }: BotLineProps) {
  const t = useStrings(strings);
  const isLong = usePast(say?.is === 'working' && say.since > 0 ? say.since + STILL_MS : 0);
  const line = (look: Look, text: string, action?: ReactNode): ReactNode => (
    <div className={s.line} data-feed-line={look} role="status" /* reason: the one line about the Bot; it is read out as it changes, nothing failed */>
      <i className={s.dot} aria-hidden="true" />
      <span className={s.lineText} data-literal="">{text}</span>
      {action}
    </div>
  );
  const chat = (reply: number | null): ReactNode => onChat && <TextButton onPress={() => onChat(reply)}>{t('line.chat')}</TextButton>;
  const show = (card: string): ReactNode => {
    const go = onCard(card);
    return go && <TextButton onPress={go}>{t('line.show')}</TextButton>;
  };
  const many = onTheWay > 1 ? t('line.many', { count: onTheWay }) : '';
  const sent = many || t(isOlder ? 'line.sent' : 'line.sentCard', { bot });
  const ignored = t('line.ignored', { bot });
  const takeBack = (key: string, until: number | null): ReactNode => <Undo key={until ?? key} until={until} label={t('line.undoWhat', { answer })} onPress={() => onUndo(key)} />;
  // Before everything else, for nothing else is known then.
  if (say?.is === 'offline') return line('stopped', say.count > 0 ? t('line.offlineKept', { count: say.count }) : t('line.offline'), say.undo !== null && takeBack(say.undo, null));
  if ((say?.is === 'sent' || say?.is === 'noted' || say?.is === 'ignored') && say.undo !== null) return line('sent', say.is === 'ignored' ? ignored : say.is === 'noted' ? t('line.noted') : sent, takeBack(say.undo, say.until));
  if (say?.is === 'later' || say?.is === 'next') return line('sent', t(`line.${say.is}`));
  // Also while the Feed stands still: it says that the wish is kept, and what stands still is said again after it.
  if (say?.is === 'wish') return line('sent', say.text, say.wish !== '' && <TextButton aria-label={t('line.undoWhat', { answer: say.text })} onPress={() => onUnwish(say.wish)}>{t('line.undo')}</TextButton>);
  if (standing) return line('stopped', [standing.words, standing.more].filter(Boolean).join(' '), standing.button);
  if (yes) return line('stopped', yes.words, yes.way);
  switch (say?.is) {
    // An agent that says nothing of its Bot's work: the open question is known all the same.
    case undefined: return asker === '' ? null : line('nothing', t('line.waits', { bot: asker }));
    case 'sent': return line('sent', sent);
    case 'noted': return line('sent', t('line.noted'));
    case 'ignored': return line('sent', ignored);
    case 'working': return line('working', many || t(isMeanwhile ? 'line.whileWorking' : isLong ? 'line.still' : 'line.working', { bot }));
    // Also when several are on their way: this says more than how many.
    case 'making': return line('working', t(isMeanwhile ? 'line.whileMaking' : 'line.making', { bot, what: say.what }));
    case 'helps': return line('working', many || t(isMeanwhile ? 'line.whileWorking' : 'line.helps', { bot }));
    case 'done':
    case 'not_done': {
      const words = say.is === 'done' ? (say.title === '' ? t('line.donePlain', { bot }) : t('line.done', { title: say.title })) : say.title === '' ? t('line.notDonePlain', { bot }) : t('line.notDone', { title: say.title });
      return line('new', say.more > 0 ? t('line.andMore', { words, count: say.more }) : words, show(say.card));
    }
    case 'asks': return line('new', say.title === '' ? t('line.asksPlain', { bot }) : t('line.asks', { bot, title: say.title }), show(say.card));
    case 'answered': return line('new', say.text === '' ? t('line.answeredPlain', { bot }) : t('line.answered', { bot, text: say.text }), chat(say.reply));
    case 'keeps': return line('new', say.text);
    // Said until its card was seen: its own words stand on it still.
    case 'refused': return line('stopped', t('card.refused', { bot }), show(say.card));
    // That somebody was at the sign-in says not that it is done, so the way there stays beside "Send again".
    case 'over': return say.why === 'signed_out'
      ? line('stopped', t('line.signedOut', { bot }), <>
        {signIn.wasThere(say.news) && <TextButton isDisabled={signIn.isBusy} disabledReason={t('line.againBusy')} onPress={signIn.onAgain}>{t('line.again')}</TextButton>}
        <TextButton onPress={() => signIn.onOpen(say.news)}>{t('line.signIn')}</TextButton>
      </>)
      : line('stopped', t(say.why === 'limit' ? 'line.limit' : say.why === 'failed' ? 'line.failed' : 'line.over', { bot }), chat(null));
    // Never silence after an answer, and never an alarm: other cards are there.
    case 'no_card': return line('nothing', say.code === 'other' ? say.message : t(say.code === 'fell' ? 'line.noCardFell' : say.code === 'failed' ? 'line.noCardFailed' : 'line.noCardNothing'));
    case 'trouble': return line('stopped', say.text === '' ? t('line.trouble', { bot }) : say.text);
    case 'no_bot': return line('stopped', t('line.noBot'), <TextButton onPress={onAddBot}>{t('line.addBot')}</TextButton>);
    case 'off': return line('nothing', t('line.off'));
    case 'none':
    case 'rest': return line('nothing', asker === '' ? t('line.rest', { bot }) : t('line.waits', { bot: asker }));
  }
}

/** Undo, and under it a stroke that runs out when the answer goes to the Bot. The agent says when that is; the page never counts
 *  seconds of its own. */
function Undo({ until, label, onPress }: { until: number | null; label: string; onPress: () => void }) {
  const t = useStrings(strings);
  const runs = useMemo(() => (until === null ? 0 : Math.max(0, Math.min(60_000, until - Date.now()))), [until]);
  return <span className={s.undo} data-runs={runs > 0 ? '' : undefined} style={{ '--runs': `${runs}ms` } as CSSProperties}><TextButton aria-label={label} onPress={onPress}>{t('line.undo')}</TextButton></span>;
}
