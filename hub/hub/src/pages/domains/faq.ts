// The Domains page's questions, shown under the list of your domains: what a person buying or moving a domain asks
// (who registers it, owning and moving it, registering, privacy, renewal, expiry, using it with Hoody computers), then the
// longer answers the screens would otherwise carry inline (how long pointing takes, your own nameservers). Kept short:
// Jump to carries every word, and its chunk has a size cap.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** The page's questions in reading order, and each one by id for a link to its answer. */
export function pageFaq(t: T): {
  items: FaqItem[];
  byId: Record<'partners' | 'owner' | 'buy' | 'privacy' | 'renew' | 'expire' | 'connect' | 'point' | 'custom', FaqItem>;
} {
  const items = [
    { id: 'partners', q: t('faq.partners.q'), a: t('faq.partners.a') },
    { id: 'owner', q: t('faq.owner.q'), a: t('faq.owner.a') },
    { id: 'buy', q: t('faq.buy.q'), a: t('faq.buy.a') },
    { id: 'privacy', q: t('faq.privacy.q'), a: t('faq.privacy.a') },
    { id: 'renew', q: t('faq.renew.q'), a: t('faq.renew.a') },
    { id: 'expire', q: t('faq.expire.q'), a: t('faq.expire.a') },
    { id: 'connect', q: t('faq.connect.q'), a: t('faq.connect.a') },
    { id: 'point', q: t('faq.point.q'), a: t('faq.point.a') },
    { id: 'custom', q: t('faq.custom.q'), a: t('faq.custom.a') },
  ];
  return {
    items,
    byId: {
      partners: items[0]!,
      owner: items[1]!,
      buy: items[2]!,
      privacy: items[3]!,
      renew: items[4]!,
      expire: items[5]!,
      connect: items[6]!,
      point: items[7]!,
      custom: items[8]!,
    },
  };
}
