// The inboxes under the Email rail's sections: one link per mailbox, its mark, its address and its unread count.
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, Tooltip, formatNumber, useStrings } from '@kit';
import type { Mailbox } from '../logic';
import strings from '../strings.en.json';
import { MailIdentity } from './MailIdentity';
import s from './MailList.module.css';

export interface MailboxRailProps {
  readonly mailboxes: readonly Mailbox[];
  /** The mailbox whose Inbox is shown; none on a sub-screen, in another folder or on all inboxes. */
  readonly open: string | undefined;
}

/** One inbox. Its address stays on one line; one too long for the rail ends in "…" and shows whole on hover and focus. */
function Inbox({ address, name, unread, href, current }: { address: string; name: string | null; unread: number; href: string; current: boolean }) {
  const t = useStrings(strings);
  const shown = useRef<HTMLElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = shown.current;
    if (!el) return;
    const look = (): void => setCut(el.scrollWidth > el.clientWidth);
    look();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, [address]);
  return (
    <Tooltip content={address} isolate placement="end" isDisabled={!cut}>
      <Link className={s.mailbox} variant="plain" href={href} aria-current={current ? 'page' : undefined}
        aria-label={unread ? t('navCount.label', { name: address, count: unread }) : address}>
        {/* The mark's letter and the count are drawings here: the link's name says the address and how many are unread. */}
        <span className={s.mailboxMark} aria-hidden="true"><MailIdentity small address={address} name={name} /></span>
        <bdi ref={shown} className={s.mailboxName}>{address}</bdi>
        {unread > 0 && <bdi className={s.number} aria-hidden="true">{formatNumber(unread)}</bdi>}
      </Link>
    </Tooltip>
  );
}

export function MailboxRail({ mailboxes, open }: MailboxRailProps) {
  const t = useStrings(strings);
  return (
    <div className={s.mailboxes} role="group" aria-label={t('rail.inboxes')}>
      <bdi className={s.caption}>{t('rail.inboxes')}</bdi>
      {mailboxes.map((m) => m.address && (
        <div key={m.id} className={s.mailboxRow} data-current={open === m.id ? '' : undefined}>
          <Inbox address={m.address} name={m.displayName} unread={m.unread.inbox} href={`/mail?mb=${encodeURIComponent(m.id)}`} current={open === m.id} />
        </div>
      ))}
    </div>
  );
}
