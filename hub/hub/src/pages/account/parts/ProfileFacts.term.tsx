// The read-only identity of the profile in the terminal: plain setting rows, which its narrow columns read best (the
// username between the name and the email, then member since and the account id), as the terminal has always drawn them.
import { IdChip, SettingRow, formatDate, useStrings } from '@kit';
import strings from '../strings.en.json';
import type * as Web from './ProfileFacts';

export const ProfileUsername: typeof Web.ProfileUsername = ({ me, none }) => {
  const t = useStrings(strings);
  return <SettingRow label={t('p.username')}>{me.username ? <bdi>{me.username}</bdi> : none}</SettingRow>;
};

/** The terminal has these as rows (ProfileFacts). */
export const ProfileIdentity: typeof Web.ProfileIdentity = () => null;

export const ProfileFacts:typeof Web.ProfileFacts = ({ me, none }) => {
  const t = useStrings(strings);
  return (
    <>
      <SettingRow label={t('p.since')}>{me.since ? formatDate(me.since) : none}</SettingRow>
      <SettingRow label={t('p.id')}>
        <IdChip id={me.id} />
      </SettingRow>
      <SettingRow label={t('p.delete')} help={t('p.supportNote')} />
    </>
  );
};
