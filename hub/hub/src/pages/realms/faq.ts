// The New realm page's questions: what a realm is, what adding, sharing and paying mean for it, and how to
// remove one. Every answer was checked against the product's behaviour.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'whatIs' | 'pickMoves' | 'keysShares' | 'cost' | 'switchRemove', FaqItem> } {
  const items = [
    { id: 'whatIs', q: t('faq.whatIs.q'), a: t('faq.whatIs.a') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a') },
    { id: 'pickMoves', q: t('faq.pickMoves.q'), a: t('faq.pickMoves.a') },
    { id: 'keysShares', q: t('faq.keysShares.q'), a: t('faq.keysShares.a') },
    { id: 'switchRemove', q: t('faq.switchRemove.q'), a: t('faq.switchRemove.a') },
  ];
  return { items, byId: { whatIs: items[0]!, cost: items[1]!, pickMoves: items[2]!, keysShares: items[3]!, switchRemove: items[4]! } };
}
