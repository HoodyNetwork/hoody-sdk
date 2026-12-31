// After a payment that went through: one line until the plans and the wallet have been read again (core's paid.ts keeps what
// was paid, also over a change of page and a reload). Its button only reads; nothing here pays.
import { Button, useStrings } from '@kit';
import { usePaidOpen } from '../data';
import { Band } from './Bits';
import strings from './PaidBand.strings.en.json';

export function PaidBand() {
  const t = useStrings(strings);
  const open = usePaidOpen();
  if (!open) return null;
  return (
    <Band
      tone={open.failed ? 'warn' : 'ok'}
      dataAttr={open.failed ? 'paid-unread' : 'paid-updating'} /* noDetails: the payment went through; only reading the page again failed */
      actions={open.failed ? <Button variant="secondary" size="sm" icon="reload" onPress={open.again}>{t('again')}</Button> : undefined}
    >
      {t(open.failed ? 'failed' : 'updating')}
    </Band>
  );
}
