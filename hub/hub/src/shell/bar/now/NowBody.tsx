// What both windows of the bar show, in one order: what needs the person, what works, what finished since the last visit. The bell adds
// what the Bots have written after the first and the new notifications at the end (kit/newsOrder.ts, as on the Notifications page). The lists are loaded as a window opens; if their file does not arrive, their place in the window says
// so with Try again, and everything beside them stays.
import { Fragment, type CSSProperties, type ReactNode, useState } from 'react';
import { ShutOutNote, Skeleton, type ShutRow } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { inNewsOrder } from '@kit/newsOrder';
import { NowControl } from './Control';
import { SinceLastVisit } from './Since';
import type { Need, Work } from './useNow';
import s from './now.module.css';

const NowLists = lazyPanel(() => import('./Lists'), 'NowLists', { fallback: <Skeleton rows={3} /> });

export interface NowBodyProps {
  /** What the Bots have written, after what needs the person. */
  bots?: { rows: number; body: ReactNode };
  needs: readonly Need[];
  /** Left out: this window tells what is new, not what works. */
  works?: readonly Work[];
  /** At the end: the new notifications. */
  children?: ReactNode;
  /** A quiet line at the end. */
  note?: string;
  /** Computers whose access rules keep this Hub out: said under the note, with the way to the rules. */
  shut?: readonly ShutRow[];
  /** How many new notifications `children` will show, for its room. */
  news?: number;
  close: () => void;
}

const MOST = 5;
/** The line of Pause and Stop everything under a finger, with the gap above it. */
const CONTROL = 60;
/** The least room the lists will take, in px, from what is known before they are read: a phone's window stands at its foot, so it
 *  would push its rows up as they arrive. The first question that can be answered opens in its row. */
export function roomOf(needs: readonly Need[], works: readonly Work[] | undefined, news = 0): number {
  const groups = [Math.min(needs.length, MOST), Math.min(works?.length ?? 0, MOST), news].filter((n) => n > 0);
  const asks = needs.some((n) => (n.kind === 'bot' && !!n.gate) || (n.kind === 'chat' && !!n.chat));
  return groups.reduce((sum, n) => sum + 36 + n * 52, 0) + (asks ? 264 : 0);
}

export function NowBody({ bots, needs, works, children, note, shut, news, close }: NowBodyProps) {
  // Two lists of one file with the Bots between them: the second waits for the first, so a file that does not arrive is said once, and
  // its one Try again brings both.
  const [here, setHere] = useState(false);
  return <div className={s.body} style={{ '--now-room': `${roomOf(needs, works, news) + (bots?.rows ? roomOf([], undefined, Math.min(bots.rows, 3)) : 0) + (works ? CONTROL : 0)}px` } as CSSProperties}>
    {bots
      ? inNewsOrder<ReactNode>({ needs: <NowLists needs={needs} works={undefined} close={close} onHere={() => setHere(true)} quiet={bots.rows > 0} />, reports: bots.body, rest: here && works && <NowLists works={works} close={close} /> })
        .map(({ id, is }) => <Fragment key={id}>{is}</Fragment>)
      : <NowLists needs={needs} works={works} close={close} />}
    {works && <NowControl onStop={close} />}
    {works && <SinceLastVisit close={close} />}
    {children}
    {note && <p className={s.said}>{note}</p>}
    {shut && shut.length > 0 && <div className={s.said}><ShutOutNote computers={shut} full onFollow={close} /></div>}
  </div>;
}
