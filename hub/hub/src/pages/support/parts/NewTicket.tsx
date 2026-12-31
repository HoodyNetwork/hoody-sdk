// New ticket, a kit Drawer on ?new=1. It takes the in-memory prefill once (links.ts; never from the URL) and never
// sends on its own. One press holds a create attempt in core and sends it once with that attempt's client_key; while a
// create may have gone through the drawer shows the pending state and keeps the draft locked. The category is one list
// (each with its icon and what it covers); on the web Send ticket stays live to validate on press.
import { Button, Drawer, FormSection, LinkButton, OutcomeBanner, RadioGroup, Stack, TextField, formatNumber, unisolateShown, useKeptWords, useMedia, useShellData, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useEffect, useRef, useState } from 'react';
import { CREATE_LOCK, draftOf, keepAnswer, originOf, sendCreate, useHeld, useLimits, useReleasedDraft, useUnclaimed, type Draft, type SendResult } from '../data';
import { links, takePrefill, type Prefill } from '../links';
import { BODY_MAX, CATEGORIES, SUBJECT_MAX, bodyEmpty, bodyProblem, bodySize, duplicateRefusal, messageRows, textSize, type Category, type Ticket } from '../logic';
import strings from '../strings.en.json';
import { AttemptBanner, answerOwed } from './Attempt';
import { computerNote, namesComputer, withAlong, withoutAlong, type Along } from '../along.pure';
import { AlongBox } from './AlongBox';
import { CategoryPick } from './CategoryPick';
import desk from './desk.module.css';
import type { KnownThing } from './Known';
import { Limits } from './Limits';
import { messageBoxRows } from './rows';
import { busyUntil, fieldError, refusalWords } from './words';

const asCategory = (c: string | undefined): Category | undefined => (CATEGORIES as readonly string[]).includes(c ?? '') ? (c as Category) : undefined;

/** This drawer's own search value. The command palette (Ctrl+K) can lead to this page's address without it while the
 *  drawer is open: that takes the typed ticket away as leaving the page does, so it asks first too. */
const OWN = ['new'] as const;

const OTHER = 'other';
const NOTHING: readonly Along[] = [];

export function NewTicket({ onClose, onCreated, followUp, unsent, known = [], words: typed = '' }: {
  onClose: () => void;
  onCreated: (t: Ticket | undefined) => void;
  /** What the Hub knows to be wrong: the first choice, each with its facts. */
  known?: readonly KnownThing[];
  /** The words typed into "What is wrong?": the subject to begin with. */
  words?: string;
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
  const [sending, setSending] = useState(false);
  // Answered sent: the ticket exists and the drawer is on its way out, which can take a moment (its close steps Back).
  const [sent, setSent] = useState(false);
  const held = useHeld(CREATE_LOCK);
  const ownStart = initial.category !== undefined || initial.subject !== undefined || initial.body !== undefined;
  const keeping = { form: true, fresh: ownStart || typed !== '', sending: sending || sent || held.length > 0 };
  const [subject, setSubject] = useKeptWords('support:new:subject', { ...keeping, start: Array.from(initial.subject ?? typed).slice(0, SUBJECT_MAX).join('') });
  const [body, setBody] = useKeptWords('support:new:body', { ...keeping, start: initial.body ?? '' });
  // What it is about. What the Hub learns in the first moments still joins; from the first choice or word on the cards stay
  // as they are, so none goes away under the pointer.
  const offers = isBrowser && initial.category === undefined && initial.subject === undefined && initial.body === undefined;
  const [cards, setCards] = useState<readonly KnownThing[] | null>(null);
  const things = offers ? (cards ?? known) : [];
  if (offers && cards === null && (category !== undefined || body !== '' || subject !== typed)) setCards(known);
  const [about, setAbout] = useState<string>(OTHER);
  const thing = things.find((k) => k.id === about);
  // The subject and category a card filled in: they go with it, words the person changed stay.
  const [filled, setFilled] = useState<{ subject: string; category: Category } | null>(null);
  const pickAbout = (id: string) => {
    const next = things.find((k) => k.id === id);
    setAbout(id);
    setCards(things);
    if (subject === '' || subject === filled?.subject) setSubject(next?.title ?? '');
    if (next || category === filled?.category) setCategory(next?.category);
    setFilled(next ? { subject: next.title, category: next.category } : null);
  };
  // Another page's prefill and a refused reply bring their own words: nothing is added to those unasked.
  const [sendAlong, setSendAlong] = useState(initial.body === undefined);
  const shell = useShellData();
  const here = shell.computers.find((c) => c.id === shell.computerId);
  const along: readonly Along[] = !isBrowser ? NOTHING
    : thing ? thing.along
    : here && namesComputer(category) ? [{ sign: 'computer', name: t('along.computer'), line: computerNote(here), kind: 'Computer' }] : NOTHING;
  const sentBody = withAlong(body, sendAlong ? along : NOTHING);
  const [tried, setTried] = useState(false);
  const categoryRef = useRef<HTMLButtonElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const [busyTill, setBusyTill] = useState<number | null>(null);
  const limits = useLimits();
  const rows = messageRows({ tall: useMedia('(height >= 820px)'), roomy: useMedia('(height >= 1000px)'), phone: useMedia('(width < 768px)') });
  const first = held[0];
  // Stop tracking unlocks the text on screen: the released draft becomes this drawer's own text, also when the drawer
  // that pressed it was left and this one opened while storage confirmed.
  const { draft: releasedDraft, take: takeReleased } = useReleasedDraft(CREATE_LOCK, 'support');
  const seenHolds = useRef(new Set<string>());
  useEffect(() => {
    if (!releasedDraft) return;
    if (ownStart && seenHolds.current.size === 0) return;
    const d = takeReleased();
    if (!d) return;
    setCategory((c) => asCategory(d.category) ?? c);
    setSubject((sub) => d.subject ?? sub);
    setBody(withoutAlong(d.body));
  }, [releasedDraft, takeReleased, ownStart, setSubject, setBody]);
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
  const shownBody = first ? withoutAlong(draft?.body ?? body) : body;
  // The limits are for the whole message, what goes along included.
  const subj = textSize(shownSubject), msg = bodySize(first ? (draft?.body ?? sentBody) : bodyEmpty(body) ? body : sentBody);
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
  const heldIsOurs = !!first && draft?.subject === subject && withoutAlong(draft.body) === body.trimEnd();
  const dirty = !heldIsOurs && !sent && ((subject !== '' && subject !== filled?.subject && subject !== typed) || body !== '');
  // As in every window: Send ticket waits for what is missing, and the foot names it.
  const locked = !!first || sending || sent;
  const sendDisabled = !canSend;
  const need = first || sending || sent || busy || subjectOver || bodyOver ? null : !category ? t('new.need.category') : subject.trim() === '' ? t('new.need.subject') : bodyNone ? t('new.need.message') : null;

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
      setBody(withoutAlong(draftText.body));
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
      const r = await sendCreate({ category, subject, body: sentBody });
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
  const counter = t('field.counter', { n: formatNumber(msg.chars) });
  return (
    <Drawer
      isOpen
      overlayId="support-new"
      resizeKey="support-new"
      onOpenChange={(isOpen) => (isOpen || sent ? undefined : onClose())}
      title={t('new.title')}
      sign="headset"
      subtitle={isBrowser ? undefined : t('new.context')}
      why={isBrowser ? t('new.context') : undefined}
      size="md"
      dirty={dirty}
      busy={sendOut}
      // Not while this drawer's own send is out: its answer and its text wait for the next drawer (useUnclaimed). Nor for
      // a duplicate: that text is saved in the ticket its link opens.
      {...(dirty && !sending && !isDuplicate ? { guardParams: OWN } : {})}
      reason={need ?? (isBrowser ? t('new.hint') : null)}
      reasonIcon={isBrowser && !need ? 'lock' : 'info'}
      primary={
        <Button variant="primary" icon="send" onPress={() => void submit()} isDisabled={sendDisabled} {...(need ? { disabledReason: need } : {})} busy={sendOut || sent}>
          {t('action.sendTicket')}
        </Button>
      }
    >
      <Stack gap={4}>
        {quotaAtTop && refusal}
        {!hideLimits && <Limits limits={limits.data} />}
        {things.length > 0 && !first && (
          <RadioGroup
            label={t('about.label')}
            variant="cards"
            columns={2}
            options={[
              ...things.map((k) => ({ value: k.id, label: k.title, description: k.line, picture: k.sign })),
              { value: OTHER, label: t('about.other'), description: t('about.other.line'), picture: 'headset' as const },
            ]}
            value={about}
            onChange={pickAbout}
            isDisabled={locked}
          />
        )}
        <FormSection label={t('new.title')}>
          <div className={desk.pair}>
          <CategoryPick
            fieldRef={categoryRef}
            value={shownCategory}
            onChange={(v) => {
              setCategory(v);
              if (isDuplicate) setResult(null);
            }}
            isDisabled={locked}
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
          </div>
        </FormSection>
        <FormSection label={t('new.message')}>
          <TextField
            inputRef={bodyRef}
            label={t('new.message')}
            multiline
            // On the web what is sent along stands in sight under it; the box grows with the words.
            rows={messageBoxRows(isBrowser ? Math.min(rows, 5) : quotaAtTop ? Math.min(rows, 8) : rows, shownBody)}
            value={shownBody}
            onChange={(v) => {
              setBody(v);
              if (isDuplicate || field?.field === 'body') setResult(null);
            }}
            isReadOnly={locked}
            keepRows={sendOut || sent}
            isRequired
            description={isBrowser ? counter : t('field.help', { counter, hint: t('new.hint') })}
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
        </FormSection>
        <AlongBox along={along} on={sendAlong} onChange={setSendAlong} isDisabled={locked} />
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
