// The New realm page's questions: what a realm is, what adding, sharing and paying mean for it, and how to
// remove one. Every answer was checked against the product's behaviour.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'whatIs' | 'cost' | 'need' | 'project' | 'pickMoves' | 'keysShares' | 'switchRemove' | 'missing' | 'howMany', FaqItem> } {
  const items = [
    { id: 'whatIs', q: t('faq.whatIs.q'), a: t('faq.whatIs.a'), group: t('faq.group.what') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.what') },
    { id: 'need', q: t('faq.need.q'), a: t('faq.need.a'), group: t('faq.group.what') },
    { id: 'project', q: t('faq.project.q'), a: t('faq.project.a'), group: t('faq.group.what') },
    { id: 'pickMoves', q: t('faq.pickMoves.q'), a: t('faq.pickMoves.a'), group: t('faq.group.use') },
    { id: 'keysShares', q: t('faq.keysShares.q'), a: t('faq.keysShares.a'), group: t('faq.group.use') },
    { id: 'switchRemove', q: t('faq.switchRemove.q'), a: t('faq.switchRemove.a'), group: t('faq.group.use') },
    { id: 'missing', q: t('faq.missing.q'), a: t('faq.missing.a'), group: t('faq.group.use') },
    { id: 'howMany', q: t('faq.howMany.q'), a: t('faq.howMany.a'), group: t('faq.group.use') },
  ];
  return { items, byId: { whatIs: items[0]!, cost: items[1]!, need: items[2]!, project: items[3]!, pickMoves: items[4]!, keysShares: items[5]!, switchRemove: items[6]!, missing: items[7]!, howMany: items[8]! } };
}
