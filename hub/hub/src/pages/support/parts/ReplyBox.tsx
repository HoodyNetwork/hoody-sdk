// The reply box under a thread. One press holds an attempt in core and sends it once with that attempt's client_key.
// While a reply of this ticket may have gone through, nothing is sent again: on the web the pending status sits cleanly
// at the end of the thread (Thread.tsx), keeping this footer free of bands; on the terminal it stays in the footer body.
// While this tab's own send waits for its answer the box is locked and Send reads busy. On the web the status sentence
// folds into the field description, refusals appear on the field itself with Details beside Send, and Send stays live
// to validate on press rather than sitting disabled on every open thread.
import { Button, DetailFooter, ErrorDetails, LeaveGuard, OutcomeBanner, StatusLine as KitStatusLine, TextField, formatNumber, useKeptWords, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { draftOf, keepAnswer, replyLock, sendReply, useHeld, useReleasedDraft, useUnclaimed, type Draft, type SendResult } from '../data';
import { BODY_MAX, bodyEmpty, bodyProblem, bodySize, type Ticket } from '../logic';
import strings from '../strings.en.json';
import { AttemptBanner, answerOwed } from './Attempt';
import { replyRows } from './rows';
import { StatusLine, statusLineText } from './Status';
import { busyUntil, fieldError, refusalWords } from './words';

export type ReplyEnd = 'messageCap' | 'closedForGood' | 'notFound';

/** The search value that opens another ticket on the same page. */
const TICKET = ['sel'] as const;

export function ReplyBox({
  ticket,
  onEnd,
  onShowMessage,
  onDraft,
}: {
  ticket: Ticket;
  /** The ticket takes no reply any more: this box goes, and `text` is the reply it refused. */
  onEnd: (end: ReplyEnd, text: string) => void;
  onShowMessage?: (messageId: string) => void;
  /** Whether the box holds words not sent yet: the thread keeps the box while it does. */
  onDraft?: (has: boolean) => void;
}) {
  const t = useStrings(strings);
  const isBrowser = hostEnv().browserPage === true;
  const [focused, setFocused] = useState(false);
  // Grown once it had the focus or text (a held send's too): it never shrinks back, so Send does not jump after a send.
  const [grown, setGrown] = useState(false);
  const held = useHeld(replyLock(ticket.id));
  const [sending, setSending] = useState(false);
  const [text, setText] = useKeptWords(`support:reply:${ticket.id}`, { form: true, sending: sending || held.length > 0 });
  const [tried, setTried] = useState(false);
  useEffect(() => onDraft?.(text !== ''), [text, onDraft]);
  const [result, setResult] = useState<SendResult | null>(null);
  const [cleaned, setCleaned] = useState(false);
  const [busyTill, setBusyTill] = useState<number | null>(null);
  const first = held[0];
  // The thread is keyed per ticket: switching tickets mid-send leaves this box, and its answer is kept for the next box
  // of this ticket, which takes it: a refusal's words over the text it refused, an end, or a sent reply's note.
  const answer = useUnclaimed(replyLock(ticket.id));
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  // Stop tracking unlocks the text on screen: the released draft becomes this box's own text, also when the box that
  // pressed it was left and this one mounted while storage confirmed.
  const { draft: releasedDraft, take: takeReleased } = useReleasedDraft(replyLock(ticket.id));
  useEffect(() => {
    if (!releasedDraft) return;
    const d = takeReleased();
    if (d) setText(d.body);
  }, [releasedDraft, takeReleased, setText]);
  const lockedText = first ? (draftOf(first.id)?.body ?? text) : text;
  // The counter counts the text the field shows (a held send's draft, after the box was left and opened again), as the
  // API would store it.
  if (!grown && (focused || lockedText !== '')) setGrown(true);
  const size = bodySize(lockedText);
  const problem = bodyProblem(size);
  const over = problem !== null;
  const now = Date.now();
  const busy = busyTill !== null && now < busyTill;
  const empty = bodyEmpty(text);
  const canSend = !first && !sending && !busy && !empty && !over;
  // Terminal keeps Send disabled when empty with its reason; on the web Send stays live and validates on press.
  const sendDisabled = isBrowser ? Boolean(first || sending || busy || over) : !canSend;
  const need = !isBrowser && !first && !sending && !busy && !over && empty ? t('new.need.message') : null;
  // The wait ends by itself at that time, with no edit: Send is live again and the busy words go.
  useEffect(() => {
    if (busyTill === null) return undefined;
    const id = setTimeout(() => {
      setBusyTill(null);
      setResult((r) => (r?.verdict === 'busy' ? null : r));
    }, Math.max(0, busyTill - Date.now()));
    return () => clearTimeout(id);
  }, [busyTill]);
  // After this box's own reply went through, the focus goes back to the empty field for the next message.
  const replyField = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current || sending || first) return;
    refocus.current = false;
    replyField.current?.focus();
  });

  // One answer, in this box (`draft`: the text a kept answer was sent with, back in the box for a refusal).
  const settle = (r: SendResult, draft?: Draft, answeredAt = Date.now()) => {
    if (r.verdict === 'sent') {
      setText('');
      setTried(false);
      setCleaned(!!r.cleaned);
      return;
    }
    if (r.verdict === 'messageCap' || r.verdict === 'closedForGood' || r.verdict === 'notFound') {
      onEnd(r.verdict, draft?.body ?? text);
      return;
    }
    if (draft) setText(draft.body);
    if (r.verdict === 'busy') setBusyTill(busyUntil(r, answeredAt));
    setResult(r);
  };
  const submit = async () => {
    if (first || sending || busy || over) return;
    if (empty) {
      setTried(true);
      replyField.current?.focus();
      return;
    }
    setSending(true);
    setResult(null);
    setCleaned(false);
    setTried(false);
    try {
      const r = await sendReply(ticket.id, text);
      if (!open.current) {
        keepAnswer(r);
        return;
      }
      settle(r);
      if (r.verdict === 'sent') refocus.current = true;
    } finally {
      setSending(false);
    }
  };
  const { kept, take } = answer;
  useEffect(() => {
    if (!kept) return;
    // Another hold shows: a newer send holds the lock (perhaps another tab's); the old answer is dropped, never settled.
    if (held.some((h) => h.id !== kept.hold)) return void take(kept);
    if (!take(kept)) return;
    settle(kept.result, kept.draft, kept.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per kept answer
  }, [kept]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    }
  };
  const field = result ? fieldError(t, result) : null;
  // A send is out or its answer is still coming: the box keeps its rows and Send shows busy.
  const owed = held.filter(answerOwed);
  const waiting = sending || owed.length < held.length;
  const words = result ? refusalWords(t, result, now, busyTill ?? undefined) : null;
  const otherFail = result && !words && !field && result.verdict === 'other';
  const inlineError =
    field?.field === 'body'
      ? field.words
      : isBrowser && words
        ? words
        : isBrowser && otherFail
          ? t('error.unavailable')
          : problem
            ? t(problem, { max: formatNumber(BODY_MAX) })
            : isBrowser && tried && empty
              ? t('new.need.message')
              : undefined;
  // On the web the unconfirmed reply stands in the thread, so the box says why it is locked, and Send too.
  const settleFirst = isBrowser && owed.length > 0 ? t('send.held') : null;
  const fieldDesc = settleFirst ? settleFirst
    : isBrowser && lockedText === ''
      ? statusLineText(t, ticket)
      : t('field.help', { counter: t('field.counter', { n: formatNumber(size.chars) }), hint: t('field.hint') });
  const webFailError = isBrowser && result && (words || otherFail) && result.error != null ? result.error : null;
  return (
    <>
    {/* A typed reply not sent yet: another ticket or another page asks first. A reply that is out needs no question: its
        answer waits for the next box of this ticket (useUnclaimed), its text with it (draftOf). A reply held by another
        window knows nothing of the text typed here, so that text still asks. */}
    <LeaveGuard active={!empty && !sending && (!first || draftOf(first.id)?.body !== text)} params={TICKET} />
    <DetailFooter
      {...(webFailError ? { start: <ErrorDetails error={webFailError} mode="button" /> } : {})}
      body={
        <>
          {!isBrowser && <StatusLine ticket={ticket} />}
          {/* On the web, held replies render at the end of the thread (Thread.tsx); terminal keeps them in the footer. */}
          {!isBrowser && Array.from(owed).map((h) => (
            <AttemptBanner key={h.id} held={h} {...(onShowMessage ? { onShowMessage } : {})} />
          ))}
          {cleaned ? <KitStatusLine>{t('thread.cleaned')}</KitStatusLine> : null}
          {!isBrowser && result && words ? <OutcomeBanner kind="failed" body={words} error={result.error} attempt={result} onDismiss={() => setResult(null)} /> : null}
          {!isBrowser && otherFail ? <OutcomeBanner kind="failed" error={result.error} attempt={result} onDismiss={() => setResult(null)} /> : null}
          <TextField
            label={t('reply.label')}
            multiline
            rows={replyRows({ focused: focused || grown, empty: lockedText === '' })}
            onFocusChange={setFocused}
            value={lockedText}
            onChange={(v) => {
              setText(v);
              if (tried && !bodyEmpty(v)) setTried(false);
              if (field) setResult(null);
            }}
            onKeyDown={onKeyDown}
            inputRef={replyField}
            isReadOnly={!!first || sending}
            keepRows={waiting}
            description={fieldDesc}
            errorMessage={inlineError}
            focusOnError
          />
        </>
      }
    >
      <Button variant="primary" icon="send" onPress={() => void submit()} isDisabled={sendDisabled} {...(need ?? settleFirst ? { disabledReason: need ?? settleFirst ?? '' } : {})} busy={waiting}>
        {t('action.send')}
      </Button>
    </DetailFooter>
    </>
  );
}
