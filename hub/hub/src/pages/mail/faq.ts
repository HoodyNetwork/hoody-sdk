// The Email page's questions, behind the "?" of its head. Limits are named without their numbers: Usage has the person's own.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[] } {
  return {
    items: [
      { id: 'sendLimit', q: t('faq.sendLimit.q'), a: t('faq.sendLimit.a'), action: { label: t('faq.sendLimit.go'), href: '/mail/usage' }, group: t('faq.group.send') },
      { id: 'spamHeld', q: t('faq.spamHeld.q'), a: t('faq.spamHeld.a'), action: { label: t('faq.spamHeld.go'), href: '/mail/senders' }, group: t('faq.group.send') },
      { id: 'notArrived', q: t('faq.notArrived.q'), a: t('faq.notArrived.a'), group: t('faq.group.send') },
      { id: 'size', q: t('faq.size.q'), a: t('faq.size.a'), group: t('faq.group.send') },
      { id: 'rename', q: t('faq.rename.q'), a: t('faq.rename.a'), action: { label: t('faq.rename.go'), href: '/mail/addresses' }, group: t('faq.group.address') },
      { id: 'anyName', q: t('faq.anyName.q'), a: t('faq.anyName.a'), group: t('faq.group.address') },
      { id: 'ownDomain', q: t('faq.ownDomain.q'), a: t('faq.ownDomain.a'), group: t('faq.group.address') },
      { id: 'mailApps', q: t('faq.mailApps.q'), a: t('faq.mailApps.a'), action: { label: t('faq.mailApps.go'), href: '/mail/forwarding' }, group: t('faq.group.apps') },
      { id: 'fromApp', q: t('faq.fromApp.q'), a: t('faq.fromApp.a'), action: { label: t('faq.fromApp.go'), href: '/keys' }, group: t('faq.group.apps') },
      { id: 'testCode', q: t('faq.testCode.q'), a: t('faq.testCode.a'), group: t('faq.group.apps') },
      { id: 'webhook', q: t('faq.webhook.q'), a: t('faq.webhook.a'), group: t('faq.group.apps') },
      { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.keep') },
      { id: 'kept', q: t('faq.kept.q'), a: t('faq.kept.a'), group: t('faq.group.keep') },
      { id: 'noServer', q: t('faq.noServer.q'), a: t('faq.noServer.a'), group: t('faq.group.keep') },
    ],
  };
}
