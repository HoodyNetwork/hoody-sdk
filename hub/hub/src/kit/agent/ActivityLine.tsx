// ActivityLine: the one line that says what is happening in a conversation while something is in flight (a message on
// its way, the agent at work or writing, tasks at work or waiting, a lost connection), pinned in the host's dock between
// the transcript and the composer. It keeps its height whether it says something or not, so nothing in flight moves the
// transcript or the composer: words change in place (a short fade), never by a slide or a collapse. The words are the
// host's (it knows what they mean); the line draws them, the mark, the muted facts after them and the host's controls.
// Screen readers: one persistent polite status region holds the words; the facts after them (counts, a title) and the
// controls stay outside it, so a changing count is not read out.
import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { HoodyLoader } from '../states/HoodyLoader';
import s from './ActivityLine.module.css';

export type ActivityTone = 'busy' | 'wait' | 'warn';

export interface ActivityLineProps {
  /** What the line says now; null: no words (the line's height kept, nothing announced, no facts). */
  words: string | null;
  /** The mark before the words: the Hoody loader (`busy`, the default), a clock (`wait`: something waits on the person),
   *  the warning mark (`warn`: the conversation cannot be trusted to be current). */
  tone?: ActivityTone;
  /** The picture of who the line is about, drawn in place of the loader or the clock (a Bot's own mark, as beside its
   *  messages); never in place of the warning mark. Decoration: the words carry the meaning. */
  mark?: ReactNode;
  /** Facts after the words (a count, a task's title), muted and cut to the line; outside the status region. A list is drawn
   *  joined by " · ", each fact isolated (a Latin title inside an Arabic line keeps its own direction). On a narrow line the
   *  words keep their room and the facts give way: cut first, then left out. The last fact is cut first, at its own end (a
   *  Latin title in an Arabic line keeps its start): the longest fact last. */
  meta?: string | readonly string[] | null;
  /** The host's controls (its Stop), at the far end of the line, so they keep one place whatever the line says. Drawn whenever
   *  given, also while the line says nothing: a control the person may be about to press does not come and go with the words. A
   *  frameless button's word ends on the line's edge. */
  end?: ReactNode;
}

/** The pinned in-flight line of a conversation (see the head of this file). */
export function ActivityLine({ words, tone = 'busy', mark, meta, end }: ActivityLineProps) {
  const on = words !== null && words !== '';
  const facts = metaParts(meta);
  return (
    <div className={s.line} data-activity-line="" data-tone={on ? tone : undefined}>
      <span className={on && tone === 'warn' ? `${s.mark} ${s.markWarn}` : s.mark} aria-hidden="true">
        {on && (tone === 'warn' ? <Icon name="warn" size="sm" /> : mark ?? (tone === 'wait' ? <Icon name="clock" size="sm" /> : <HoodyLoader size="md" />))}
      </span>
      <span className={s.body}>
        {/* The region stays mounted (an empty line announces nothing); the words inside it change, keyed so they fade in. */}
        <span className={s.words} role="status">
          {on && <span key={words} className={s.fade}>{words}</span>}
        </span>
        {on && facts.length > 0 ? (
          <span className={s.meta}>
            {facts.map((f, i) => <span key={i} className={s.fact}>{i > 0 ? <span className={s.dot}>{' · '}</span> : null}<bdi>{f}</bdi></span>)}
          </span>
        ) : null}
      </span>
      {end ? <span className={s.end}>{end}</span> : null}
    </div>
  );
}

/** The facts as a list (empty strings dropped); the terminal sibling reads them the same way. */
function metaParts(meta: ActivityLineProps['meta']): readonly string[] {
  if (meta === null || meta === undefined) return [];
  return (typeof meta === 'string' ? [meta] : meta).filter((f) => f !== '');
}
