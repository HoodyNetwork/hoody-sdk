// How full the account's vault storage is, with a bar, and what the entries above take of it: the foot of the entries. The
// bar takes the warning colour by itself when little room is left.
import { formatBinaryBytes, useStrings } from '@kit';
import { GaugeRows } from '@kit/look';
import type { VaultStats } from '../data';
import strings from '../strings.en.json';
import s from '../view.module.css';

export function Room({ stats }: { stats: VaultStats }) {
  const t = useStrings(strings);
  const percent = Math.round(stats.usedPercent);
  return (
    <div className={s.room}>
      <GaugeRows
        label={t('room.title')}
        items={[{
          id: 'room',
          name: t('room.title'),
          line: t('room.list', { count: stats.totalKeys, size: formatBinaryBytes(stats.totalBytes) }),
          amount: t('room.amount', { percent, limit: stats.limitMb }),
          bar: { share: stats.usedPercent, says: t('room.used', { percent, limit: stats.limitMb }) },
        }]}
      />
    </div>
  );
}
