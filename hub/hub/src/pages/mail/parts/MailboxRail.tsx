// The inboxes in the Email rail: one link per mailbox, its mark, its address and its unread count.
import { useLayoutEffect, useRef, useState } from 'react';
import { SectionMenuItem, SectionMenuList, formatNumber, useStrings } from '@kit';
import type { Mailbox } from '../logic';
import strings from '../strings.en.json';

export interface MailboxRailProps {
  readonly mailboxes: readonly Mailbox[];
  /** The selected mailbox across folders. The terminal highlights only its Inbox. */
  readonly open: string | undefined;
}

/** Only clipped addresses need the full address on hover and focus. */
function Inbox({ address, name, unread, href, current }: { address: string; name: string | null; unread: number; href: string; current: boolean }) {
  const t = useStrings(strings);
  const shown = useRef<HTMLElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = shown.current?.parentElement;
    if (!el) return;
    const look = (): void => setCut(el.scrollWidth > el.clientWidth);
    look();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, [address]);
  return (
    <SectionMenuItem href={href} shown="brief" chevron={false} current={current} aria-current={current ? 'page' : undefined}
      monogram={{ name: name || address, tintKey: address }}
      summary={cut ? address : undefined} tail={unread > 0 ? formatNumber(unread) : undefined}
      aria-label={unread ? t('navCount.label', { name: address, count: unread }) : address}>
      <bdi ref={shown}>{address}</bdi>
    </SectionMenuItem>
  );
}

export function MailboxRail({ mailboxes, open }: MailboxRailProps) {
  const t = useStrings(strings);
  return (
    <SectionMenuList role="group" aria-label={t('rail.inboxes')}>
      {mailboxes.map((m) => m.address && (
        <Inbox key={m.id} address={m.address} name={m.displayName ?? null} unread={m.unread.inbox} href={`/mail?mb=${encodeURIComponent(m.id)}`} current={open === m.id} />
      ))}
    </SectionMenuList>
  );
}
