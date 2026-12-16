// The security checklist: what is in good shape and what to do next, one action each.
// An unreadable status says so and offers Try again; it never reads as "off". The mark of a row is its icon's shape
// (a tick, a warning, a clock, a note), never a colour alone. Unverified email links to Profile so Profile stays the
// one place that sends verification mail and reports rate limits. Pending two-step changes and low backup codes are
// reflected in both the verdict and the two-step row so the headline and checklist always agree.
import { ItemList, Skeleton, Stack, Verdict, scrollSettingsSection, useStrings, type ActionSpec, type ItemProps } from '@kit';
import { useNewCodes, useProfile, useSessions, useSetGate, useStartSetup, useTurnOff, useTwoFactor, useVerifySetup } from '../data';
import { otherActiveCount } from '../logic';
import strings from '../strings.en.json';
import { useAnyPending, useOpLock } from './locks';
import { useMailAsk } from './mailAsk';

/** What the checklist says: its lines and the verdict over them; null while the three reads are loading. */
type VerdictKey = 'check' | 'incomplete' | 'verify' | 'address' | 'enable' | 'codes' | 'complete';

function useSecurityChecks(onOpen: (sheet: 'setup') => void): { shown: ItemProps[]; verdict: VerdictKey } | null {
  const t = useStrings(strings);
  const profile = useProfile();
  const twofa = useTwoFactor();
  const sessions = useSessions('active');
  const verify = useMailAsk('verify');
  const startSetup = useStartSetup();
  const verifySetup = useVerifySetup();
  const turnOff = useTurnOff();
  const newCodes = useNewCodes();
  const gate = useSetGate();
  const setupLock = useOpLock('setup');
  const codesLock = useOpLock('codes');
  const offLock = useOpLock('off');
  const gateLock = useOpLock('gate');
  const anyPending = useAnyPending();
  const twoStepPending =
    setupLock === 'pending' ||
    codesLock === 'pending' ||
    offLock === 'pending' ||
    gateLock === 'pending' ||
    startSetup.pending ||
    verifySetup.pending ||
    turnOff.pending ||
    newCodes.pending ||
    gate.pending;
  const checking = anyPending || twoStepPending;
  if (profile.isPending || twofa.isPending || sessions.isPending) return null;

  // A failed read is unknown: never "not verified", never "off".
  const me = profile.error ? null : profile.data;
  const emailUnread = !me;
  const verified = me?.emailVerified === true;
  const tf = twofa.error ? null : twofa.data;
  const list = sessions.error ? null : sessions.data;
  const others = list ? otherActiveCount(list.sessions) : null;
  // The summary reads the first page of sessions only: with more pages its count is a floor, never the total.
  const more = list?.hasMore === true;
  const reviewSessions = () => scrollSettingsSection(document.querySelector<HTMLElement>('[data-section="sessions"]'), true);
  const reviewProfile = () => scrollSettingsSection(document.querySelector<HTMLElement>('[data-section="profile"]'), true);
  const reviewTwoStep = () => scrollSettingsSection(document.querySelector<HTMLElement>('[data-section="two-step"]'), true);

  const unread = tf === null || tf === undefined;
  const noPassword = me?.hasPassword === false;
  const setupUnfinished = !unread && !tf.enabled && tf.setupUnfinished;
  const lowCodes = !unread && tf.enabled && tf.codesLeft !== null && tf.codesLeft <= 2;
  const twoStepAction: ActionSpec | null = setupUnfinished
    ? twoStepPending
      ? null
      : { id: 'two-step-restart', label: t('2fa.restart'), opens: 'dialog', onPress: () => onOpen('setup') }
    : twoStepPending
      ? { id: 'two-step-check', label: t('check.again'), onPress: reviewTwoStep }
      : unread
        ? { id: 'two-step-read', label: t('sum.tryAgain'), onPress: () => void twofa.refetch() }
        : lowCodes
          ? { id: 'two-step-codes', label: t('sum.review'), onPress: reviewTwoStep }
          : tf.enabled
            ? null
            : noPassword
              ? null
              : { id: 'two-step-on', label: t('2fa.turnOn'), opens: 'dialog', onPress: () => onOpen('setup') };
  const twoStepTitle = setupUnfinished
    ? t('sum.twofaUnfinished')
    : twoStepPending
      ? t('sum.twofaPending')
      : unread
        ? t('sum.twofaUnknown')
        : lowCodes
          ? t('sum.twofaLowCodes', { count: tf.codesLeft ?? 0 })
          : tf.enabled
            ? t('sum.twofaOn')
            : noPassword
              ? t('sum.twofaOffNoPassword')
              : t('sum.twofaOff');
  // Profile is the one place that sends verification mail and shows rate-limit waits; Security points there.
  const address = me && !verified ? me.email : '';
  const pendingTo = typeof me?.pendingEmail === 'string' && me.pendingEmail !== '' ? me.pendingEmail : null;
  const emailAction: ActionSpec | null = emailUnread
    ? { id: 'email-read', label: t('sum.tryAgain'), onPress: () => void profile.refetch() }
    : address !== ''
      ? { id: 'email-profile', label: t('sum.openProfile'), onPress: reviewProfile }
      : null;
  const items: ItemProps[] = [
    {
      id: 'email',
      leading: verified ? 'check-circle' : 'warn',
      title: emailUnread ? t('sum.emailUnknown') : verified ? t('sum.emailOk') : (address !== '' ? verify.short : null) ?? t('sum.emailNo'),
      ...(emailAction ? { actions: { inline: [emailAction] as const } } : {}),
    },
    // A change of address waits for its confirmation link (asked here or from another sign-in): the checklist says so,
    // so a change nobody here asked for is seen without opening Profile, where it can be cancelled.
    ...(pendingTo !== null ? [{ id: 'email-pending', leading: 'clock' as const, title: t('sum.emailPending', { email: pendingTo }) }] : []),
    {
      id: 'two-step',
      leading: twoStepPending ? 'clock' : tf?.enabled && !lowCodes ? 'check-circle' : 'warn',
      // An account with no password has none that signs in: the line then says only that it is off.
      title: twoStepTitle,
      ...(twoStepAction ? { actions: { inline: [twoStepAction] as const } } : {}),
    },
    {
      id: 'sessions',
      leading: others === null ? 'warn' : others === 0 && !more ? 'check-circle' : 'info',
      title: others === null ? t('sum.sessionsUnknown') : others === 0 && !more ? t('sum.sessionsNone') : t(more ? 'sum.sessionsMore' : 'sum.sessions', { count: others }),
      ...(others === null
        ? { actions: { inline: [{ id: 'sessions-read', label: t('sum.tryAgain'), onPress: () => void sessions.refetch() }] as const } }
        : others > 0 || more
          ? { actions: { inline: [{ id: 'sessions-review', label: t('sum.review'), onPress: reviewSessions }] as const } }
          : {}),
    },
  ];

  // Nothing answered: one line and one Try again that reads all three again, never three of each.
  const shown: ItemProps[] =
    emailUnread && unread && others === null
      ? [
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
      : items;

  // Only name protections we can verify. Other sessions warrant review, but are not evidence of a breach.
  const verdict: VerdictKey = checking
    ? 'check'
    : emailUnread || unread || others === null
      ? 'incomplete'
      : !verified
        ? 'verify'
        : pendingTo
          ? 'address'
          : !tf.enabled
            ? 'enable'
            : lowCodes
              ? 'codes'
              : 'complete';
  return { shown, verdict };
}

/** The checklist alone: the terminal's summary rail (SecuritySummary.term.tsx draws its own region around it). */
export function SecuritySummary({ onOpen }: { onOpen: (sheet: 'setup') => void }) {
  const t = useStrings(strings);
  const c = useSecurityChecks(onOpen);
  if (!c) return null;
  return <ItemList label={t('sum.railTitle')} items={c.shown} />;
}

/** The web's Security section: unframed verdict stacked above the checklist inside the Security card. */
export function SecurityChecks({ onOpen }: { onOpen: (sheet: 'setup') => void }) {
  const t = useStrings(strings);
  const c = useSecurityChecks(onOpen);
  if (!c) return <Skeleton variant="rows" rows={3} />;
  const v = c.verdict;
  const headline =
    v === 'check'
      ? t('sum.check')
      : v === 'incomplete'
        ? t('sum.incomplete')
        : v === 'verify'
          ? t('sum.verify')
          : v === 'address'
            ? t('sum.address')
            : v === 'enable'
              ? t('sum.enable')
              : v === 'codes'
                ? t('sum.codes')
                : t('sum.complete');
  return (
    <Stack gap={4}>
      <Verdict label={t('sum.title')} framed={false}>
        {headline}
      </Verdict>
      <ItemList label={t('sum.railTitle')} items={c.shown} />
    </Stack>
  );
}
