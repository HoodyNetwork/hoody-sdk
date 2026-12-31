// "Provided by Hoody": the domains Hoody runs (hoody.email and the others offered to this account), under the
// person's own domains on the list. They need no records, so each row says only what it is, whether it can take a
// new address now, and how many of the person's addresses use it; the account's own subdomain sits nested under the
// domain it belongs to, with one line on what reaches it (any name with catch-all on, else only the addresses made).
// A plain list (no search, filter or sort), so the kit ItemList; Manage and New address lead to Addresses, where
// both live.
import { AnatomySection, Button, ItemList, useGo, useStrings, type ItemProps } from '@kit';
import { Area, Rows, ThingRow } from '@kit/look';
import { hostEnv } from '@core';
import type { Address, MailAccount, PlatformDomain } from '../../logic';
import { links } from '../../links';
import lists from './Lists.module.css';
import strings from './Domains.strings.en.json';
import { addressesOn } from './summary';

export function ProvidedDomains({ domains, error, account, addresses, onRetry, onNew }: {
  /** Opens "New mailbox" over this page; without it the button leads to Addresses, which says why none can be made. */
  onNew?: (() => void) | undefined;
  domains: readonly PlatformDomain[] | undefined;
  error: unknown;
  account: MailAccount | undefined;
  addresses: readonly Address[] | undefined;
  onRetry: () => void;
}) {
  const t = useStrings(strings);
  const go = useGo();
  // Nothing offered (not on the activation pilot, or every domain retired): the section stays away rather than empty.
  if (domains !== undefined && domains.length === 0) return null;
  const count = (name: string): string | undefined => {
    if (addresses === undefined) return undefined;
    const n = addressesOn(addresses, name);
    return n === 0 ? t('addr.none') : t('addr.count', { count: n });
  };
  // Short enough to stay on one line on a phone: the section's title already says who provides them.
  const meta = (first: string | null, name: string): ItemProps['meta'] => {
    // The kit takes one or two meta parts as a tuple: name them, never a free array.
    const c = count(name);
    if (first != null && c) return [first, c] as const;
    const one = first ?? c;
    return one ? ([one] as const) : undefined;
  };
  const sub = account?.subdomain ?? null;
  const items: ItemProps[] = (domains ?? []).flatMap((pd): ItemProps[] => {
    const row: ItemProps = {
      id: `pd-${pd.id}`,
      title: pd.name,
      meta: meta(pd.isDefault ? t('provided.kindDefault') : null, pd.name),
      status: pd.usable ? { tone: 'ok', label: t('provided.ready') } : { tone: 'neutral', label: t(`provided.reason.${pd.reason ?? 'other'}`) },
      ...(pd.usable ? { actions: { inline: [{ id: `new-${pd.id}`, icon: 'plus', label: t('provided.newAddress'), name: t('provided.newAddressName', { domain: pd.name }), href: links.newMailbox }] as const } } : {}),
    };
    if (sub === null || sub.platformDomainId !== pd.id) return [row];
    const mine: ItemProps = {
      id: 'subdomain',
      title: sub.domainName,
      indent: 1,
      // Its one line says what reaches it; its addresses are listed where Manage leads.
      meta: [t(account?.catchAll ? 'provided.subAny' : 'provided.subOnly')],
      status: { tone: 'neutral', label: t('provided.sub') },
      actions: { inline: [{ id: 'manage-subdomain', label: t('provided.manage'), name: t('provided.manageName', { domain: sub.domainName }), href: links.addresses }] as const },
    };
    return [row, mine];
  });
  // On the web the same rows as the person's own domains above.
  if (hostEnv().browserPage === true && domains !== undefined) return (
    <Area title={t('provided.title')} note={t('provided.desc')}>
      <div className={lists.provided}>
      <Rows label={t('provided.title')}>
        {domains.map((pd) => (
          <ThingRow key={pd.id} sign="mail" name={pd.name} line={meta(pd.isDefault ? t('provided.kindDefault') : null, pd.name)?.join(' · ')}
            state={pd.usable ? { tone: 'on', label: t('provided.ready') } : { tone: 'off', label: t(`provided.reason.${pd.reason ?? 'other'}`) }}
            actions={pd.usable ? <Button size="sm" variant="secondary" chip={false} aria-label={t('provided.newAddressName', { domain: pd.name })} onPress={onNew ?? (() => go(links.newMailbox))}>{t('provided.newAddress')}</Button> : undefined} />
        ))}
        {sub !== null && (
          <ThingRow sign="mail" name={sub.domainName} line={`${t('provided.sub')} · ${t(account?.catchAll ? 'provided.subAny' : 'provided.subOnly')}`} state={{ tone: 'on', label: t('provided.ready') }}
            actions={<Button size="sm" variant="secondary" chip={false} aria-label={t('provided.manageName', { domain: sub.domainName })} onPress={() => go(links.addresses)}>{t('provided.manage')}</Button>} />
        )}
      </Rows>
      </div>
    </Area>
  );
  return (
    <AnatomySection
      id="mail-provided"
      title={t('provided.title')}
      description={t('provided.desc')}
      state={domains === undefined ? (error ? { kind: 'failed', error, onRetry } : { kind: 'loading', rows: 2 }) : { kind: 'ready' }}
    >
      <ItemList label={t('provided.title')} items={items} />
    </AnatomySection>
  );
}
