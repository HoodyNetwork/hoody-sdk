// The room left on an opened computer: one small reading beside its state while all is well, a band under the head once its
// server's disk runs low or is full, or its memory has been used up for a while. First what costs nothing (free up space), then
// the larger plan, with its price and what it means. The button only opens the order window; nothing is bought by it.
import { ActionMenu, Band, Button, InfoTip, Link, LinkButton, Tooltip, UpgradeScope, formatBinaryBytes, formatMemory, formatRelative, formatStorage, useCanUpgrade, useGo, useStrings } from '@kit';
import { askOn, openAskDock } from '@kit/ask';
import { RoomMark } from '@kit/chat/RoomMark';
import { chooseComputer, useRoomOf } from '@core';
import { bucket, selOf, withoutKit } from '../../logic';
import type { Computer } from '../../types';
import { serverShown } from '../serverShown';
import { useServerOf } from '../useServerOf';
import { useOffer, type Offer } from './offer';
import s from './room.module.css';
import strings from './strings.en.json';
import { leftBy, shortName, useLowMemory, useRoom, useRoomSeen, type Room } from './useRoom';

const at = (c: Computer) => `/computers?sel=${encodeURIComponent(selOf(c))}`;
const storage = (c: Computer) => `${at(c)}&tab=storage`;
const canAsk = (c: Computer) => askOn() && !withoutKit(c) && bucket(c.status) === 'running';
/** The Ask panel is about the computer in use: this one becomes it first, or the question would not be taken. */
const ask = (c: Computer, text: string): void => {
  chooseComputer(c);
  openAskDock({ text, source: c.name, computer: c.id });
};

/** "41 GB of 75 GB disk used", beside the state, with a sign once it is low or full. */
export function RoomFact({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const room = useRoom(c);
  const server = shortName(serverShown(c, useServerOf(c)).name) || t('server');
  if (!room) return null;
  const { disk, level } = room;
  if (!disk) return <span className={s.fact} data-level="unread">{t('disk.unread')}</span>;
  const total = formatBinaryBytes(disk.total);
  const words = t(disk.sure ? 'disk' : disk.old ? 'disk.about' : 'disk.least', { used: formatBinaryBytes(disk.used), total });
  return (
    <Tooltip content={t(disk.exact ? 'disk.tip.exact' : disk.last ? 'disk.tip.own' : disk.sure ? 'disk.tip' : 'disk.tip.least', { total, server }) + (disk.old ? ' ' + t('old', { when: formatRelative(disk.old) }) : '')}>
      <Link variant="plain" href={storage(c)} className={s.fact} data-level={level ?? 'unread'} aria-label={t('disk.open', { name: c.name, words: level === 'low' || level === 'full' ? `${t(`${level}.title`)}, ${words}` : words })}>
        <RoomMark level={level} />
        <span className={s.gauge} data-level={level} aria-hidden="true"><span style={{ inlineSize: `${disk.total > 0 ? Math.min(100, (disk.used / disk.total) * 100) : 0}%` }} /></span>
        {words}
      </Link>
    </Tooltip>
  );
}

/** A full disk that a larger plan solves: then that is the page's one main action, and no other button is yellow. */
export function useRoomLeads(c: Computer): boolean {
  const full = useRoom(c)?.level === 'full';
  const offer = useOffer(c, 'disk', at(c), full);
  const may = useCanUpgrade('plan');
  return full && may && offer?.k === 'up';
}

export function RoomBand({ c }: { c: Computer }) {
  const room = useRoom(c);
  const memory = useLowMemory(c);
  const level = room?.level;
  useRoomSeen(c.server_id, room?.disk && level);
  if (room?.disk && (level === 'low' || level === 'full')) return <DiskBand c={c} disk={room.disk} full={level === 'full'} />;
  return memory ? <MemoryBand c={c} free={memory.free} total={memory.total} /> : null;
}

/** One bold line and one short one; everything else stands behind the small i. */
function DiskBand({ c, disk, full }: { c: Computer; disk: NonNullable<Room['disk']>; full: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const server = shortName(serverShown(c, useServerOf(c)).name) || t('server');
  const offer = useOffer(c, 'disk', at(c), true);
  const more = useMore(offer, 'disk');
  const v = { free: formatBinaryBytes(disk.free), server };
  const body = full ? 'full.body' : `low.body${leftBy(disk)}` as const;
  const tip = [t(full ? `full.tip${leftBy(disk)}` : 'low.tip', v), disk.old && t('old', { when: formatRelative(disk.old) }), more].filter(Boolean).join(' ');
  const items = [
    ...(canAsk(c) ? [{ id: 'room-agent', icon: 'agent' as const, label: t('clean.agent'), description: t('clean.agent.d'), onAction: () => ask(c, t('clean.prompt')) }] : []),
    { id: 'room-snapshots', icon: 'history' as const, label: t('clean.snapshots'), description: t('clean.snapshots.d'), onAction: () => go(storage(c)) },
    { id: 'room-storage', icon: 'files' as const, label: t('clean.storage'), description: t('clean.storage.d'), onAction: () => go(storage(c)) },
  ];
  return (
    <Band
      tone={full ? 'danger' : 'warn'}
      actions={
        <UpgradeScope>
          <ActionMenu items={items} label={t('clean')} placement="bottom start" trigger={<Button size="sm">{t('clean')}</Button>} />
          <Upgrade offer={offer} main={full} />
        </UpgradeScope>
      }
    >
      <span className={s.words}>
        <strong>{t(full ? 'full.title' : 'low.title')}</strong>
        <span>{t(body, v)} <InfoTip text={tip} subject={t('about')} /></span>
      </span>
    </Band>
  );
}

function MemoryBand({ c, free, total }: { c: Computer; free: number; total: number }) {
  const t = useStrings(strings);
  const offer = useOffer(c, 'memory', at(c), true);
  const more = useMore(offer, 'memory');
  return (
    <Band
      tone="warn"
      actions={
        <UpgradeScope>
          {canAsk(c) ? <Button size="sm" onPress={() => ask(c, t('memory.prompt'))}>{t('memory.agent')}</Button> : null}
          <Upgrade offer={offer} />
        </UpgradeScope>
      }
    >
      <span className={s.words}>
        <strong>{t('memory.title')}</strong>
        <span>{t('memory.body', { free: formatBinaryBytes(free), total: formatBinaryBytes(total), name: c.name })} <InfoTip text={[t('memory.tip'), more].filter(Boolean).join(' ')} subject={t('memory.about')} /></span>
      </span>
    </Band>
  );
}

/** The larger plan with its price; where nothing larger exists, the way to other servers. */
function Upgrade({ offer, main = false }: { offer: Offer | null; main?: boolean }) {
  const t = useStrings(strings);
  const may = useCanUpgrade('plan');
  if (!offer || !may) return null;
  if (offer.k === 'none') return <LinkButton size="sm" variant="secondary" chip={false} href={offer.href}>{t('none.another')}</LinkButton>;
  return <LinkButton size="sm" variant={main ? 'primary' : 'secondary'} chip={false} icon="arrow-up" href={offer.href}>{offer.price ? t('up.price', { plan: offer.plan, price: offer.price }) : t('up', { plan: offer.plan })}</LinkButton>;
}

/** What the larger plan brings and means, or why there is none: words for the small i. */
function useMore(offer: Offer | null, need: 'disk' | 'memory'): string {
  const t = useStrings(strings);
  const may = useCanUpgrade('plan');
  if (!offer || !may) return '';
  if (offer.k === 'none') return t(offer.why === 'free' ? 'none.free' : 'none.top');
  return t(`up.${need}`, { plan: offer.plan, size: need === 'disk' ? formatStorage(offer.diskGb) : formatMemory(offer.ramGb) });
}

/** On a server's card and in its window: one line, only once its disk is low or full. */
export function ServerRoomLine({ computers }: { computers: readonly Computer[] }) {
  const t = useStrings(strings);
  const room = useRoomOf(computers);
  const go = computers.find((c) => c.id === room?.open);
  if (!room || room.level === 'ok') return null;
  const words = room.level === 'full' ? t('card.full') : t(`card.low${leftBy(room)}`, { free: formatBinaryBytes(room.free) });
  const inside = <><RoomMark level={room.level} /><span>{words}</span></>;
  const look = { className: `${s.fact} ${s.line}`, 'data-level': room.level };
  // Only a running computer's page says more; with none it is words alone.
  return go ? <Link variant="plain" {...look} href={at(go)}>{inside}</Link> : <span {...look}>{inside}</span>;
}
