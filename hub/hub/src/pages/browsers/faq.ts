// The Browsers page's questions, behind the "?" of its head and at the foot of the wall.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  const items = [
    { id: 'agent', q: t('faq.agent.q'), a: t('faq.agent.a'), group: t('faq.group.agent') },
    { id: 'take', q: t('faq.take.q'), a: t('faq.take.a'), group: t('faq.group.agent') },
    { id: 'captcha', q: t('faq.captcha.q'), a: t('faq.captcha.a'), group: t('faq.group.agent') },
    { id: 'playwright', q: t('faq.playwright.q'), a: t('faq.playwright.a'), group: t('faq.group.agent') },
    { id: 'signin', q: t('faq.signin.q'), a: t('faq.signin.a'), group: t('faq.group.signin') },
    { id: 'password', q: t('faq.password.q'), a: t('faq.password.a'), group: t('faq.group.signin') },
    { id: 'signedOut', q: t('faq.signedOut.q'), a: t('faq.signedOut.a'), group: t('faq.group.signin') },
    { id: 'many', q: t('faq.many.q'), a: t('faq.many.a'), group: t('faq.group.run') },
    { id: 'close', q: t('faq.close.q'), a: t('faq.close.a'), group: t('faq.group.run') },
    { id: 'country', q: t('faq.country.q'), a: t('faq.country.a'), group: t('faq.group.run') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.run') },
  ];
  return { items };
}
