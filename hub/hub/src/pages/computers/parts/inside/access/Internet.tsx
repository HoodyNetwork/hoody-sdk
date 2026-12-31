// Internet, opened under its row, in the form of SSH beside it: one choice (may this computer reach the internet; its proxy and
// where that comes out) and the frame of the chosen one. Both stay mounted: their reads, holds and windows by address go on.
import { SegmentedControl, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import fwStrings from '../../Firewall.strings.en.json';
import s from './calm.module.css';
import strings from './strings.en.json';

type Way = 'access' | 'proxy';

/** `held`: a change of the exit waits for an answer: it goes there, and stays there with the answer. `blocking`: internet access is
 *  being blocked or allowed (also asked for in the exit's window): it goes to where that is said. `proxy`: absent on a computer
 *  that has none. */
export function Internet({ access, proxy, held, blocking = false }: { access: ReactNode; proxy?: ReactNode; held: boolean; blocking?: boolean }) {
  const t = useStrings(strings);
  const tf = useStrings(fwStrings);
  const [way, setWay] = useState<Way>(held && !blocking ? 'proxy' : 'access');
  // Only the start of either moves the choice; after it the person's own press counts.
  const [was, setWas] = useState({ held, blocking });
  if (was.held !== held || was.blocking !== blocking) {
    setWas({ held, blocking });
    if (blocking && !was.blocking) setWay('access');
    else if (held && !was.held) setWay('proxy');
  }
  if (!proxy) return <div className={s.sshWays}><div className={s.sshFrame}>{access}</div></div>;
  return (
    <div className={s.sshWays}>
      <div className={s.sshHead}>
        <SegmentedControl<Way> label={t('row.out')} value={way} onChange={setWay} items={[{ id: 'access', label: tf('ni.title') }, { id: 'proxy', label: t('out.proxy') }]} />
      </div>
      <div className={s.sshFrame} hidden={way !== 'access'}>{access}</div>
      <div className={s.sshFrame} hidden={way !== 'proxy'}>{proxy}</div>
    </div>
  );
}
