// Security notices and the active device count. The terminal keeps its whole checklist in the summary rail.
import { Band, Button, ItemList, useSearchParam, useStrings, type ActionSpec, type ItemProps } from '@kit';
import { useProfile, useSessions, useTwoFactor } from '../data';
import { otherActiveCount } from '../logic';
import strings from '../strings.en.json';
import { useMailAsk } from './mailAsk';

/** The lines that wait for the reader: an address that is not verified, a change of address that is not confirmed, a
 *  read that failed. Nothing waits: nothing is drawn. `onOpen` is the terminal's (its checklist opens the setup). */
export function SecuritySummary(_props: { onOpen: (sheet: 'setup') => void }) {
  const t = useStrings(strings);
  const [, toSection] = useSearchParam('section');
  const profile = useProfile();
  const twofa = useTwoFactor();
  const sessions = useSessions('active');
  const verify = useMailAsk('verify');
  // What the profile says shows as soon as it answers. Only a profile that failed waits for the other two reads: they
  // tell whether one line fails or all of them.
  if (profile.isPending || (profile.error && (twofa.isPending || sessions.isPending))) return null;

  // A failed read is unknown: never "not verified".
  const me = profile.error ? null : profile.data;
  const address = me && me.emailVerified !== true ? me.email : '';
  const pendingTo = typeof me?.pendingEmail === 'string' && me.pendingEmail !== '' ? me.pendingEmail : null;
  const allUnread = !me && (twofa.error || !twofa.data) && (sessions.error || !sessions.data);
  const emailAction: ActionSpec | null = !me
    ? { id: 'email-read', label: t('sum.tryAgain'), onPress: () => void profile.refetch() }
    : address !== ''
      ? { id: 'email-profile', label: t('sum.openProfile'), onPress: () => toSection('profile') }
      : null;
  // Nothing answered: one line, why (its Details, with "Copy details for support"), and one Try again that reads all three
  // again.
  if (allUnread)
    return (
      <Band
        tone="warn"
        size="table"
        error={twofa.error ?? profile.error ?? sessions.error}
        actions={
          <Button
            size="sm"
            busy={profile.isFetching || twofa.isFetching || sessions.isFetching}
            onPress={() => {
              void profile.refetch();
              void twofa.refetch();
              void sessions.refetch();
            }}
          >
            {t('sum.tryAgain')}
          </Button>
        }
      >
        {t('sum.allUnknown')}
      </Band>
    );
  const items: ItemProps[] = [
    ...(me?.emailVerified === true
      ? []
      : [
          {
            id: 'email',
            leading: 'warn' as const,
            title: !me ? t('sum.emailUnknown') : (address !== '' ? verify.short : null) ?? t('sum.emailNo'),
            ...(emailAction ? { actions: { inline: [emailAction] as const } } : {}),
          },
        ]),
    // A change of address waits for its confirmation link (asked here or from another sign-in): said here, so a change
    // nobody here asked for is seen without opening Profile, where it can be cancelled.
    ...(pendingTo !== null ? [{ id: 'email-pending', leading: 'hourglass' as const, title: t('sum.emailPending', { email: pendingTo }) }] : []),
  ];
  return items.length > 0 ? <ItemList label={t('sum.railTitle')} items={items} /> : null;
}

/** End every session but this browser's, in the head of the devices' card: only while there is another one. */
export function EndOthers({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  const sessions = useSessions('active');
  const list = sessions.error ? null : sessions.data;
  if (!list || otherActiveCount(list.sessions) === 0) return null;
  return <Button size="sm" tone="danger" chip={false} onPress={onPress}>{t('s.endOthersShort')}</Button>;
}
