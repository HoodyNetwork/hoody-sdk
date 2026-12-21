// Bare metal's one-field form uses the same create, attempt and recovery as New ticket.
import { alive, can, type Ctx } from '@core';
import { Band, Button, Drawer, ErrorDetails, LinkButton, OutcomeBanner, RowNote, Stack, TextField, formatNumber, usePageLink, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { CREATE_LOCK, draftOf, keepAnswer, sendCreate, useHeld, useLimits, useReleasedDraft, useUnclaimed, type Draft, type SendResult } from '../data';
import { links } from '../links';
import { BODY_MAX, browsingCountry, duplicateRefusal, noAccessOf, quotaRefusal, serverRequest } from '../logic';
import strings from '../strings.en.json';
import { answerOwed } from './Attempt.pure';
import { RequestAttempt, RequestLimits } from './RequestStatus';
import { messageBoxRows } from './rows';
import { busyUntil, fieldError, refusalWords } from './words';

function inputFor(draft: Draft | undefined, ctx: Ctx) {
  const input = draft?.serverRequest;
  return input?.gen === ctx.gen && input.account === ctx.account ? input : undefined;
}

function waitUntil(result: SendResult, at: number) {
  if (result.verdict === 'busy') return busyUntil(result, at);
  if (result.verdict === 'quota') return at + (quotaRefusal(result.data).retryAfterS ?? 0) * 1000;
  if (result.verdict === 'duplicate') return at + (duplicateRefusal(result.data).retryAfterS ?? 0) * 1000;
  return at + (result.retryAfterMs ?? 0);
}

export function ServerRequest({ ctx, country, onClose }: { ctx: Ctx; country: string; onClose: () => void }) {
  const t = useStrings(strings);
  const support = usePageLink('support');
  const [input, setInput] = useState(() => ({ text: '', place: browsingCountry(t, country), account: ctx.account, gen: ctx.gen }));
  const [answer, setAnswer] = useState<{ result: SendResult; at: number } | null>(null);
  const [sending, setSending] = useState(false);
  const pressed = useRef(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    fieldRef.current?.focus();
    return () => { mounted.current = false; };
  }, []);

  const holds = useHeld(CREATE_LOCK);
  const first = holds[0];
  const own = first && inputFor(draftOf(first.id), ctx);
  const { kept, take } = useUnclaimed(CREATE_LOCK, 'serverRequest');
  const { draft: released, take: takeReleased } = useReleasedDraft(CREATE_LOCK, 'serverRequest');
  useEffect(() => {
    if (first || !kept) return;
    const previous = inputFor(kept.draft, ctx);
    if (!previous || !take(kept)) return;
    setInput(kept.result.verdict === 'sent' ? { ...previous, text: '' } : previous);
    setAnswer({ result: kept.result, at: kept.at });
  }, [first, kept, take, ctx]);
  useEffect(() => {
    const previous = inputFor(released, ctx);
    if (!first && previous && takeReleased()) setInput(previous);
  }, [first, released, takeReleased, ctx]);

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

  const shown = own ?? input;
  const { draft, size, problem } = serverRequest(shown.text, shown.place);
  const empty = problem === 'new.need.message';
  const field = result && fieldError(t, result);
  const issue = problem && !empty ? t(problem, { max: formatNumber(BODY_MAX) }) : field?.field === 'body' ? field.words : undefined;
  const busy = sending || (!!own && !!first && !answerOwed(first));
  const locked = !!first || sending || !!ticket;
  const reason = !locked && empty ? t('new.need.message') : undefined;
  const submit = async () => {
    if (pressed.current || locked || waiting || problem || !support || !can('account') || !alive(ctx)) return;
    pressed.current = true;
    setSending(true);
    setAnswer(null);
    try {
      const r = await sendCreate({ ...draft, serverRequest: input });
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
  const elsewhere = !!first && !own && !sending;
  return (
    <Drawer
      isOpen
      overlayId="support-server-request"
      resizeKey="support-server-request"
      size="sm"
      height="fit"
      title={ticket ? t('server.sent') : t('server.title')}
      subtitle={ticket ? undefined : t('server.subtitle')}
      onOpenChange={(open) => { if (!open) onClose(); }}
      dirty={!own && !ticket && input.text !== ''}
      busy={busy}
      cancel={ticket ? t('server.done') : true}
      reason={reason}
      primary={ticket ? (
        <LinkButton variant="primary" href={links.ticket(ticket.id)}>{t('server.view')}</LinkButton>
      ) : elsewhere ? (
        <LinkButton leaveDrawer={input.text !== ''} href={links.newTicket}>{t('cmd.open')}</LinkButton>
      ) : first && !busy ? undefined : (
        <Button variant="primary" icon="send" busy={busy} isDisabled={locked || waiting || !!problem} disabledReason={reason} onPress={() => void submit()}>
          {t('server.send')}
        </Button>
      )}
    >
      {ticket ? (
        <Band tone="ok">{t('server.reply')}</Band>
      ) : (
        <Stack gap={3}>
          {own && first && answerOwed(first) && <RequestAttempt key={first.id} held={first} />}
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
          <TextField
            inputRef={fieldRef}
            isRequired
            multiline
            rows={messageBoxRows(4, shown.text)}
            label={t('server.label')}
            placeholder={t('server.example')}
            value={shown.text}
            isReadOnly={locked}
            onChange={(text) => {
              setInput({ ...input, text });
              if (!waiting || result?.verdict === 'duplicate') setAnswer(null);
            }}
            description={t('field.help', { counter: t('field.counter', { n: formatNumber(size.chars) }), hint: t('field.hint') })}
            errorMessage={issue}
            focusOnError
          />
          {elsewhere ? <Band>{t('send.held')}</Band> : !first && result?.verdict !== 'quota' && <RequestLimits limits={limits.data} />}
          {shown.place && <RowNote>{t('server.browsing', { country: shown.place.label })}</RowNote>}
        </Stack>
      )}
    </Drawer>
  );
}
