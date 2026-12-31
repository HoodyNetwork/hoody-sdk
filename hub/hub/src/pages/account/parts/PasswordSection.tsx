// Password: one setting row (its state, its action). On the web it is a line of the Security tab (view.tsx puts it in the
// tab's SettingGroup), in the terminal a section of its own. The change itself is a drawer. When a change may have gone
// through, the action opens the drawer's read-back. An account with no password (a GitHub or Google sign-up, for one) cannot change
// one: its row offers the mail whose link sets the first password and says where to look once Hoody took the request.
// Only a profile that says so counts: one that omits it (an older API) or failed to load keeps Change password.
import { hostEnv } from '@core';
import { Button, SettingRow, Spinner, StatusPill, useStrings } from '@kit';
import { useChangePassword, useProfile } from '../data';
import strings from '../strings.en.json';
import { useOpLock } from './locks';
import { useMailAsk } from './mailAsk';
import row from './SignInRow.module.css';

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
  // Nothing here can be pressed before the profile answered (which of the two rows the account gets).
  if (!held && profile.isPending) {
    return (
      <SettingRow label={t('pw.title')} data-place="password">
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
      ) : web ? (
        <StatusPill tone="neutral">{t('pw.stateNone')}</StatusPill>
      ) : null;
    return (
      <SettingRow
        label={t('pw.row')}
        data-place="password"
        // The row's one sentence: why there is no password, then (once asked) where to look for the link.
        help={mail.sentTo !== null ? t('mail.sentReset', { email: mail.sentTo }) : mail.unsure ? t('mail.unsure') : t('pw.noneHelp')}
        outcome={mail.refused ? { kind: 'failed' } : undefined}
        // noDetails: the ask answers with a typed outcome only (too many asks, a fault); there is no rejection to show.
        detail={mail.refused ?? undefined}
        actions={
          mail.canSend ? (
            <Button busy={mail.busy} onPress={() => mail.send(me.email)}>
              {t('pw.set')}
            </Button>
          ) : undefined
        }
      >
        {statusPill}
      </SettingRow>
    );
  }
  // "Set" only where the profile says so: a held change or a failed read shows no state.
  const hasPassword = web && !held && !profile.error && me?.hasPassword === true;
  return (
    <SettingRow
      className={web ? row.short : undefined}
      label={t('pw.row')}
      data-place="password"
      // On the web the state stands under the name and the sentence behind the "i": one line a row, one edge for the buttons.
      help={web ? (hasPassword ? <StatusPill tone="ok">{t('state.set')}</StatusPill> : undefined) : t('pw.rowHelp')}
      info={web ? t('pw.rowHelp') : undefined}
      actions={
        <Button {...(web ? { size: 'sm' as const, chip: false } : {})} onPress={onOpen}>
          {t(held ? 'check.again' : 'pw.change')}
        </Button>
      }
    />
  );
}
