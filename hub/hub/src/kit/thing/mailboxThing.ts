// A mailbox as a thing's card: the whole address, what is unread or held, and its domain. The caller says what it has read of the
// mailbox already (the Email page's list, the menu's summary), so naming one never sends a request.
import { useCallback } from 'react';
import { usePageLink } from '../../shell/pageLinks';
import { formatNumber } from '../format';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import type { ThingCardProps } from './Thing';

export interface MailboxFacts {
  /** Absent while the list that knows it is not read: the card then says the address and leads nowhere. */
  id?: string | undefined;
  /** The whole address. */
  address: string;
  /** Emails nobody has read yet, and those that wait to be looked at; absent where not known. */
  unread?: number | undefined;
  held?: number | undefined;
}

/** The card of a mailbox. */
export function useMailboxThing(): (box: MailboxFacts) => ThingCardProps {
  const t = useStrings(strings);
  const page = usePageLink('mail');
  return useCallback(({ id, address, unread, held }) => {
    const cut = address.lastIndexOf('@');
    return {
      kind: 'mailbox', name: address,
      state: held ? { tone: 'needs', label: t('mail.held', { count: held }) } : undefined,
      facts: [
        unread === undefined ? null : { label: t('fact.unread'), value: formatNumber(unread), sign: 'mail' },
        cut > 0 ? { label: t('fact.domain'), value: address.slice(cut + 1), sign: 'web' } : null,
      ],
      actions: page && id ? [
        { label: t('openInbox'), sign: 'mail', href: `${page.href}?mb=${encodeURIComponent(id)}` },
        { label: t('place.settings'), sign: 'settings', href: `${page.href}/addresses/${encodeURIComponent(id)}` },
      ] : [],
    };
  }, [t, page]);
}
