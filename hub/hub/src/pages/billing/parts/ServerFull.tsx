// How full a server is, only from what was read: the included AI that is used most, and the computers. How many computers
// stand on a paid server is not known here (the account's list covers one realm), so it says what fits, never a share.
import { Meter } from '@kit';
import { laneLevel, laneWords, type UsageRow } from '../logic';
import { say, type T } from './Bits';
import s from './look.module.css';

export function ServerFull({ t, usage, computers }: { t: T; usage: UsageRow | undefined; computers: string | null }) {
  let top: UsageRow['lanes'][number] | undefined;
  for (const lane of usage?.ok ? usage.lanes : []) {
    if (!lane.off && lane.pct !== null && (!top || lane.pct > (top.pct ?? 0))) top = lane;
  }
  if (!top && !computers) return null;
  const pct = top?.pct ?? 0;
  const level = laneLevel(pct);
  const name = top ? t('full.ai', { lane: t(`aiu.lane.${top.lane}`) }) : '';
  return (
    <>
      {top && (
        <>
          <span className={s.fullLine} title={say(t, laneWords(top))}>
            <span>{name}</span>
            <bdi className={s.sum} data-level={level}>{t('aiu.pct', { pct })}</bdi>
          </span>
          <Meter size="fill" value={pct} label={name} tone="neutral" />
        </>
      )}
      {computers && <span>{computers}</span>}
    </>
  );
}
