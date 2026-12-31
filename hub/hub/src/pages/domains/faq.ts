// The Domains page's questions, shown under the list of your domains, in three groups: buying (how long it takes, privacy,
// who registers it), renewing (by itself, after expiry), using and moving it (with a computer, to another provider). What
// the screens say themselves (your own nameservers, publishing) is not asked again. Kept short: Jump to carries every
// word, and its chunk has a size cap.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** The page's questions in reading order, and each one by id for a link to its answer. */
export function pageFaq(t: T): {
  items: FaqItem[];
  byId: Record<'buy' | 'privacy' | 'partners' | 'renew' | 'expire' | 'connect' | 'owner' | 'cost' | 'freeAddress' | 'bare' | 'certificate' | 'notOpening' | 'email', FaqItem>;
} {
  const items = [
    { id: 'buy', q: t('faq.buy.q'), a: t('faq.buy.a'), group: t('faq.group.buy') },
    { id: 'privacy', q: t('faq.privacy.q'), a: t('faq.privacy.a'), group: t('faq.group.buy') },
    { id: 'partners', q: t('faq.partners.q'), a: t('faq.partners.a'), group: t('faq.group.buy') },
    { id: 'renew', q: t('faq.renew.q'), a: t('faq.renew.a'), group: t('faq.group.renew') },
    { id: 'expire', q: t('faq.expire.q'), a: t('faq.expire.a'), group: t('faq.group.renew') },
    { id: 'connect', q: t('faq.connect.q'), a: t('faq.connect.a'), group: t('faq.group.use') },
    { id: 'owner', q: t('faq.owner.q'), a: t('faq.owner.a'), group: t('faq.group.use') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.buy') },
    { id: 'freeAddress', q: t('faq.freeAddress.q'), a: t('faq.freeAddress.a'), group: t('faq.group.buy') },
    { id: 'bare', q: t('faq.bare.q'), a: t('faq.bare.a'), group: t('faq.group.use') },
    { id: 'certificate', q: t('faq.certificate.q'), a: t('faq.certificate.a'), group: t('faq.group.use') },
    { id: 'notOpening', q: t('faq.notOpening.q'), a: t('faq.notOpening.a'), group: t('faq.group.use') },
    { id: 'email', q: t('faq.email.q'), a: t('faq.email.a'), group: t('faq.group.use') },
  ];
  return {
    items,
    byId: {
      buy: items[0]!,
      privacy: items[1]!,
      partners: items[2]!,
      renew: items[3]!,
      expire: items[4]!,
      connect: items[5]!,
      owner: items[6]!,
      cost: items[7]!,
      freeAddress: items[8]!,
      bare: items[9]!,
      certificate: items[10]!,
      notOpening: items[11]!,
      email: items[12]!,
    },
  };
}
