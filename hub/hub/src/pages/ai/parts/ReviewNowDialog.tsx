// ReviewNowDialog: "Review now" for one chat, from the open chat's menu (ConvMenu). A second model reviews the work of the chat's
// last turn; by default the findings that stand go to the agent as a new turn to fix ("Review and fix"), and "Report only" sends
// the agent nothing. One press is one POST under a key of its own (a second press mints a new key: it never replays the first).
// Only a 202 that names this chat and a task says the review started; the strip under the turn follows it from there. A lost
// answer is "may have gone through": the record (reviewAttempts.ts) outlives the dialog. No read can prove a lost press started
// (the chat's task list ties no task to a request), and it is never sent again (the agent keeps only its newest keys, and a
// request that never arrived would review whatever turn is last by then), so the one way out is the warned Stop tracking; a
// review that did start shows under the chat's last reply. The "started" toast shows only while this chat is still the one on
// screen. A refusal is a definite failure in plain words. The dialog is bound to the chat that opened it: another chat, a lost
// capability or a lost computer closes it and refuses the press.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { agent, newKey } from '@core';
import { ConfirmDialog, RadioGroup, TextButton, showToast, useStrings, type FaqItem, type OutcomeLike } from '@kit';
import type { ChatId } from './closeAttempts';
import { reviewRefusalKey, type ReviewNowAttempt, type ReviewNowAttempts } from './reviewAttempts';
import strings from './ConvMenu.strings.en.json';

export interface ReviewNowDialogProps {
  isOpen: boolean;
  onClose: () => void;
  chat: (ChatId & { key: string }) | null;
  calls: agent.AutoReviewApi | null;
  /** Whether Review now is allowed right now, asked when it is pressed (the open chat's `source.can('reviewNow').ok`). */
  allowed: () => boolean;
  /** Why it is unavailable now ('' when it is). */
  unavailable: string;
  attempts: ReviewNowAttempts;
  /** Tests: the key of each press (default: core's newKey). */
  mintKey?: () => string;
  faqItem?: FaqItem;
  faqLabel?: string;
  returnFocus: () => HTMLElement | null;
}

type Ui = OutcomeLike & { message?: string };
type How = 'fix' | 'report';

export function ReviewNowDialog({ isOpen, onClose, chat, calls, allowed, unavailable, attempts, mintKey = newKey, faqItem, faqLabel, returnFocus }: ReviewNowDialogProps) {
  const t = useStrings(strings);
  useSyncExternalStore(attempts.subscribe, attempts.version, attempts.version);
  const key = chat?.key ?? null;
  const [wasOpen, setWasOpen] = useState(false);
  const [boundKey, setBoundKey] = useState<string | null>(null);
  const [how, setHow] = useState<How>('fix');
  const [shown, setShown] = useState<ReviewNowAttempt | null>(null);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      const a = key ? attempts.get(key) : undefined;
      setBoundKey(key);
      setShown(a ?? null);
      setHow(a?.reportOnly ? 'report' : 'fix');
    }
  }
  const live = useRef({ allowed, chat, calls, boundKey });
  live.current = { allowed, chat, calls, boundKey };
  // Whether this menu is still on screen: an answer that lands after the page left it names no chat.
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (isOpen && (boundKey !== key || unavailable !== '' || shown?.phase === 'done')) onClose();
  }, [isOpen, boundKey, key, unavailable, shown?.phase, onClose]);

  const held = key ? attempts.get(key) : undefined;
  const busy = shown?.phase === 'sending';
  const out: Ui | undefined = shown?.phase === 'unknown' ? { kind: 'pending' }
    : shown?.phase === 'failed' ? { kind: 'failed', ...(shown.code ? { code: shown.code } : {}), message: t(shown.failure === 'gone' ? 'review.err.gone' : reviewRefusalKey(shown.code)) }
      : undefined;

  const started = (a: ReviewNowAttempt) => {
    attempts.end(a, 'done');
    // "this chat" in the words: only while it is still the chat on screen (elsewhere, its strip shows the review there).
    if (mounted.current && live.current.chat?.key === a.key) showToast({ title: t(a.reportOnly ? 'reviewNow.startedReport' : 'reviewNow.startedFix'), tone: 'ok' });
  };
  const confirm = () => {
    const { allowed: ok, chat: c, calls: api } = live.current;
    if (!c || !api || live.current.boundKey !== c.key || !ok() || attempts.get(c.key)) return;
    const a: ReviewNowAttempt = {
      key: c.key, chat: { computer: c.computer, realm: c.realm, sid: c.sid, target: c.target }, sid: c.sid, realm: c.realm, calls: api,
      reportOnly: how === 'report', phase: 'sending',
    };
    attempts.set(a);
    setShown(a);
    // Sent once, under a key of its own: a lost answer leaves it unknown (the warned Stop tracking, nothing else).
    void a.calls.review(a.sid, a.reportOnly, mintKey(), a.realm).then((r) => {
      const res = agent.reviewNowOf(r, a.sid);
      if (attempts.get(a.key) !== a) return;
      if (res.k === 'started') { started(a); return; }
      if (res.k === 'unknown') { attempts.lost(a); return; }
      a.code = res.k === 'refused' ? res.code : 'not_found';
      attempts.end(a, 'failed', res.k === 'gone' ? 'gone' : 'refused');
    });
  };
  const stopTracking = (a: ReviewNowAttempt) => () => {
    if (attempts.drop(a)) setShown(null);
  };
  const unsure = shown?.phase === 'unknown' ? shown : null;

  return (
    <ConfirmDialog
      overlayId="ai-chat-review-now"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('reviewNow.title')}
      body={t('reviewNow.body')}
      confirmLabel={t('reviewNow.go')}
      busy={busy}
      outcome={out}
      outcomeDetail={unsure ? t('reviewNow.dismissWarn') : undefined}
      outcomeActions={unsure ? ({ detailId }) => <TextButton aria-describedby={detailId} onPress={stopTracking(unsure)}>{t('reviewNow.dismiss')}</TextButton> : undefined}
      confirmDisabled={unavailable !== '' || held !== undefined}
      onConfirm={confirm}
      returnFocus={returnFocus}
      faq={shown?.phase === 'unknown' && faqItem && faqLabel ? { item: faqItem, label: faqLabel } : undefined}
    >
      <RadioGroup<How>
        label={t('reviewNow.how')}
        value={how}
        onChange={setHow}
        isDisabled={busy || held !== undefined}
        options={[
          { value: 'fix', label: t('reviewNow.fix'), description: t('reviewNow.fix.desc') },
          { value: 'report', label: t('reviewNow.report'), description: t('reviewNow.report.desc') },
        ]}
      />
    </ConfirmDialog>
  );
}
