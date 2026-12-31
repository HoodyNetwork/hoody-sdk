// "What works today without a server": four quiet ways on, under the plans. Each opens the page where it is done; a page this Hub
// does not serve leaves its link out.
import { Link, usePageLink, useStrings } from '@kit';
import { useId, type ReactNode } from 'react';
import { links as bots } from '../../bots/links';
import { links as domains } from '../../domains/links';
import { links as mail } from '../../mail/links';
import { links as vault } from '../../vault/links';
import strings from './strings.en.json';
import s from './free.module.css';

export function WithoutServer(): ReactNode {
  const t = useStrings(strings);
  const id = useId();
  const ways = [
    ['today.domain', usePageLink('domains'), domains.find],
    ['today.mailbox', usePageLink('mail'), mail.newMailbox],
    ['today.passwords', usePageLink('vault'), vault.list],
    ['today.bots', usePageLink('bots'), bots.ready],
  ] as const;
  return (
    <nav className={s.today} aria-labelledby={id}>
      <h2 id={id}>{t('today')}</h2>
      {ways.map(([key, page, href]) => page && <Link key={key} variant="nav" href={page.kind === 'hub' ? href : page.href}>{t(key)}</Link>)}
    </nav>
  );
}
