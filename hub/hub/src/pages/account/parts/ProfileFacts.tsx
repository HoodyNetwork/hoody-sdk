// The read-only identity of the profile (username, member since, account id): on the web further rows of the profile's
// own table, so a name, its value and its action stand where the rows above have them. The account id is masked plain
// text with a Copy button; the terminal (ProfileFacts.term.tsx) keeps its rows with IdChip.
import { CopyButton, SettingRow, formatDate, maskId, useStrings } from '@kit';
import type { ReactNode } from 'react';
import type { Profile } from '../data';
import strings from '../strings.en.json';

export interface ProfileFactsProps {
  me: Profile;
  /** A value that is not set, drawn muted. */
  none: ReactNode;
}

/** The username's own row: used on the terminal between name and email; the web shows it in ProfileFacts. */
export function ProfileUsername(_: ProfileFactsProps): ReactNode {
  return null;
}

/** Read-only identity rows (username, member since, masked Account ID with copy icon). */
export function ProfileFacts({ me, none }: ProfileFactsProps) {
  const t = useStrings(strings);
  return (
    <>
      <SettingRow label={t('p.username')}>{me.username ? <bdi>{me.username}</bdi> : none}</SettingRow>
      <SettingRow label={t('p.since')}>{me.since ? formatDate(me.since) : none}</SettingRow>
      <SettingRow label={t('p.id')} actions={<CopyButton text={me.id} label={t('p.copyId')} />}>
        <code>{maskId(me.id)}</code>
      </SettingRow>
      <SettingRow label={t('p.delete')}>{t('p.supportNote')}</SettingRow>
    </>
  );
}
