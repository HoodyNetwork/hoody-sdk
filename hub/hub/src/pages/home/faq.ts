// Home's questions: no FAQ section of its own; the free-server check's phone step links to its one answer (read in a
// peek).
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Id = 'whyPhone';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<Id, FaqItem> } {
  const items = [
    { id: 'whyPhone', q: t('faq.whyPhone.q'), a: t('faq.whyPhone.a') },
  ];
  return {
    items,
    byId: { whyPhone: items[0]! },
  };
}
