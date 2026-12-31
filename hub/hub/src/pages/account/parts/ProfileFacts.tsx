// The read-only identity of the profile: on the web member since and the account id stand under the name, each beside its
// label (ProfileIdentity), and the way to delete the account is a row of its own with the button that starts it. The account
// id is masked plain text with a Copy button; the terminal (ProfileFacts.term.tsx) keeps its rows with IdChip.
import { Button, CopyButton, SettingRow, followPageLink, formatDate, maskId, useGo, usePageLink, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { newTicket } from '../../support/links';
import type { Profile } from '../data';
import strings from '../strings.en.json';
import p from './Profile.module.css';

export interface ProfileFactsProps {
  me: Profile;
  /** A value that is not set, drawn muted. */
  none: ReactNode;
}

/** The username's own row: used on the terminal between name and email; the web shows it under the name. */
export function ProfileUsername(_: ProfileFactsProps): ReactNode {
  return null;
}

/** Under the name: username, member since and the masked account id, each label right before its value. */
export function ProfileIdentity({ me, none }: ProfileFactsProps): ReactNode {
  const t = useStrings(strings);
  return (
    <dl className={p.facts}>
      {me.username && <div><dt>{t('p.username')}</dt><dd><bdi>{me.username}</bdi></dd></div>}
      <div><dt>{t('p.since')}</dt><dd>{me.since ? formatDate(me.since) : none}</dd></div>
      <div>
        <dt>{t('p.id')}</dt>
        <dd>
          <code>{maskId(me.id)}</code>
          <CopyButton text={me.id} label={t('p.copyId')} />
        </dd>
      </div>
    </dl>
  );
}

/** The way to delete the account: a ticket to support, already named. It is a draft: the person reads it and sends it. */
export function ProfileFacts(_: ProfileFactsProps): ReactNode {
  const t = useStrings(strings);
  const go = useGo();
  const support = usePageLink('support');
  return (
    <div className={p.leave} data-section="delete" tabIndex={-1}>
      <SettingRow
        label={t('p.delete')}
        help={t('p.supportNote')}
        actions={support ? <Button onPress={() => (support.kind === 'hub' ? newTicket({ category: 'account', subject: t('p.deleteSubject') }, go) : followPageLink(support, go))}>{t('p.deleteAsk')}</Button> : undefined}
      />
    </div>
  );
}
