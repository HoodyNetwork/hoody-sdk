// Where else to manage what touches the account: API keys, billing, referrals and notifications. Each row follows the
// page registry (inside the Hub) and is hidden when this load does not serve the page.
import { ItemList, followPageLink, useGo, usePageLink, useStrings, type ItemProps } from '@kit';
import { useMemo } from 'react';
import strings from '../strings.en.json';

/** Navigation list to other account-related Hub pages served in this load. */
export function RelatedSection() {
  const t = useStrings(strings);
  const go = useGo();
  const keys = usePageLink('keys');
  const billing = usePageLink('billing');
  const referrals = usePageLink('referrals');
  const notifications = usePageLink('notifications');
  const items = useMemo<ItemProps[]>(() => {
    const rows = [
      { id: 'keys', link: keys, label: t('rel.keys'), help: t('rel.keysHelp') },
      { id: 'billing', link: billing, label: t('rel.billing'), help: t('rel.billingHelp') },
      { id: 'referrals', link: referrals, label: t('rel.referrals'), help: t('rel.referralsHelp') },
      { id: 'notifications', link: notifications, label: t('rel.notifications'), help: t('rel.notificationsHelp') },
    ];
    return rows.flatMap((r) =>
      r.link
        ? [
            {
              id: r.id,
              title: r.label,
              name: t('rel.openNamed', { name: r.label }),
              meta: [r.help],
              onOpen: () => {
                if (r.link) followPageLink(r.link, go);
              },
            },
          ]
        : [],
    );
  }, [keys, billing, referrals, notifications, t, go]);
  if (items.length === 0) return null;
  return <ItemList label={t('rel.title')} items={items} />;
}
