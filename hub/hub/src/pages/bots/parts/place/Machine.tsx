// The computer a Bot lives on, one press from the conversation: its page, its Terminal, its Desktop.
import { useId } from 'react';
import { computerSel, useCurrentComputer } from '@core';
import { CountryFlag, Link, PixelSign, usePageLink, useStrings, type PixelSignName } from '@kit';
import { ComputerDots } from '@kit/thing';
import { programViewPath } from '../../../board/links';
import { links as computerLinks } from '../../../computers/links';
import type { Computer } from '../../data';
import strings from '../../strings.en.json';
import s from './desk.module.css';

export function Machine({ computer }: { computer: Computer }) {
  const t = useStrings(strings);
  const board = usePageLink('board');
  const computers = usePageLink('computers');
  const handle = computerSel(computer);
  const on = computer.state === 'running';
  // The top bar names the chosen computer already; only a Bot on another one says where it lives.
  const known = useCurrentComputer()?.container.id === computer.id && on;
  const ways: { href: string; sign: PixelSignName; word: string }[] = on ? [
    ...(board?.kind === 'hub' ? [{ href: programViewPath({ handle, program: 'terminal', session: 1 }), sign: 'terminal' as const, word: t('place.terminal') }] : []),
    ...(computers?.kind === 'hub' ? [{ href: computerLinks.desktop(handle), sign: 'screen' as const, word: t('place.desktop') }] : []),
  ] : [];
  const where = useId();
  const who = <><CountryFlag code={computer.flag} computer={computer.id} id={where} /><bdi>{computer.name}</bdi>{!on && <span className={s.off}>{t('place.notRunning')}</span>}</>;
  return (
    <nav className={s.machine} data-thing-row="" data-known={known ? '' : undefined} aria-label={t('place.runsOn', { computer: computer.name })}>
      {known ? null : computers?.kind === 'hub' ? <Link variant="plain" className={s.way} href={computerLinks.item(handle)} aria-describedby={where}>{who}</Link> : <span className={s.way}>{who}</span>}
      {ways.map((w) => (
        <Link key={w.word} variant="plain" className={s.way} href={w.href} aria-label={w.word}>
          <PixelSign name={w.sign} size={20} /><span className={s.wayWord}>{w.word}</span>
        </Link>
      ))}
      <ComputerDots id={computer.id} />
    </nav>
  );
}
