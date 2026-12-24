import { ActionMenu, RowNote, Tag, useStrings, type DataView, type TextMetrics } from '@kit';
import { formatDay, type T } from './common';
import type { Domain } from '../logic';
import strings from '../strings.en.json';
import s from './Domains.module.css';

// List rows have no column headings. Keep the same sort keys and history as the table.
export function ListSort<T>({ view, fields }: { view: DataView<T>; fields: Record<string, string> }) {
  const t = useStrings(strings);
  const sort = view.sort;
  const select = (id: string, desc: boolean) => view.setSort({ id, desc });
  return (
    <ActionMenu
      label={t('sort.by')}
      size="toolbar"
      icon="chevrons-up-down"
      items={[
        {
          id: 'field', label: t('sort.by'), select: 'one', current: sort?.id ?? 'off',
          items: [
            ...Object.entries(fields).map(([id, label]) => ({ id, label, onAction: () => select(id, false) })),
            { id: 'off', label: t('sort.off'), onAction: () => view.setSort(undefined) },
          ],
        },
        {
          id: 'direction', name: t('sort.by'), select: 'one', current: sort?.desc ? 'desc' : 'asc',
          items: [
            { id: 'asc', label: t('sort.asc'), icon: 'arrow-up', onAction: () => select(sort?.id ?? Object.keys(fields)[0]!, false) },
            { id: 'desc', label: t('sort.desc'), icon: 'arrow-down', onAction: () => select(sort?.id ?? Object.keys(fields)[0]!, true) },
          ],
        },
      ]}
    />
  );
}

/** Name's type in a 13 px table cell, as Domains.module.css `.name` draws it (1.24em, semibold): a 'fit' column measures
 *  its names with it. Change the two together. */
export const NAME_METRICS: TextMetrics = { font: `600 ${13 * 1.24}px "Geist", system-ui, sans-serif`, glyph: 0.6 * 13 * 1.24 };

export function Name({ name }: { name: string }) {
  return <bdi className={s.name}>{name}</bdi>;
}

/** The "Lowest price" mark; `wrap` lets its words wrap where it may be narrower than they are (a card on a phone). */
export function LowestPrice({ popular = false, wrap = false }: { popular?: boolean; wrap?: boolean }) {
  const t = useStrings(strings);
  return <Tag tone="accent" wrap={wrap}>{t(popular ? 'price.lowestPopular' : 'price.lowest')}</Tag>;
}

/** Keep a different renewal beside a first-year rate even when the renewal column is hidden. */
export function RenewalNote({ price }: { price: string | null }) {
  const t = useStrings(strings);
  return <RowNote>{price ? t('price.renewsAt', { price }) : t('price.renewUnknown')}</RowNote>;
}

export function Amount({ value }: { value: string }) {
  return <bdi className={s.amount}>{value}</bdi>;
}

// A tilted wire globe and a small four-point glint. The same drawing anchors the search illustration.
export function Globe({ large = false }: { large?: boolean }) {
  return (
    <svg aria-hidden="true" className={s.globe} viewBox="0 0 48 48" width={large ? 48 : 24} height={large ? 48 : 24} fill="none">
      <g transform="rotate(-28 22 26)" stroke="currentColor" strokeWidth="2.4">
        <circle cx="22" cy="26" r="18" />
        <ellipse cx="22" cy="26" rx="8" ry="18" />
        <path d="M4 26h36M7 16q15 7 30 0M7 36q15-7 30 0" />
      </g>
      <path className={s.star} d="M37 1q1 9 10 10-9 1-10 10-1-9-10-10Q36 10 37 1" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function renewalLine(t: T, d: Domain): string {
  const r = d.renewal;
  // Past the expiry nothing renews automatically, whatever an earlier read said: "Expired", never "Auto-renews".
  const past = d.expiresAt !== null && Date.parse(d.expiresAt) <= Date.now();
  // Moved to another registrar: no automatic renewal here either.
  if (d.status === 'active' && !past && !r?.movedAway && r?.autoRenew && r.willRenew && r.renewsAt && !d.holds.length) {
    return t('portfolio.renew', { date: formatDay(r.renewsAt) });
  }
  if (d.expiresAt && (d.status === 'active' || d.status === 'expired')) {
    return t(d.status === 'active' && !past ? 'portfolio.expiry' : 'portfolio.expired', { date: formatDay(d.expiresAt) });
  }
  return '';
}

export const POPULAR = ['com', 'net', 'org', 'dev', 'app', 'ai'];
