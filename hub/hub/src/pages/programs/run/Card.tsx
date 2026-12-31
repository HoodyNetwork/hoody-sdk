// Opening extra facts leaves the table's row selection for the inspector.
import { CopyButton, IconButton, Link, PixelSign, TextButton, useStrings, type PixelSignName } from '@kit';
import kitStrings from '@kit/strings.en.json';
import type { Target } from '@core';
import { useId, useState, type ReactNode } from 'react';
import type { FirstAddress } from './address';
import { usePortAnswer } from './answer';
import { Live } from './Live';
import strings from './strings.en.json';
import s from './run.module.css';

export interface CardProps {
  name: string;
  sign: PixelSignName;
  computer: string;
  target: Target | null;
  address: FirstAddress | null;
  /** The list has pictures (a few programs); many programs keep to their words. */
  picture: boolean;
  state: ReactNode;
  note: ReactNode;
  details: ReactNode;
  who?: ReactNode;
  /** The repair, or Restart and Logs. */
  actions: ReactNode;
  menu: ReactNode;
  /** Gives the port a name of its own; absent: not offered. */
  onName?: (port: number) => void;
}

/** The address with its copy, the same on a program of the list and at the top of an opened one (`large`: a bar of its own). */
export function AddressLine({ name, computer, address, onName, large = false, open }: Pick<CardProps, 'name' | 'computer' | 'onName'> & { address: FirstAddress; large?: boolean; open?: ReactNode }) {
  const t = useStrings(strings);
  const words = address.host ?? t('addr.port', { computer, port: String(address.port) });
  const host = address.up
    ? <Link href={address.url} variant="nav" className={s.host} aria-label={t('addr.open', { name })}>{words}</Link>
    : <span className={s.host} title={t('addr.idle')}>{words}</span>;
  const copy = <CopyButton text={address.url} label={t('addr.copy', { name })} size="sm" />;
  const naming = address.host === null && onName ? <TextButton aria-label={t('addr.nameOf', { port: String(address.port) })} onPress={() => onName(address.port)}>{t('addr.name')}</TextButton> : null;
  if (!large) return <div className={s.addr} data-off={address.up ? undefined : ''}><span className={s.addrWords}>{host}{copy}</span>{naming}</div>;
  return (
    <div className={s.bar} data-off={address.up ? undefined : ''}>
      <PixelSign name="web" size={22} />
      {host}
      <span className={s.barEnd}>{naming}{copy}{open}</span>
    </div>
  );
}

export function ProgramCard({ name, sign, computer, target, address, picture, state, note, details, who, actions, menu, onName }: CardProps) {
  const t = useStrings(strings);
  const kit = useStrings(kitStrings);
  const panel = useId();
  const [open, setOpen] = useState(false);
  const preview = picture && address;
  // An address too long for its column stands whole in the opened row.
  const expandable = !!(address || details);
  const answer = usePortAnswer(target, address?.url ?? '', picture && !!address?.up);
  return (
    <div className={s.box}>
      <article className={s.card} data-open={open ? '' : undefined} data-no-who={who ? undefined : ''}>
        <span className={s.sign}><PixelSign name={answer === 'none' ? 'plug' : sign} size={20} /></span>
        <div className={s.words}>
          <bdi className={s.name} title={name}>{name}</bdi>
          {address ? <AddressLine name={name} computer={computer} address={address} {...(onName ? { onName } : {})} /> : null}
          {!address ? <div className={s.note}>{note}</div> : null}
        </div>
        <div className={s.stateLine}><div className={s.state}>{state}</div>{address ? <div className={s.note}>{note}</div> : null}</div>
        {who ? <span className={s.whoLine}><span>{t('who.to')}</span>{who}</span> : null}
        <div className={s.acts}>{actions}{menu}</div>
        {/* Right before what it opens. */}
        {expandable ? <IconButton className={s.toggle} size="sm" icon={open ? 'chevron-down' : 'chevron-right'}
          label={kit(open ? 'table.collapseRow' : 'table.expandRow')} aria-expanded={open} aria-controls={panel}
          onPress={() => setOpen((was) => !was)} /> : null}
        {expandable ? (
          <div id={panel} className={s.details} hidden={!open}>
            {open && preview ? <Live target={target} url={preview.url} up={preview.up} name={name} /> : null}
            {open ? details : null}
          </div>
        ) : null}
      </article>
    </div>
  );
}
