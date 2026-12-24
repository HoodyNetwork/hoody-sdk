// What the web's Security card draws besides password, passcode and two-step sign-in: a line for each thing that waits
// for the reader and has no line of its own in the card, and the other sign-ins as one of its lines. Password, passcode
// and two-step sign-in say their own state and offer their own action there (PasswordSection, LockSection,
// TwoFactorSection), so nothing is said or offered twice. An unreadable status says so and offers Try again; it never
// reads as "off". Unverified email links to Profile, so Profile stays the one place that sends verification mail and
// reports rate limits. The terminal keeps the whole checklist in its summary rail (SecuritySummary.term.tsx).
import { useId } from 'react';
import { Button, ItemList, SettingRow, Spinner, scrollSettingsSection, useStrings, type ActionSpec, type ItemProps } from '@kit';
import { useProfile, useSessions, useTwoFactor } from '../data';
import { otherActiveCount } from '../logic';
import strings from '../strings.en.json';
import { useMailAsk } from './mailAsk';

const toSection = (id: string) => scrollSettingsSection(document.querySelector<HTMLElement>(`[data-section="${id}"]`), true);

/** The lines that wait for the reader: an address that is not verified, a change of address that is not confirmed, a
 *  read that failed. Nothing waits: nothing is drawn. `onOpen` is the terminal's (its checklist opens the setup). */
export function SecuritySummary(_props: { onOpen: (sheet: 'setup') => void }) {
  const t = useStrings(strings);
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
  const items: ItemProps[] = allUnread
    ? [
        // Nothing answered: one line and one Try again that reads all three again.
        {
          id: 'unread',
          leading: 'warn',
          title: t('sum.allUnknown'),
          actions: {
            inline: [
              {
                id: 'all-read',
                label: t('sum.tryAgain'),
                onPress: () => {
                  void profile.refetch();
                  void twofa.refetch();
                  void sessions.refetch();
                },
              },
            ] as const,
          },
        },
      ]
    : [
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
        ...(pendingTo !== null ? [{ id: 'email-pending', leading: 'clock' as const, title: t('sum.emailPending', { email: pendingTo }) }] : []),
      ];
  return items.length > 0 ? <ItemList label={t('sum.railTitle')} items={items} /> : null;
}

/** The other sign-ins as one line of the card: how many, and Review, which goes to the list. */
export function SessionsLine() {
  const t = useStrings(strings);
  // The line's name describes its button to a screen reader: "Review" alone does not say what.
  const nameId = useId();
  const sessions = useSessions('active');
  if (sessions.isPending)
    return (
      <SettingRow label={t('s.title')} help={t('s.others.help')}>
        <Spinner />
      </SettingRow>
    );
  const list = sessions.error ? null : sessions.data;
  if (!list)
    return (
      <SettingRow label={t('s.title')} labelId={nameId} help={t('sum.sessionsUnknown')} actions={<Button aria-describedby={nameId} onPress={() => void sessions.refetch()}>{t('sum.tryAgain')}</Button>} />
    );
  const others = otherActiveCount(list.sessions);
  // The first page only is read here: with more pages its count is a floor, never the total.
  const more = list.hasMore === true;
  const some = others > 0 || more;
  return (
    <SettingRow
      label={t('s.title')}
      labelId={nameId}
      help={t('s.others.help')}
      actions={some ? <Button aria-describedby={nameId} onPress={() => toSection('sessions')}>{t('sum.review')}</Button> : undefined}
    >
      {!some ? t('s.othersNone') : more ? t('s.othersMore', { count: others }) : t('s.others', { count: others })}
    </SettingRow>
  );
}
