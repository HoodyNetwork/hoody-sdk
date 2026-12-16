// Password: one setting row and its action. The change itself is a drawer. When a change may have gone through, the
// action opens the drawer's read-back. An account with no password (a GitHub or Google sign-up, for one) cannot change
// one: its row offers the mail whose link sets the first password and says where to look once Hoody took the request.
// Only a profile that says so counts: one that omits it (an older API) or failed to load keeps Change password.
import { hostEnv } from '@core';
import { Button, SettingGroup, SettingRow, Skeleton, Spinner, StatusPill, useStrings } from '@kit';
import { useChangePassword, useProfile } from '../data';
import strings from '../strings.en.json';
import { useOpLock } from './locks';
import { useMailAsk } from './mailAsk';

/** Account password status row and action (Change password, Set a password, or Check again). */
export function PasswordSection({ onOpen }: { onOpen: () => void }) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  // Core's own hold counts too: after a reload or in another tab the page lock is empty while core still holds the change.
  const lock = useOpLock('password');
  const change = useChangePassword();
  const held = lock === 'pending' || change.pending;
  const profile = useProfile();
  const me = profile.data;
  const mail = useMailAsk('reset');
  // Nothing here can be pressed before the profile answered (which of the two rows the account gets). On the web a
  // skeleton holds the row's place without unmounting this section; the terminal keeps its inline spinner row.
  if (!held && profile.isPending) {
    return web ? (
      <Skeleton variant="rows" rows={1} />
    ) : (
      <SettingRow label={t('pw.title')}>
        <Spinner />
      </SettingRow>
    );
  }
  if (!held && me?.hasPassword === false && me.email !== '') {
    const statusPill =
      mail.sentTo !== null ? (
        <StatusPill tone="ok">{t('mail.pillSent')}</StatusPill>
      ) : mail.unsure ? (
        <StatusPill tone="warn">{t('mail.pillUnsure')}</StatusPill>
      ) : null;
    const noPasswordAction = mail.canSend ? (
      <Button busy={mail.busy} onPress={() => mail.send(me.email)}>
        {t('pw.set')}
      </Button>
    ) : undefined;
    if (web) {
      return (
        <SettingGroup>
          <SettingRow
            label={t('pw.noneStatus')}
            // The row's one sentence: why there is no password, then (once asked) where to look for the link.
            help={mail.sentTo !== null ? t('mail.sentReset', { email: mail.sentTo }) : mail.unsure ? t('mail.unsure') : t('pw.noneHelp')}
            outcome={mail.refused ? { kind: 'failed' } : undefined}
            // noDetails: the ask answers with a typed outcome only (too many asks, a fault); there is no rejection to show.
            detail={mail.refused ?? undefined}
            actions={noPasswordAction}
          >
            {statusPill}
          </SettingRow>
        </SettingGroup>
      );
    }
    return (
      <SettingRow
        label={t('pw.row')}
        help={mail.sentTo !== null ? t('mail.sentReset', { email: mail.sentTo }) : mail.unsure ? t('mail.unsure') : t('pw.noneHelp')}
        outcome={mail.refused ? { kind: 'failed' } : undefined}
        // noDetails: the ask answers with a typed outcome only (too many asks, a fault); there is no rejection to show.
        detail={mail.refused ?? undefined}
        actions={noPasswordAction}
      >
        {statusPill}
      </SettingRow>
    );
  }
  const hasPassword = !held && !profile.error && me?.hasPassword === true;
  const action = held ? <Button onPress={onOpen}>{t('check.again')}</Button> : <Button onPress={onOpen}>{t('pw.change')}</Button>;
  if (web) {
    return (
      <SettingGroup>
        {hasPassword ? (
          <SettingRow label={t('pw.setStatus')} help={t('pw.rowHelp')} actions={action} />
        ) : (
          <SettingRow label={t('pw.row')} help={t('pw.rowHelp')} actions={action} />
        )}
      </SettingGroup>
    );
  }
  return <SettingRow label={t('pw.row')} help={t('pw.rowHelp')} actions={action} />;
}
