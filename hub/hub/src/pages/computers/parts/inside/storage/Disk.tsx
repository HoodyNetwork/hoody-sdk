// The computer's disk: what is free, the one meter the Hub draws disk space with, and the numbers behind it.
import { Button, formatBinaryBytes, formatStorage, Meter, StatusPill, useStrings } from '@kit';
import { Area } from '@kit/look';
import { useUsage } from '../../../data';
import { diskGbOf } from '../../../logic';
import type { Computer } from '../../../types';
import { useRoom } from '../../room/useRoom';
import strings from './strings.en.json';
import pageStrings from '../../../strings.en.json';
import s from './storage.module.css';

export function Disk({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const running = c.status === 'running';
  // Whoever opens this place asks for the disk: this one computer is read, without the switch for every computer's usage.
  const on = running;
  const usage = useUsage(c.id, on);
  const disk = on ? usage.data?.diskBytes ?? null : null;
  const sized = disk && disk.total > 0 ? disk : null;
  // The same level as the band at the top of the page: one rule says when a disk is low or full.
  const level = useRoom(c)?.level;
  const planned = diskGbOf(c);
  const plan = planned ? t('disk.plan', { size: formatStorage(planned), name: c.name || tp('computer.this') }) : null;
  const part = sized ? Math.min(1, sized.used / sized.total) : 0;
  const words = sized ? t('disk.left', { size: formatBinaryBytes(Math.max(0, sized.total - sized.used)) })
    : !on ? plan : disk && disk.total === 0 && disk.used > 0 ? t('disk.server', { used: formatBinaryBytes(disk.used) }) : t('disk.unread');
  const of = sized ? t('disk.of', { used: formatBinaryBytes(sized.used), total: formatBinaryBytes(sized.total) }) : '';
  return (
    <Area id="disk" title={t('disk')}>
      <div className={s.disk}>
        {on && usage.isPending ? <span className={s.wait} role="status">{t('disk.reading')}<i /><i /><i /></span> : words ? <strong>{words}</strong> : null}
        {sized ? <Meter size="fill" value={part * 100} label={of} /> : null}
        {sized ? <span className={s.legend}><span>{of}</span>{level === 'full' ? <StatusPill plain tone="danger">{t('disk.none')}</StatusPill> : level === 'low' ? <StatusPill plain tone="warn">{t('disk.full')}</StatusPill> : null}</span>
          : !running ? <span className={s.legend}>{t('disk.off', { name: c.name })}</span>
            : usage.isError ? <span><Button size="sm" busy={usage.isFetching} onPress={() => void usage.refetch()}>{t('disk.again')}</Button></span> : null}
      </div>
    </Area>
  );
}
