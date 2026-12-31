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
import { agent, type Target } from '@core';
import { Band, ConfirmDialog, Disclosure, InlineActions, NumberField, RowNote, SettingGroup, SettingRow, Stack, StatusLine, Switch, TextButton, numberFits, useStrings, type FaqItem, type OutcomeLike } from '@kit';
import { ReviewModel, type PickRefusal } from '../agents/ReviewModel';
import { nameOfSpec } from '../logic';
import fileStrings from '../agents/FileSettings.strings.en.json';
import type { ChatId } from './closeAttempts';
import { checkAutoReview, reviewRefusalKey, sendAutoReview, type AutoReviewAttempt, type AutoReviewAttempts } from './reviewAttempts';
import { useComputerName } from '../useComputerName';
import newStrings from '../new/NewChat.strings.en.json';
import strings from './ConvMenu.strings.en.json';

export interface AutoReviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** After the close that a saved change brought (never one whose save is unconfirmed): what comes next.
   *  `reviewer`: the change chose another model to review. */
  onSaved?: ((reviewer: boolean) => void) | undefined;
  /** The chat and computer this dialog acts on now (null: none). */
  chat: (ChatId & { key: string }) | null;
  /** The chat's computer: its models are the ones that can review (null: none can be chosen). */
  target?: Target | null;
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
/** What is set here beside the switch, as changed and not saved. */
type Edits = Pick<agent.AutoReviewLayer, 'reviewer_model' | 'max_rounds' | 'max_cost_usd'>;
/** The most the agent takes as a cost limit, in dollars. */
const COST_MOST = 10_000, COST_STEP = 0.5;
const ROUNDS_MOST = 5;

export function AutoReviewDialog({ isOpen, onClose, onSaved, chat, target = null, calls, allowed, unavailable, attempts, reviewNow, faqItem, faqLabel, returnFocus }: AutoReviewDialogProps) {
  const t = useStrings(strings);
  const tn = useStrings(newStrings);
  const tf = useStrings(fileStrings);
  useSyncExternalStore(attempts.subscribe, attempts.version, attempts.version);
  const key = chat?.key ?? null;
  const computer = useComputerName(chat?.target);
  // The dialog's chat key, the read, the draft and the attempt it shows (null: a fresh one), taken in the render that opens it.
  const [wasOpen, setWasOpen] = useState(false);
  const [boundKey, setBoundKey] = useState<string | null>(null);
  const [read, setRead] = useState<Read>({ k: 'reading' });
  /** Where the switch was put here; null while nobody moved it: it stands as what was read. */
  const [draft, setDraft] = useState<boolean | null>(null);
  const [edits, setEdits] = useState<Edits>({});
  const [listOpen, setListOpen] = useState(false);
  /** A model that was picked and not taken, and why. */
  const [notTaken, setNotTaken] = useState<{ model: string; why: PickRefusal } | null>(null);
  /** Save found a setting changed here changed elsewhere too, and sent nothing. */
  const [elsewhere, setElsewhere] = useState(false);
  const cost = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<AutoReviewAttempt | null>(null);
  const [tries, setTries] = useState(0);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      const a = key ? attempts.get(key) : undefined;
      setBoundKey(key);
      setShown(a ?? null);
      setDraft(a && a.layer.enabled !== undefined ? a.layer.enabled : null);
      setEdits(a ? editsIn(a.layer) : {});
      setListOpen(false);
      setNotTaken(null);
      setElsewhere(false);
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
    });
    return () => { stale = true; };
  }, [isOpen, boundKey, calls, sid, realm, chatKey, tries]);

  // Bound to the chat that opened it; the end of the change it shows closes it too.
  // (against the read Save made right before it sent)
  const newReviewer = read.k === 'ok' && changesOf(edits, read.s).reviewer_model !== undefined;
  useEffect(() => {
    // A change Check again settled from a read applies, but its save is unconfirmed: the dialog stays to say so.
    const here = boundKey === key && unavailable === '', saved = shown?.phase === 'done' && !shown.unconfirmed;
    if (!isOpen || (here && !saved)) return;
    onClose();
    if (here) onSaved?.(newReviewer);
  }, [isOpen, boundKey, key, unavailable, shown?.phase, shown?.unconfirmed, onClose, onSaved, newReviewer]);

  const held = key ? attempts.get(key) : undefined;
  const busy = shown?.phase === 'sending' || prep;
  const out: Ui | undefined = shown?.phase === 'unknown' ? { kind: 'pending' }
    : shown?.phase === 'failed' ? { kind: 'failed', ...(shown.code ? { code: shown.code } : {}), message: t(shown.failure === 'gone' ? 'review.err.gone' : reviewRefusalKey(shown.code)) }
      : undefined;
  const s = read.k === 'ok' ? read.s : null;
  const want = draft ?? (s ? baseOf(s) : false);
  const changed = s ? changesOf(edits, s) : {};
  const edited = Object.keys(changed).length > 0;
  // Nothing to save: the read is not whole, everything shows what holds now, or it would turn review on where this computer
  // turns it off.
  const same = !s || (want === baseOf(s) && !edited) || (!s.allowed && want);
  // A number changed here that no review can have: it stands as typed, its field says so, and Save waits.
  const outside = !numberFits(changed.max_rounds ?? Number.NaN, 1, ROUNDS_MOST) || !numberFits(changed.max_cost_usd ?? Number.NaN, 0, COST_MOST);

  const confirm = async () => {
    const { allowed: ok, chat: c, calls: api } = live.current;
    if (preparing.current || !c || !api || !s || live.current.boundKey !== c.key || !ok() || attempts.get(c.key) || same || outside) return;
    const on = want;
    // The chat's own layer as it is NOW (a read, nothing sent yet): what the switch keeps beside `enabled`.
    preparing.current = true;
    setElsewhere(false);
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
    // Only what was changed here goes out, the switch too: one that nobody moved here stays as it was put elsewhere. While this computer
    // turns review off nothing but the chat's own On can change.
    const mine = now.allowed ? changed : {};
    const more = changesOf(mine, now), turns = on !== baseOf(s) && on !== baseOf(now);
    if (on === baseOf(s)) setDraft(null);
    if ((!turns && Object.keys(more).length === 0) || (!now.allowed && on && turns)) { setDraft(null); setEdits({}); return; }
    // The same setting was changed elsewhere meanwhile: nothing is sent, its field shows what holds now, and the person decides again.
    const clash = clashes(more, s, now);
    if (clash.length > 0) { setEdits(Object.fromEntries(Object.entries(mine).filter(([k]) => !clash.includes(k as keyof Edits)))); setElsewhere(true); return; }
    setEdits(mine);
    const a: AutoReviewAttempt = {
      key: c.key, chat: { computer: c.computer, realm: c.realm, sid: c.sid, target: c.target }, sid: c.sid, realm: c.realm, calls: api,
      layer: { ...(turns ? agent.autoReviewWithEnabled(now.session, on) : now.session ?? {}), ...more }, revision: now.revision, phase: 'sending',
    };
    attempts.set(a);
    setShown(a);
    sendAutoReview(attempts, a); // a lost answer stays recorded and locked: Check again, never sent again
  };
  // A Check again that settles the change reads the chat again: the switch starts from what it holds now, and its line says the
  // save was not confirmed (a refusal the read reports comes first) until the switch changes again.
  const checkOf = (a: AutoReviewAttempt) => async () => {
    const ok = await checkAutoReview(attempts, a);
    if (ok) { setDraft(null); setEdits({}); setRead({ k: 'reading' }); setTries((n) => n + 1); }
    return ok;
  };
  const stopTracking = (a: AutoReviewAttempt) => () => {
    if (attempts.drop(a)) { setShown(null); setDraft(null); setEdits({}); setRead({ k: 'reading' }); setTries((n) => n + 1); }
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
  const line = !s ? '' : s.source === 'settings' ? t(s.session?.enabled === true ? 'autoReview.src.settings.chatOn' : 'autoReview.src.settings', { computer })
    : s.source === 'session' ? (s.enabled ? t('autoReview.src.session.on') : t('autoReview.src.session.off'))
      : s.source === 'agent' ? (s.enabled ? t('autoReview.src.agent.on') : t('autoReview.src.agent.off')) : t('autoReview.src.default');
  // Something here is changed and not saved: it differs from what was read, or it was moved and a later read (Save's own) failed.
  const unsaved = s ? !same : draft !== null || Object.keys(edits).length > 0;
  // The line under the switch goes with the switch: with an unsaved change it says what Save will do, else what holds and why.
  const will = !s || same ? '' : want !== baseOf(s) ? t(want ? 'autoReview.will.on' : 'autoReview.will.off') : t(want ? 'autoReview.will.change' : 'autoReview.will.kept');
  const locked = !s || !s.allowed || busy || held !== undefined || unavailable !== '';
  const change = (more: Edits) => { if (shown?.phase === 'done' || shown?.phase === 'failed') setShown(null); setNotTaken(null); setElsewhere(false); setEdits((e) => ({ ...e, ...more })); };
  const limit = s ? edits.max_cost_usd ?? s.maxCostUsd : 0;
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
      // Enter in a number takes the number; Save is its own press.
      fieldEnter="field"
      confirmDisabled={unavailable !== '' || held !== undefined || same || outside}
      onConfirm={() => void confirm()}
      returnFocus={returnFocus}
      faq={shown?.phase === 'unknown' && faqItem && faqLabel ? { item: faqItem, label: faqLabel } : undefined}
    >
      <Switch
        label={t('autoReview.switch')}
        description={will !== '' ? will : s?.refusal ? refusalLine(s.refusal) : applies ? t('review.appliesUnconfirmed') : line}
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
      {s && elsewhere && <Band tone="warn" size="table" /* noDetails: nothing was sent; what holds now is shown */>{t('review.err.changed')}</Band>}
      {s && (
        <Stack gap={3}>
          <SettingGroup variant="field" label={t('autoReview.title')}>
            <SettingRow label={t('autoReview.model')} help={tf('review.reviewer_model.help')}>
              <ReviewModel
                member="reviewer_model" label={t('autoReview.model')} warns value={edits.reviewer_model ?? s.reviewerModel} target={target} realm={chat?.realm ?? null}
                isOpen={listOpen && !locked} onOpenChange={setListOpen} isDisabled={locked}
                onPick={(_, spec) => { setListOpen(false); change({ reviewer_model: spec }); }}
                onRefused={(_, model, why) => { setListOpen(false); setNotTaken({ model, why }); }}
              />
            </SettingRow>
          </SettingGroup>
          {notTaken && <Band tone="warn" size="table" /* noDetails: a choice made here, nothing was sent */>{notTaken.why === 'unread' ? tf('review.pick.unread') : tf('review.pick.cannot', { model: nameOfSpec(notTaken.model) })}</Band>}
          <Disclosure title={t('autoReview.more')} heading={false}>
            <SettingGroup variant="field" label={t('autoReview.more')}>
              <SettingRow label={t('autoReview.rounds')} help={t('autoReview.rounds.help')}>
                <NumberField aria-label={t('autoReview.rounds')} width="sm" minValue={1} maxValue={ROUNDS_MOST} step={1} isDisabled={locked} value={edits.max_rounds ?? s.maxRounds} onChange={(n) => { if (Number.isInteger(n)) change({ max_rounds: n }); }} />
              </SettingRow>
              <SettingRow label={t('autoReview.cost')} help={t('autoReview.cost.help')}>
                {/* From an empty field ("No limit"), plus begins at the smallest limit, and minus, which would begin at the highest, does nothing. */}
                <NumberField
                  aria-label={t('autoReview.cost')} width="sm" minValue={0}maxValue={COST_MOST} step={COST_STEP} formatOptions={{ style: 'currency', currency: 'USD' }} placeholder={t('autoReview.cost.none')} isDisabled={locked} inputRef={cost}
                  value={limit || Number.NaN} onChange={(n) => { const empty = !cost.current?.value; if (!empty || n !== COST_MOST) change({ max_cost_usd: !Number.isFinite(n) ? 0 : empty && n === 0 ? COST_STEP : n }); }}
                />
              </SettingRow>
            </SettingGroup>
          </Disclosure>
        </Stack>
      )}
      {/* The other half of the same thing: one review of the last reply, now. Not there while something is unsaved (leaving would drop
          it) or still out; where the chat cannot be reviewed now, the reason stands beside it. */}
      {!unsaved && !busy && held === undefined && (
        <Stack gap={1}>
          <InlineActions actions={[{ id: 'review-now', label: t('menu.reviewNow'), icon: 'search', onPress: reviewNow.onPress, ...(reviewNow.why !== '' ? { disabledReason: reviewNow.why } : {}) }]} />
          {reviewNow.why !== '' && <RowNote>{reviewNow.why}</RowNote>}
        </Stack>
      )}
    </ConfirmDialog>
  );
}

/** The members set here that `layer` holds. */
function editsIn({ reviewer_model, max_rounds, max_cost_usd }: agent.AutoReviewLayer): Edits {
  return { ...(reviewer_model !== undefined ? { reviewer_model } : {}), ...(max_rounds !== undefined ? { max_rounds } : {}), ...(max_cost_usd !== undefined ? { max_cost_usd } : {}) };
}

/** Those of `edits` that differ from what holds: only they are sent, so the rest stays the chat agent's. */
function changesOf(edits: Edits, s: agent.AutoReviewSettings): Edits {
  return editsIn({
    ...(edits.reviewer_model !== s.reviewerModel ? { reviewer_model: edits.reviewer_model } : {}),
    ...(edits.max_rounds !== s.maxRounds ? { max_rounds: edits.max_rounds } : {}),
    ...(edits.max_cost_usd !== s.maxCostUsd ? { max_cost_usd: edits.max_cost_usd } : {}),
  } as agent.AutoReviewLayer);
}

/** The settings about to be sent that were changed elsewhere since they were shown. */
function clashes(more: Edits, shown: agent.AutoReviewSettings, now: agent.AutoReviewSettings): (keyof Edits)[] {
  const moved = { reviewer_model: shown.reviewerModel !== now.reviewerModel, max_rounds: shown.maxRounds !== now.maxRounds, max_cost_usd: shown.maxCostUsd !== now.maxCostUsd };
  return (Object.keys(moved) as (keyof Edits)[]).filter((k) => moved[k] && more[k] !== undefined);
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
