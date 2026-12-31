// A server in front of its computers: its name (its own window), where it stands, what it is made of, what it costs and until
// when it is paid. Only what its own answers say. The List's group rows take the same pieces.
import { useContext } from 'react';
import { Icon, Link, LinkButton, MachineArt, planArt, PixelSign, ServerHover, TextButton, Tooltip, UpgradeLink, UpgradeScope, formatMemory, formatStorage, hubLocale, useCanUpgrade, useStrings, type RowActionEntry } from '@kit';
import { commerceRules } from '@core';
import { Lamp, type LampState } from '@kit/chat/Lamp';
import { SpecSheet } from '@kit/look/SpecSheet';
import { links as billingLinks } from '../../../../billing/links';
import { links } from '../../../links';
import { coresText, renewsLine, subView } from '../../../logic';
import page from '../../../strings.en.json';
import type { ServerAi } from '../../../types';
import { Flag } from '../../Flag';
import { ServerRoomLine } from '../../room/Room';
import detail from '../../ServerDetail.strings.en.json';
import { Free, SizeContext, type PlaceAt } from './Group';
import type { Rack } from './racks.pure';
import { useHere } from './Sorts';
import { aiPeak, usePlateFacts } from './usePlateFacts';
import strings from './strings.en.json';
import s from './all.module.css';

const day = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short' }) : null;
};
const LAMP: Partial<Record<string, LampState>> = { warn: 'needs', danger: 'failed' };

/** What it costs and until when, or what is owed: one quiet line, with the lamp where it needs the person; then its disk, only
 *  once that is low or full. */
export function Terms({ rack }: { rack: Rack }) {
  return <><Paid rack={rack} /><ServerRoomLine computers={rack.computers} /></>;
}
function Paid({ rack }: { rack: Rack }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const e = rack.entry;
  const ended = rack.past || (rack.computers.length > 0 && rack.computers.every((c) => c.server_expired)) ? <span>{t('server.ended')}</span> : null;
  if (!e) return ended;
  const { sub, server } = e;
  if (server?.free && !sub) return <span>{tp('filter.plan.free')}</span>;
  const state = sub && subView(sub);
  const until = day(sub?.paid_through);
  if (sub && state && state.tone !== 'ok') {
    const line = until ? renewsLine(sub, until) : null;
    const unpaid = line?.k === 'sub.unpaidSincePrice' || line?.k === 'sub.unpaidSince';
    const lamp = LAMP[state.tone];
    return (
      <span className={s.owed}>
        {lamp ? <Lamp state={lamp} /> : null}
        {unpaid ? t('server.unpaid', { date: line.v.date }) : tp(`sub.${state.key}`, { date: day(sub.delete_at) ?? '' })}
      </span>
    );
  }
  if (sub && until) {
    const r = sub.auto_renew === false ? null : sub.terms?.renewal;
    const line = renewsLine(sub, until);
    return r ? <><span>{t('server.price', { count: r.termMonths, price: commerceRules.centsText(r.chargeCents) })}</span><span>{tp('sub.renews', { date: until })}</span></> : <span>{tp(line.k, line.v)}</span>;
  }
  return server?.days != null && server.days > 0 ? <span>{tp('srv.days', { count: server.days })}</span> : ended;
}

/** The machine it is, as Servers draws it: the silver box of Free, the yellow one of Plus, the dark stack of Pro, the rack of
 *  a whole machine. One whose plan is not known gets the plain sign, never a guess. */
export function ServerPicture({ rack }: { rack: Rack }) {
  const title = rack.entry?.sub?.plan?.title;
  const kind = rack.entry?.kind;
  const art = kind === 'metal' ? 'bare' : kind === 'free' ? 'free' : kind === 'subserver' && title ? planArt(title) : null;
  if (art) return <MachineArt kind={art} />;
  return isPictured(rack) ? <PixelSign name="server" /> : null;
}
/** False for computers whose server is gone: they have no machine to draw, and no place is kept for one. */
export const isPictured = (rack: Rack): boolean => !!(rack.id || rack.entry);

const Place = ({ rack }: { rack: Rack }) => (rack.place ? <Flag cc={rack.cc}><bdi>{rack.place}</bdi></Flag> : null);

/** Where it stands and what it is made of, for the List's group row. */
export function Made({ rack }: { rack: Rack }) {
  const t = useStrings(page);
  const { cpu, ram, disk } = rack.size;
  return (
    <>
      <Place rack={rack} />
      {cpu !== null || ram !== null || disk !== null ? (
        <ul className={s.size}>
          {cpu !== null ? <li>{coresText(cpu, rack.cpuKind, t)}</li> : null}
          {ram !== null ? <li>{t('size.ram', { size: formatMemory(ram) })}</li> : null}
          {disk !== null ? <li>{t('create.diskSize', { size: formatStorage(disk) })}</li> : null}
        </ul>
      ) : null}
    </>
  );
}

/** How much of its AI is used: the busiest allowance alone, in words. More of it is offered in the server's own window. */
export function AiWords({ ai }: { ai: ServerAi }) {
  const t = useStrings(strings);
  const peak = aiPeak(ai);
  if (!peak) return null;
  return <span>{peak.pct < 100 ? t('ai.used', { pct: peak.pct }) : peak.back ? t('ai.back', { time: peak.back }) : t('ai.full')}</span>;
}

/** A spec sheet: the machine and its name as the head, what is wrong, then one line for each thing it has, the words at the left
 *  and the figures on one edge at the right. What can fill up has its bar in the line under it.
 *  `actions`: what the server asks for now (Pay now, Turn on auto-renew, Start it again). */
export function ServerPlate({ rack, away, actions, ai }: { rack: Rack; /** Computers on it that this view does not list. */ away: number; actions: readonly RowActionEntry[]; ai?: ServerAi | string | undefined }) {
  const own = useStrings(strings);
  const size = useContext(SizeContext);
  const { plan, problems, facts, notes } = usePlateFacts(rack, actions, ai);
  const title = rack.nameless ? <Flag cc={rack.cc}><bdi>{rack.nameless}</bdi></Flag> : <bdi>{rack.name}</bdi>;
  const link = rack.id ? <Link variant="plain" href={links.server(rack.id)} aria-label={rack.name}>{title}<Icon name="chevron-right" size="sm" /></Link> : null;
  const name = <h2 className={s.title}>{link ? <Tooltip content={typeof ai === 'string' ? ai : ''} isDisabled={typeof ai !== 'string'}><ServerHover under server={typeof ai === 'string' ? undefined : rack.id ?? undefined}>{link}</ServerHover></Tooltip> : title}</h2>;
  return (
    <SpecSheet
      small={!rack.computers.length || size === 'line'}
      picture={isPictured(rack) ? <ServerPicture rack={rack} /> : undefined}
      title={name}
      about={rack.place || plan ? <><Place rack={rack} />{plan ? <span>{plan}</span> : null}</> : undefined}
      problems={problems}
      facts={facts}
      notes={away > 0 ? [...notes, own('free.elsewhere', { count: away })] : notes}
    />
  );
}

/** Another server is not a bigger one: the arrow of every way to another page, not the one that points up. */
export function AnotherServer({ from, button = false }: { from: string; button?: boolean }) {
  const t = useStrings(strings);
  const href = billingLinks.getServer('room', { from });
  if (!useCanUpgrade('plan')) return null;
  return button ? <LinkButton size="sm" variant="secondary" href={href}>{t('full.another')}</LinkButton>
    : <Link variant="nav" iconEnd="arrow-right" href={href}>{t('full.another')}</Link>;
}

/** The one offer of a full server: a paid shared one can grow; for any other, another server. */
export function FullOffer({ rack }: { rack: Rack }) {
  const t = useStrings(strings);
  const from = useHere();
  const sub = rack.entry?.sub;
  const grows = !!sub && !rack.whole && sub.state === 'active';
  if (!grows) return <AnotherServer from={from} />;
  return <UpgradeScope><UpgradeLink available="plan" href={billingLinks.getServer('servers', { from, sub: sub.id })} label={t('full.bigger')} /></UpgradeScope>;
}

/** The place for one more computer. It never goes missing without a word: a server that takes none says why, with the way out. */
export function NextPlace({ rack, at, actions, onNew }: { rack: Rack; at: PlaceAt; actions: readonly RowActionEntry[]; onNew: (() => void) | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const td = useStrings(detail);
  const from = useHere();
  const { entry, left, max } = rack;
  if (rack.room) {
    // That a whole machine has no fixed limit is said once, on its sheet.
    const line = left !== null ? t('free.left', { count: left }) : undefined;
    return onNew ? <Free at={at} title={t('free.new')} line={line} label={t('free.newOn', { server: rack.name })} onPress={onNew} /> : <Free at={at} title={line ?? (rack.whole ? t('free.whole') : t('free.unknown'))} />;
  }
  if (rack.full) return <Free at={at} title={t('full.of', { used: rack.used, max: max ?? rack.used })}><FullOffer rack={rack} /></Free>;
  if (rack.over || (rack.computers.length > 0 && rack.computers.every((c) => c.server_expired))) return <Free at={at} title={t('server.ended')}><AnotherServer from={from} /></Free>;
  if (!entry) return <Free at={at} title={t('free.unknown')} />;
  const state = entry.sub && subView(entry.sub);
  const step = actions.find((a) => a !== '-');
  const why = state && state.tone !== 'ok' ? tp(`sub.${state.key}`, { date: day(entry.sub?.delete_at) ?? '' }) : entry.server?.status === 'hold' ? td('sd.status.hold') : undefined;
  // What is owed has its one button on the sheet beside this place (usePlateFacts): here only the reason, never the button again.
  const onSheet = !!step && (state?.tone === 'warn' || state?.tone === 'danger');
  // Without a step of its own the way out stands in the server's window (Extend rental).
  return (
    <Free at={at} title={t('free.none')} line={why}>
      {onSheet ? null : step ? <TextButton onPress={step.onAction}>{step.label}</TextButton> : rack.id ? <Link variant="nav" href={links.server(rack.id)}>{tp('wall.server')}</Link> : null}
    </Free>
  );
}
