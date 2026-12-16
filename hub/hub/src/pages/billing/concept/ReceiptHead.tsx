import { Icon, type PanelSummary, Row, Stack } from '@kit';
import type { ComponentProps } from 'react';
import s from '../parts/parts.module.css';

/** The subject here and its quoted figure belong to a single read. A repeated
 * amount stays accessible in its itemised ledger, once. */
export function ReceiptHead({ label, value, icon, meta, tone, children }: ComponentProps<typeof PanelSummary>) {
  const metaLabel = meta?.label;
  const metaValue = meta?.value;
  const inLedger = meta?.inLedger;
  return (
    <div role="group" aria-label={label} className={s.receiptHead} data-purchase={tone === 'purchase' || undefined}>
      <div className={s.totals}>
        <Stack gap={1}>
          <Row gap={2}>{icon && <Icon size="sm" name={icon} />}<bdi className={s.caption}>{label}</bdi></Row>
          <bdi className={s.headline}>{value}</bdi>
        </Stack>
        {meta && (
          <div className={s.figure} aria-hidden={inLedger}>
            <bdi className={s.caption}>{metaLabel}</bdi>
            <bdi dir={tone === 'purchase' ? 'ltr' : 'auto'} className={s.headline}>{metaValue}</bdi>
          </div>
        )}
      </div>
      {children && <div className={s.receiptDetail}>{children}</div>}
    </div>
  );
}
