// The way a domain goes, drawn as one line that is filled by picking: the name, the computer, the program there. Each stop
// is a place of its own; the last two hold the fields. Web only: a terminal keeps the plain form.
import { PixelSign, useStrings, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import s from './PointLine.module.css';

/** `leads`: the stop after it is filled, so the line to it is drawn full. */
function Stop({ sign, filled, leads = false, children }: { sign: PixelSignName; filled: boolean; leads?: boolean; children: ReactNode }) {
  return (
    <li className={s.stop} data-filled={filled ? '' : undefined} data-leads={leads ? '' : undefined}>
      <span className={s.mark}><PixelSign name={sign} size={32} /></span>
      <div className={s.hold}>{children}</div>
    </li>
  );
}

export function PointLine({ name, computer, program, hasComputer, hasProgram }: { name: string; computer: ReactNode; program: ReactNode; hasComputer: boolean; hasProgram: boolean }) {
  const t = useStrings(strings);
  const address = `www.${name}`;
  return (
    <ol className={s.line} aria-label={t('way.label')}>
      <Stop sign="web" filled leads={hasComputer}>
        <span className={s.label}>{t('way.name')}</span>
        <b className={s.name}>{name}</b>
        <span className={s.label}>{address}</span>
      </Stop>
      <Stop sign="computer" filled={hasComputer} leads={hasProgram}>{computer}</Stop>
      <Stop sign="window" filled={hasProgram}>{program}</Stop>
    </ol>
  );
}

/** What the press does, in the order it happens. */
export function NextSteps({ name, computer, program }: { name: string; computer: string | undefined; program: string | undefined }) {
  const t = useStrings(strings);
  const steps = [
    t('one.next.dns', { name }),
    t('one.next.wait'),
    computer && program ? t('one.next.opens', { name, computer, program }) : t('one.next.opensPlain', { name }),
  ];
  return <ol className={s.steps}>{steps.map((x, i) => <li key={x}><span className={s.count} aria-hidden="true">{i + 1}</span><span>{x}</span></li>)}</ol>;
}
