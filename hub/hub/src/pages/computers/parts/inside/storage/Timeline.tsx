// The snapshots on a time line: now first, then back in time. What can be done with one stands at its point.
import { ActionMenu, Button, StateBody, Tooltip, When, formatBytes, formatDate, formatRelative, useStrings, type RowActionEntry } from '@kit';
import { Area } from '@kit/look';
import type { SnapshotParts } from '../../../snapshots/SnapshotsTab';
import type { Snapshot } from '../../../snapshots/logic';
import strings from './strings.en.json';
import s from './storage.module.css';

type Act = Exclude<RowActionEntry, '-'>;
const isTime = (at: string | null): at is string => at !== null && !Number.isNaN(Date.parse(at));
const day = (at: string) => (isTime(at) ? formatDate(at) : at);

export function Timeline({ p }: { p: SnapshotParts }) {
  const t = useStrings(strings);
  const { list, take } = p;
  if (!p.allowed) return <Area id="snapshots" title={t('snapshots')}>{p.notices}</Area>;
  // Off with a reason until the list was read: how many are kept, and the most it can hold, are only known from it.
  const off = p.state.kind === 'loading' ? t('take.reading') : p.state.kind === 'unknown' || p.state.kind === 'failed' ? t('take.unread') : take.disabledReason;
  const items = [...p.items].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  const whole = !!list?.listed && list.complete;
  const sizes = items.flatMap((x) => (x.size === null ? [] : [x.size]));
  const sum = formatBytes(sizes.reduce((a, b) => a + b, 0));
  const used = items.filter((x) => isTime(x.lastUsedAt)).sort((a, b) => Date.parse(b.lastUsedAt!) - Date.parse(a.lastUsedAt!))[0];
  const nameOf = (x: Snapshot) => (x.alias && x.alias !== x.name ? `${x.alias} (${x.name})` : x.name);
  const press = (a: Act, label: string, name: string, icon?: 'restart' | 'copy') => (
    <Button size="sm" variant="secondary" aria-label={name} {...(icon === 'copy' ? { icon } : {})} isDisabled={a.isDisabled ?? false} {...(a.isDisabled && a.disabledReason ? { disabledReason: a.disabledReason } : {})} onPress={() => a.onAction()}>{label}</Button>
  );
  const point = (x: Snapshot) => {
    const all = p.actions(x);
    const restore = all.find((a): a is Act => a !== '-' && a.id === 'restore');
    const copy = all.find((a): a is Act => a !== '-' && a.id === 'new');
    const rest = all.filter((a) => a !== restore && a !== copy).filter((a, i, l) => a !== '-' || (i > 0 && i < l.length - 1));
    return (
      <li key={x.name} className={s.point}>
        <span className={s.mark} aria-hidden="true" />
        <div className={s.what}>
          <strong>{nameOf(x)}</strong>
          <span className={s.facts}>
            {x.createdAt ? <When at={x.createdAt} text={day(x.createdAt)} /> : null}
            {x.size !== null ? <span>{formatBytes(x.size)}</span> : null}
            {x.stateful ? <Tooltip content={t('memory.tip')}><span tabIndex={0}>{t('memory')}</span></Tooltip> : null}
            {x === used && x.lastUsedAt ? <Tooltip content={t('used.tip')}><span tabIndex={0}>{t('used', { when: formatRelative(x.lastUsedAt) })}</span></Tooltip> : null}
            {x.expiresAt ? <When at={x.expiresAt} text={t('ends', { when: day(x.expiresAt) })} /> : null}
          </span>
        </div>
        <div className={s.acts}>
          {restore ? press(restore, restore.short ?? restore.label, restore.label) : null}
          {copy ? press(copy, t('copy'), t('copyName', { name: nameOf(x) }), 'copy') : null}
          <ActionMenu items={rest} label={t('more', { name: nameOf(x) })} about={{ name: nameOf(x), sign: 'disk' }} />
        </div>
      </li>
    );
  };
  const kept = !list || !whole ? null : list.max ? t('kept.max', { count: list.count, max: list.max }) : t('kept', { count: list.count });
  return (
    <Area
      id="snapshots"
      title={t('snapshots')}
      {...(kept && items.length ? { note: <span className={s.head}><span>{kept}</span>{sizes.length ? <span>{t(sizes.length === items.length ? 'size' : 'size.atLeast', { size: sum })}</span> : null}</span> } : {})}
    >
      <div className={s.notes}>{p.notices}</div>
      <ol className={s.line}>
        <li className={`${s.point} ${s.now}`}>
          <span className={s.mark} aria-hidden="true" />
          <div className={s.what}><strong>{whole && !items.length ? t('none') : t('now')}</strong><span className={s.facts}>{whole && !items.length ? t('none.body') : t('now.body')}</span></div>
          <div className={s.acts}>
            <Button variant="primary" icon="plus" busy={take.busy ?? false} isDisabled={off !== undefined} {...(off !== undefined ? { disabledReason: off } : {})} onPress={() => take.onPress?.()}>{take.label}</Button>
          </div>
        </li>
        {p.state.kind === 'ready' ? items.map(point) : null}
      </ol>
      {p.state.kind === 'ready' ? null : <StateBody state={p.state}><ol className={s.line}>{items.map(point)}</ol></StateBody>}
    </Area>
  );
}
