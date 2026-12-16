// Backups, "At a glance": four facts read from the one snapshots read the list below
// shows (same query key, so no second fetch): how many are kept of the most this computer can hold, the newest, the
// space they use, and when one was last used. A list not read whole (a row it could not take, or another computer's
// answer) says "Can't tell" for every fact, never a guess; a size missing from a row makes the space "At least".
import { FeaturePlate, Meter, Row, When, formatBytes, formatDate, formatRelative, useStrings, type PlateStat } from '@kit';
import type { SnapshotList } from './logic';
import strings from './strings.en.json';

/** One figure of the plate: its number or date, and a quiet line under it. */
type Stat = Pick<PlateStat, 'value' | 'detail'>;

/** `list`: the read's answer (undefined while reading); `failed`: the read failed and nothing usable is kept.
 *  The tab's summary plate (the feature plate, once per tab): each fact a label over its figure. */
export function SnapshotsGlance({ list, failed }: { list: SnapshotList | undefined; failed: boolean }) {
  const t = useStrings(strings);
  const items: PlateStat[] = [
    { label: t('glance.kept'), ...kept(list, failed, t) },
    { label: t('glance.space'), ...space(list, failed, t) },
    { label: t('glance.newest'), ...newest(list, failed, t) },
    { label: t('glance.used'), ...used(list, failed, t) },
  ];
  return <FeaturePlate id="snap-glance" label={t('glance.title')} items={items} />;
}

type T = ReturnType<typeof useStrings<typeof strings>>;
/** Undefined: the list was read whole for this computer; otherwise the words that stand in for every fact. */
function notRead(list: SnapshotList | undefined, failed: boolean, t: T): string | undefined {
  if (failed || (list && (!list.listed || !list.complete))) return t('glance.cantTell');
  return list ? undefined : t('glance.reading');
}

function kept(list: SnapshotList | undefined, failed: boolean, t: T): Stat {
  const no = notRead(list, failed, t);
  if (no !== undefined || !list) return { value: no };
  if (list.max === null || list.max <= 0) return { value: t('glance.kept.noMax', { count: list.count }) };
  const room = list.max - list.count;
  return {
    value: t('glance.kept.max', { count: list.count, max: list.max }),
    detail: (
      <Row gap={1} wrap>
        <Meter value={(list.count / list.max) * 100} label={t('glance.kept.meter', { count: list.count, max: list.max })} />
        {room > 0 ? t('glance.kept.room', { count: room }) : t('glance.kept.full')}
      </Row>
    ),
  };
}

/** A moment as the plate shows it: the day as the figure, and whose it is with the time under it. */
const moment = (t: T, at: string, name: string): Stat => ({ value: formatDate(at), detail: <When at={at} text={t('glance.at', { name, ago: formatRelative(at) })} /> });

function newest(list: SnapshotList | undefined, failed: boolean, t: T): Stat {
  const no = notRead(list, failed, t);
  if (no !== undefined || !list) return { value: no };
  if (list.items.length === 0) return { value: t('glance.none'), detail: t('glance.none.note') };
  // Named only when every row says, as a real time, when it was taken: compared as times, not as text.
  const at = list.items.map((x) => Date.parse(x.createdAt));
  if (at.some((n) => Number.isNaN(n))) return { value: t('glance.cantTell') };
  const top = list.items[at.indexOf(Math.max(...at))]!;
  return moment(t, top.createdAt, top.alias ?? top.name);
}

function space(list: SnapshotList | undefined, failed: boolean, t: T): Stat {
  const no = notRead(list, failed, t);
  if (no !== undefined || !list) return { value: no };
  const known = list.items.flatMap((x) => (x.size === null ? [] : [x.size]));
  const sum = known.reduce((a, b) => a + b, 0);
  const detail = list.items.length ? t('glance.space.of', { count: list.items.length }) : undefined;
  // A row without a size leaves the sum a floor, said as one.
  if (known.length === list.items.length) return { value: formatBytes(sum), ...(detail ? { detail } : {}) };
  return known.length ? { value: t('glance.space.atLeast', { size: formatBytes(sum) }), ...(detail ? { detail } : {}) } : { value: t('glance.cantTell') };
}

function used(list: SnapshotList | undefined, failed: boolean, t: T): Stat {
  const no = notRead(list, failed, t);
  if (no !== undefined || !list) return { value: no };
  // Compared as times, not as text; a used time that is not a time leaves the fact unsaid.
  const seen = list.items.flatMap((x) => (x.lastUsedAt ? [{ at: Date.parse(x.lastUsedAt), raw: x.lastUsedAt, name: x.alias ?? x.name }] : []));
  if (seen.some((x) => Number.isNaN(x.at))) return { value: t('glance.cantTell') };
  const last = seen.reduce<(typeof seen)[number] | null>((m, x) => (!m || x.at > m.at ? x : m), null);
  if (last) return moment(t, last.raw, last.name);
  return { value: t('glance.used.never'), ...(list.items.length ? { detail: t('glance.used.never.note') } : {}) };
}
