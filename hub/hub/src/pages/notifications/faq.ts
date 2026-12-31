// The notifications page's questions: the Get notified page shows them as its "Questions" section, and the
// Inbox's empty state and the browser card link to single answers.
import type { FaqItem, Translate } from '@kit';
import { links } from './links';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'kinds' | 'bellInbox' | 'timing' | 'browser' | 'email' | 'iphone' | 'android' | 'ownAlerts' | 'botTells', FaqItem> } {
  const items = [
    { id: 'kinds', q: t('faq.kinds.q'), a: t('faq.kinds.a'), group: t('faq.group.notices') },
    { id: 'bellInbox', q: t('faq.bellInbox.q'), a: t('faq.bellInbox.a'), action: { label: t('h.tab.inbox'), href: links.inbox }, group: t('faq.group.notices') },
    { id: 'timing', q: t('faq.timing.q'), a: t('faq.timing.a'), group: t('faq.group.notices') },
    { id: 'browser', q: t('faq.browser.q'), a: t('faq.browser.a'), group: t('faq.group.alerts') },
    { id: 'email', q: t('faq.email.q'), a: t('faq.email.a'), action: { label: t('reach.mails'), href: links.emailSwitches }, group: t('faq.group.alerts') },
    { id: 'iphone', q: t('faq.iphone.q'), a: t('faq.iphone.a'), group: t('faq.group.phone') },
    { id: 'android', q: t('faq.android.q'), a: t('faq.android.a'), group: t('faq.group.phone') },
    { id: 'ownAlerts', q: t('faq.ownAlerts.q'), a: t('faq.ownAlerts.a'), group: t('faq.group.alerts') },
    { id: 'botTells', q: t('faq.botTells.q'), a: t('faq.botTells.a'), group: t('faq.group.alerts') },
  ];
  return { items, byId: { kinds: items[0]!, bellInbox: items[1]!, timing: items[2]!, browser: items[3]!, email: items[4]!, iphone: items[5]!, android: items[6]!, ownAlerts: items[7]!, botTells: items[8]! } };
}
