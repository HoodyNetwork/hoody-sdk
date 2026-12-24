import { SR_ONLY } from '../controls/SrOnly';
import { ReadList, type ComputerReadsProps, type ReadLineProps } from './ComputerReads.shared';
import s from './ComputerReads.module.css';

export type { ComputerReadsProps } from './ComputerReads.shared';

// The countdown ticks every second and a group's list opens on demand: neither is in a live region. One failure's words
// are a polite status; a group has a polite status of its own holding only its summary.
function ReadLine({ context, previous, words, actions, main, wait, live, announce }: ReadLineProps) {
  return (
    <div className={main ? s.notice : s.row} data-computer-reads={main ? '' : undefined}>
      {announce && <span className={SR_ONLY} role="status">{announce}</span>}
      <div className={s.words}>
        <span role={live ? 'status' : undefined}>{context && <><strong>{context}</strong>{' '}</>}{words}</span>
        {wait && <span className={s.wait}>{wait}</span>}
        {previous && <div>{previous}</div>}
      </div>
      {actions && <div className={s.actions} data-act-slot="">{actions}</div>}
    </div>
  );
}

export function ComputerReads({ failures, words }: ComputerReadsProps) {
  return <ReadList failures={failures} words={words} Line={ReadLine} />;
}
