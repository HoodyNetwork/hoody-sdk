// The Support page's questions: what never goes in a ticket, why messages are plain text, and why there are limits.
// The limits' numbers are never written here: the New ticket drawer shows the account's own.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'secrets' | 'text' | 'limits' | 'cost' | 'what' | 'picture' | 'answer' | 'closed' | 'locked', FaqItem> } {
  const items = [
    { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.write') },
    { id: 'secrets', q: t('faq.secrets.q'), a: t('faq.secrets.a'), group: t('faq.group.write') },
    { id: 'text', q: t('faq.text.q'), a: t('faq.text.a'), group: t('faq.group.write') },
    { id: 'picture', q: t('faq.picture.q'), a: t('faq.picture.a'), group: t('faq.group.write') },
    { id: 'limits', q: t('faq.limits.q'), a: t('faq.limits.a'), group: t('faq.group.write') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.write') },
    { id: 'answer', q: t('faq.answer.q'), a: t('faq.answer.a'), group: t('faq.group.after') },
    { id: 'closed', q: t('faq.closed.q'), a: t('faq.closed.a'), group: t('faq.group.after') },
    { id: 'locked', q: t('faq.locked.q'), a: t('faq.locked.a'), group: t('faq.group.after') },
  ];
  return { items, byId: { what: items[0]!, secrets: items[1]!, text: items[2]!, picture: items[3]!, limits: items[4]!, cost: items[5]!, answer: items[6]!, closed: items[7]!, locked: items[8]! } };
}
