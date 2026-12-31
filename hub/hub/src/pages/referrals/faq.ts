// The Referrals page's questions: the program rules, every
// limit included. The page shows them as its "Questions" section wherever it invites or promises earnings; the not-eligible
// line and the Join confirm link to single answers. The share is never a number here: the level card and the Join
// confirm show the API's rate_percent. `group` stands last: the search list reads id, q and a in this order.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'rate' | 'window' | 'notCounted' | 'eligible' | 'creator' | 'privacy' | 'hold' | 'spend' | 'withdraw' | 'expires' | 'ownCode' | 'whoCounts', FaqItem> } {
  const items = [
    { id: 'rate', q: t('faq.rate.q'), a: t('faq.rate.a'), group: t('faq.group.earn') },
    { id: 'window', q: t('faq.window.q'), a: t('faq.window.a'), group: t('faq.group.earn') },
    { id: 'notCounted', q: t('faq.notCounted.q'), a: t('faq.notCounted.a'), group: t('faq.group.earn') },
    { id: 'eligible', q: t('faq.eligible.q'), a: t('faq.eligible.a'), group: t('faq.group.earn') },
    { id: 'creator', q: t('faq.creator.q'), a: t('faq.creator.a'), group: t('faq.group.earn') },
    { id: 'privacy', q: t('faq.privacy.q'), a: t('faq.privacy.a'), group: t('faq.group.earn') },
    { id: 'hold', q: t('faq.hold.q'), a: t('faq.hold.a'), group: t('faq.group.credit') },
    { id: 'spend', q: t('faq.spend.q'), a: t('faq.spend.a'), group: t('faq.group.credit') },
    { id: 'withdraw', q: t('faq.withdraw.q'), a: t('faq.withdraw.a'), group: t('faq.group.credit') },
    { id: 'expires', q: t('faq.expires.q'), a: t('faq.expires.a'), group: t('faq.group.credit') },
    { id: 'ownCode', q: t('faq.ownCode.q'), a: t('faq.ownCode.a'), group: t('faq.group.link') },
    { id: 'whoCounts', q: t('faq.whoCounts.q'), a: t('faq.whoCounts.a'), group: t('faq.group.link') },
  ];
  return { items, byId: { rate: items[0]!, window: items[1]!, notCounted: items[2]!, eligible: items[3]!, creator: items[4]!, privacy: items[5]!, hold: items[6]!, spend: items[7]!, withdraw: items[8]!, expires: items[9]!, ownCode: items[10]!, whoCounts: items[11]! } };
}
