// ActivityLine: the one line that says what is happening in a conversation while something is in flight (the agent at work or
// writing, tasks at work or waiting, a lost connection). It stands at the end of the conversation, where the answer will appear,
// or in the host's dock. It keeps its height whether it says something or not, so nothing in flight moves what is around it:
// words change in place (a short fade), never by a slide or a collapse. The words are the host's (it knows what they mean); the
// line draws them, the mark, the running time (`since`), the muted facts and the host's controls. What moves is the host's
// picture itself (kit LiveMark), never a spinner beside it.
// Screen readers: one persistent polite status region holds the words; the time, the facts (counts) and the controls stay
// outside it, so a clock or a changing count is not read out.
import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { HoodyLoader } from '../states/HoodyLoader';
import { useNow } from '../useNow';
import { useElapsedWords } from './elapsed';
import { usePageSeen } from './pageSeen';
import s from './ActivityLine.module.css';

export type ActivityTone = 'busy' | 'wait' | 'warn';

export interface ActivityLineProps {
  /** What the line says now; null: no words (the line's height kept, nothing announced, no facts). */
  words: string | null;
  /** The part of the words that is a name (a task's title): drawn isolated, so a Latin title inside an Arabic line keeps its
   *  own direction, and the first thing cut on a narrow line, at its own end. */
  name?: string | null;
  /** The mark before the words: the Hoody loader (`busy`, the default), a clock (`wait`: something waits on the person),
   *  the warning mark (`warn`: the conversation cannot be trusted to be current). */
  tone?: ActivityTone;
  /** The picture of who the line is about, drawn in place of the loader or the clock (a Bot's own mark, as beside its
   *  messages); never in place of the warning mark. Decoration: the words carry the meaning. */
  mark?: ReactNode;
  /** When what the line says began (epoch ms): the time since then runs after the words, by the second while the page is in
   *  sight. null or absent: no time. */
  since?: number | null;
  /** About how long it still takes (kit LiveTime), after the time that runs. On a narrow line one of the two shows: this one, or
   *  beside a control after the words the shorter time that runs. */
  left?: ReactNode;
  /** Facts after the words (a count of queued messages), muted; outside the status region. A list is drawn joined by " · ",
   *  each fact isolated. On a narrow line the facts give way: cut first, then left out. */
  meta?: string | readonly string[] | null;
  /** A control that belongs to the words, right after them ("2 tasks", which opens their list). Drawn whenever given: the host
   *  decides whether it shows without words. */
  more?: ReactNode;
  /** `more` matters more than the words (something waits on the person): on a narrow line it stands there alone, whole. The
   *  words stay for a screen reader. A terminal draws its row as ever. */
  moreFirst?: boolean;
  /** An info button about what the words name, before `end`. It goes with the words where `moreFirst` puts them out of sight. */
  about?: ReactNode;
  /** The host's controls (its Stop), at the far end of the line, so they keep one place whatever the line says. Drawn whenever
   *  given, also while the line says nothing: a control the person may be about to press does not come and go with the words. A
   *  frameless button's word ends on the line's edge. */
  end?: ReactNode;
}

/** The in-flight line of a conversation (see the head of this file). */
export function ActivityLine({ words, name, tone = 'busy', mark, since, left, meta, more, moreFirst, about, end }: ActivityLineProps) {
  const on = words !== null && words !== '';
  const facts = metaParts(meta);
  const runs = on && since !== null && since !== undefined;
  return (
    <div className={s.line} data-activity-line="" data-tone={on ? tone : undefined} data-more-first={(moreFirst && !!more) || undefined}>
      <span className={on && tone === 'warn' ? `${s.mark} ${s.markWarn}` : s.mark} aria-hidden="true">
        {on && (tone === 'warn' ? <Icon name="warn" size="sm" /> : mark ?? (tone === 'wait' ? <Icon name="clock" size="sm" /> : <HoodyLoader size="md" />))}
      </span>
      <span className={s.body}>
        {/* The region stays mounted (an empty line announces nothing); the words inside it change, keyed so they fade in. */}
        <span className={s.words} role="status">
          {on && <span key={words} className={s.fade}><Words words={words} name={name} /></span>}
        </span>
        {more ? <span className={s.more}>{more}</span> : null}
        {on && facts.length > 0 ? (
          <span className={s.meta}>
            {facts.map((f, i) => <span key={i} className={s.fact}>{i > 0 ? <span className={s.dot}>{' · '}</span> : null}<bdi>{f}</bdi></span>)}
            {/* Parts them from the time; it goes with them on a narrow line. */}
            {runs ? <span className={s.dot} aria-hidden="true">{' ·'}</span> : null}
          </span>
        ) : null}
        {runs && !left ? <RunTime since={since} /> : null}
        {runs && left ? <span className={s.gives}><RunTime since={since} /><span className={s.apart} aria-hidden="true">{' ·'}</span></span> : null}
        {on && left ? <span className={s.left}>{left}</span> : null}
      </span>
      {about || end ? <span className={s.end}>{about ? <span className={s.about}>{about}</span> : null}{end}</span> : null}
    </div>
  );
}

/** The words, their name isolated and cut by itself; words that do not hold the name as given are drawn whole. */
function Words({ words, name }: { words: string; name?: string | null }) {
  const at = name ? words.lastIndexOf(name) : -1;
  if (!name || at < 0) return <span className={s.said}>{words}</span>;
  const after = words.slice(at + name.length);
  return (
    <>
      <span className={s.round}>{words.slice(0, at)}</span>
      <bdi className={s.name}>{name}</bdi>
      {after && <span className={s.round}>{after}</span>}
    </>
  );
}

/** The time since `since`. By itself, so a second that passes draws nothing else again; out of sight it stands still. A time from
 *  a clock well ahead of this one is not drawn. */
function RunTime({ since }: { since: number }) {
  const now = useNow(usePageSeen());
  const time = useElapsedWords();
  const ran = now - since;
  if (!Number.isFinite(ran) || ran < -60_000) return null;
  // Its own direction: in an Arabic line "63 d" would else read "d 63".
  return <span className={s.time} dir="auto" data-line-time="">{time(ran)}</span>;
}

/** The facts as a list (empty strings dropped); the terminal sibling reads them the same way. */
function metaParts(meta: ActivityLineProps['meta']): readonly string[] {
  if (meta === null || meta === undefined) return [];
  return (typeof meta === 'string' ? [meta] : meta).filter((f) => f !== '');
}
