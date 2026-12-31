// A support ticket from one text field, over the page the person is on: Bare metal's request (ServerRequest.tsx) and "Ask
// the team" (AskTeam.tsx). It uses the same create, attempt and recovery as New ticket: one new ticket at a time, a lost
// answer held with Check again, a refusal in plain words over the text it refused. Each form opens it with useOneField (its
// category and subject in `compose`; where it was opened in `place`, frozen on open) and gives <OneField> its words.
import { alive, can, type Ctx } from '@core';
import { Band, Button, Drawer, ErrorDetails, FormSection, LinkButton, OutcomeBanner, Stack, TextField, formatNumber, useKeptWords, usePageLink, useStrings } from '@kit';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CREATE_LOCK, draftOf, keepAnswer, sendCreate, useHeld, useLimits, useReleasedDraft, useUnclaimed, type Draft, type OneFieldInput, type OneFieldOrigin, type SendResult } from '../data';
import { links } from '../links';
import { BODY_MAX, duplicateRefusal, noAccessOf, quotaRefusal, type serverRequest } from '../logic';
import strings from '../strings.en.json';
import { answerOwed } from './Attempt.pure';
import { RequestAttempt, RequestLimits } from './RequestStatus';
import { messageBoxRows } from './rows';
import { busyUntil, fieldError, refusalWords } from './words';

type Composed = Omit<ReturnType<typeof serverRequest>, 'draft'> & { readonly draft: { readonly category: string; readonly subject: string; readonly body: string } };

/** The held or released text, for the account and realm it was written under: another one never sees it, and it is back after a
 *  switch and back. A sign-out forgets it (data.pure.ts, the auth purge). */
function inputFor<P>(draft: Draft | undefined, origin: OneFieldOrigin, ctx: Ctx): OneFieldInput<P> | undefined {
  const input = draft?.[origin] as OneFieldInput<P> | undefined;
  return input && input.account === ctx.account && input.realm === ctx.realm ? input : undefined;
}

function waitUntil(result: SendResult, at: number) {
  if (result.verdict === 'busy') return busyUntil(result, at);
  if (result.verdict === 'quota') return at + (quotaRefusal(result.data).retryAfterS ?? 0) * 1000;
  if (result.verdict === 'duplicate') return at + (duplicateRefusal(result.data).retryAfterS ?? 0) * 1000;
  return at + (result.retryAfterMs ?? 0);
}

const LEAVES = ['new', 'sel', 'win'] as const;
const METAL_LEAVES = ['view', 'tab', 'sel'] as const;
const NO_PARAMS: readonly string[] = [];

interface OneFieldOptions<P> {
  ctx: Ctx;
  origin: OneFieldOrigin;
  /** Read once, as the drawer opens. */
  place: () => P;
  compose: (text: string, place: P) => Composed;
}

export function useOneField<P>({ ctx, origin, place, compose }: OneFieldOptions<P>) {
  const t = useStrings(strings);
  const support = usePageLink('support');
  const [sending, setSending] = useState(false);
  const holds = useHeld(CREATE_LOCK);
  const [opened, setOpened] = useState(() => ({ place: place(), account: ctx.account, realm: ctx.realm }));
  const [text, setText] = useKeptWords(`support:${origin}`, { form: true, sending: sending || holds.length > 0 });
  const input: OneFieldInput<P> = { ...opened, text };
  const setInput = useCallback(({ text: words, ...at }: OneFieldInput<P>) => { setOpened(at); setText(words); }, [setText]);
  const [answer, setAnswer] = useState<{ result: SendResult; at: number } | null>(null);
  const pressed = useRef(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    fieldRef.current?.focus();
    return () => { mounted.current = false; };
  }, []);

  const first = holds[0];
  const mine = first && inputFor<P>(draftOf(first.id), origin, ctx);
  const { kept, take } = useUnclaimed(CREATE_LOCK, origin);
  const { draft: released, take: takeReleased } = useReleasedDraft(CREATE_LOCK, origin);
  useEffect(() => {
    if (first || !kept) return;
    const previous = inputFor<P>(kept.draft, origin, ctx);
    if (!previous || !take(kept)) return;
    setInput(kept.result.verdict === 'sent' ? { ...previous, text: '' } : previous);
    setAnswer({ result: kept.result, at: kept.at });
  }, [first, kept, take, origin, ctx, setInput]);
  useEffect(() => {
    const previous = inputFor<P>(released, origin, ctx);
    if (!first && previous && takeReleased()) setInput(previous);
  }, [first, released, takeReleased, origin, ctx, setInput]);

  const result = answer?.result;
  const ticket = result?.verdict === 'sent' ? result.ticket : undefined;
  const limits = useLimits(!ticket && !first);
  const until = answer ? waitUntil(answer.result, answer.at) : 0;
  const waiting = until > Date.now();
  useEffect(() => {
    if (!waiting) return;
    let id: ReturnType<typeof setTimeout>;
    const expire = () => {
      const left = until - Date.now();
      if (left <= 0) setAnswer(null);
      else id = setTimeout(expire, Math.min(left, 2_147_483_647));
    };
    expire();
    return () => clearTimeout(id);
  }, [waiting, until]);

  const shown = mine ?? input;
  const { draft, size, problem } = compose(shown.text, shown.place);
  const empty = problem === 'new.need.message';
  const field = result && fieldError(t, result);
  const issue = problem && !empty ? t(problem, { max: formatNumber(BODY_MAX) }) : field?.field === 'body' ? field.words : undefined;
  const busy = sending || (!!mine && !!first && !answerOwed(first));
  const locked = !!first || sending || !!ticket;
  const submit = async () => {
    if (pressed.current || locked || waiting || problem || !support || !can('account') || !alive(ctx)) return;
    pressed.current = true;
    setSending(true);
    setAnswer(null);
    try {
      const r = await sendCreate({ ...draft, [origin]: input });
      if (!mounted.current || !alive(ctx)) return keepAnswer(r);
      if (r.verdict === 'sent') setInput({ ...input, text: '' });
      // Unknown outcomes stay with the held attempt, including after closing and reopening this drawer.
      if (r.verdict !== 'unknown' && r.verdict !== 'held') setAnswer({ result: r, at: Date.now() });
    } finally {
      pressed.current = false;
      setSending(false);
    }
  };

  const access = result?.status === 401 ? 'signIn' : noAccessOf(result?.code, result?.status);
  const words = access ? t(`access.${access}`) : result && refusalWords(t, result, Date.now(), until);
  const duplicate = result?.verdict === 'duplicate' ? duplicateRefusal(result.data).ticketId : null;
  const elsewhere = !!first && !mine && !sending;
  const type = (text: string) => {
    setInput({ ...input, text });
    if (!waiting || result?.verdict === 'duplicate') setAnswer(null);
  };
  return {
    /** Where the shown text was written, and its length: for the words around the field. */
    place: shown.place,
    chars: size.chars,
    text: shown.text,
    dirty: !mine && !ticket && input.text !== '',
    blocked: locked || waiting || !!problem,
    unwritten: !locked && empty,
    first, mine, ticket, result, field, issue, busy, locked, words, duplicate, elsewhere, limits, fieldRef, type, submit,
  };
}

export interface OneFieldProps {
  form: ReturnType<typeof useOneField>;
  overlayId: string;
  /** Under this name the drawer remembers its width: each form its own. */
  resizeKey: string;
  title: string;
  subtitle?: string;
  label: string;
  placeholder?: string;
  /** The line under the field. */
  help: string;
  /** A note under the form. */
  note?: ReactNode;
  send: string;
  /** The title and the line once the ticket exists. */
  sentTitle: string;
  sent: string;
  /** Drawn on Bare metal: another part of Billing, the reservations or an opened server take the form away, so they ask
   *  first. While the request is being sent they don't wait: its answer finds the form again (useUnclaimed). */
  onMetal?: boolean;
  onClose: () => void;
}

export function OneField({ form, overlayId, resizeKey, title, subtitle, label, placeholder, help, note, send, sentTitle, sent, onMetal = false, onClose }: OneFieldProps) {
  const t = useStrings(strings);
  const { first, mine, ticket, result, field, busy, locked, words, duplicate, elsewhere } = form;
  const reason = form.unwritten ? t('new.need.message') : undefined;
  return (
    <Drawer
      isOpen
      overlayId={overlayId}
      resizeKey={resizeKey}
      size="sm"
      height="fit"
      title={ticket ? sentTitle : title}
      sign={onMetal ? 'server' : 'headset'}
      subtitle={ticket ? undefined : subtitle}
      why={ticket || subtitle ? undefined : t('new.context')}
      onOpenChange={(open) => { if (!open) onClose(); }}
      dirty={form.dirty}
      // On Support itself a ticket or New ticket opens on the same page: that counts as leaving too.
      guardParams={!onMetal ? LEAVES : busy ? NO_PARAMS : METAL_LEAVES}
      busy={busy}
      cancel={ticket ? t('server.done') : true}
      reason={reason}
      primary={ticket ? (
        <LinkButton variant="primary" href={links.ticket(ticket.id)}>{t('server.view')}</LinkButton>
      ) : elsewhere ? (
        <LinkButton href={links.newTicket}>{t('cmd.open')}</LinkButton>
      ) : first && !busy ? undefined : (
        <Button literal variant="primary" icon="send" busy={busy} isDisabled={form.blocked} disabledReason={reason} onPress={() => void form.submit()}>
          {send}
        </Button>
      )}
    >
      {ticket ? (
        <Band tone="ok">{sent}</Band>
      ) : (
        <Stack gap={3}>
          {mine && first && answerOwed(first) && <RequestAttempt key={first.id} held={first} />}
          {!first && result && (field?.field === 'body' ? (
            <ErrorDetails error={result.error} mode="button" />
          ) : (
            <OutcomeBanner
              kind={result.verdict === 'notSent' ? 'not_sent' : 'failed'}
              body={words ?? field?.words}
              error={result.error}
              attempt={result}
              actions={duplicate ? <LinkButton leaveDrawer size="sm" href={links.ticket(duplicate)}>{t('server.view')}</LinkButton> : undefined}
            />
          ))}
          <FormSection label={title}>
            <TextField
              inputRef={form.fieldRef}
              isRequired
              multiline
              rows={messageBoxRows(4, form.text)}
              label={label}
              placeholder={placeholder}
              value={form.text}
              isReadOnly={locked}
              onChange={form.type}
              description={help}
              errorMessage={form.issue}
              focusOnError
            />
            {note}
          </FormSection>
          {elsewhere ? <Band>{t('send.held')}</Band> : !first && result?.verdict !== 'quota' && <RequestLimits limits={form.limits.data} />}
        </Stack>
      )}
    </Drawer>
  );
}
