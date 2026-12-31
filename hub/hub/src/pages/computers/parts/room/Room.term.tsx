// The room left, in the terminal: the same words, with a character for the sign. Freeing space leads to Storage & snapshots.
import { Band, LinkButton, formatBinaryBytes, formatMemory, formatRelative, formatStorage, useCanUpgrade, useStrings } from '@kit';
import { RoomMark } from '@kit/chat/RoomMark';
import { useRoomOf } from '@core';
import { Box, Text } from '@term/prim';
import { selOf } from '../../logic';
import type { Computer } from '../../types';
import { serverShown } from '../serverShown';
import { useServerOf } from '../useServerOf';
import { useOffer } from './offer';
import type * as Web from './Room';
import strings from './strings.en.json';
import { leftBy, shortName, useLowMemory, useRoom, useRoomSeen } from './useRoom';

const at = (c: Computer) => `/computers?sel=${encodeURIComponent(selOf(c))}`;

export const RoomFact: typeof Web.RoomFact = ({ c }) => {
  const t = useStrings(strings);
  const room = useRoom(c);
  if (!room) return null;
  if (!room.disk) return <Text colour="muted">{t('disk.unread')}</Text>;
  return <Text colour="muted"><RoomMark level={room.level} />{room.level === 'ok' ? '' : ' '}{t(room.disk.sure ? 'disk' : room.disk.old ? 'disk.about' : 'disk.least', { used: formatBinaryBytes(room.disk.used), total: formatBinaryBytes(room.disk.total) })}</Text>;
};

export const useRoomLeads: typeof Web.useRoomLeads = (c) => {
  const full = useRoom(c)?.level === 'full';
  const offer = useOffer(c, 'disk', at(c), full);
  const may = useCanUpgrade('plan');
  return full && may && offer?.k === 'up';
};

export const RoomBand: typeof Web.RoomBand = ({ c }) => {
  const t = useStrings(strings);
  const room = useRoom(c);
  const memory = useLowMemory(c);
  const level = room?.level;
  const disk = level === 'low' || level === 'full' ? room?.disk : null;
  useRoomSeen(c.server_id, disk && level);
  const server = shortName(serverShown(c, useServerOf(c)).name) || t('server');
  const need = disk ? 'disk' : 'memory';
  const offer = useOffer(c, need, at(c), !!disk || !!memory);
  const may = useCanUpgrade('plan');
  const left = disk ?? memory;
  if (!left) return null;
  const full = !!disk && level === 'full';
  const v = { free: formatBinaryBytes(left.free), total: formatBinaryBytes(left.total), server, name: c.name };
  const body = !disk ? t('memory.body', v) : t(full ? 'full.body' : `low.body${leftBy(disk)}`, v);
  const up = offer?.k === 'up' && may ? offer : null;
  // No small i here: what stands behind it in the browser is the quiet line.
  const more = [
    disk ? t(full ? `full.tip${leftBy(disk)}` : 'low.tip', v) : t('memory.tip'),
    disk?.old && t('old', { when: formatRelative(disk.old) }),
    up ? t(`up.${need}`, { plan: up.plan, size: disk ? formatStorage(up.diskGb) : formatMemory(up.ramGb) }) : offer?.k === 'none' && may ? t(offer.why === 'free' ? 'none.free' : 'none.top') : '',
  ].filter(Boolean).join(' ');
  return (
    <Band
      tone={full ? 'danger' : 'warn'}
      actions={
        <Box dir="row" wrap gapX={2}>
          {disk ? <LinkButton href={`${at(c)}&tab=backups`}>{t('clean')}</LinkButton> : null}
          {up ? <LinkButton variant={full ? 'primary' : 'secondary'} href={up.href}>{up.price ? t('up.price', { plan: up.plan, price: up.price }) : t('up', { plan: up.plan })}</LinkButton> : null}
          {offer?.k === 'none' && may ? <LinkButton href={offer.href}>{t('none.another')}</LinkButton> : null}
        </Box>
      }
    >
      <Box dir="column">
        <Text bold>{t(disk ? (full ? 'full.title' : 'low.title') : 'memory.title')}</Text>
        <Text>{body}</Text>
        <Text colour="muted">{more}</Text>
      </Box>
    </Band>
  );
};

export const ServerRoomLine: typeof Web.ServerRoomLine = ({ computers }) => {
  const t = useStrings(strings);
  const room = useRoomOf(computers);
  if (!room || room.level === 'ok') return null;
  return <Text><RoomMark level={room.level} /> {room.level === 'full' ? t('card.full') : t(`card.low${leftBy(room)}`, { free: formatBinaryBytes(room.free) })}</Text>;
};
