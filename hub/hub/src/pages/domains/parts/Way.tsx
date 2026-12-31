// The way of one domain: the name, the computer behind it, the program there. What is not there yet stands as an open
// place, with the one button that fills it.
import { AddressText, Button, ComputerLink, ComputerMark, PageLinkTo, PixelSign, useGo, useStrings, type PixelSignName, type Tone } from '@kit';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import type { Behind } from './answers';
import { Say } from './Say';
import s from './Way.module.css';

function Stop({ sign, label, open, children }: { sign: PixelSignName; label: string; open?: boolean; children: ReactNode }) {
  return (
    <li className={s.stop} data-open={open ? '' : undefined}>
      <span className={s.sign}><PixelSign name={sign} size={44} /></span>
      <div className={s.words}><span className={s.label}>{label}</span>{children}</div>
    </li>
  );
}

export interface WayProps {
  name: string;
  url: string | null;
  tone: Tone;
  word: string;
  behind: Behind | null;
  /** The computer is not there any more. */
  gone: boolean;
  /** Said in the open place. */
  missing: string;
  /** Where the destination is set. */
  to: string;
  /** Pointing it is offered here now. */
  canPoint: boolean;
  /** The name itself does not work now (expired, still registering): its place is pale. */
  nameOff?: boolean;
  /** The one button that brings the name back. */
  nameAct?: ReactNode;
}

export function Way({ name, url, tone, word, behind: b, gone, missing, to, canPoint, nameOff = false, nameAct }: WayProps) {
  const t = useStrings(strings);
  const go = useGo();
  return (
    <ol className={s.way} aria-label={t('way.label')}>
      <Stop sign="web" label={t('way.name')} open={nameOff}>
        <b>{name}</b>
        {url ? <AddressText url={url} /> : null}
        <Say tone={tone} word={word} />
        {nameAct ? <span className={s.act}>{nameAct}</span> : null}
      </Stop>
      <Stop sign="computer" label={t('way.computer')} open={!b || gone}>
        {b ? (
          <span className={s.thing}><ComputerMark color={b.color} size="md" />{gone || !b.sel ? <b>{b.name}</b> : <b><ComputerLink name={b.name} handle={b.sel} variant="quiet" dots={false} sign={false} /></b>}</span>
        ) : <b>{missing}</b>}
        {gone ? <span className={s.note}>{t('point.gone')}</span> : null}
        {!b && canPoint ? <span className={s.act}><Button variant="primary" icon="computer" chip={false} onPress={() => go(to)}>{t('home.start')}</Button></span> : null}
      </Stop>
      <Stop sign="program" label={t('way.program')} open={!b || gone}>
        <b className={s.program}>{b?.what || t(b ? 'notYet' : 'way.after')}</b>
        {b ? <PageLinkTo href={to}>{t('home.change')}</PageLinkTo> : null}
      </Stop>
    </ol>
  );
}
