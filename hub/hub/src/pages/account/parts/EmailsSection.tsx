// Emails: what Hoody also sends to the account's address. Two settings: the mail that says support replied
// (PUT /users/{id} {support_reply_email}; the notice in the Hub comes either way) and product update and announcement
// mail (PUT /users/{id} {updates_email}; sign-in, security and service mail is never covered by it). Each switch shows
// what the profile says; a change counts only once a fresh profile read shows the asked value. An unknown outcome locks
// the row: Check again reads the profile back, nothing is sent again, and after an inconclusive check a warned Stop
// tracking. Both settings are the account's own: a shared-access (token) session sees them and cannot change them (the
// API refuses the write from a token), so there the switches are off, their help says why, and nothing is sent. The
// API also refuses a product updates change made for the account by anyone but its owner: 403
// INSUFFICIENT_PERMISSIONS, the row says so in plain words and the switch keeps the value the profile shows. Every
// other refusal (a suspended account, for one) keeps the kit's words for its code.
// The rows sit in a SettingGroup, whose outcome line wraps, so a refusal's sentence is read whole at every width.
import { capture, type HeldRow } from '@core';
import { ConfirmDialog, SettingGroup, SettingSwitch, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { mailAfterSave, pressContext, useArmedHolds, useProfile, useSupportMail, useUpdatesMail, type MailField } from '../data';
import { refusal } from '../logic';
import strings from '../strings.en.json';
import { stillOut } from './locks';

type MailChange = ReturnType<typeof useSupportMail>;

/** Whether one switch shows: the profile offers its setting (an API that does not report it offers none), or a change
 *  of it is still held. Before the profile answered the row is there with its switch off limits; it leaves only when
 *  the profile answered without the setting. */
function useMailOffered(field: MailField, held: boolean): boolean {
  const profile = useProfile();
  const known = profile.data?.[field] !== undefined;
  // Once the profile offered it, it stays for this visit: a later failed read never takes a row away mid-change. The
  // first load does not count as an offer (the row leaves when that answer has no setting).
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (known || held) setSeen(true);
  }, [known, held]);
  return seen || known || held || profile.isPending;
}

/** Whether the section shows: either of its switches does, so a link to it (?section=emails) finds it while the profile
 *  is read. */
export function useEmailsOffered(): boolean {
  const support = useMailOffered('supportMail', useSupportMail().pending);
  const updates = useMailOffered('updatesMail', useUpdatesMail().pending);
  return support || updates;
}

/** The value the held change asked for, when core's hold names one. */
function heldValue(rows: readonly { identity: unknown }[]): boolean | null {
  for (const r of rows) {
    const on = (r.identity as { on?: unknown } | null)?.on;
    if (typeof on === 'boolean') return on;
  }
  return null;
}

/** The code the API answers a write of the account's own email choice made by anyone but the account itself. */
const NOT_OWN_CODE = 'INSUFFICIENT_PERMISSIONS';

// A refusal keeps its own kind: a change refused before it was sent (`not_sent`: the demo, a framed page, a token
// session) is said as not sent, never as a server failure.
type Refused = { kind: 'failed' | 'not_sent'; error?: { outcome: string; code?: string; status?: number }; unconfirmed?: true };
type Out = { kind: 'done' } | Refused | null;

/** One email switch's state: the value shown, the send, the unknown-outcome hold and its warned Stop tracking. */
function useMailSwitch(field: MailField, change: MailChange) {
  const profile = useProfile();
  // The value of the send that is out, so the switch does not jump back while it runs.
  const [sending, setSending] = useState<boolean | null>(null);
  // The value a fresh read proved in this visit; dropped as soon as the profile itself says anything else.
  const [proved, setProved] = useState<boolean | null>(null);
  const [out, setOut] = useState<Out>(null);
  const [unsure, setUnsure] = useState(false);
  // The warned Stop tracking's question, open for the arming snapshot it was asked over: it confirms only while that is
  // still the warning's snapshot, and frees those rows (never the live holds of a warning that went meanwhile).
  const [asking, setAsking] = useState<{ token: readonly HeldRow[] } | null>(null);
  // The value of a send whose outcome is not known, as this visit saw it. Core's own hold of the change survives a
  // reload (this does not): either one locks the switch.
  const [stuck, setStuck] = useState<boolean | null>(null);
  const held = stuck !== null || change.pending;
  const armed = useArmedHolds(unsure, change.heldNow);
  const stored = profile.data?.[field];
  const byToken = capture().page?.kind === 'token';
  useEffect(() => {
    setProved(null);
  }, [stored]);
  useEffect(() => {
    if (!held) setUnsure(false);
  }, [held]);

  // A stored default reads on (the API reports it so); the switch is never pressable before the profile said.
  const value = sending ?? stuck ?? (held ? heldValue(change.holds) : null) ?? proved ?? stored ?? true;

  const toggle = async (on: boolean) => {
    if (byToken || change.running || held || sending !== null) return;
    setOut(null);
    setSending(on);
    const r = await change.run({ on });
    if (r.outcome === 'done') {
      // Done only when a fresh read of the profile shows the asked value.
      const after = mailAfterSave(field, await profile.refetch(), on);
      if (after === 'proved') {
        setProved(on);
        setOut({ kind: 'done' });
      } else if (after === 'unknown') {
        // The change was taken and the read after it told nothing: not known, so held until a read tells.
        setStuck(on);
      } else setOut({ kind: 'failed', unconfirmed: true });
    } else if (stillOut(r)) {
      // Unknown: locked until a read tells. A refusal for an earlier send still out names no value of its own.
      if (r.outcome === 'pending') setStuck(on);
    } else if (!r.cancelled && (r.outcome === 'failed' || r.outcome === 'not_sent')) {
      setOut({ kind: r.outcome, error: { outcome: r.outcome, ...refusal(r) } });
    }
    setSending(null);
  };

  // Check again: core's read-back (its proof is the profile showing the asked value), then the profile for display.
  const check = async (): Promise<boolean> => {
    const proven = await change.readBack();
    const p = await profile.refetch();
    if (proven && !p.isError) {
      setStuck(null);
      setUnsure(false);
      return true;
    }
    armed.retake();
    setUnsure(true);
    return false;
  };

  const askOpen = asking !== null && unsure && Object.is(asking.token, armed.token());
  const stop = () => {
    const rows = askOpen ? asking.token : null;
    setAsking(null);
    if (!rows) return;
    const at = pressContext();
    void change.dismissRows(rows).then((freed) => {
      if (!at.still() || !freed) return;
      setStuck(null);
      setUnsure(false);
      void profile.refetch();
    });
  };

  const failed = !held && out !== null && out.kind !== 'done' ? out : null;
  return {
    byToken,
    value,
    // Not before the profile said what is stored: a switch drawn from nothing is never one to press.
    disabled: byToken || change.running || held || sending !== null || (stored === undefined && proved === null),
    toggle: (on: boolean) => void toggle(on),
    outcome: held ? ({ kind: 'pending' } as const) : out,
    error: failed?.error,
    /** The change was answered as saved, and the profile read after it shows another value. */
    unconfirmed: failed?.unconfirmed === true,
    /** The API refused the change as not the account's own (its code for that, never any 403: other refusals
     *  are 403 too, with codes of their own). */
    notOwn: failed?.kind === 'failed' && failed.error?.code === NOT_OWN_CODE,
    onCheck: held ? check : undefined,
    // Stop tracking only after a Check again that could not tell; the page asks first.
    onStop: held && unsure
      ? () => {
          const token = armed.token();
          if (token) setAsking({ token });
        }
      : undefined,
    askOpen,
    closeAsk: () => setAsking(null),
    stop,
  };
}

function SupportMailRow() {
  const t = useStrings(strings);
  const m = useMailSwitch('supportMail', useSupportMail());
  return (
    <>
      <SettingSwitch
        label={t('mail.support')}
        help={m.byToken ? t('mail.supportHelpToken') : t('mail.supportHelp')}
        isSelected={m.value}
        isDisabled={m.disabled}
        onChange={m.toggle}
        outcome={m.outcome}
        error={m.error}
        // noDetails: the change was answered as saved, and the profile read after it shows another value; there is no rejection to show.
        detail={m.unconfirmed ? t('mail.unconfirmed') : undefined}
        onCheck={m.onCheck}
        onStop={m.onStop}
      />
      <ConfirmDialog
        overlayId="account-support-mail-stop"
        isOpen={m.askOpen}
        onOpenChange={(o) => !o && m.closeAsk()}
        tone="danger"
        title={t('mail.stopTitle')}
        body={t('check.dismissWarn')}
        confirmLabel={t('check.startOver')}
        onConfirm={m.stop}
      />
    </>
  );
}

function UpdatesMailRow() {
  const t = useStrings(strings);
  const m = useMailSwitch('updatesMail', useUpdatesMail());
  return (
    <>
      <SettingSwitch
        label={t('mail.updates')}
        help={m.byToken ? t('mail.updatesHelpToken') : t('mail.updatesHelp')}
        isSelected={m.value}
        isDisabled={m.disabled}
        onChange={m.toggle}
        outcome={m.outcome}
        error={m.error}
        // noDetails: a change answered as saved whose profile read shows another value has no rejection to show; a 403
        // keeps its Details under the page's own sentence.
        detail={m.unconfirmed ? t('mail.unconfirmed') : m.notOwn ? t('mail.updatesNotOwn') : undefined}
        onCheck={m.onCheck}
        onStop={m.onStop}
      />
      <ConfirmDialog
        overlayId="account-updates-mail-stop"
        isOpen={m.askOpen}
        onOpenChange={(o) => !o && m.closeAsk()}
        tone="danger"
        title={t('mail.stopTitle')}
        body={t('check.dismissWarn')}
        confirmLabel={t('check.startOver')}
        onConfirm={m.stop}
      />
    </>
  );
}

/** The switches the account's profile offers, without a frame: Notifications shows the same two in a card of its own
 *  (links.ts), so both pages share one lock and one "not known yet". */
export function EmailSwitches() {
  const support = useMailOffered('supportMail', useSupportMail().pending);
  const updates = useMailOffered('updatesMail', useUpdatesMail().pending);
  return (
    <>
      {support && <SupportMailRow />}
      {updates && <UpdatesMailRow />}
    </>
  );
}

/** Optional email preference switches offered by the account profile. */
export function EmailsSection() {
  const t = useStrings(strings);
  return (
    <SettingGroup label={t('mail.title')}>
      <EmailSwitches />
    </SettingGroup>
  );
}
