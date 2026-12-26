// AutoReviewDialog: "Automatic review" for one chat, from the open chat's menu (ConvMenu) and the button beside its approval mode
// (ReviewChip.tsx). It says what a review does and costs, and leads to Review now. It reads the chat when it opens and
// shows what decides its review now (the chat's own setting, the chat agent's, the default, or this computer turning review off)
// and the refusal an enabled review would meet. The switch is a draft; Save sends the chat's own layer once, as read, with
// `enabled` changed (agent.autoReviewWithEnabled): the agent replaces the layer with the body, so nothing else the chat set is
// dropped. The layer is read again at the press, not taken from the read made at opening, so a change another client made while
// the dialog was open is kept (the PUT takes no revision: a change made between that read and the PUT can still be replaced).
// Nothing is recorded or sent until that read is back and the press still holds (the dialog open on the same chat, the same
// requests, the change still allowed); a read that fails is the opening read's failure (Try again), and one that shows this
// computer turning review off is shown as it is. Every read of the chat goes through agent.autoReviewReadOf (this chat, in
// its realm). While this computer turns review off, the switch can still clear the chat's own On.
// 200 {status:'ok'} is saved (the agent saves before it answers). A lost answer is "may have gone through": the record
// (reviewAttempts.ts) outlives the dialog; reopening restores it locked, and only Check again settles it, by reading the CAPTURED
// chat through the Api that sent it (true only when the chat's own layer is exactly the one sent; any other read, a 404 too,
// leaves it unknown), or the warned Stop tracking.
// A refusal is a definite failure in plain words. The dialog is bound to the chat that opened it: another chat, a lost capability
// or a lost computer closes it and refuses Save.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { agent } from '@core';
import { Band, ConfirmDialog, InlineActions, StatusLine, Switch, TextButton, useStrings, type FaqItem, type OutcomeLike } from '@kit';
import type { ChatId } from './closeAttempts';
import { checkAutoReview, reviewRefusalKey, sendAutoReview, type AutoReviewAttempt, type AutoReviewAttempts } from './reviewAttempts';
import newStrings from '../new/NewChat.strings.en.json';
import strings from './ConvMenu.strings.en.json';

export interface AutoReviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** The chat and computer this dialog acts on now (null: none). */
  chat: (ChatId & { key: string }) | null;
  /** The review's requests (its reads of the chat too); null when no computer is shown. */
  calls: agent.AutoReviewApi | null;
  /** Whether the change is allowed right now, asked when Save is pressed (the open chat's `source.can('setAutoReview').ok`). */
  allowed: () => boolean;
  /** Why it is unavailable now ('' when it is). */
  unavailable: string;
  attempts: AutoReviewAttempts;
  /** The way to the chat's Review now (its own dialog, in this one's place), and why it is unavailable ('' when it is not). */
  reviewNow: { why: string; onPress: () => void };
  faqItem?: FaqItem;
  faqLabel?: string;
  returnFocus: () => HTMLElement | null;
}

type Ui = OutcomeLike & { message?: string };
type Read = { k: 'reading' } | { k: 'ok'; s: agent.AutoReviewSettings } | { k: 'none' } | { k: 'failed' };

export function AutoReviewDialog({ isOpen, onClose, chat, calls, allowed, unavailable, attempts, reviewNow, faqItem, faqLabel, returnFocus }: AutoReviewDialogProps) {
  const t = useStrings(strings);
  const tn = useStrings(newStrings);
  useSyncExternalStore(attempts.subscribe, attempts.version, attempts.version);
  const key = chat?.key ?? null;
  // The dialog's chat key, the read, the draft and the attempt it shows (null: a fresh one), taken in the render that opens it.
  const [wasOpen, setWasOpen] = useState(false);
  const [boundKey, setBoundKey] = useState<string | null>(null);
  const [read, setRead] = useState<Read>({ k: 'reading' });
  const [draft, setDraft] = useState<boolean | null>(null);
  const [shown, setShown] = useState<AutoReviewAttempt | null>(null);
  const [tries, setTries] = useState(0);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      const a = key ? attempts.get(key) : undefined;
      setBoundKey(key);
      setShown(a ?? null);
      setDraft(a ? a.layer.enabled === true : null);
      setRead({ k: 'reading' });
    }
  }
  const live = useRef({ isOpen, allowed, chat, calls, boundKey });
  live.current = { isOpen, allowed, chat, calls, boundKey };
  // Save's fresh read is out (nothing recorded or sent yet).
  const preparing = useRef(false);
  const [prep, setPrep] = useState(false);

  // Opening (and Try again): read the chat's settings. A dialog that restores an unsettled attempt reads too: it shows what holds.
  const sid = chat?.sid, realm = chat?.realm, chatKey = chat?.key;
  useEffect(() => {
    if (!isOpen || !boundKey || !calls || !sid || realm === undefined || chatKey !== boundKey) return;
    let stale = false;
    void calls.read(sid, realm).then((r) => {
      if (stale || live.current.boundKey !== boundKey) return;
      const got = readOf(r, sid, realm);
      setRead(got);
      if (got.k === 'ok') setDraft((d) => (d === null ? baseOf(got.s) : d));
    });
    return () => { stale = true; };
  }, [isOpen, boundKey, calls, sid, realm, chatKey, tries]);

  // Bound to the chat that opened it; the end of the change it shows closes it too.
  useEffect(() => {
    // A change Check again settled from a read applies, but its save is unconfirmed: the dialog stays to say so.
    if (isOpen && (boundKey !== key || unavailable !== '' || (shown?.phase === 'done' && !shown.unconfirmed))) onClose();
  }, [isOpen, boundKey, key, unavailable, shown?.phase, shown?.unconfirmed, onClose]);

  const held = key ? attempts.get(key) : undefined;
  const busy = shown?.phase === 'sending' || prep;
  const out: Ui | undefined = shown?.phase === 'unknown' ? { kind: 'pending' }
    : shown?.phase === 'failed' ? { kind: 'failed', ...(shown.code ? { code: shown.code } : {}), message: t(shown.failure === 'gone' ? 'review.err.gone' : reviewRefusalKey(shown.code)) }
      : undefined;
  const s = read.k === 'ok' ? read.s : null;
  const want = draft ?? (s ? baseOf(s) : false);
  // Nothing to save: the read is not whole, the switch shows what holds now, or it would turn review on where this computer
  // turns it off.
  const same = !s || want === baseOf(s) || (!s.allowed && want);

  const confirm = async () => {
    const { allowed: ok, chat: c, calls: api } = live.current;
    if (preparing.current || !c || !api || !s || live.current.boundKey !== c.key || !ok() || attempts.get(c.key) || same) return;
    const on = want;
    // The chat's own layer as it is NOW (a read, nothing sent yet): what the switch keeps beside `enabled`.
    preparing.current = true;
    setPrep(true);
    const r = await api.read(c.sid, c.realm);
    preparing.current = false;
    setPrep(false);
    // The press still holds only while the dialog is open on the same chat with the same requests and the change is allowed.
    const f = live.current;
    if (!f.isOpen || f.boundKey !== c.key || f.chat?.key !== c.key || f.calls !== api || !f.allowed() || attempts.get(c.key)) return;
    const got = readOf(r, c.sid, c.realm);
    setRead(got);
    if (got.k !== 'ok') return;
    const now = got.s;
    // What holds now already is the switch, or this computer turned review off meanwhile: shown as it is, nothing sent.
    if (on === baseOf(now) || (!now.allowed && on)) { setDraft(baseOf(now)); return; }
    const a: AutoReviewAttempt = {
      key: c.key, chat: { computer: c.computer, realm: c.realm, sid: c.sid, target: c.target }, sid: c.sid, realm: c.realm, calls: api,
      layer: agent.autoReviewWithEnabled(now.session, on), revision: now.revision, phase: 'sending',
    };
    attempts.set(a);
    setShown(a);
    sendAutoReview(attempts, a); // a lost answer stays recorded and locked: Check again, never sent again
  };
  // A Check again that settles the change reads the chat again: the switch starts from what it holds now, and its line says the
  // save was not confirmed (a refusal the read reports comes first) until the switch changes again.
  const checkOf = (a: AutoReviewAttempt) => async () => {
    const ok = await checkAutoReview(attempts, a);
    if (ok) { setDraft(null); setRead({ k: 'reading' }); setTries((n) => n + 1); }
    return ok;
  };
  const stopTracking = (a: AutoReviewAttempt) => () => {
    if (attempts.drop(a)) { setShown(null); setDraft(null); setRead({ k: 'reading' }); setTries((n) => n + 1); }
  };
  const unsure = shown?.phase === 'unknown' ? shown : null;
  // "Applies now" only while the latest read still holds exactly the change: a read that shows another layer (another client, a
  // restart that lost it) or none says nothing of it, and the line says what decides the setting instead.
  const applies = shown?.phase === 'done' && shown.unconfirmed === true && read.k === 'ok' && agent.sameAutoReviewLayer(read.s.session, shown.layer);

  // The refusal an enabled review meets (a refused_* code the chat's read reports), in the page's own words.
  const refusalLine = (code: string): string => {
    switch (code) {
      case 'auto_review_refused_freehand': return t('review.err.freehand');
      case 'auto_review_refused_tool_ceiling': return t('review.err.ceiling');
      case 'auto_review_refused_no_model': return t('review.err.noModel');
      case 'auto_review_refused_lead': return t('review.err.lead');
      case 'auto_review_refused_reviewer': return t('review.err.reviewer');
      default: return t('review.err.other');
    }
  };
  const line = !s ? '' : s.source === 'settings' ? t(s.session?.enabled === true ? 'autoReview.src.settings.chatOn' : 'autoReview.src.settings')
    : s.source === 'session' ? (s.enabled ? t('autoReview.src.session.on') : t('autoReview.src.session.off'))
      : s.source === 'agent' ? (s.enabled ? t('autoReview.src.agent.on') : t('autoReview.src.agent.off')) : t('autoReview.src.default');
  // The switch holds a change nobody saved: it differs from what was read, or it was moved and a later read (Save's own) failed.
  const unsaved = s ? !same : draft !== null;
  const nowWhy = reviewNow.why || (busy || held !== undefined ? t('autoReview.nowWaits') : unsaved ? t('autoReview.nowUnsaved') : '');
  // One band at most: the read failed (Try again), or the chat is not live. A refusal an enabled review meets is the switch's line.
  return (
    <ConfirmDialog
      overlayId="ai-chat-auto-review"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('autoReview.title')}
      // What it does and costs, in New chat's own words for the same switch.
      body={tn('autoReview.on')}
      confirmLabel={t('autoReview.save')}
      busy={busy}
      outcome={out}
      onCheck={shown ? checkOf(shown) : undefined}
      outcomeDetail={unsure ? t('autoReview.dismissWarn') : undefined}
      outcomeActions={unsure ? ({ detailId }) => <TextButton aria-describedby={detailId} onPress={stopTracking(unsure)}>{t('autoReview.dismiss')}</TextButton> : undefined}
      confirmDisabled={unavailable !== '' || held !== undefined || same}
      onConfirm={() => void confirm()}
      returnFocus={returnFocus}
      faq={shown?.phase === 'unknown' && faqItem && faqLabel ? { item: faqItem, label: faqLabel } : undefined}
    >
      <Switch
        label={t('autoReview.switch')}
        description={s?.refusal ? refusalLine(s.refusal) : applies ? t('review.appliesUnconfirmed') : line}
        isSelected={want}
        onChange={(v) => { if (shown?.phase === 'done') setShown(null); setDraft(v); }}
        isDisabled={!s || (!s.allowed && !baseOf(s)) || busy || held !== undefined || unavailable !== ''}
      />
      <StatusLine>{read.k === 'reading' ? t('autoReview.reading') : null}</StatusLine>
      {read.k === 'failed' ? (
        <Band tone="warn" size="table" /* noDetails: a read the person can try again; nothing was sent */ actions={<TextButton onPress={() => { setRead({ k: 'reading' }); setTries((n) => n + 1); }}>{t('autoReview.retry')}</TextButton>}>
          {t('autoReview.readFailed')}
        </Band>
      ) : read.k === 'none' ? (
        <Band tone="neutral" size="table" /* noDetails: a chat that is not live reports no settings */>{t('autoReview.notLive')}</Band>
      ) : null}
      {/* The other half of the same thing: one review of the last reply, now. Not while the switch holds a change nobody saved
          (leaving would drop it) or one that is still out. */}
      <InlineActions actions={[{ id: 'review-now', label: t('menu.reviewNow'), icon: 'search', onPress: reviewNow.onPress, ...(nowWhy !== '' ? { disabledReason: nowWhy } : {}) }]} />
    </ConfirmDialog>
  );
}

/** What the switch starts from: the effective value, or, while this computer turns review off, the chat's own On (which the
 *  switch can still clear). */
function baseOf(s: agent.AutoReviewSettings): boolean {
  return s.allowed ? s.enabled : s.session?.enabled === true;
}

/** A read of chat `sid` (the `read` route): its settings; `none` for a read of this chat that reports none (a chat that is not
 *  live); `failed` for anything else. */
function readOf(r: Awaited<ReturnType<agent.AutoReviewApi['read']>>, sid: string, realm: string): Read {
  const s = agent.autoReviewReadOf(r, sid, realm);
  if (s) return { k: 'ok', s };
  const row = r.ok && r.body && typeof r.body === 'object' ? (r.body as { session?: unknown }).session : null;
  const whole = !!row && typeof row === 'object' && (row as { id?: unknown }).id === sid;
  return whole && !('auto_review' in (row as object)) ? { k: 'none' } : { k: 'failed' };
}
