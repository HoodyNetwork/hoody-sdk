// The web list keeps a fixed status column. Secondary phrases yield to the action at the end.
import { SrOnly, StatusPill, type Tone } from '@kit';
import type { ReactNode } from 'react';
import p from './pane.module.css';

// `apps` is not drawn here any more: the chat apps' marks moved to the row's identity line. The prop stays optional so the
// behaviour contract (RailLine.scenario.ts, which still names it as ignored) keeps compiling.
export function RailLine({ now, realm, privacy }: { now: ReactNode | null; realm: string | null; apps?: string | null; privacy: string | null }) {
  // The phrases in order; the first has no dot before it.
  const phrases: { key: string; node: ReactNode }[] = [];
  if (realm !== null) phrases.push({ key: 'realm', node: realm });
  if (now !== null) phrases.push({ key: 'now', node: now });
  if (privacy !== null) phrases.push({ key: 'privacy', node: privacy });
  if (phrases.length === 0) return null;
  return (
    <span className={p.railLine}>
      <span className={`${p.railNow} ${p.railWhole}`}>
        {phrases.map((ph, i) => (
          <span key={ph.key} className={p.railPhrase}>
            {i > 0 ? <>· {ph.node}</> : ph.node}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * The web rail's status column, one width on every row (pane.module.css), so the line's words start at one x. `shown`
 * is the short word the eye reads; where it differs from `full`, the row's words say `full` ("2 messages waiting",
 * "Waiting for you"). `boxed`: the Bot waits on the person (Needs you, Paused), so its status keeps the pill's box.
 */
export const railStatus = (shown: string, full: string, tone: Tone, boxed: boolean): ReactNode => (
  <span className={p.railStatusTrack} data-boxed={boxed ? '' : undefined}>
    <StatusPill tone={tone} dot>
      {shown === full ? (
        shown
      ) : (
        <>
          <span aria-hidden="true" data-rail-status-word="">
            {shown}
          </span>
          <SrOnly>{full}</SrOnly>
        </>
      )}
    </StatusPill>
  </span>
);
