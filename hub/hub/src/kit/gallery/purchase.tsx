// The shared purchase parts (kit/purchase) in the gallery (/_kit?tab=pieces&part=purchase, #purchase), in the order a
// purchase is read: what you buy, where it will be (asked with one place full, and said when there is only one), what is
// paid now with the wallet that covers it and with a wallet that is short, why the button waits, and the receipt.
import { useState } from 'react';
import { Button } from '../controls/Button';
import { AnatomySection } from '../layouts/anatomy/Section';
import { PlaceChoice, PlaceFact, type PlaceOption } from '../purchase/PlaceChoice';
import { PurchaseDone, PurchaseItem, PurchasePay } from '../purchase/Purchase';
import { ReasonLine } from '../purchase/ReasonLine';
import { useStrings } from '../strings';
import ledgerStrings from './ledger.strings.en.json';
import strings from './purchase.strings.en.json';

export function PurchasePieces() {
  const t = useStrings(strings);
  const kt = useStrings(ledgerStrings);
  const [place, setPlace] = useState('auto');
  const germany: PlaceOption = { value: 'de', code: 'DE', name: t('germany') };
  const what = `Plus · ${t('germany')}`;
  return (
    <AnatomySection id="purchase" title={t('title')} state={{ kind: 'ready' }}>
      <PurchaseItem icon="hoody-virtual-server" name="Plus">{t('about')}</PurchaseItem>
      <PlaceChoice
        question={t('question')}
        hint={t('fixed')}
        auto={{ value: 'auto', name: t('auto'), line: t('autoLine') }}
        places={[germany, { value: 'sg', code: 'SG', name: t('singapore'), full: true }]}
        value={place}
        onChange={setPlace}
        fullLabel={t('full')}
      />
      <PlaceFact title={t('one')} hint={t('fixed')} place={germany} fullLabel={t('full')} />
      <PurchasePay amount="$12.00" what={what} then={[{ text: t('then'), amount: '$12.00' }]} wallet={{ now: '$42.50', after: '$30.50' }} />
      <PurchasePay amount="$12.00" what={what} wallet={{ now: '$5.20' }} short={{ amount: '$6.80', action: <Button variant="secondary" size="sm">{kt('checkout.addFunds')}</Button> }} />
      <ReasonLine onPress={() => undefined}>{t('reason')}</ReasonLine>
      <PurchaseDone title={t('done')} lines={[t('paid')]} place={{ code: 'DE', text: t('in') }} />
    </AnatomySection>
  );
}
