// A loop in the list: the request it repeats, its rounds as a field that fills up, and how far it is. With a run limit a square is one
// round, or its share of them where the limit is above FIELD; without one the field shows the rounds that ran and has no end.
import { Icon, Stack, formatRelative, useStrings } from '@kit';
import type { ReactNode } from 'react';
import strings from '../cards.strings.en.json';
import s from '../cards.module.css';
import listStrings from './List.strings.en.json';
import type { LoopRow } from './logic';

/** The most squares in a field. */
const FIELD = 50;

/** How many squares there are and how many of them are filled. A loop that ran shows at least one. */
export function fieldOf({ n, max }: LoopRow['runs']): { squares: number; done: number } {
  if (max <= 0) return { squares: Math.min(FIELD, n + 1), done: Math.min(FIELD - 1, n) };
  const squares = Math.min(FIELD, max);
  const part = Math.min(1, n / max);
  return { squares, done: n > 0 ? Math.max(1, Math.floor(part * squares)) : 0 };
}

/** `chat`: its chat's name; undefined while that is not read. */
export function LoopCard({ row: r, chat, state, every, spent }: { row: LoopRow; chat: string | undefined; state: ReactNode; every: string; spent: string }) {
  const t = useStrings(strings);
  const tl = useStrings(listStrings);
  const { squares, done } = fieldOf(r.runs);
  const on = r.group === 'active';
  return (
    <div className={`${s.card} ${s.loop}`} data-on={on || undefined}>
      <div className={s.loopTop}>{state}<span className={s.quiet}>{every}{r.nextInMs > 0 && <>, {t('loop.next', { when: formatRelative(Date.now() + r.nextInMs) })}</>}</span></div>
      <h3 className={`${s.name} ${s.loopName}`}><bdi>{r.prompt}</bdi></h3>
      {/* The count stands right above its squares: it is what they are. */}
      <Stack gap={2}>
        <div className={s.loopTop}>
          <span className={s.count}><strong>{r.runs.n}</strong> <span className={s.quiet}>{r.runs.max > 0 ? t('loop.of', { count: r.runs.max }) : t('loop.open', { count: r.runs.n })}</span></span>
          <span className={s.quiet}>{spent}</span>
        </div>
        <div className={s.rounds} aria-hidden="true">
          {Array.from({ length: squares }, (_, i) => <i key={i} data-done={i < done ? '' : undefined} data-next={on && i === done ? '' : undefined} />)}
        </div>
      </Stack>
      <div className={s.loopFoot}><span className={`${s.quiet} ${s.chat}`}><Icon name="message" size="sm" /><bdi>{chat ?? tl('col.chat')}</bdi></span></div>
    </div>
  );
}
