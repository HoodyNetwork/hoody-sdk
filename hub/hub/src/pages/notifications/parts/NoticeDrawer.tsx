// One abuse notice in a drawer: its facts, the restriction line, what Hoody wrote and every
// message after it, and the reply box while the notice is open. It shows only the owner answer's fields.
//
// The reply (abuse.ts sendReply) is held in core before it leaves. While a reply of this notice may have gone through
// (a lost answer here, after a reload, in another tab of the account) the box offers only the pending banner: Check
// again re-reads the notice and settles nothing, Stop tracking (warned by the kit) frees only the hold shown, nothing is
// sent again. The banner follows the requested notice id, so it shows while the notice is loading or cannot be read.
// While this tab's own send waits for its answer the box is locked and Send reads busy, with no banner.
import { SubSection, Button, ConfirmDialog, Drawer, Facts, Form, InfoTip, LeaveGuard, Notice, OutcomeBanner, Row, RowNote, Stack, StatusLine, StatusPill, TextButton, TextField, When, formatDateTime, formatNumber, formatTime, useStrings, type Fact, type SectionState } from '@kit';
import { alive, capture, hostEnv, useCore, type HeldAttempt } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { checkReply, clearStopFailed, draftOf, sendReply, stopTracking, useAbuseNotice, useHeldReplies, useStopFailed, type ReplyResult } from '../abuse';
import { REPLY_MAX, REPLY_MAX_LINE, REPLY_MAX_LINES, refusalKey, repliesLeft, replyFits, replySize, type AbuseNoticeDetail, type AbuseStatus } from '../abuseLogic';
import strings from '../strings.en.json';
import { NoticeHead, NoticeThread, type ThreadMessage } from './noticeBits';
import { shortWhen } from './when';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** The status word and tone of a notice (open needs the owner's attention). */
export function NoticeStatus({ status }: { status: AbuseStatus }) {
  const t = useStrings(strings);
  return <StatusPill wrap tone={status === 'open' ? 'warn' : 'neutral'}>{t(status === 'open' ? 'an.status.open' : 'an.status.resolved')}</StatusPill>;
}

// The check's time in the Hub language (kit formatTime: "—" for a time that does not read).
const clock = (ms: number): string => formatTime(ms);

/** A name inside a sentence, isolated (FSI ... PDI) so a right-to-left name cannot reorder the words around it. */
const isolate = (s: string): string => `\u2068${s}\u2069`;

/** Not while this tab's own request is out: nothing is unknown yet. Another tab's send, a reload and a lost answer show it. */
const answerOwed = (h: HeldAttempt): boolean => h.inFlight !== 'here';

interface TalkProps {
  id: string | undefined;
  title: string | undefined;
  onClose: () => void;
  /** Under its row on the page, not in a window. */
  inline?: boolean;
}

export const NoticeDrawer = (p: Omit<TalkProps, 'inline'>) => <NoticeTalk {...p} />;

/** The notice, its messages and the reply box. */
export function NoticeTalk({ id, title, onClose, inline = false }: TalkProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const q = useAbuseNotice(id);
  const d = q.data;
  const state: SectionState = d
    ? { kind: 'ready' }
    : q.error || q.malformed
      ? { kind: 'failed', error: q.error ?? { code: 'MALFORMED_ANSWER' }, onRetry: () => void q.refetch() }
      : { kind: 'loading', rows: 6 };
  // The held reply is the requested notice's (its id), read or not: its banner shows while the notice is loading or
  // failed, the box only with a valid read.
  const reply = useReply(id ?? null, d);
  const [stopTarget, setStopTarget] = useState<HeldAttempt | null>(null);
  // A reply just sent is confirmed first, even the one that used up the limit (the limit sentence would read as a refusal).
  const closedNote = !d ? undefined : d.status !== 'open' ? undefined : reply.sent ? t('an.sent') : reply.left === 0 && !reply.locked ? t('an.err.limit') : undefined;
  // One reply of a notice is held at a time (its lock): the status row shows that one.
  const heldNow = reply.held[0];
  // Closing or switching notices (or losing the hold) closes any open Stop tracking confirm so it can never free another hold.
  useEffect(() => {
    setStopTarget(null);
  }, [id, heldNow?.id]);
  // Resolved notices with no held reply omit the Reply section entirely (Status fact says "Resolved · no more replies").
  const showReplySection = !!heldNow || (!!d && (reply.offered || !!closedNote));
  // What the last Check again (or a failed Stop tracking) found: its own status line, read aloud.
  const checkResult = reply.stopFailed
    ? t('an.held.stopFailed')
    : !reply.checked
      ? null
      : reply.checked.ok
        ? t('an.held.checked', { time: clock(reply.checked.at) })
        : t('an.held.readFailed', { time: clock(reply.checked.at) });
  const refusalWords = reply.refusalKey === 'an.err.resolved' ? t('an.err.resolved') : reply.refusalKey === 'an.err.limit' ? t('an.err.limit') : reply.refusalKey === 'an.err.gone' ? t('an.err.gone') : undefined;
  // Send reply shows once the box holds a reply: an empty box offers no Send, and no greyed button or hint line.
  // Under its row the button stands from the start and says what is missing; a window's foot shows it with the first word.
  const showSend = reply.offered && !reply.locked && (inline || !reply.needsText);
  const send = showSend ? (
    <Button variant="primary" icon="send" onPress={() => void reply.submit()} isDisabled={!reply.canSend} {...(reply.needsText ? { disabledReason: t('an.reply.first') } : {})} busy={reply.busy}>
      {t('an.reply.send')}
    </Button>
  ) : undefined;
  const frame = (children: ReactNode) => (inline ? (
    <>
      <LeaveGuard active={reply.dirty && !reply.sending} params={['sel']} />
      {children}
      {send && <Row gap={2}>{send}</Row>}
    </>
  ) : (
    <Drawer
      overlayId="notifications-notice"
      resizeKey="notifications-notice"
      isOpen={!!id}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={d?.title ?? title ?? t('an.drawerTitle')}
      subtitle={d?.about === 'mail' ? t('an.mail') : d?.serverLabel ? t('an.about', { server: isolate(d.serverLabel) }) : undefined}
      cancel={t('an.close')}
      dirty={reply.dirty}
      {...(reply.sending ? {} : { guardParams: ['sel'] })}
      busy={reply.sending}
      primary={send}
    >
      {children}
    </Drawer>
  ));
  return (
    <>
    {frame(<>
      {web ? (
        <>
          {/* The drawer's title names the notice, so its state and dates stand right under it, with no title of their own. */}
          {inline && d?.restriction === 'active' && <RowNote>{t(d.about === 'mail' ? 'an.mail.stays' : 'an.suspendedStays')}</RowNote>}
          {d && !inline && (
            <NoticeHead>
              <Facts items={factsOf(t, d, true)} layout="line" label={t('an.factsLabel')} />
              {d.restriction === 'active' && (
                <Notice level="warn" block>
                  <Row gap={2} wrap>
                    {t(d.about === 'mail' ? 'an.mail.pause' : 'an.f.restriction')}
                    {restrictionWords(t, 'active', d.about)}
                  </Row>
                </Notice>
              )}
            </NoticeHead>
          )}
          <SubSection id="notice" title={t('an.s.messages')} state={state}>
            {d && <NoticeThread label={t('an.s.messages')} messages={messagesOf(t, d)} />}
          </SubSection>
        </>
      ) : (
        <SubSection id="notice" title={t('an.s.notice')} state={state}>
          {/* Two facts to a row where the drawer has the room: a ruled row per fact pushed the messages and the reply box
              off an 80x24 screen. */}
          {d && <Facts items={factsOf(t, d, false)} layout="plain" columns={2} />}
          {d && <NoticeThread label={t('an.s.messages')} messages={messagesOf(t, d)} />}
        </SubSection>
      )}
      {showReplySection && (
        <SubSection id="notice-reply" title={t('an.s.reply')}>
          <Stack gap={3}>
          {
            heldNow ? (
              <Stack gap={2}>
                <Row gap={2} wrap>
                  <StatusPill tone="warn">{t('an.held.known')}</StatusPill>
                  <TextButton onPress={() => void reply.check(heldNow)} busy={reply.checking}>
                    {t('an.held.check')}
                  </TextButton>
                  {heldNow.inFlight !== 'elsewhere' && (
                    <TextButton onPress={() => setStopTarget(heldNow)}>
                      {t('forgetOne.button')}
                    </TextButton>
                  )}
                  <InfoTip
                    text={t(heldNow.inFlight === 'elsewhere' ? 'an.held.tipElsewhere' : 'an.held.tip')}
                    subject={t('an.held.details')}
                  />
                </Row>
                {checkResult && <StatusLine>{checkResult}</StatusLine>}
                {reply.shownText && (
                  <Facts layout="plain" items={[{ label: t('an.held.sentLabel'), value: reply.shownText }]} />
                )}
              </Stack>
            ) : reply.notSent ? (
              <OutcomeBanner kind="not_sent" body={t('an.notSent')} onDismiss={reply.clear} /* noDetails: nothing left the browser */ />
            ) : reply.refusal ? (
              <OutcomeBanner kind="failed" body={refusalWords} error={reply.refusal.error} attempt={reply.refusal} onDismiss={reply.clear} />
            ) : undefined
          }
          {!heldNow && closedNote && <Notice>{closedNote}</Notice>}
          {!heldNow && reply.offered && (
            <Form onSubmit={() => void reply.submit()} busy={reply.sending} locked={reply.locked}>
              <TextField
                // The part is titled "Reply" already: the box has its name for a screen reader and draws no second label.
                aria-label={t('an.reply.label')}
                multiline
                rows={4}
                value={reply.shownText}
                onChange={reply.setText}
                isReadOnly={reply.locked || reply.sending}
                keepRows={reply.busy}
                // With no label line the read-only state is said in the line under the box, which is always drawn, so no
                // row comes and goes when a send starts.
                description={(reply.locked || reply.sending ? `${t('an.reply.lockedWord')} ` : '') + t('an.reply.help', { n: formatNumber(reply.size), max: formatNumber(REPLY_MAX), left: reply.left, count: reply.left })}
                errorMessage={reply.fieldError}
                focusOnError
              />
            </Form>
          )}
          </Stack>
        </SubSection>
      )}
    </>)}
    <ConfirmDialog
      overlayId="notifications-notice-stop"
      isOpen={stopTarget !== null}
      onOpenChange={(o) => !o && setStopTarget(null)}
      title={t('an.held.stopTitle')}
      body={t('an.held.stopLine')}
      confirmLabel={t('an.held.stopConfirm')}
      tone="danger"
      onConfirm={() => {
        const target = stopTarget;
        setStopTarget(null);
        if (target) void reply.stop(target);
      }}
    />
    </>
  );
}

/** A time as the API sent it (short/relative with exact time on hover on web; full date-time on terminal where there is no hover), or 'not recorded' for null. */
const timeNode = (t: T, web: boolean) => (iso: string | null) =>
  iso ? (web ? <When at={iso} text={shortWhen(iso)} /> : formatDateTime(iso)) : t('an.timeUnknown');

/** The linked suspension (of a server) or pause (of the email): its state, and while it is active that resolving the notice does not
 *  lift it. */
const restrictionWords = (t: T, r: NonNullable<AbuseNoticeDetail['restriction']>, about: AbuseNoticeDetail['about']) => (
  <>
    <StatusPill tone={r === 'active' ? 'danger' : 'neutral'}>{t(r === 'active' ? 'an.r.active' : 'an.r.lifted')}</StatusPill>
    {r === 'active' && <RowNote>{t(about === 'mail' ? 'an.mail.stays' : 'an.restrictionMeta')}</RowNote>}
  </>
);

/** On the web an active suspension is its own strip under these, so it is no fact there. */
function factsOf(t: T, d: AbuseNoticeDetail, web: boolean): Fact[] {
  const when = timeNode(t, web);
  return [
    // A named server is in the drawer's own subtitle ("About n12"): the fact stays only to say a name was not kept.
    // A notice about the email has no server at all.
    ...(d.serverLabel === null && d.about === 'server' ? [{ label: t('an.f.server'), value: t('an.serverUnknown') }] : []),
    {
      label: t('an.f.status'),
      value: (
        <Row gap={2} wrap>
          <NoticeStatus status={d.status} />
          {d.status !== 'open' && <RowNote>{t('an.resolvedMeta')}</RowNote>}
        </Row>
      ),
    },
    { label: t('an.f.opened'), value: when(d.createdAt) },
    // Resolving a notice is its last update: the same time is not said twice.
    ...(d.resolvedAt && d.resolvedAt === d.updatedAt ? [] : [{ label: t('an.f.updated'), value: when(d.updatedAt) }]),
    ...(d.resolvedAt ? [{ label: t('an.f.resolved'), value: when(d.resolvedAt) }] : []),
    ...(d.restriction && !(web && d.restriction === 'active')
      ? [{ label: t(d.about === 'mail' ? 'an.mail.pause' : 'an.f.restriction'), value: <Row gap={2} wrap>{restrictionWords(t, d.restriction, d.about)}</Row> }]
      : []),
  ];
}

/** What Hoody wrote first, then every message, oldest first. */
function messagesOf(t: T, d: AbuseNoticeDetail): ThreadMessage[] {
  const when = (iso: string | null) => (iso ? formatDateTime(iso) : t('an.timeUnknown'));
  return [
    { id: 'notice-text', author: t('an.from.hoody'), at: d.createdAt, when: when(d.createdAt), text: d.userMessage },
    ...d.messages.map((m): ThreadMessage => ({ id: `seq-${m.seq}`, own: m.author !== 'admin', author: t(m.author === 'admin' ? 'an.from.hoody' : 'an.from.you'), at: m.createdAt, when: when(m.createdAt), text: m.body })),
  ];
}

/** The reply box's state: the held replies of this notice (this account), the draft, and the last answer. Everything is
 *  bound to the account and notice shown: a switch of either clears it, and an answer that comes back after one is
 *  dropped (each async step captures the core context and the shown key, and applies only while both still hold). */
function useReply(id: string | null, d: AbuseNoticeDetail | undefined) {
  const t = useStrings(strings);
  const account = useCore().account;
  const shownKey = `${account ?? ''}:${id ?? ''}`;
  const held = useHeldReplies(id);
  const [text, setTextRaw] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<ReplyResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<{ at: number; ok: boolean; hold: string } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // Another notice or another account: nothing of the last one stays, and its late answers are dropped.
  const shownFor = useRef(shownKey);
  useEffect(() => {
    if (shownFor.current === shownKey) return;
    shownFor.current = shownKey;
    setTextRaw('');
    setResult(null);
    setChecked(null);
    setSending(false);
    setChecking(false);
  }, [shownKey]);
  /** An async step started now applies its result only while the same account and notice are shown. */
  const bind = () => {
    const ctx = capture();
    const key = shownFor.current;
    return () => live.current && alive(ctx) && shownFor.current === key;
  };

  const first = held[0];
  const left = d ? repliesLeft(d) : 0;
  const size = replySize(text);
  const over = size.chars > REPLY_MAX || size.lines > REPLY_MAX_LINES;
  const refusal = result?.verdict === 'refused' ? result : null;
  const words = refusal ? refusalKey(refusal.code) : null;
  const textRefused = words === 'an.err.text';
  const offered = !!d && d.id === id && d.status === 'open' && (left > 0 || !!first);
  const canSend = offered && !first && !sending && left > 0 && replyFits(text);
  // The box is empty as the API stores it: Send reply is not offered (the other reasons show where they are).
  const needsText = offered && !first && !sending && left > 0 && size.chars === 0;

  const submit = async () => {
    if (!d || !canSend) return;
    const still = bind();
    setSending(true);
    setResult(null);
    setChecked(null);
    try {
      const r = await sendReply(d.id, text);
      if (!still()) return;
      if (r.verdict === 'sent') setTextRaw('');
      setResult(r);
    } finally {
      if (still()) setSending(false);
    }
  };
  const check = async (h: HeldAttempt) => {
    const still = bind();
    setChecking(true);
    clearStopFailed(h.id);
    try {
      const c = await checkReply(h);
      if (still()) setChecked({ ...c, hold: h.id });
    } finally {
      if (still()) setChecking(false);
    }
  };
  /** Stop tracking runs outside the view (abuse.ts): until core answers the hold stays listed and the box locked, here
   *  and in any view opened meanwhile. */
  const stop = async (h: HeldAttempt) => {
    const still = bind();
    setChecked(null);
    // Freed: the text it was sent with goes too, so the unlocked box never offers to post it again.
    if ((await stopTracking(h)) === 'freed' && still()) setTextRaw('');
  };

  const shown = held.filter(answerOwed);
  const stopFailedShown = useStopFailed(shown[0]?.id);
  const forShown = (holdId: string | null | undefined) => !!holdId && holdId === shown[0]?.id;
  return {
    held: shown,
    notSent: result?.verdict === 'notSent' && result.code !== 'HELD',
    refusal: refusal && !textRefused ? refusal : null,
    refusalKey: words,
    sent: result?.verdict === 'sent',
    clear: () => setResult(null),
    offered,
    canSend,
    needsText,
    busy: sending || held.some((h) => !answerOwed(h)),
    sending,
    /** An unsent draft: closing the drawer asks first. A held reply's text is not a draft (it went, or may have). */
    dirty: !first && !sending && text.trim() !== '',
    locked: !!first,
    left,
    size: size.chars,
    shownText: first ? (draftOf(first.id) ?? text) : text,
    fieldError: textRefused
      ? t('an.err.text')
      : over
        ? t('an.err.tooLong', { max: formatNumber(REPLY_MAX) })
        : size.longestLine > REPLY_MAX_LINE
          ? t('an.err.lineTooLong', { max: formatNumber(REPLY_MAX_LINE) })
          : undefined,
    setText: (v: string) => {
      setTextRaw(v);
      if (textRefused) setResult(null);
      if (result?.verdict === 'sent') setResult(null);
    },
    submit,
    check,
    stop,
    checking,
    /** Only the shown hold's own check and stop answers show. */
    checked: checked && forShown(checked.hold) ? checked : null,
    stopFailed: stopFailedShown,
  };
}
