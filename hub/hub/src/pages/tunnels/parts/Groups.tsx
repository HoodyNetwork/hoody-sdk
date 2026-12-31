// The web page's list: one card per device. Every command on a laptop is a connection of its own, so a device is what shares
// one address; state and Disconnect belong to the port's line. Its head is the way itself, drawn: your laptop, an arrow, the computer.
// Under it one line per port: what it is, its address, who reaches it, and Open and Copy at the one right edge.
import { ActionMenu, Button, ComputerLetter, ComputerLink, CopyButton, IconButton, InfoTip, PixelSign, SegmentedControl, Tag, When, openOutside, useShellData, useStringParts, useStrings, type DataView, type MenuEntry } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Surface } from '@kit/look';
import type { ReactNode } from 'react';
import { midAddress, usualName, type TunnelRow } from '../logic';
import strings from '../strings.en.json';
import { State, type StateTone } from './Row';
import s from './Tunnels.module.css';

interface Said { tone: StateTone; word: string }
export interface GroupRow {
  row: TunnelRow;
  address: string;
  isNew: boolean;
  /** Only when it is not simply connected. */
  state: Said | null;
  /** Since when its device is away. */
  since: number | null;
  menu: readonly MenuEntry[];
  onOpen: () => void;
}
export interface Group {
  id: string;
  /** Where the device connects from, masked; '' when it may not be shown. */
  from: string;
  /** The listeners whose device is away: the way is drawn faint. */
  away: boolean;
  rows: readonly GroupRow[];
}
type Kind = 'all' | 'expose' | 'pull';
/** Search, the two ways and the order: only where there are many ports. */
export interface GroupTools {
  /** The page's list view: its words. */
  view: Pick<DataView<unknown>, 'q' | 'setQ'>;
  kind: Kind;
  onKind: (kind: Kind) => void;
  desc: boolean;
  onOrder: () => void;
}
export interface GroupsProps {
  groups: readonly Group[];
  computer: string;
  /** Its name is a link to it; without the id it has no name of its own yet. */
  computerId?: string | undefined;
  /** Said while the pointer or the keyboard is on the number of ports. */
  about?: string | undefined;
  tools?: GroupTools | undefined;
  onClear: () => void;
}

export function Groups({ groups, computer, computerId, about, tools, onClear }: GroupsProps) {
  const t = useStrings(strings);
  const { computers } = useShellData();
  // The program tells an address, never a device's name or kind, and two devices behind one connection share the address.
  const from = (g: Group) => (g.from && !g.away ? t('group.at', { from: g.from }) : t('open.device.yours'));
  const ports = (g: Group) => t('ports', { count: g.rows.filter((r) => r.row.port !== null).length });
  return (
    <div className={s.groups} role="group" aria-label={t('title')}>
      {tools ? (
        <div className={s.tools}>
          <ListSearch view={tools.view} label={t('search')} />
          <SegmentedControl<Kind>
            label={t('col.reach')}
            value={tools.kind}
            onChange={tools.onKind}
            items={[{ id: 'all', label: t('kind.all') }, { id: 'expose', label: t('reach.expose') }, { id: 'pull', label: t('reach.pull', { name: computer }) }]}
          />
          <IconButton icon={tools.desc ? 'arrow-down' : 'arrow-up'} label={t(tools.desc ? 'sort.portAsc' : 'sort.portDesc')} onPress={tools.onOrder} />
        </div>
      ) : null}
      {groups.length === 0 ? <p className={s.none}>{t('noMatch')} <Button size="sm" variant="ghost" onPress={onClear}>{t('clear')}</Button></p> : null}
      {groups.map((g, n) => (
        <Surface key={g.id} className={s.group} label={g.away ? t('group.reconnecting') : from(g)}>
          <header className={s.route} data-card-title="">
            <End sign="laptop" title={from(g)} fact={g.away ? t('group.reconnecting') : ''} />
            <span className={s.arrow} data-away={g.away || undefined} aria-hidden="true" />
            <End sign="computer" color={computers.find((c) => c.id === computerId)?.color} title={computerId ? <ComputerLink name={computer} id={computerId} variant="nav" sign={false} /> : computer} fact={n === 0 && about ? <InfoTip text={about} subject={ports(g)}>{ports(g)}</InfoTip> : ports(g)} />
          </header>
          <ul className={s.ports}>
            {g.rows.map((r) => <PortLine key={r.row.id} r={r} computer={computer} computerId={computerId} />)}
          </ul>
        </Surface>
      ))}
    </div>
  );
}

function End({ sign, color, title, fact }: { sign: 'laptop' | 'computer'; color?: string | undefined; title: ReactNode; fact: ReactNode }) {
  return (
    <div className={s.end}>
      {sign === 'computer' ? <ComputerLetter name="" color={color} /> : <PixelSign name={sign} size={24} />}
      <span className={s.endWords}><b>{title}</b>{fact ? <span>{fact}</span> : null}</span>
    </div>
  );
}

function PortLine({ r, computer, computerId }: { r: GroupRow; computer: string; computerId: string | undefined }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const { row, address, state } = r;
  const usual = usualName(row.port);
  const name = row.port === null ? t('kind.idle') : t('row.port', { port: row.port });
  const sign = row.kind === 'expose' ? 'web' : row.kind === 'pull' ? 'lock' : 'laptop';
  return (
    <li className={s.portLine} data-row-id={row.id}>
      <PixelSign name={sign} size={24} />
      <span className={s.what}>
        <button type="button" className={s.portName} onClick={r.onOpen}>{name}</button>
        {usual ? <span className={s.usual}>{t('usual', { what: usual })}</span> : null}
        {r.isNew ? <Tag>{t('new')}</Tag> : null}
      </span>
      <span className={s.addr} dir="ltr">{midAddress(address)}</span>
      <span className={s.who}>{state ? <State {...state} /> : tp(`reach.${row.kind}`, { name: <ComputerLink name={computer} {...(computerId ? { id: computerId } : {})} variant="quiet" dots={false} /> })}{r.since !== null ? <When at={r.since} /> : null}</span>
      <span className={s.acts}>
        {row.kind === 'expose' && address ? <Button size="sm" iconEnd="external" isDisabled={row.reconnecting} {...(row.reconnecting ? { disabledReason: t('open.away') } : {})} onPress={() => openOutside(address)}>{t('open.go')}</Button> : null}
        {address ? <CopyButton text={address} label={t('action.copy')} /> : null}
        {r.menu.length ? <ActionMenu items={r.menu} label={t('row.menu', { name })} about={{ sign, name }} /> : null}
      </span>
    </li>
  );
}
