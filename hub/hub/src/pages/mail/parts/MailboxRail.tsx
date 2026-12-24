// The inboxes under the Email rail's sections: one link per mailbox, its mark, its address and its unread count.
import { Link, formatNumber, useStrings } from '@kit';
import type { Mailbox } from '../logic';
import strings from '../strings.en.json';
import { MailIdentity } from './MailIdentity';
import s from './MailList.module.css';

export interface MailboxRailProps {
  readonly mailboxes: readonly Mailbox[];
  /** The mailbox whose Inbox is shown; none on a sub-screen, in another folder or on all inboxes. */
  readonly open: string | undefined;
}

export function MailboxRail({ mailboxes, open }: MailboxRailProps) {
  const t = useStrings(strings);
  return (
    <div className={s.mailboxes} role="group" aria-label={t('rail.inboxes')}>
      <bdi className={s.caption}>{t('rail.inboxes')}</bdi>
      {mailboxes.map((m) => m.address && (
        <Link key={m.id} className={s.mailbox} variant="plain" href={`/mail?mb=${encodeURIComponent(m.id)}`}
          aria-current={open === m.id ? 'page' : undefined}
          aria-label={m.unread.inbox ? t('navCount.label', { name: m.address, count: m.unread.inbox }) : m.address}>
          <MailIdentity small address={m.address} name={m.displayName} />
          <bdi className={s.mailboxName}>{m.address.split(/(?=@)/).map((part, index) => <span key={index}>{index > 0 && <wbr />}{part}</span>)}</bdi>
          {m.unread.inbox > 0 && <bdi className={s.number}>{formatNumber(m.unread.inbox)}</bdi>}
        </Link>
      ))}
    </div>
  );
}
