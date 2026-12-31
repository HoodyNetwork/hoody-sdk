// The frame every part of the Feed stands in, on its own page and beside a Bot's conversation: it measures the room there is and
// says so to its parts and to the styles. And what stands in place of a Feed: one card that says why there is none.
import { EmptyState, Skeleton } from '@kit';
import { useMemo, useRef, type ComponentProps, type ReactNode } from 'react';
import { RoomContext, roomOf, useBox, useTyping } from '../room';
import s from '../feed.module.css';

/** A card that stands alone on the page: a phone's page has no edge of its own, the questions use all of it. */
export const Said = ({ children }: { children: ReactNode }) => <div className={s.said}>{children}</div>;
/** There is no Feed to show, and why. */
export const Stop = (why: ComponentProps<typeof EmptyState>) => <Said><EmptyState {...why} /></Said>;

export const Reading = () => <div className={s.begin}><Skeleton variant="card" rows={3} /></div>;

export function Frame({ children }: { children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const { w, h } = useBox(el);
  const room = useMemo(() => ({ ...roomOf({ w, h }), width: w }), [w, h]);
  const on = (is: boolean): '' | undefined => (is ? '' : undefined);
  const typing = useTyping(el);
  return (
    <div
      ref={el}
      className={s.page}
      data-wide={on(room.wide)}
      data-narrow={on(!room.wide)}
      data-compact={on(room.compact)}
      data-low={on(room.low)}
      data-tiny={on(room.tiny)}
      data-flat={on(room.flat)}
      data-typing={typing === null ? undefined : typing < 340 ? 'tight' : 'room'}
    >
      <RoomContext.Provider value={room}><div className={s.shown} style={typing === null ? undefined : { blockSize: typing }}>{children}</div></RoomContext.Provider>
    </div>
  );
}
