// The keys page's questions: every tab lists them as its "Questions" section, and the key drawers and
// the made-share panel link to single answers.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): {
  items: FaqItem[];
  byId: Record<'whatIsKey' | 'realms' | 'rights' | 'endsAndAddresses' | 'sshKey' | 'shareRealm' | 'shareMessage', FaqItem>;
} {
  const items = [
    { id: 'whatIsKey', q: t('faq.whatIsKey.q'), a: t('faq.whatIsKey.a'), group: t('faq.group.keys') },
    { id: 'rights', q: t('faq.rights.q'), a: t('faq.rights.a'), group: t('faq.group.keys') },
    { id: 'realms', q: t('faq.realms.q'), a: t('faq.realms.a'), group: t('faq.group.keys') },
    { id: 'endsAndAddresses', q: t('faq.endsAndAddresses.q'), a: t('faq.endsAndAddresses.a'), group: t('faq.group.keys') },
    { id: 'shareRealm', q: t('faq.shareRealm.q'), a: t('faq.shareRealm.a'), group: t('faq.group.sharing') },
    { id: 'shareMessage', q: t('faq.shareMessage.q'), a: t('faq.shareMessage.a'), group: t('faq.group.sharing') },
    { id: 'sshKey', q: t('faq.sshKey.q'), a: t('faq.sshKey.a'), group: t('faq.group.ssh') },
  ];
  return {
    items,
    byId: {
      whatIsKey: items[0]!,
      rights: items[1]!,
      realms: items[2]!,
      endsAndAddresses: items[3]!,
      shareRealm: items[4]!,
      shareMessage: items[5]!,
      sshKey: items[6]!,
    },
  };
}
