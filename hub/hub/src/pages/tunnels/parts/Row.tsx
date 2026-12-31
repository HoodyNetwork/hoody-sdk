// The web page's own small parts: the sign and word of a state, and one line of an opened address (its sign, its name, what it says
// under it, and its action at the right edge).
import { InfoTip, PixelSign, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import { Lamp } from '../../../kit/chat/Lamp';
import s from './Tunnels.module.css';

export type StateTone = 'on' | 'needs' | 'failed' | 'wait' | 'off';

/** Green works, yellow needs a look, red failed, three dots come by themselves, a dash is over: the Hub's signs. */
export function State({ tone, word }: { tone: StateTone; word: string }) {
  return (
    <span className={s.state}>
      {tone === 'wait' || tone === 'off' ? <i className={s.sign} data-soon={tone === 'wait' ? '' : undefined} aria-hidden="true" /> : <Lamp state={tone === 'on' ? 'working' : tone} />}
      {word}
    </span>
  );
}

export function Line({ sign, label, tip, value, children }: { sign: PixelSignName; label: string; tip?: string; value?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.line}>
      <PixelSign name={sign} size={24} />
      <span className={s.lineWords}>
        <span className={s.lineName}>{tip ? <InfoTip text={tip} subject={label}>{label}</InfoTip> : label}</span>
        {value != null ? <span className={s.lineValue}>{value}</span> : null}
      </span>
      {children ? <span className={s.lineActs}>{children}</span> : null}
    </div>
  );
}
