// The read-only identity of the profile (username, member since, account id). The web renders them as a uniform
// single-column spec list with plain mono text + copy icon for the masked Account ID (no boxed IdChip); the terminal
// (ProfileFacts.term.tsx) keeps its plain setting rows with IdChip.
import { Facts, formatDate, maskId, useStrings } from '@kit';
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
    <Facts
      layout="spec"
      columns={1}
      items={[
        { label: t('p.username'), value: me.username ? <bdi>{me.username}</bdi> : none },
        { label: t('p.since'), value: me.since ? formatDate(me.since) : none },
        { label: t('p.id'), value: <code>{maskId(me.id)}</code>, copy: me.id },
        { label: t('p.delete'), value: t('p.supportNote') },
      ]}
    />
  );
}
