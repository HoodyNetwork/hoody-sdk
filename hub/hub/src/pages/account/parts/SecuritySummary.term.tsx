// The security checklist in the terminal: the same three lines and the same actions as the web. Each line keeps its mark in
// a fixed two-cell gutter on its first line (the text wraps under itself, never under the mark), and its button sits at
// the right end of that line, as on the web; one line per item, no blank rows between them. Where the sentence and its
// button do not fit one row (the narrow rail beside the sections), the button takes its own row under the sentence, so
// no sentence is split around a button. Each line is drawn as soon as its own read answered: a read still out keeps one
// skeleton row in its place, under the heading. When none of the three reads answered there is one line and one Try
// again for all of them. A change of address that waits for its confirmation has its own line, under the email's.
// "Review" moves the settings page to its Sessions section through `?section=` (the terminal
// SettingsPage follows it; the web scrolls an element, which has no meaning here).
import type { ReactNode } from 'react';
import { Button, Icon, Skeleton, useSearchParam, useStrings } from '@kit';
import { Box, Text, cellWidth, useBoxSize } from '@term/prim';
import { revealAnchor } from '../../../kit/layouts/termScroll';
import { useProfile, useSessions, useTwoFactor } from '../data';
import { otherActiveCount } from '../logic';
import strings from '../strings.en.json';
import { useMailAsk } from './mailAsk';
import { useTwoStepPending } from './twoStepPending';
import type * as Web from './SecuritySummary';

/** The mark's gutter, and the cells a small button's face adds around its label (`[Label]`) plus the gap before it. */
const GUTTER = 2;
const BUTTON_EXTRA = 3;

/** One checklist line. `actionLabel` is the words on `action`: the line measures them to know whether both fit a row. */
function Line({ mark, text, action, actionLabel }: { mark: ReactNode; text: string; action?: ReactNode; actionLabel?: string }) {
  const [size, onSize] = useBoxSize();
  // Before the first layout the row form is drawn (the common case); the next frame knows the width.
  const stacked = Boolean(action) && size !== null && GUTTER + cellWidth(text) + cellWidth(actionLabel ?? '') + BUTTON_EXTRA > size.width;
  if (stacked)
    return (
      <Box dir="column" onSize={onSize}>
        <Box dir="row" align="start">
          <Box width={GUTTER} shrink={0}>{mark}</Box>
          <Box grow={1} shrink={1}><Text>{text}</Text></Box>
        </Box>
        <Box dir="row" pad={{ left: GUTTER }}>{action}</Box>
      </Box>
    );
  return (
    <Box dir="row" align="start" onSize={onSize}>
      <Box width={GUTTER} shrink={0}>{mark}</Box>
      <Box grow={1} shrink={1}><Text>{text}</Text></Box>
      {action ? <Box shrink={0} pad={{ left: 1 }}>{action}</Box> : null}
    </Box>
  );
}

export const SecuritySummary: typeof Web.SecuritySummary = ({ onOpen }) => {
  const t = useStrings(strings);
  const profile = useProfile();
  const twofa = useTwoFactor();
  const sessions = useSessions('active');
  const [, setSection] = useSearchParam('section');
  const verify = useMailAsk('verify');
  // A two-step change that may have gone through, as the web's line: a clock, "may have gone through" and Check again,
  // never Turn on or Start setup again over it.
  const twoStepPending = useTwoStepPending();

  // A failed read is unknown, as on the web: never "not verified", and it offers Try again.
  const me = profile.error ? null : profile.data;
  const emailUnread = !me;
  const verified = me?.emailVerified === true;
  const tf = twofa.error ? null : twofa.data;
  const twofaUnread = tf === null || tf === undefined;
  const lowCodes = !twofaUnread && tf.enabled && tf.codesLeft !== null && tf.codesLeft <= 2;
  const noPassword = me?.hasPassword === false;
  // Off (not unfinished) is worded by whether the account has a password: that line waits for the profile.
  const offNeedsProfile = !twofaUnread && !tf.enabled && !tf.setupUnfinished;
  // While a two-step change is held, its drawer is locked: no Start setup again to press meanwhile (the web's rule).
  const setupUnfinished = !twofaUnread && !tf.enabled && tf.setupUnfinished;
  const restartable = setupUnfinished && !twoStepPending;
  // Held and not an unfinished setup: the line says it may have gone through and its button goes to the section's Check again.
  const heldLine = twoStepPending && !setupUnfinished;
  const toTwoStep = () => { setSection('two-step', { replace: true }); revealAnchor('hub-set-two-step'); };
  const list = sessions.error ? null : sessions.data;
  const others = list ? otherActiveCount(list.sessions) : null;
  // The summary reads the first page of sessions only: with more pages its count is a floor, never the total.
  const more = list?.hasMore === true;
  // Not verified, as a profile that was read says it: the line offers the verification mail again, once, as the web's
  // (no action while it says a wait).
  const address = me && !verified ? me.email : '';
  // A change of address that waits for its confirmation link (asked here or from another sign-in), as the web's line.
  const pendingTo = typeof me?.pendingEmail === 'string' && me.pendingEmail !== '' ? me.pendingEmail : null;
  const canResend = address !== '' && verify.canSend && !verify.busy && !verify.waiting;
  // While a read is out its line is one skeleton row; the region keeps its heading over them, as the web's SubSection does.
  const waiting = <Skeleton variant="rows" rows={1} />;
  const answered = !profile.isPending && !twofa.isPending && !sessions.isPending;
  const noneYet = profile.isPending && twofa.isPending && sessions.isPending;

  return (
    <Box dir="column" sem={{ role: 'region', name: t('sum.railTitle') }}>
      <Text bold sem={{ role: 'heading', name: t('sum.railTitle') }}>{t('sum.railTitle')}</Text>
      {noneYet ? (
        // Nothing answered yet: the three rows' skeleton, as before any line can be drawn.
        <Skeleton variant="rows" rows={3} />
      ) : answered && emailUnread && twofaUnread && others === null ? (
        // Nothing answered: one line and one Try again that reads all three again, never three of each.
        <Line
          mark={<Icon name="warn" tone="warn" />}
          text={t('sum.allUnknown')}
          actionLabel={t('sum.tryAgain')}
          action={
            <Button
              size="sm"
              onPress={() => {
                void profile.refetch();
                void twofa.refetch();
                void sessions.refetch();
              }}
            >
              {t('sum.tryAgain')}
            </Button>
          }
        />
      ) : (
        <>
          {profile.isPending ? waiting : (
            <Line
              mark={<Icon name={verified ? 'check-circle' : 'warn'} tone={verified ? 'ok' : 'warn'} />}
              text={emailUnread ? t('sum.emailUnknown') : verified ? t('sum.emailOk') : (address !== '' ? (verify.short ?? verify.refused) : null) ?? t('sum.emailNo')}
              actionLabel={emailUnread ? t('sum.tryAgain') : canResend ? t('p.resend') : undefined}
              action={
                emailUnread ? (
                  <Button size="sm" onPress={() => void profile.refetch()}>{t('sum.tryAgain')}</Button>
                ) : canResend ? (
                  <Button size="sm" onPress={() => verify.send(address)}>{t('p.resend')}</Button>
                ) : undefined
              }
            />
          )}
          {!profile.isPending && pendingTo !== null && <Line mark={<Icon name="clock" tone="warn" />} text={t('sum.emailPending', { email: pendingTo })} />}
          {twofa.isPending || (profile.isPending && offNeedsProfile) ? waiting : (
            <Line
              mark={
                twoStepPending ? <Icon name="clock" tone="warn" /> : <Icon name={tf?.enabled && !lowCodes ? 'check-circle' : 'warn'} tone={tf?.enabled && !lowCodes ? 'ok' : 'warn'} />
              }
              // A setup that was started and not finished says so. Low backup codes prompt a review on Two-step sign-in.
              // An account with no password has none that signs in: the line says only that it is off and offers no Turn on.
              text={
                heldLine
                  ? t('sum.twofaPending')
                  : twofaUnread
                    ? t('sum.twofaUnknown')
                    : lowCodes
                      ? t('sum.twofaLowCodes', { count: tf.codesLeft ?? 0 })
                      : t(tf.enabled ? 'sum.twofaOn' : tf.setupUnfinished ? 'sum.twofaUnfinished' : noPassword ? 'sum.twofaOffNoPassword' : 'sum.twofaOff')
              }
              actionLabel={
                heldLine
                  ? t('check.again')
                  : twofaUnread
                    ? t('sum.tryAgain')
                    : lowCodes
                      ? t('sum.review')
                      : tf.enabled
                        ? undefined
                        : tf.setupUnfinished
                          ? (restartable ? t('2fa.restart') : undefined)
                          : noPassword
                            ? undefined
                            : t('2fa.turnOn')
              }
              action={
                heldLine ? (
                  <Button size="sm" onPress={toTwoStep}>{t('check.again')}</Button>
                ) : twofaUnread ? (
                  <Button size="sm" onPress={() => void twofa.refetch()}>{t('sum.tryAgain')}</Button>
                ) : lowCodes ? (
                  <Button size="sm" onPress={toTwoStep}>{t('sum.review')}</Button>
                ) : tf.enabled ? undefined : tf.setupUnfinished ? (
                  restartable ? <Button size="sm" onPress={() => onOpen('setup')}>{t('2fa.restart')}</Button> : undefined
                ) : noPassword ? undefined : (
                  <Button size="sm" onPress={() => onOpen('setup')}>{t('2fa.turnOn')}</Button>
                )
              }
            />
          )}
          {sessions.isPending ? waiting : (
            <Line
              mark={<Icon name={others === null ? 'warn' : others === 0 && !more ? 'check-circle' : 'info'} tone={others === null ? 'warn' : others === 0 && !more ? 'ok' : 'muted'} />}
              text={others === null ? t('sum.sessionsUnknown') : others === 0 && !more ? t('sum.sessionsNone') : t(more ? 'sum.sessionsMore' : 'sum.sessions', { count: others })}
              actionLabel={others === null ? t('sum.tryAgain') : others > 0 || more ? t('sum.review') : undefined}
              action={
                others === null ? (
                  <Button size="sm" onPress={() => void sessions.refetch()}>{t('sum.tryAgain')}</Button>
                ) : others > 0 || more ? (
                  // The address may already name the section (a second press after scrolling up): bring it up every time,
                  // as the web scrolls to it on every press. 'hub-set-<id>' is the settings layout's section anchor.
                  <Button size="sm" onPress={() => { setSection('sessions', { replace: true }); revealAnchor('hub-set-sessions'); }}>{t('sum.review')}</Button>
                ) : undefined
              }
            />
          )}
        </>
      )}
    </Box>
  );
};

/** The web's Security section (verdict beside the checklist) is web only: the terminal shows the checklist in its summary rail. */
export const SecurityChecks: typeof Web.SecurityChecks = SecuritySummary;
