import type { ReactNode } from 'react';
import { serverFragment, useCore } from '@core';
import { ComputerRows, CutFrame, Disclosure, Icon, InfoTip, Link, Meter, MarkCell, Monogram, RowNote, SignText, StatusPill, TextButton, UpgradeLink, formatMemory, formatStorage, hubLocale, keepUnits, useStrings } from '@kit';
import { links as billingLinks } from '../../../billing/links';
import { coresText, renewsLine, serverFull, subServerId, subView, type CpuKind } from '../../logic';
import { links } from '../../links';
import strings from '../../strings.en.json';
import type { Server, ServersAi } from '../../types';
import { Flag } from '../Bits';
import { computerRowOf } from '../computerRow';
import { ServerAiFoot } from '../ServerAi';
import detail from '../ServerDetail.strings.en.json';
import { roomUpgrade } from '../upgrade';
import { type Entry, planLimit, planSize } from './inventory';
import copy from './Servers.strings.en.json';
import s from './servers.module.css';

type T = ReturnType<typeof useStrings<typeof strings>>;
type Props = { entry: Entry };
type Open = (r: Server) => void;

function date(iso?: string | null) {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : null;
}

const rentalState = (status: string) => {
  switch (status) {
    case 'active': return 'sd.status.active';
    case 'hold': return 'sd.status.hold';
    case 'expired': return 'sd.status.expired';
    case 'terminated': return 'sd.status.terminated';
    default: return null;
  }
};

export function Location({ entry }: Props) {
  return !entry.shown?.includesCity && entry.place ? <span className={s.place}><Flag cc={entry.cc}><bdi>{entry.place}</bdi></Flag></span> : null;
}

export function Identity({ entry, onOpen, card }: Props & { onOpen: Open; card?: boolean }) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const sd = useStrings(detail);
  const name = entry.name || local('plan');
  const title = entry.shown?.includesPlan ? undefined : serverFragment(entry.sub?.plan?.title);
  const kind = entry.kind === 'subserver' ? local('plan') : t(`srv.group.${entry.kind}`);
  // A matching subscription and the dedicated hardware may report different specifications.
  const plan = entry.kind === 'metal' && entry.sub ? specs(planSize(entry.sub), 'shared', t) : '';
  const label = (
    <span className={card ? s.type : undefined}>
      {title && title !== name && <><bdi className={s.title}>{title}</bdi>{!card && ' · '}</>}
      <span>{kind}</span>
    </span>
  );
  const labelText = title && title !== name ? (card ? `${title} ${kind}` : `${title} · ${kind}`) : kind;
  const planLabel = plan ? (
    <span className={s.planTip}>
      <InfoTip subject={t('srv.col.specs')} text={local('planSize', { size: plan })} name={labelText}>
        {label}
      </InfoTip>
    </span>
  ) : label;
  const mark = <Monogram name={name} size={card ? 'lg' : 'md'} tint={entry.kind === 'free' ? 'teal' : entry.kind === 'metal' ? 'purple' : 'orange'} />;
  const heading = (
    <span className={s.name}>
      <strong dir="auto">{name}</strong>
      {entry.server && <Icon name="chevron-right" size="sm" tone="muted" />}
    </span>
  );
  return (
    <div className={s.identity}>
      {card && mark}
      <div className={s.identityBody}>
        {card ? heading : <MarkCell mark={mark}>{heading}</MarkCell>}
        {card && <Location entry={entry} />}
        {!card && (plan ? planLabel : <RowNote>{label}</RowNote>)}
        {!!entry.history.length && (
          <div data-row-actions="">
            <Disclosure title={local('history')} heading={false}>
              {entry.history.map((r, i) => (
                <TextButton literal key={r.rentalId} onPress={() => onOpen(r)}>
                  {local('rental', { number: i + 1 })}{rentalState(r.status) && ` · ${sd(rentalState(r.status)!)}`}
                </TextButton>
              ))}
            </Disclosure>
          </div>
        )}
      </div>
      {card && <div className={s.plan}>{planLabel}</div>}
    </div>
  );
}

/** Only the subscription's billing code decides which date and price to show. A rental hold is independent. */
export function Billing({ entry, actions }: Props & { actions?: ReactNode }) {
  const t = useStrings(strings);
  const sd = useStrings(detail);
  const local = useStrings(copy);
  const { server, sub } = entry;
  const state = sub && subView(sub);
  const through = date(sub?.paid_through);
  const closed = state?.key === 'stEnded' || state?.key === 'stFailed';
  const renewal = sub && through && !closed ? renewsLine(sub, through) : null;
  const rental = server && rentalState(server.status);
  const rentalProblem = rental && rental !== 'sd.status.active';
  const days = server?.days;
  const showDays = (!renewal || rentalProblem) && days != null && !server?.free && (days > 0 || !rental);
  return (
    <div className={s.billing} data-attention={entry.attention || undefined}>
      <div className={s.terms}>
        <div className={s.state}>
          {state && !(rentalProblem && sub?.state === 'active') && <StatusPill plain wrap dot tone={state.tone}>{t(`sub.${state.key}`, { date: date(sub?.delete_at) ?? '' })}</StatusPill>}
          {rental && (!state || rentalProblem) && (
            <StatusPill plain wrap dot tone={rental === 'sd.status.active' ? 'ok' : 'warn'}>{sub && rentalProblem ? local('rentalState', { state: sd(rental) }) : sd(rental)}</StatusPill>
          )}
          {showDays && <RowNote>{t('srv.days', { count: days })}</RowNote>}
        </div>
        {renewal && <span>{t(renewal.k, renewal.v)}</span>}
        {closed && through && <span>{local('paidThrough', { date: through })}</span>}
        {server?.free && !sub && <span>{local('noRenewal')}</span>}
      </div>
      {actions}
    </div>
  );
}

function specs(size: Entry['size'], kind: CpuKind, t: T) {
  return [
    size.cpu !== null && (kind === 'unknown' ? keepUnits(t('srv.cpu', { count: size.cpu })) : coresText(size.cpu, kind, t)),
    size.ram !== null && t('srv.ram', { size: formatMemory(size.ram) }),
    size.disk !== null && t('srv.disk', { size: formatStorage(size.disk) }),
  ].filter(Boolean).join(' · ');
}

export function Specs({ entry, card }: Props & { card?: boolean }) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const size = entry.shown?.includesSize ? { cpu: null, ram: null, disk: entry.size.disk } : entry.size;
  const { cpu, ram, disk } = size;
  const kind = entry.kind === 'metal' ? 'dedicated' : entry.kind === 'other' ? 'unknown' : 'shared';
  const part = kind === 'shared' ? t('card.vcpu') : t(kind === 'dedicated' ? 'card.dedicated' : 'card.cores', { count: cpu ?? 0 });
  const words = specs(size, kind, t);
  if (!words) return null;
  return (
    <div className={s.specs}>
      {card ? (
        <div className={s.sizes} aria-label={words}>
          {cpu !== null && <div><b className={s.figure}>{cpu}</b><RowNote>{part}</RowNote></div>}
          {ram !== null && <div><b className={s.figure}>{formatMemory(ram)}</b><RowNote>{local('memory')}</RowNote></div>}
          {disk !== null && <div><b className={s.figure}>{formatStorage(disk)}</b><RowNote>{t('usage.label.disk')}</RowNote></div>}
        </div>
      ) : <span>{words}</span>}
    </div>
  );
}

function Capacity({ entry }: Props) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const cap = entry.cap;
  if (!cap) {
    const max = planLimit(entry);
    return max ? <RowNote>{local('max', { count: max })}</RowNote> : null;
  }
  const full = serverFull(entry);
  const left = Math.max(0, cap.max - cap.used);
  const pct = cap.used / Math.max(1, cap.max) * 100;
  return (
    <div className={s.capacity}>
      <Meter size="fill" value={Math.min(pct, 100)} tone={full || pct >= 75 ? 'warn' : 'neutral'} label={local('slots', { used: cap.used, max: cap.max })} />
      <div className={s.split}>
        <span>{local('slots', { used: cap.used, max: cap.max })}</span>
        {full ? <StatusPill tone="warn">{t('srv.full')}</StatusPill> : <span>{local('left', { count: left })}</span>}
      </div>
    </div>
  );
}

/** How far the computers' list was read. whole: to its end; counting: a page of it is being read; partial: a page is missing. */
export type ListRead = 'whole' | 'counting' | 'partial';

/** How many computers are on it, in words; null: nothing true can be said (yet). From part of the list a number is only a
 *  least, and while the rest is being read none is said. With a realm picked the list is that realm's, and the words say so. */
function useCountWords(entry: Entry, read: ListRead): string | null {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const inRealm = useCore().realm !== 'all';
  const n = entry.machines?.length;
  if (n === undefined || read === 'counting') return null;
  if (read === 'partial') return n > 0 ? t('pp.ov.cx.atLeast', { count: n }) : null;
  if (!inRealm || entry.total === n) return t('srv.computers', { count: n });
  return entry.total !== undefined && entry.total > n ? local('hereOf', { count: n, all: entry.total }) : local('here', { count: n });
}

export function Machines({ entry, card, read }: Props & { card?: boolean; read: ListRead }) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const { server, machines, sub } = entry;
  const count = useCountWords(entry, read);
  const id = server?.id || (sub && subServerId(sub));
  if (!id) return null;
  const href = `${links.list}?server=${encodeURIComponent(id)}`;
  const up = server && roomUpgrade({ ...server, cap: entry.cap }, serverFull(entry));
  return (
    <div className={s.machines}>
      <div className={s.split}>
        {count !== null ? <Link variant="nav" href={href}><SignText sign={{ pixel: 'computer' }}>{count} {t('nav.more')}</SignText></Link>
          : <RowNote>{local(read === 'counting' ? 'counting' : 'missing')}</RowNote>}
        {card && !entry.cap && <Capacity entry={entry} />}
      </div>
      {(!card || entry.cap) && <Capacity entry={entry} />}
      {card && machines && machines.length > 0 && <ComputerRows computers={machines.slice(0, 3).map(computerRowOf)} />}
      {card && read === 'whole' && machines && machines.length > 3 && <Link variant="nav" href={href}>{local('more', { count: machines.length - 3 })}</Link>}
      {!card && up && <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />}
    </div>
  );
}

type AiRead = { data: ServersAi | undefined; error: unknown };

/** A server's AI use: the card's footer. */
export function AiUse({ entry, ai }: Props & { ai: AiRead }) {
  const r = entry.server;
  return r && <ServerAiFoot id={r.id} read={ai} room={roomUpgrade({ ...r, cap: entry.cap }, serverFull(entry))} />;
}

export function ServerCard({ entry, actions, ai, onOpen, read }: Props & {
  actions: ReactNode;
  ai: AiRead;
  onOpen: Open;
  read: ListRead;
}) {
  return (
    <CutFrame as="article" aria-label={entry.name} className={s.card} innerClassName={s.face}>
      <Identity entry={entry} onOpen={onOpen} card />
      <Billing entry={entry} actions={actions} />
      <Machines entry={entry} card read={read} />
      <Specs entry={entry} card />
      {entry.server && (
        <div data-row-actions="" className={s.cardFoot}>
          <AiUse entry={entry} ai={ai} />
        </div>
      )}
    </CutFrame>
  );
}
