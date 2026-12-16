// The page's announcement: one calm sentence saying that demand is high and server stock is running low.
// It is information, not a warning: an info icon, a status role, no action and no close, while its switch is on.
import { RowNote, Row, Icon } from '@kit';
import { LISTINGS_OPEN_NOTICE } from '../open-notice';
import type { T } from './Bits';

export function OpenNotice({ t, show = LISTINGS_OPEN_NOTICE }: { t: T; show?: boolean }) {
  if (!show) return null;
  return (
    <div data-band="listings-open" role="status" /* reason: calm stock-availability announcement line, not an error or warning */>
      <Row gap={2}><Icon name="info" size="sm" tone="muted" /><RowNote>{t('band.lowStock')}</RowNote></Row>
    </div>
  );
}
