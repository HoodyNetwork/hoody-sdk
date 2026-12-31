// The card of a server's row in the menu (shell/serverCard.tsx loads this file by itself): the facts of "Your servers" in at most six
// lines, what needs the person first. Everything comes from reads that are made once for all rows; opening a card reads nothing.
import { listingRules, useCore } from '@core';
import { Link, Row, TextButton, useStrings } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { formatMemory, formatNumber, formatStorage } from '@kit/format';
import { useEffect, type ReactNode } from 'react';
import { useKindsRead, useSubs } from '../../data';
import { links } from '../../links';
import { useFact } from './facts';
import { homeOf, useHave, useStep } from './Have';
import type { Machine } from './room.pure';
import { ServerUse, ServerWho } from './ServerFacts';
import words from './card.strings.en.json';
import s from './card.module.css';

export interface CardOf { id: string; card: (close: () => void) => ReactNode }
/** The card of the server that holds one of these computers; undefined: none is known. */
export type FindCard = (computers: readonly string[]) => CardOf | undefined;

/** The size of the server itself: a plan's own numbers, or the machine's. */
function useSize(m: Machine): string {
  const t = useStrings(words);
  const subs = useSubs().data?.subs;
  const rented = useKindsRead().data?.servers.find((x) => x.serverId === m.serverId);
  const plan = m.row.kind === 'plan' ? subs?.find((x) => x.id === m.row.id)?.plan?.resources : undefined;
  const metal = m.row.kind === 'metal';
  const cores = plan?.cpu_cores ?? rented?.presentation?.cpu, ram = plan?.ram_gb ?? rented?.presentation?.ram, disk = plan?.disk_limit_gb ?? rented?.diskGb;
  return [cores && t(metal ? 'cores' : 'vcpu', { count: cores, n: formatNumber(cores) }), ram && t('memory', { size: formatMemory(ram) }), disk && t('disk', { size: formatStorage(disk) }), metal && rented?.mbps && listingRules.bandwidthLine(rented.mbps)].filter(Boolean).join(' · ');
}

function ServerCard({ m, close }: { m: Machine; close: () => void }) {
  const t = useStrings(words);
  const banned = !!useCore().identity?.banned;
  // The very words of the line in "Your servers", so a suspended account is asked for no amount here either.
  const f = useFact(m, true);
  const size = useSize(m);
  const step = useStep(m, banned, links.subscriptions);
  return (
    <div className={s.card}>
      <ServerWho f={f} />
      {f.needs && f.next && <p className={s.needs}><Lamp state="needs" size={12} /><span>{f.next}</span></p>}
      {/* "As many as fit" is no news about this server; a note with more to say (Hoody AI used up) is. */}
      <ServerUse f={f.noteTip ? f : { ...f, useNote: '' }} />
      {size && <p>{size}</p>}
      {/* What needs the person has said when; the price alone would add nothing then. */}
      {!f.needs && (f.price || f.next) && <p className={s.money}>{[f.price, f.next].filter(Boolean).join(' · ')}</p>}
      <Row wrap gap={3}>
        {step.urgent && step.again && <TextButton onPress={step.again}>{step.label}</TextButton>}
        {step.urgent && !step.again && <Link variant="nav" href={step.href} onPress={close}>{step.label}</Link>}
        <Link variant="nav" href={homeOf(m)} onPress={close}>{t('open')}</Link>
      </Row>
    </div>
  );
}

/** The same facts for whoever hears the row: the card itself is for the eyes. */
function Spoken({ m, id }: { m: Machine; id: string }) {
  const f = useFact(m, true);
  const size = useSize(m);
  return <span id={id} hidden>{[f.needs && f.next, f.plan, f.use, size, f.price, !f.needs && f.next].filter(Boolean).join('. ')}</span>;
}

const idOf = (m: Machine): string => 'server-card-' + m.row.id;

/** Reads once for every row, and says how to find a card. */
export function ServerCards({ on }: { on: (find: FindCard) => void }) {
  const { machines } = useHave();
  useEffect(() => {
    on((computers) => {
      const m = machines.find((x) => x.computers.some((c) => computers.includes(c.id)));
      return m && { id: idOf(m), card: (close) => <ServerCard m={m} close={close} /> };
    });
  }, [machines, on]);
  return <>{machines.filter((m) => m.computers.length > 0).map((m) => <Spoken key={m.row.id} m={m} id={idOf(m)} />)}</>;
}
