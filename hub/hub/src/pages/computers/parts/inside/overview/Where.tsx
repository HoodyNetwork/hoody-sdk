// The facts of its server: where the computer runs, how big it is, what it costs and how much room is left there; its project and
// its realms. Usage on demand.
import { CopyButton, ErrorState, IconButton, InfoTip, Meter, Skeleton, TextButton, UpgradeLink, formatBinaryBytes, formatBytes, formatMemory, formatNumber, formatStorage, useCanUpgrade, useStrings } from '@kit';
import { commerceRules, listingRules, routingNode, serverFragment } from '@core';
import type { ReactElement } from 'react';
import { Area, FactLines } from '@kit/look';
import { ServerHover } from '@kit/thing';
import { links as billing } from '../../../../billing/links';
import { useCpuReread, useShownRealm, useSubscriptions, useUsage } from '../../../data';
import { bucket, coresText, dateOf, dayText, diskGbOf, serverKindOf, serverLabel, usageOfText, usageReadings } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer, Project, Realm } from '../../../types';
import { ServerLabel } from '../../Bits';
import { ProjectFact } from '../../Overview';
import { RealmsLine } from '../../RealmsLine';
import { serverAmongFacts, serverShown, sizeAmongFacts } from '../../serverShown';
import { computerUpgrade, upgradeReadings } from '../../upgrade';
import { useServerOf } from '../../useServerOf';
import s from './overview.module.css';
import strings from './strings.en.json';
import { useRequests } from './events';
import { useTraffic } from './traffic';

export interface WhereProps {
  c: Computer;
  usageOn: boolean;
  onUsageOn: (on: boolean) => void;
  /** Set here: whether a high processor reading is about to be read again by itself (DetailView's version read waits for it). */
  rereads?: { current: boolean } | undefined;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  /** Opens the computer's realms; absent where this sign-in may not change them. */
  onRealms: (() => void) | undefined;
}

export function Where({ c, usageOn, onUsageOn, rereads, projects, realms, onRealms }: WhereProps) {
  const shown = useShownRealm();
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const own = useServerOf(c);
  const server = serverShown(c, own);
  const at = serverLabel(c);
  // Its name or its plan; place and size have lines of their own.
  const among = serverAmongFacts(c, own);
  const node = routingNode(c);
  // What the computer's row leaves out of a server without a name of its own (place, size) comes from the server itself.
  const place = serverFragment(listingRules.cityHere(c.server?.city, c.server?.country)) || (among.named ? '' : serverFragment(own?.place)) || at.place;
  // An older API's technical name may carry a whole id: no name for people.
  const name = among.name || place || (/[a-f0-9]{24}/i.test(node) ? '' : node);
  const size = sizeAmongFacts(c, own);
  const disk = diskGbOf(c);
  const running = bucket(c.status) === 'running';
  const cost = useCost(c);
  // The server's upgrade; the kit's link decides who may see it. With usage shown, a high meter counts too.
  const usage = useUsage(c.id, usageOn && running);
  const up = computerUpgrade(own, usageOn && running && !usage.isError && usage.data ? upgradeReadings(usage.data).map((r) => r.v) : []);
  const shares = size.kind === 'dedicated' ? tp('create.dedicatedHelp') : server.name ? tp('usage.shared', { server: server.name }) : tp('usage.sharedNoServer');
  const left = own?.cap && own.cap.max > 0 ? Math.max(0, own.cap.max - own.cap.used) : null;
  // The upgrade button says "Full" itself where this person has one.
  const saysFull = useCanUpgrade(up.available) && up.prominence === 'full';
  const upgrade = up.available === 'none' ? null : <UpgradeLink available={up.available} prominence={up.prominence} href={billing.plans} label={tp('ov.upgrade')} />;
  const room = left !== null && !(left === 0 && saysFull) ? <span>{left > 0 ? t('where.room', { count: left }) : t('where.full')}</span> : null;
  return (
    <Area title={t('where.title')} className={s.now ?? ''} action={running ? <TextButton onPress={() => onUsageOn(!usageOn)} aria-expanded={usageOn}>{t(usageOn ? 'where.usage.hide' : 'where.usage')}</TextButton> : null}>
      <FactLines label={t('where.title')} items={[
        // Without a name, a place and a way there is nothing to say about it.
        ...(name || server.href ? [{ label: t('where.server'), ...(server.href ? { href: server.href, hover: (line: ReactElement) => <ServerHover computer={c.id}>{line}</ServerHover> } : {}),
          value: <ServerLabel computer={c} place={false} name={name || t('where.server')} whole card="around" /> }] : []),
        // Left out only where the place stands in for the name: a server somebody called "Denver" may be anywhere.
        ...(place && among.name ? [{ label: t('where.place'), value: place }] : []),
        { label: t('where.size'), value: (
          <span className={s.values}>
            {size.cores !== null ? <span>{coresText(size.cores, size.kind, tp)}</span> : null}
            {size.ramGb !== null ? <span>{formatMemory(size.ramGb)}</span> : null}
            <span className={s.last}>{disk !== null ? tp('create.diskSize', { size: formatStorage(disk) }) : null}<InfoTip text={shares} subject={t('where.title')} /></span>
          </span>
        ) },
        // A free server without a name of its own is called "Free": that is its price too.
        ...(cost && (among.named || serverKindOf(c) !== 'free') ? [{ label: t('where.price'), value: cost }] : []),
        ...(room || upgrade ? [{ label: t('where.space'), value: <span className={s.values}>{room}{upgrade}</span> }] : []),
        // Its technical name, which the command line, the API and the addresses take.
        ...(node && node !== name ? [{ label: tp('head.serverName'), hasCopy: true, value: <><bdi dir="ltr" translate="no">{node}</bdi><CopyButton text={node} size="sm" label={tp('copy.what', { what: tp('head.serverName') })} /></> }] : []),
        // Links and buttons of their own: the row itself is no link.
        { label: tp('fact.project'), hasCopy: true, value: <span className={s.project}><ProjectFact id={c.project_id} projects={projects} /></span> },
        { label: tp('fact.realms'), value: <span className={s.realms}><RealmsLine ids={c.realm_ids ?? []} realms={realms} shown={shown} name={c.name} {...(onRealms ? { onManage: onRealms } : {})} /></span> },
      ]} />
      {usageOn && running ? <UsageLine c={c} rereads={rereads} /> : null}
    </Area>
  );
}

/** What the computer's server costs, as far as it is known; nothing on a guess. */
function useCost(c: Computer): string | null {
  const t = useStrings(strings);
  const subs = useSubscriptions();
  if (serverKindOf(c) === 'free') return t('where.free');
  const id = c.server_id || c.server?.id;
  const sub = id ? subs.data?.items.find((x) => x.server_id === id) : undefined;
  const renewal = sub?.terms?.renewal;
  if (renewal) {
    const price = commerceRules.centsText(renewal.chargeCents);
    const months = renewal.fallsBackToMonthly ? 1 : renewal.termMonths;
    return months === 12 ? t('where.year', { price }) : t('where.cost', { count: months, price });
  }
  const list = sub?.plan?.price_cents_per_month;
  if (typeof list === 'number' && Number.isSafeInteger(list) && list >= 0) return t('where.cost', { count: 1, price: commerceRules.centsText(list) });
  const ends = dateOf(c.server?.expires_at);
  return ends && ends.getTime() > Date.now() ? t('where.paid', { date: dayText(ends) }) : null;
}

/** Processor, memory and disk as they are used now: read only when asked for. */
function UsageLine({ c, rereads }: { c: Computer; rereads: { current: boolean } | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const usage = useUsage(c.id, true);
  useCpuReread(c.id, true, usage, rereads);
  if (usage.isPending) return <Skeleton variant="text" rows={1} />;
  if (usage.isError) return <ErrorState size="sm" title={tp('usage.failed')} error={usage.error} onRetry={() => void usage.refetch()} retrying={usage.isFetching} />;
  if (!usage.data) return <p className={s.none}>{tp('usage.none')} <TextButton onPress={() => void usage.refetch()}>{t('now.again')}</TextButton></p>;
  const data = usage.data;
  // A computer without a disk size of its own (on a dedicated server): how much of its server's disk it uses.
  const onServer = data.diskBytes && data.diskBytes.total === 0 && data.diskBytes.used > 0 ? tp('usage.ofServer', { used: formatBinaryBytes(data.diskBytes.used) }) : null;
  return (
    <div className={s.usageBox}>
      <dl className={s.usage}>
        {usageReadings(data).map((r) => {
          const of = r.id === 'cpu' ? null : data[r.id];
          return (
            <div key={r.id}>
              <dt>{t(`where.${r.id}`)}</dt>
              <dd>
                {r.v === null || r.text === null ? (r.id === 'disk' && onServer) || '—' : <><Meter value={r.v} label={tp(`usage.${r.id}`, { pct: r.text })} /><strong>{r.text}%</strong></>}
                {of && r.id !== 'cpu' && of.total > 0 ? <span>{usageOfText(r.id, of, tp)}</span> : null}
              </dd>
            </div>
          );
        })}
        <TrafficNow c={c} />
        {typeof data.processes === 'number' ? <div><dt>{t('where.processes')}</dt><dd>{formatNumber(data.processes)}</dd></div> : null}
        <RequestsNow c={c} />
      </dl>
      <IconButton icon="reload" size="sm" label={t('where.again')} onPress={() => void usage.refetch()} />
    </div>
  );
}

/** Web requests of this month; nothing where the computer's server does not count them. */
function RequestsNow({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const got = useRequests(c.id);
  if (!got) return null;
  const count = formatNumber(got.count);
  return <div><dt>{t('where.requests')}</dt><dd>{got.least ? t('where.requests.least', { count }) : count}<InfoTip text={t('where.requests.what', { name: c.name })} subject={t('where.requests')} /></dd></div>;
}

/** What moves right now, over the network and on the disk; nothing where the computer does not say it. */
function TrafficNow({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const now = useTraffic(c);
  return (
    <>
      {(['net', 'disk'] as const).map((id) => {
        const speed = now[id];
        if (speed === undefined) return null;
        const what = id === 'net' ? 'where.net' : 'where.io';
        return <div key={id}><dt>{t(what)}</dt><dd>{speed ? t(`${what}.now`, { a: formatBytes(speed[0]), b: formatBytes(speed[1]) }) : t('where.measuring')}</dd></div>;
      })}
    </>
  );
}
