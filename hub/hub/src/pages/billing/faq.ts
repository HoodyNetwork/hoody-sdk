// The billing page's questions: the page lists them as its "Questions" section, and the wallet lines, the AI usage and
// subscriptions sections, the Add funds drawer and the upgrade drawer link to single answers. The decision text (the Stop tracking
// dialogs, the auto-renew confirm, purchase terms, outcome notices) stays where the person decides. `group` stands after them:
// the search list reads id, q and a in this order. `useRich`: the answer in full, for the panel; `near`: the part of Servers it is about.
import type { FaqItem, Translate } from '@kit';
import { rich } from './faqRich';
import { links } from './links';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** The Documents view's own questions, before the one about paying. */
export const documentQuestions = ['docDetails', 'docKinds', 'docMissing', 'planPay'] as const;
export const documentsFaq = (t: T): FaqItem[] => [
  { id: 'docDetails', q: t('faq.docDetails.q'), a: t('faq.docDetails.a'), group: t('faq.group.docs') },
  { id: 'docKinds', q: t('faq.docKinds.q'), a: t('faq.docKinds.a'), group: t('faq.group.docs') },
  { id: 'docMissing', q: t('faq.docMissing.q'), a: t('faq.docMissing.a'), group: t('faq.group.docs') },
];

export function pageFaq(t: T, legacy = false): {
  items: FaqItem[];
  byId: Record<'planPay' | 'addFunds' | 'autoRenew' | 'retrySafe' | 'walletCredit' | 'planShared' | 'planRun' | 'planFree' | 'freeServer' | 'upgrade' | 'aiAllowance' | 'planData', FaqItem>;
} {
  const items: FaqItem[] = [
    { id: 'planPay', q: t('faq.planPay.q'), a: t('faq.planPay.a'), group: t('faq.group.pay'), useRich: rich.planPay },
    { id: 'addFunds', q: t('faq.addFunds.q'), a: t('faq.addFunds.a'), group: t('faq.group.pay') },
    { id: 'autoRenew', q: t('faq.autoRenew.q'), a: t('faq.autoRenew.a'), action: { label: t('subs.heading'), href: links.subscriptions }, group: t('faq.group.pay'), near: 'your-servers', useRich: rich.autoRenew },
    { id: 'retrySafe', q: t('faq.retrySafe.q'), a: t('faq.retrySafe.a'), action: { label: t('subs.heading'), href: links.subscriptions }, group: t('faq.group.pay') },
    { id: 'walletCredit', q: t('faq.walletCredit.q'), a: t('faq.walletCredit.a'), group: t('faq.group.pay') },
    { id: 'planShared', q: t('faq.planShared.q'), a: t('faq.planShared.a'), group: t('faq.group.plans'), near: 'plans', useRich: rich.planShared },
    { id: 'planRun', q: t('faq.planRun.q'), a: t('faq.planRun.a'), group: t('faq.group.plans'), useRich: rich.planRun },
    { id: 'planFree', q: t('faq.planFree.q'), a: t('faq.planFree.a'), group: t('faq.group.plans'), useRich: rich.planFree },
    { id: 'freeServer', q: t('faq.freeServer.q'), a: t('faq.freeServer.a'), group: t('faq.group.plans'), useRich: rich.freeServer },
    { id: 'upgrade', q: t('faq.upgrade.q'), a: t('faq.upgrade.a'), group: t('faq.group.plans'), useRich: rich.upgrade },
    { id: 'aiAllowance', q: t('faq.aiAllowance.q'), a: legacy ? t('faq.aiAllowance.a') : t('faq.aiAllowance.a.shared'), group: t('faq.group.trust'), useRich: rich.aiAllowance },
    { id: 'planData', q: t('faq.planData.q'), a: t('faq.planData.a'), group: t('faq.group.trust'), useRich: rich.planData },
  ];
  return {
    items,
    byId: {
      planPay: items[0]!,
      addFunds: items[1]!,
      autoRenew: items[2]!,
      retrySafe: items[3]!,
      walletCredit: items[4]!,
      planShared: items[5]!,
      planRun: items[6]!,
      planFree: items[7]!,
      freeServer: items[8]!,
      upgrade: items[9]!,
      aiAllowance: items[10]!,
      planData: items[11]!,
    },
  };
}
