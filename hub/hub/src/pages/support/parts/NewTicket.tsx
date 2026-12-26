// New ticket, a kit Drawer on ?new=1. It takes the in-memory prefill once (links.ts; never from the URL) and never
// sends on its own. One press holds a create attempt in core and sends it once with that attempt's client_key; while a
// create may have gone through the drawer shows the pending state and keeps the draft locked. The category is one list
// (each with its icon and what it covers); on the web Send ticket stays live to validate on press.
import { Button, Drawer, LinkButton, OutcomeBanner, Select, Stack, TextField, formatNumber, unisolateShown, useMedia, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useEffect, useRef, useState } from 'react';
import { CREATE_LOCK, draftOf, keepAnswer, originOf, sendCreate, useHeld, useLimits, useReleasedDraft, useUnclaimed, type Draft, type SendResult } from '../data';
import { links, takePrefill, type Prefill } from '../links';
import { BODY_MAX, CATEGORIES, SUBJECT_MAX, bodyEmpty, bodyProblem, bodySize, duplicateRefusal, messageRows, textSize, type Category, type Ticket } from '../logic';
import strings from '../strings.en.json';
import { AttemptBanner, answerOwed } from './Attempt';
import { CATEGORY_ICON } from './CategoryMark';
import { Limits } from './Limits';
import { messageBoxRows } from './rows';
import { busyUntil, fieldError, refusalWords } from './words';

const asCategory = (c: string | undefined): Category | undefined => (CATEGORIES as readonly string[]).includes(c ?? '') ? (c as Category) : undefined;

/** This drawer's own search value. The command palette (Ctrl+K) can lead to this page's address without it while the
 *  drawer is open: that takes the typed ticket away as leaving the page does, so it asks first too. */
const OWN = ['new'] as const;

export function NewTicket({ onClose, onCreated, followUp, unsent }: {
  onClose: () => void;
  onCreated: (t: Ticket | undefined) => void;
  followUp?: Ticket;
  /** The text of a reply its ticket refused for good (Thread.tsx): the new ticket starts with it, as it was typed. */
  unsent?: string;
}) {
  const t = useStrings(strings);
  const isBrowser = hostEnv().browserPage === true;
  // Taken once, at the drawer's first render: a follow-up from the message cap, a refused reply's text, or another
  // page's prefill. Its words are the person's to send: the isolates an RTL page drew a Latin run with (`t()`) are
  // taken out first.
  const [initial] = useState<Prefill>(() => {
    const p: Prefill = followUp ? { category: followUp.category, subject: t('thread.followUp', { subject: followUp.subject }) } : unsent !== undefined ? {} : (takePrefill() ?? {});
    return {
      ...p,
      ...(p.subject !== undefined ? { subject: unisolateShown(p.subject) } : {}),
      ...(p.body !== undefined ? { body: unisolateShown(p.body) } : {}),
      ...(unsent !== undefined ? { body: unsent } : {}),
    };
  });
  const [category, setCategory] = useState<Category | undefined>(asCategory(initial.category));
  const [subject, setSubject] = useState(Array.from(initial.subject ?? '').slice(0, SUBJECT_MAX).join(''));
  const [body, setBody] = useState(initial.body ?? '');
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const categoryRef = useRef<HTMLButtonElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  // Answered sent: the ticket exists and the drawer is on its way out, which can take a moment (its close steps Back).
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [busyTill, setBusyTill] = useState<number | null>(null);
  const limits = useLimits();
  const rows = messageRows({ tall: useMedia('(height >= 820px)'), roomy: useMedia('(height >= 1000px)'), phone: useMedia('(width < 768px)') });
  const held = useHeld(CREATE_LOCK);
  const first = held[0];
  // Stop tracking unlocks the text on screen: the released draft becomes this drawer's own text, also when the drawer
  // that pressed it was left and this one opened while storage confirmed.
  const { draft: releasedDraft, take: takeReleased } = useReleasedDraft(CREATE_LOCK, 'support');
  const ownStart = initial.category !== undefined || initial.subject !== undefined || initial.body !== undefined;
  const seenHolds = useRef(new Set<string>());
  useEffect(() => {
    if (!releasedDraft) return;
    if (ownStart && seenHolds.current.size === 0) return;
    const d = takeReleased();
    if (!d) return;
    setCategory((c) => asCategory(d.category) ?? c);
    setSubject((sub) => d.subject ?? sub);
    setBody(d.body);
  }, [releasedDraft, takeReleased, ownStart]);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const answer = useUnclaimed(CREATE_LOCK, 'support');
  if (first) seenHolds.current.add(first.id);
  const owed = held.filter(answerOwed);
  const sendOut = sending || owed.length < held.length;
  const heldDraft = first ? draftOf(first.id) : undefined;
  const draft = heldDraft && originOf(heldDraft) !== 'support' ? undefined : heldDraft;
  const shownCategory = first ? (asCategory(draft?.category) ?? category) : category;
  const shownSubject = first ? (draft?.subject ?? subject) : subject;
  const shownBody = first ? (draft?.body ?? body) : body;
  const subj = textSize(shownSubject), msg = bodySize(shownBody);
  const subjectOver = subj.chars > SUBJECT_MAX || subj.lines > 1;
  const bodyIssue = bodyProblem(msg);
  const bodyOver = bodyIssue !== null;
  const now = Date.now();
  const busy = busyTill !== null && now < busyTill;
  // The wait ends by itself at that time, with no edit: Send ticket is live again and the busy words go.
  useEffect(() => {
    if (busyTill === null) return undefined;
    const id = setTimeout(() => {
      setBusyTill(null);
      setResult((r) => (r?.verdict === 'busy' ? null : r));
    }, Math.max(0, busyTill - Date.now()));
    return () => clearTimeout(id);
  }, [busyTill]);
  const bodyNone = bodyEmpty(body);
  const canSend = !first && !sending && !sent && !busy && !!category && subject.trim() !== '' && !bodyNone && !subjectOver && !bodyOver;
  // While this drawer's own send is held, its text is kept with it (draftOf) and leaving loses nothing. A send held by
  // another window, or by another form, knows nothing of the text typed here: that text still asks before it goes.
  const heldIsOurs = !!first && draft?.subject === subject && draft.body === body;
  const dirty = !heldIsOurs && !sent && (subject !== '' || body !== '');
  // On the web Send ticket stays live and validates missing fields on press; terminal keeps the disabled footer reason.
  const locked = !!first || sending || sent;
  const sendDisabled = isBrowser ? Boolean(locked || busy || subjectOver || bodyOver) : !canSend;
  const need = isBrowser || first || sending || sent || busy || subjectOver || bodyOver ? null : !category ? t('new.need.category') : subject.trim() === '' ? t('new.need.subject') : bodyNone ? t('new.need.message') : null;

  // One answer, in this drawer: a sent one opens the ticket; a refusal shows its words over the text it refused.
  const settle = (r: SendResult, draftText?: Draft, answeredAt = Date.now()) => {
    if (r.verdict === 'sent') {
      setSent(true);
      onCreated(r.ticket);
      return;
    }
    if (draftText) {
      setCategory(asCategory(draftText.category));
      setSubject(draftText.subject ?? '');
      setBody(draftText.body);
    }
    if (r.verdict === 'busy') setBusyTill(busyUntil(r, answeredAt));
    setResult(r);
  };
  const submit = async () => {
    if (locked || busy || subjectOver || bodyOver) return;
    if (!category) {
      setTried(true);
      categoryRef.current?.focus();
      return;
    }
    if (subject.trim() === '') {
      setTried(true);
      subjectRef.current?.focus();
      return;
    }
    if (bodyNone) {
      setTried(true);
      bodyRef.current?.focus();
      return;
    }
    setSending(true);
    setResult(null);
    setTried(false);
    try {
      const r = await sendCreate({ category, subject, body });
      if (!open.current) {
        keepAnswer(r);
        return;
      }
      settle(r);
    } finally {
      setSending(false);
    }
  };
  const { kept, take } = answer;
  useEffect(() => {
    // Over a refused reply's text an earlier ticket's answer settles nothing: a refusal would write that ticket's text
    // over it, a sent one would close the drawer on it. It waits for the next New ticket without one.
    if (!kept || unsent !== undefined) return;
    if (held.some((h) => h.id !== kept.hold)) return void take(kept);
    if (!take(kept)) return;
    if (kept.result.verdict !== 'sent' || seenHolds.current.has(kept.hold)) settle(kept.result, kept.draft, kept.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per kept answer
  }, [kept]);
  const field = result ? fieldError(t, result) : null;
  const words = result ? refusalWords(t, result, now, busyTill ?? undefined) : null;
  const isDuplicate = result?.verdict === 'duplicate';
  const savedIn = isDuplicate ? duplicateRefusal(result.data).ticketId : null;
  const hideLimits = result?.verdict === 'quota';
  const quotaAtTop = isBrowser && hideLimits;
  // A duplicate links to the existing ticket only while this draft still matches it. Any edit clears that refusal.
  const refusal = result && words && (
    <OutcomeBanner
      kind="failed"
      body={words}
      error={result.error}
      attempt={result}
      actions={savedIn ? <LinkButton size="sm" href={links.ticket(savedIn)}>{t('send.matchLink')}</LinkButton> : undefined}
      onDismiss={() => setResult(null)}
    />
  );
  const firstMissing = !shownCategory ? 'category' : shownSubject.trim() === '' ? 'subject' : bodyEmpty(shownBody) ? 'body' : null;
  return (
    <Drawer
      isOpen
      overlayId="support-new"
      resizeKey="support-new"
      onOpenChange={(isOpen) => (isOpen || sent ? undefined : onClose())}
      title={t('new.title')}
      subtitle={t('new.context')}
      size="md"
      dirty={dirty}
      busy={sendOut}
      // Not while this drawer's own send is out: its answer and its text wait for the next drawer (useUnclaimed). Nor for
      // a duplicate: that text is saved in the ticket its link opens.
      {...(dirty && !sending && !isDuplicate ? { guardParams: OWN } : {})}
      {...(need ? { reason: need, reasonIcon: 'info' as const } : {})}
      primary={
        <Button variant="primary" icon="send" onPress={() => void submit()} isDisabled={sendDisabled} {...(need ? { disabledReason: need } : {})} busy={sendOut || sent}>
          {t('action.sendTicket')}
        </Button>
      }
    >
      <Stack gap={4}>
        {quotaAtTop && refusal}
        {!hideLimits && <Limits limits={limits.data} />}
        <Select
          triggerRef={categoryRef}
          label={t('new.category')}
          options={CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`), description: t(`categoryHint.${c}`), icon: CATEGORY_ICON[c] }))}
          descriptionSlots={isBrowser}
          value={shownCategory}
          onChange={(v) => {
            setCategory(v);
            if (isDuplicate) setResult(null);
          }}
          isDisabled={locked}
          isRequired
          errorMessage={tried && !shownCategory ? t('new.need.category') : undefined}
        />
        <TextField
          inputRef={subjectRef}
          label={t('new.subject')}
          value={shownSubject}
          onChange={(v) => {
            setSubject(v);
            if (isDuplicate || field?.field === 'subject') setResult(null);
          }}
          isReadOnly={locked}
          isRequired
          errorMessage={
            field?.field === 'subject'
              ? field.words
              : subjectOver
                ? subj.lines > 1
                  ? t('text.multiline')
                  : t('text.tooLong', { max: formatNumber(SUBJECT_MAX) })
                : tried && shownSubject.trim() === ''
                  ? t('new.need.subject')
                  : undefined
          }
          focusOnError={field?.field === 'subject' || (tried && firstMissing === 'subject')}
        />
        <TextField
          inputRef={bodyRef}
          label={t('new.message')}
          multiline
          rows={messageBoxRows(quotaAtTop ? Math.min(rows, 8) : rows, shownBody)}
          value={shownBody}
          onChange={(v) => {
            setBody(v);
            if (isDuplicate || field?.field === 'body') setResult(null);
          }}
          isReadOnly={locked}
          keepRows={sendOut || sent}
          isRequired
          description={t('field.help', { counter: t('field.counter', { n: formatNumber(msg.chars) }), hint: t('new.hint') })}
          errorMessage={
            field?.field === 'body'
              ? field.words
              : bodyIssue
                ? t(bodyIssue, { max: formatNumber(BODY_MAX) })
                : tried && bodyEmpty(shownBody)
                  ? t('new.need.message')
                  : undefined
          }
          focusOnError={field?.field === 'body' || (tried && firstMissing === 'body')}
        />
        {owed.map((h) => (
          <AttemptBanner key={h.id} held={h} />
        ))}
        {!quotaAtTop && refusal}
        {/* Only a definite failure: a lost answer ('unknown') shows the held attempt above and nothing else. */}
        {result && !words && !field && result.verdict === 'other' && <OutcomeBanner kind="failed" error={result.error} attempt={result} onDismiss={() => setResult(null)} />}
      </Stack>
    </Drawer>
  );
}
