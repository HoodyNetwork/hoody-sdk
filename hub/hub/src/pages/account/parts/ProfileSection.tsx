// Profile: who this account is, as setting rows. The account id shows only its ends; the full value goes to
// the clipboard. The display name and the email change in their drawers; account deletion goes through support.
// A waiting email change shows its address and expiry with Cancel. A cancel whose outcome is unknown gets its own row
// with Check again (the profile read back with nothing waiting, an explicit null, proves it; nothing is resent),
// shown whatever the profile now says, and after an inconclusive check a warned Start over. Change email stays off
// while the undo window is open, and turns back on when it ends (the profile is read again then). An address that is
// not verified yet offers its verification mail again (once: the row then says where to look, and a refusal says its
// wait), and Change email waits for it with its reason, since the server refuses a change until then. A profile that
// could not be read says why. A value that is not set is drawn muted, never like a real name.
import { Button, ConfirmDialog, ErrorState, RowNote, Skeleton, StatusPill, formatDate, useStrings, SettingGroup, SettingRow } from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { hostEnv, keepsChanges, onBump, type HeldRow } from '@core';
import { cancelFromIn, emailCancelProves, emailKey, pressContext, useArmedHolds, useEmailCancel, useEmailStart, useProfile, useRename } from '../data';
import { DismissNote } from './DismissNote';
import { ProfileFacts, ProfileIdentity, ProfileUsername } from './ProfileFacts';
import strings from '../strings.en.json';
import { locks, releaseOp, stillOut, useOpLock } from './locks';
import { useMailAsk } from './mailAsk';
import m from './Mono.module.css';
import p from './Profile.module.css';

export interface ProfileSectionProps {
  onRename: () => void;
  onEmail: () => void;
  /** A line for the page's notice (a cancel's outcome): done, or `failed` for a cancel the API refused. An unknown
   *  outcome is never said there: its own row says it, with Check again. */
  onSay: (text: string, kind?: 'done' | 'failed') => void;
}

// The address this tab's last cancel was pressed under (never a secret), kept across remounts so Check again judges the
// profile against it. Dropped with the page's locks (account change, sign-out).
let cancelFrom: string | null = null;
onBump((reason) => {
  if (!keepsChanges(reason)) cancelFrom = null;
});

/** Account profile facts and actions in one uniform setting group. */
export function ProfileSection({ onRename, onEmail, onSay }: ProfileSectionProps) {
  const t = useStrings(strings);
  const profile = useProfile();
  const rename = useRename();
  const start = useEmailStart();
  const cancel = useEmailCancel();
  const [checking, setChecking] = useState(false);
  const [unsure, setUnsure] = useState(false);
  // The warned Stop tracking's question, open for the arming snapshot it was asked over (a Check again that took the
  // snapshot again closes it: it never frees holds it was not opened for).
  const [asking, setAsking] = useState<{ token: readonly HeldRow[]; v: number } | null>(null);
  const [nothing, setNothing] = useState(false);
  const armed = useArmedHolds(unsure, cancel.heldNow, undefined, () => locks.version('emailCancel'));
  const verify = useMailAsk('verify');
  // The undo window, judged against the clock at each render (a profile can arrive after its own deadline); one timer
  // renders again and re-reads the profile when a future deadline passes.
  const undoUntil = profile.data?.undoUntil;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const end = typeof undoUntil === 'string' ? Date.parse(undoUntil) : NaN;
    if (!Number.isFinite(end) || end <= Date.now()) return;
    // setTimeout holds at most 2^31-1 ms; a later end re-arms when this fires.
    const id = setTimeout(() => {
      setNow(Date.now());
      void profile.refetch();
    }, Math.min(end - Date.now() + 1000, 2 ** 31 - 1));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undoUntil, now]);
  // As the drawer: core's hold survives a reload, the page's lock does not.
  const held = useOpLock('name') === 'pending' || rename.pending;
  const emailHeld = useOpLock('email') === 'pending' || start.pending;
  const cancelLock = useOpLock('emailCancel');
  const cancelHeld = cancelLock === 'pending' || cancel.pending;
  if (profile.isPending) return <Skeleton variant="rows" rows={4} />;
  if (profile.error || !profile.data) return <ErrorState size="sm" title={t('loadFailed')} error={profile.error ?? undefined} onRetry={() => void profile.refetch()} />;
  const me = profile.data;
  const none = <RowNote>{t('p.none')}</RowNote>;
  const undoOpen = typeof me.undoUntil === 'string' && Date.parse(me.undoUntil) > Date.now();
  // Not verified as the profile reads it (a failed read never gets here): the verification mail can be asked again.
  const unverified = me.email !== '' && !me.emailVerified;

  const runCancel = async () => {
    if (cancel.running || cancelLock || cancelHeld) return;
    const ep = locks.sent('emailCancel');
    cancelFrom = emailKey(me.email);
    const r = await cancel.run({ from: me.email });
    locks.settle('emailCancel', stillOut(r), ep);
    // Only a cancel still out is judged by its pressed address later.
    if (!stillOut(r)) cancelFrom = null;
    if (r.outcome === 'done') {
      void profile.refetch();
      onSay(t('e.cancelled'));
    } else if (!stillOut(r)) {
      onSay(t('e.cancelFailed'), 'failed');
    }
  };
  // Nothing waiting any more, under the address the cancel was pressed under, proves it (the same bound rule as core's
  // proof: a confirm link opened meanwhile changed the address, and that is no cancel); anything else stays unknown.
  const checkCancel = async () => {
    const v = locks.version('emailCancel');
    const own = locks.snapshot().get('emailCancel') !== undefined;
    const rows = cancel.heldNow();
    const from = own ? (cancelFrom ?? undefined) : rows.map((h) => cancelFromIn(h.identity)).find((x) => x !== undefined);
    setChecking(true);
    const proven = await cancel.readBack();
    const r = await profile.refetch();
    setChecking(false);
    const bound = !r.isError && r.data ? emailCancelProves({ from }, [[r.data]]) : undefined;
    if (proven && bound === 'applied' && (own ? releaseOp('emailCancel', v) : locks.snapshot().get('emailCancel') === undefined)) {
      cancelFrom = null;
      setUnsure(false);
      onSay(t('e.cancelled'));
    } else if (proven && from === undefined && own && rows.length === 0 && releaseOp('emailCancel', v)) {
      // Core holds nothing and this tab has no pressed address to judge by: its own tab lock goes, without saying the
      // change was cancelled.
      setUnsure(false);
    } else {
      armed.retake();
      setNothing(false);
      setUnsure(true);
    }
  };
  // The warned Start over: frees the shown hold and the page lock it was pressed over; Cancel can then be pressed again.
  const startOver = (rows: readonly HeldRow[], v: number) => {
    const at = pressContext();
    void cancel.dismissRows(rows).then((freed) => {
      if (!at.still()) return;
      if (!freed) {
        setNothing(true);
        return;
      }
      if (releaseOp('emailCancel', v) || locks.snapshot().get('emailCancel') === undefined) setUnsure(false);
    });
  };
  // Both web and terminal keep every profile fact in one uniform rhythm; web frames them in a SettingGroup.
  const web = hostEnv().browserPage === true;
  const wrap = (rows: ReactNode) => (web ? <SettingGroup label={t('p.title')}>{rows}</SettingGroup> : rows);
  // On the web the line's own name says what changes, so the button says Change alone; a screen reader hears it in full.
  const change = (full: 'p.rename' | 'e.change', onPress: () => void, isDisabled = false) => (
    <Button onPress={onPress} isDisabled={isDisabled} {...(web ? { 'aria-label': t(full) } : {})}>
      {t(web ? 'lock.change' : full)}
    </Button>
  );
  const shown = me.alias || me.username;
  const aliasRow = web ? (
    <div className={p.who}>
      {shown && <span className={p.face} aria-hidden="true">{[...shown][0]?.toUpperCase()}</span>}
      <span className={p.names}>
        <bdi className={p.name}>{shown || t('p.none')}</bdi>
      </span>
      <span className={p.rename}>{held ? <Button onPress={onRename}>{t('check.again')}</Button> : change('p.rename', onRename)}</span>
      <ProfileIdentity me={me} none={none} />
    </div>
  ) : (
    <SettingRow
      label={t('p.alias')}
      actions={held ? <Button onPress={onRename}>{t('check.again')}</Button> : change('p.rename', onRename)}
    >
      {!me.alias ? none : <bdi>{me.alias}</bdi>}
    </SettingRow>
  );
  const emailHelp = unverified
    ? verify.sentTo !== null
      ? t('mail.sentVerify', { email: verify.sentTo })
      : verify.unsure
        ? t('mail.unsure')
        : t('p.unverifiedHelp')
    : undoOpen
      ? t('e.undoOpen', { date: formatDate(me.undoUntil as string) })
      : undefined;
  const address = me.email ? (
    <span className={web ? m.mail : m.line}>
      <bdi>{me.email}</bdi>
      {/* Not verified waits for the person: the yellow "!" on the web. */}
      <StatusPill tone={me.emailVerified ? 'ok' : web ? 'accent' : 'warn'}>{t(me.emailVerified ? 'p.verified' : 'p.unverified')}</StatusPill>
    </span>
  ) : (
    none
  );
  const emailRow = (
    <SettingRow
      label={t('p.email')}
      // The row's one sentence while unverified or inside the email-change undo window.
      // On the web the address stands under the row's name, as the name above it does.
      help={web ? <>{address}{emailHelp && <span>{emailHelp}</span>}</> : emailHelp}
      outcome={unverified && verify.refused ? { kind: 'failed' } : undefined}
      // noDetails: the ask answers with a typed outcome only (too many asks, a fault); there is no rejection to show.
      detail={unverified ? (verify.refused ?? undefined) : undefined}
      actions={
        emailHeld ? (
          <Button onPress={onEmail}>
            {t('check.again')}
          </Button>
        ) : unverified ? (
          verify.canSend ? (
            <Button busy={verify.busy} onPress={() => verify.send(me.email)}>
              {t('p.resend')}
            </Button>
          ) : undefined
        ) : (
          change('e.change', onEmail, undoOpen)
        )
      }
    >
      {web ? null : address}
    </SettingRow>
  );
  // The link in the new mailbox waits for the person: the yellow "!" on the web.
  const waiting = typeof me.pendingEmail === 'string' && (
    <span className={web ? m.mail : m.line}>
      <StatusPill tone={web ? 'accent' : 'warn'} icon={web ? undefined : 'hourglass'}>{t('e.waitingPill')}</StatusPill>
      <bdi>{me.pendingUntil ? t('e.waiting', { email: me.pendingEmail, date: formatDate(me.pendingUntil) }) : me.pendingEmail}</bdi>
    </span>
  );
  const pendingEmailRow = cancelHeld ? (
    <SettingRow
      label={t('e.title')}
      actions={
        <>
          <Button busy={checking} onPress={() => void checkCancel()}>
            {t('check.again')}
          </Button>
          {unsure && (
            <Button
              onPress={() => {
                const token = armed.token();
                if (token) setAsking({ token, v: armed.version() });
              }}
            >
              {t('check.startOver')}
            </Button>
          )}
        </>
      }
    >
      {unsure ? `${t('e.cancelUnknown')} ${t('check.dismissWarn')}` : t('e.cancelUnknown')}
      <DismissNote show={nothing} />
      <ConfirmDialog
        overlayId="account-email-cancel-stop"
        isOpen={asking !== null && unsure && Object.is(asking.token, armed.token())}
        onOpenChange={(o) => !o && setAsking(null)}
        tone="danger"
        title={t('mail.stopTitle')}
        body={t('check.dismissWarn')}
        confirmLabel={t('check.startOver')}
        onConfirm={() => {
          const go = asking !== null && unsure && Object.is(asking.token, armed.token()) ? asking : null;
          setAsking(null);
          if (go) startOver(go.token, go.v);
        }}
      />
    </SettingRow>
  ) : (
    typeof me.pendingEmail === 'string' && (
      <SettingRow
        label={t('e.title')}
        // What Change email (still offered on the row above) does while this one waits.
        help={web ? <>{waiting}<span>{t('e.waitingHelp')}</span></> : t('e.waitingHelp')}
        actions={
          <Button chip={false} busy={cancel.running} onPress={() => void runCancel()}>
            {t('e.cancel')}
          </Button>
        }
      >
        {web ? null : waiting}
      </SettingRow>
    )
  );
  return (
    wrap(
      <>
        {aliasRow}
        <ProfileUsername me={me} none={none} />
        {emailRow}
        {pendingEmailRow}
        <ProfileFacts me={me} none={none} />
      </>,
    )
  );
}
