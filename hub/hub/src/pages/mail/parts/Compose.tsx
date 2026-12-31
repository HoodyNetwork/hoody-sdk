// Compose, reply and forward in one drawer (new=1, reply=<mb>/<mid>[/all], fwd=<mb>/<mid>). Plain text in v1. The From
// list is own and shared (edit level) mailboxes and their aliases; an owner whose mailbox carries its subdomain, or a
// custom domain's catch-all, may also send as any name on it (checked by the send-From check). A reply or forward goes from the mailbox the email is in.
// A reply shows the From the server will use (the owner may pick another address of the mailbox) and every address it goes to, worked
// out as the server works them out (To: the Reply-To or sender first; Reply all: the other To and Cc addresses, never the mailbox's own).
// One press sends once with its own key; an answer that never came is held: Check again reads the send by that key,
// and Send again (same key) can never send twice. Files are staged on the mailbox they will go from: a change of
// mailbox deletes them and says so beside Attach files (attach them again), and closing without sending deletes them.
import { hostEnv, uploadApi } from '@core';
import {
  AddressListField, Band, Beside, Button, Disclosure, Drawer, Facts, FileButton, FormSection, InfoTip, ItemList, Outcome, PageLinkTo, Row, Stack, SettingSwitch, TextField, formatBytes,
  formatDateTime, isMailAddress, keepUnits, showToast, useContainerNarrow, useDrawerParam, useSearchParam, useStrings, type ItemProps, type Translate,
  IconButton, formatNumber, formatShortDateTime, Icon,
} from '@kit';
import { Select } from './Choose';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SEND_FAILED, source, useAllPages, useWrite, type ForwardVars, type ReplyVars, type SendVars, type WriteResult } from '../data';
import {
  blockedKey, capScope, capStillHit, catchAllArrival, composeMailbox, encodedSize, forwardSubject, newKey, outsideHoody, plainAddress, replyRecipients, replySubject, sendingMode, sendUnknown, unsubscribeLocked, type Address, type AiFilter, type Domain, type FromVerdict, type MessageDetail, type Send,
  replyKey, sayableAddress, sendRoom, shownFileName, type DailyCapHit, type SendAnswer, type SendFound, type SendState,
  actorLimitsApply, capAfterRead, freeServerSends, heldEverywhere, heldFor,
} from '../logic';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { links as supportLinks } from '../../support/links';
import { useNewMailbox } from './beside';
import { manageOff, sendOff } from './access.pure';
import { useIsWide } from './Inbox';
import { Surface } from '@kit/look';
import { holds, tells } from '@kit/tells';
import dock from './Inbox.module.css';
import { FreeServerButton, HeldWrites, NEW_PARAM, pauseWords, receiveOnlyText, refusalText, roleAllows, sharedToSendFrom, tell, useFreeServerWay, useMailCtx, when } from './common';
import s from './Compose.module.css';
import { UpgradeButton, useUpgrade } from './upgrade';

/** The reply's window says that its head is the one line; the writing window, that a notice takes room (Inbox.module.css). */
const tellsLine = tells('data-with-line', 'section');
const holdsAlert = holds('data-with-alert', "[data-drawer-body] [data-acts][role='alert']", ['role', 'data-acts']);

interface Upload {
  readonly id: string;
  /** The mailbox it was staged on: it can only go out from there. */
  readonly mb: string;
  readonly name: string;
  readonly size: number;
}

/** The words for a send that went, by the state it is in now (none known: accepted, see Sent). */
const wentText = (state: SendState | null) =>
  state === 'sent' ? 'compose.sentSent' : state === 'held' ? 'compose.sentHeld' : state === 'queued' || state === 'deferred' || state === 'submitting' ? 'compose.sentQueued' : 'compose.sentUnread';
/** Says a send that went, in the state it is in now: one that waits for the person or did not reach everyone is no success. */
const sayWent = (t: Translate<typeof strings>, id: string, state: SendState | null): void => {
  showToast({
    id, tone: state === 'held' || state === 'bounced' || state === 'partially_failed' ? 'warn' : 'ok',
    title: t(wentText(state)) /* noDetails: the send was accepted; this says in which state */,
  });
};
/** The draft a held send was locked under. */
const draftOf = (identity: unknown): unknown => (identity as { draft?: unknown } | null | undefined)?.draft;

/** The reply's audience is shown, never edited. */
const noChange = (): void => {};

/** Who stopped a send, from its block reason (`<by>:<reason_code>`; a bare code or none: not known). The API's own code
 *  is never shown: the band says who stopped it, in words. */
const blockedBy = (reason: string | null | undefined): 'presend_hook' | 'ai_filter' | 'policy' | 'other' => {
  const by = reason && reason.includes(':') ? reason.slice(0, reason.indexOf(':')) : '';
  return by === 'presend_hook' || by === 'ai_filter' || by === 'policy' ? by : 'other';
};
/** The words for a reply refused for an address: the address named when the Hub kept it and it can sit in a sentence (no
 *  bidi control), else the same words without it. */
const refusedWords = (t: Translate<typeof strings>, x: { address: string | null; other: boolean }): string => (x.address !== null && sayableAddress(x.address)
  ? t(x.other ? 'compose.replyRefusedOther' : 'compose.replyRefusedSender', { address: x.address })
  : t(x.other ? 'compose.replyRefusedOtherAny' : 'compose.replyRefusedSenderAny'));

/** The band's words for a send blocked for a reason other than the AI filter's allowance. */
const blockedWords = (t: Translate<typeof strings>, by: ReturnType<typeof blockedBy>): string =>
  by === 'presend_hook' ? t('compose.blocked.presend_hook')
  : by === 'ai_filter' ? t('compose.blocked.ai_filter')
  : by === 'policy' ? t('compose.blocked.policy')
  : t('compose.blocked.other');

/** A reply or forward that went: what the reader shows as the conversation's last email until the conversation's own
 *  read has it (the same send id). */
export interface SentReply {
  readonly mode: 'reply' | 'forward';
  /** The email it answers (`<mailbox>/<message>`). */
  readonly target: string;
  readonly sendId: string | null;
  readonly state: SendState | null;
  readonly to: readonly string[];
  readonly text: string;
  /** How many files went with it. */
  readonly files: number;
  readonly at: number;
}

/** The page's three sends and the draft on screen, shared by the compose drawer and the reader's inline reply, so a
 *  send that may have gone through keeps one band and one check wherever its draft was written. */
interface ComposeWrites {
  readonly send: SendWrite<SendVars>;
  readonly rep: SendWrite<ReplyVars>;
  readonly fw: SendWrite<ForwardVars>;
  /** The draft on screen: a check of that draft is said by its form, any other by the page. */
  readonly openDraft: { current: string | null };
  /** Which form is on screen now (its mode), or null: the page's held band stands aside only for a form that shows. */
  readonly shown: 'new' | 'reply' | 'forward' | null;
  readonly setShown: (mode: 'new' | 'reply' | 'forward' | null) => void;
  /** The conversation the reader shows (each email's `<mailbox>/<message>`) and the open one, or null while none is. */
  readonly convo: ReaderConvo | null;
  readonly setConvo: (c: ReaderConvo | null) => void;
  /** The last reply or forward target written inline: once its email is no longer the open one, its form is closed. */
  readonly lastInline: { current: string | null };
  /** Replies and forwards that went from the reader, newest last, until the conversation's read has them. */
  readonly sent: readonly SentReply[];
  readonly addSent: (s: SentReply) => void;
  /** The sends (Reader `sendMark`) the reader has brought into view once: never again, on any later visit. */
  readonly revealed: Set<string>;
  /** When the reader first saw each send (Reader `sendMark`) as sent: its "Sent" is said for a moment from then, once
   *  per page visit, not again each time its card mounts. */
  readonly wentSeen: Map<string, number>;
  /** Words the next reply to `target` starts with (a Bot's answer the person wants to check and send). */
  readonly start: { current: { target: string; text: string } | null };
}
const ComposeWritesContext = createContext<ComposeWrites | null>(null);
// A provider by name: the page's static checks follow its children as the page's own.
const ComposeWritesProvider = ComposeWritesContext.Provider;

/** The search values whose change leaves an inline form (another conversation, another email of it). */
const INLINE_GUARD = ['sel', 'm'] as const;
/** The search value that keeps the side drawer's form open, for a reply and a forward (a new email's: NEW_PARAM): an
 *  address of this same page without it (the command palette's "Email") takes the form away. */
const REPLY_PARAM = ['reply'] as const;
const FORWARD_PARAM = ['fwd'] as const;

/** The reader's conversation, as ComposeHost needs it to place a reply. */
export interface ReaderConvo {
  readonly keys: ReadonlySet<string>;
  readonly active: string;
}

/** Holds the page's sends for the compose drawer and the reader's inline reply (view.tsx wraps the whole page in it). */
export function ComposeScope({ children }: { children: ReactNode }) {
  const send = useWrite<SendVars, SendAnswer | null>('send');
  const rep = useWrite<ReplyVars, SendAnswer | null>('reply');
  const fw = useWrite<ForwardVars, SendAnswer | null>('forward');
  const openDraft = useRef<string | null>(null);
  const lastInline = useRef<string | null>(null);
  const revealed = useRef(new Set<string>()).current;
  const wentSeen = useRef(new Map<string, number>()).current;
  const start = useRef<{ target: string; text: string } | null>(null);
  const [shown, setShown] = useState<'new' | 'reply' | 'forward' | null>(null);
  const [convo, setConvo] = useState<ReaderConvo | null>(null);
  const [sent, setSent] = useState<readonly SentReply[]>([]);
  const value = useMemo<ComposeWrites>(() => ({
    send, rep, fw, openDraft, shown, setShown, convo, setConvo, lastInline, sent, revealed, wentSeen, start,
    // The page keeps the last few: a long session never piles them up.
    addSent: (x: SentReply) => setSent((list) => [...list, x].slice(-20)),
  }), [send, rep, fw, shown, convo, sent, revealed, wentSeen]);
  return <ComposeWritesProvider value={value}>{children}</ComposeWritesProvider>;
}

/** The page's sends and the reader's sent replies (null outside ComposeScope). */
export function useComposeWrites(): ComposeWrites | null {
  return useContext(ComposeWritesContext);
}

/** Whether a reply or forward is written in the reader, under its conversation (a browser page with an email open on
 *  the mail screen), rather than in the side drawer (no email open: a link to `?reply=` alone; the terminal). */
export function replyInline(onMail: boolean, sel: string | undefined): boolean {
  return onMail && sel !== undefined && hostEnv().browserPage === true;
}

/** The email a `?reply=` / `?fwd=` value answers, as `<mailbox>/<message>` (a Reply all adds `/all`). */
export function answeredKey(target: string | undefined): string | null {
  if (!target) return null;
  const parts = target.split('/');
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null;
}

/** The compose drawer and the held-send bands. `onMail`: the mail screen, whose new=1 is Compose (other screens use new= for their own drawers). */
export function ComposeHost({ onMail }: { onMail: boolean }) {
  const w = useContext(ComposeWritesContext);
  const [isNew, , closeNew] = useDrawerParam('new');
  const [reply, , closeReply] = useDrawerParam('reply');
  const [fwd, , closeFwd] = useDrawerParam('fwd');
  const [sel] = useSearchParam('sel');
  const mode = !onMail ? null : reply ? 'reply' : fwd ? 'forward' : isNew === '1' ? 'new' : null;
  const key = answeredKey(reply ?? fwd);
  const convo = w?.convo ?? null;
  // A reply or forward to the email open in the reader is written there (InlineReply); while the conversation is still
  // read it waits for it. A link to another email (not the open one) keeps the drawer, as does Compose.
  const inline = (mode === 'reply' || mode === 'forward') && replyInline(onMail, sel) && (convo === null || key === convo.active);
  // A form that was written inline and whose email is no longer the open one (another email or conversation picked,
  // after its Discard question when it held something): closed, never reopened as a drawer.
  const stale = (mode === 'reply' || mode === 'forward') && replyInline(onMail, sel) && convo !== null && key !== convo.active && w?.lastInline.current === (reply ?? fwd);
  const close = () => (reply ? closeReply() : fwd ? closeFwd() : closeNew());
  useEffect(() => {
    if (stale) close();
  }, [stale]); // eslint-disable-line react-hooks/exhaustive-deps -- once it goes stale
  if (!w) return null;
  const { send, rep, fw, openDraft } = w;
  // A new email stays open in its own window while an answer is written under an email.
  const drawer = inline || stale ? (onMail && isNew === '1' && hostEnv().browserPage === true ? 'new' as const : null) : mode;
  // The band stands aside while the form of its kind is on screen (the drawer's at once; the reader's once it shows).
  const open = (m: 'new' | 'reply' | 'forward') => drawer === m || (drawer === null && w.shown === m);
  return (
    <>
      <HeldSends write={send} open={open('new')} openDraft={openDraft} />
      <HeldSends write={rep} open={open('reply')} openDraft={openDraft} />
      <HeldSends write={fw} open={open('forward')} openDraft={openDraft} />
      {drawer && <Compose key={`${drawer}:${drawer === 'new' ? '' : reply ?? fwd ?? ''}`} mode={drawer} target={drawer === 'new' ? undefined : reply ?? fwd} writes={{ send, rep, fw }} onClose={drawer === 'new' ? closeNew : close} openDraft={openDraft} onShown={w.setShown} />}
    </>
  );
}

/** The reply or forward to the reader's open email `email` (`<mailbox>/<message>`), written under its conversation
 *  (replyInline): the same form as the drawer's, drawn as a card at the end of the conversation. `onSent`: a reply went
 *  (kept in the page's sent list, which the reader shows as the conversation's last email). */
export function InlineReply({ email, shows, onSent, returnFocus }: {
  email: string; shows: boolean; onSent?: (sent: SentReply) => void;
  /** Where focus goes when the form closes and the button that opened it is gone (the reader's answers). */
  returnFocus?: () => HTMLElement | undefined;
}) {
  const w = useContext(ComposeWritesContext);
  const [reply, , closeReply] = useDrawerParam('reply');
  const [fwd, , closeFwd] = useDrawerParam('fwd');
  const [sel] = useSearchParam('sel');
  const mode = reply ? 'reply' : fwd ? 'forward' : null;
  const target = reply ?? fwd;
  // A Bot's words are for the one reply they were opened for: closed, the next reply starts empty again.
  useEffect(() => {
    if (mode === null && w) w.start.current = null;
  }, [mode, w]);
  if (!w || mode === null || !replyInline(true, sel) || answeredKey(target) !== email) return null;
  return (
    <Compose
      key={`${mode}:${target ?? ''}`}
      inline
      startText={mode === 'reply' && w.start.current?.target === target ? w.start.current?.text : undefined}
      mode={mode}
      target={target}
      writes={{ send: w.send, rep: w.rep, fw: w.fw }}
      onClose={reply ? closeReply : closeFwd}
      {...(returnFocus ? { returnFocus } : {})}
      openDraft={w.openDraft}
      onShown={(shown) => {
        w.setShown(shown);
        if (shown) w.lastInline.current = target ?? null;
      }}
      // `shows`: the reader shows a sent reply as the conversation's last email (a conversation, not one email alone).
      {...(shows ? {
        onSent: (x: SentReply) => {
          w.addSent(x);
          onSent?.(x);
        },
      } : {})}
    />
  );
}

/** Whether the reader's open email has its reply or forward written under it now (InlineReply would draw it). */
export function useInlineAnswer(email: string): boolean {
  const [reply] = useDrawerParam('reply');
  const [fwd] = useDrawerParam('fwd');
  const [sel] = useSearchParam('sel');
  return (reply !== undefined || fwd !== undefined) && replyInline(true, sel) && answeredKey(reply ?? fwd) === email;
}

type SendWrite<V> = ReturnType<typeof useWrite<V, SendAnswer | null>>;

/** The page's band for each send that may have gone through: Check again reads it by its key. What it found is said
 *  once per check (the open drawer says its own draft's): the state it is in, never sent, or not sent, so the person
 *  knows to write it again. */
function HeldSends({ write, open, openDraft }: { write: SendWrite<never>; open: boolean; openDraft: { current: string | null } }) {
  const t = useStrings(strings);
  const said = useRef<number | null>(null);
  useEffect(() => {
    const lc = write.lastCheck;
    if (lc === null || said.current === lc.seq) return;
    said.current = lc.seq;
    if (open && lc.draft !== null && lc.draft === openDraft.current) return;
    if (lc.verdict === 'applied' && lc.state !== null && SEND_FAILED.has(lc.state)) {
      showToast({ id: 'mail-send-failed', tone: 'warn', title: t('held.sendFailed', { state: t(`send.state.${lc.state}`) }) /* noDetails: a read found the send in a state that never went out */ });
    } else if (lc.verdict === 'applied') {
      // Accepted is not sent: one that waits, moves or bounced is said in its own state, as the open drawer says it.
      if (lc.state !== 'sent') sayWent(t, 'mail-send-proved', lc.state);
      else showToast({ id: 'mail-send-proved', tone: 'ok', title: t('held.sentProved') /* noDetails: a read found the send; nothing failed */ });
    } else {
      showToast({ id: 'mail-send-missing', tone: 'warn', title: t('held.notSent') /* noDetails: a read found no send with this key; nothing to show but that */ });
    }
  }, [write.lastCheck, open, openDraft, t]);
  // With its drawer open the band is the drawer's own; shown once, never twice.
  return open ? null : <HeldWrites write={write} text={t('held.send')} overlay="mail-send-held" />;
}

/** `inline`: drawn as a card under the open conversation (InlineReply), else the side drawer. `onShown`: told when the
 *  form shows and goes. `onSent`: a reply or forward went (with what it carried); inline, the reader shows it at once as
 *  the conversation's last email, which says its state, so no toast says it again. `returnFocus`: the Drawer's, where
 *  focus goes on close once the opener is gone. */
function Compose({ mode, target, writes, onClose, openDraft, inline = false, onShown, onSent, returnFocus, startText }: {
  mode: 'new' | 'reply' | 'forward'; target: string | undefined; onClose: () => void;
  writes: { send: SendWrite<SendVars>; rep: SendWrite<ReplyVars>; fw: SendWrite<ForwardVars> };
  openDraft: { current: string | null };
  inline?: boolean;
  startText?: string | undefined;
  onShown?: (mode: 'new' | 'reply' | 'forward' | null) => void;
  onSent?: (sent: SentReply) => void;
  returnFocus?: () => HTMLElement | undefined;
}) {
  const t = useStrings(strings);
  const roomy = useIsWide(760);
  const [large, setLarge] = useState(false);
  const [addrOpen, setAddrOpen] = useState(false);
  const ctx = useMailCtx();
  // The text box: ten rows in the side panel; under a conversation five (four where the page is narrower than 480 px,
  // the width the reader's column narrows at), so the form's Send and the email it answers stay near (the box still
  // grows by hand).
  const narrow = useContainerNarrow(480);
  // A ready answer stands there whole: it is read before it is sent.
  const readyRows = startText ? startText.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / (narrow ? 38 : 64))), 0) : 0;
  const textRows = inline ? Math.min(16, Math.max(narrow ? 4 : 5, readyRows)) : 10;
  useEffect(() => {
    onShown?.(mode);
    return () => onShown?.(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the form shows and goes
  const parts = (target ?? '').split('/');
  const srcRef = target ? { mb: parts[0] ?? '', mid: parts[1] ?? '' } : null;
  // A reply to all can turn into a reply to the sender alone, in place (the text stays), when the API's audience for it
  // cannot be shown here.
  const [all, setAll] = useState(parts[2] === 'all');
  const src = source.useQuery<MessageDetail, { mb: string; mid: string }>('message', srcRef ?? { mb: '', mid: '' }, { enabled: srcRef !== null });
  const usable = (ctx.mailboxes ?? []).filter((m) => m.state === 'active' && roleAllows(m.role, 'edit'));
  // Every custom domain, past the first page too.
  const customs = useAllPages<Domain, undefined>('domains', undefined);
  const draft = useRef(newKey()).current;
  // A reply or forward goes from the mailbox the email is in; only a new email picks one: the account's default when
  // it can send from it, else the one marked default, else the first that can (composeMailbox). Kept only once the
  // account read has answered, so a later answer still names the default; a pick of the person's own always stays (an
  // upload is staged on it). With no account read and several mailboxes, the From field asks.
  const fixedMb = mode !== 'new' && srcRef ? srcRef.mb : null;
  const firstPick = composeMailbox(usable, { realmLimited: ctx.realmLimited, account: ctx.account, accountFailed: ctx.accountFailed === true });
  const firstMb = firstPick.id;
  const [mbPicked, setMb] = useState<string | undefined>(undefined);
  const mb = fixedMb ?? (mbPicked !== undefined && usable.some((m) => m.id === mbPicked) ? mbPicked : firstMb);
  useEffect(() => {
    if (fixedMb === null && mbPicked === undefined && firstPick.settled && mb !== undefined) setMb(mb);
  }, [fixedMb, mbPicked, mb, firstPick.settled]);
  // Every active alias of the sending mailbox, past the first page too. A reply reads all of the mailbox's addresses: the
  // reply-all audience leaves out every one of them, and the From list offers the main address beside the aliases. A new
  // email reads the active aliases of every mailbox: From lists each mailbox's aliases, and picking one moves the draft
  // to its mailbox.
  const aliases = useAllPages<Address, { mailbox?: string; kind?: 'alias'; state?: 'active' }>(
    'addresses', mode === 'reply' ? { mailbox: mb ?? '' } : mode === 'new' ? { kind: 'alias', state: 'active' } : { mailbox: mb ?? '', kind: 'alias', state: 'active' },
  );
  const aliasesOf = aliases.data;
  const [from, setFrom] = useState<string>('mailbox');
  // Cc and Bcc open on demand (and stay open while they hold an address).
  const [ccOpen, setCcOpen] = useState(false);
  const [bccOpen, setBccOpen] = useState(false);
  const [anyName, setAnyName] = useState('');
  const [to, setTo] = useState<string[]>([]);
  const [cc, setCc] = useState<string[]>([]);
  const [bcc, setBcc] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState(startText ?? '');
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [signature, setSignature] = useState(true);
  const [unsub, setUnsub] = useState(false);
  // Text typed in To, Cc or Bcc that is not a chip yet: unsaved input, so a close asks first (the field says only whether
  // there is some, never the text).
  const [pend, setPend] = useState({ to: false, cc: false, bcc: false });
  // The valid addresses typed in To, Cc or Bcc and not a chip yet: they count and go like the chips (a person who typed
  // one address and pressed Send meant it).
  const [typed, setTyped] = useState<{ to: readonly string[]; cc: readonly string[]; bcc: readonly string[] }>({ to: [], cc: [], bcc: [] });
  const withTyped = (list: readonly string[], more: readonly string[]): string[] => [...list, ...more.filter((a) => !list.some((x) => x.toLowerCase() === a.toLowerCase()))];
  // Typed text in To, Cc or Bcc that is not an address (not a chip yet): Send names it to fix, never "add a recipient"
  // beside text the person can see in the field.
  const [typedBad, setTypedBad] = useState<{ to: readonly string[]; cc: readonly string[]; bcc: readonly string[] }>({ to: [], cc: [], bcc: [] });
  const toAll = withTyped(to, typed.to);
  const ccAll = withTyped(cc, typed.cc);
  const bccAll = withTyped(bcc, typed.bcc);
  // What went wrong with a file (refused, too big, dropped by a change of mailbox): said beside Attach files, never as
  // the send's own answer.
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The recipient field the API could not take an address in (an unusual character, say): said next to that field
  // until it changes or Send is pressed again.
  const [rcptRefused, setRcptRefused] = useState<'to' | 'cc' | 'bcc' | null>(null);
  const changedRcpt = (field: 'to' | 'cc' | 'bcc') => setRcptRefused((f) => (f === field ? null : f));
  // A reply the API refused for an address it carried over from the email: that address when the answer named one the
  // Hub keeps (else null), and whether it is someone other than the sender (then a reply to all can go to the sender).
  const [replyRefused, setReplyRefused] = useState<{ address: string | null; other: boolean } | null>(null);
  const usage = ctx.usage;
  // A reply or forward shows the subject it will carry (the server writes it): it is no edit of the person's.
  const srcSubject = mode === 'reply' && src.data ? replySubject(src.data.subject) : mode === 'forward' && src.data ? forwardSubject(src.data.subject) : '';
  const box = (ctx.mailboxes ?? []).find((m) => m.id === mb && m.state === 'active' && roleAllows(m.role, 'edit'));
  // What is checked here, by whose plan (the API checks all of it again, the owner's plan included, and stays the
  // authority where the person cannot see the owner's plan):
  //   - the person's own sending mode and holds: on every mailbox, a shared one included;
  //   - the person's own daily account count and recipient ceiling: on their own mailbox, and on a shared one while
  //     their own plan is one the API charges as well (actorLimits);
  //   - the mailbox's own daily count, and the size and storage ceilings: only on the person's own mailbox (the owner's
  //     plan is not told to an editor).
  const ownPlan = box === undefined || box.role === 'owner';
  const actorLimits = actorLimitsApply(usage, box?.role);
  const smode = sendingMode(usage);
  const replyOnly = smode === 'reply_only';
  // The person's own hold on this From (heldFor: a shared mailbox is not stopped by their own low-pool pause), and
  // whether it stops every From they could pick (then From is locked too).
  const planHeld = heldFor(usage, box?.role);
  const heldAll = heldEverywhere(usage, sharedToSendFrom(ctx.mailboxes));
  const freeWay = useFreeServerWay();
  const maxRcpt = usage?.items.get('recipients_per_message')?.max ?? 50;
  const maxMb = usage?.items.get('max_message_size_mb')?.max ?? 25;
  const maxBytes = maxMb * 1024 * 1024;
  const sends = usage?.items.get('sends_per_account_per_day');
  // A reply-all never counts or shows the mailbox's own addresses (the reply does not go to them). The address the email
  // arrived at is left out too, in its plain form, only when it is a name on the account's own subdomain or on one of its
  // catch-all custom domains (a catch-all name is no stored address: the API names it); any other stays, as before.
  const deliveredTo = mode === 'reply' ? catchAllArrival(src.data?.deliveredTo, { subdomains: [ctx.account?.subdomain?.domainName, box?.subdomain?.domainName], domains: customs.data }) : null;
  const ownAddrs = useMemo(
    () => new Set([box?.address ?? '', ...(aliasesOf ?? []).map((a) => a.address), ...(deliveredTo ? [deliveredTo] : [])].filter(Boolean).map((a) => a.toLowerCase())),
    [box?.address, aliasesOf, deliveredTo],
  );
  // A reply goes to exactly what is shown: the audience is worked out here as the server works it out, never kept apart.
  const audience = useMemo(() => (mode === 'reply' && src.data ? replyRecipients(src.data, { all, replyOnly, own: ownAddrs }) : null), [mode, src.data, all, replyOnly, ownAddrs]);
  // The audience the API answered, once a reply to all named another one (MAIL_REPLY_RECIPIENTS_CHANGED): shown in
  // place of the worked-out one, and the next press is checked against it.
  const [apiAudience, setApiAudience] = useState<{ to: readonly string[]; cc: readonly string[] } | null>(null);
  const toShown = mode === 'reply' ? (apiAudience?.to ?? audience?.to ?? []) : toAll;
  const ccShown = mode === 'reply' ? (apiAudience?.cc ?? audience?.cc ?? []) : ccAll;
  // A reply that goes to the email's Reply-To, not to its sender: a line under To says why (the sender asked for it).
  // Only while the To shown starts with that address (an audience the API named instead has its own reasons), and never
  // under reply-only sending (the reply then goes to the sender). A Reply-To of only spaces is none.
  const replyToRaw = mode === 'reply' ? (src.data?.replyTo ?? '').trim() : '';
  const replyTo = replyToRaw === '' ? null : replyToRaw;
  const replyToWhy = replyTo !== null && !replyOnly && src.data !== undefined && plainAddress(replyTo) !== plainAddress(src.data.from)
    && (toShown[0] ?? '').trim().toLowerCase() === replyTo.trim().toLowerCase();
  // An address in both To and Cc (or Bcc) gets one copy: it counts once toward the limit.
  const nRcpt = new Set([...toShown, ...ccShown, ...bccAll].map((a) => a.toLowerCase())).size;
  // The API named another audience it could not hand over whole (an address the Hub cannot show): a reply to all offers
  // a reply to the sender alone instead.
  const [rcptUnshown, setRcptUnshown] = useState(false);
  // The From a reply uses: the server's own answer (`reply_from`); an older API gives none, and then the main address is
  // named and sent, so what is shown is what goes.
  const replyFrom = mode === 'reply' ? src.data?.replyFrom : undefined;
  // A From refused as changed (409) that the fresh read still names: the server's From for this audience (a Reply all
  // with someone outside Hoody) is not the plain reply's the read tells, so the person picks the address to send from.
  const [refusedFrom, setRefusedFrom] = useState<string | null>(null);
  const [mustPick, setMustPick] = useState(false);
  // The server could not work out the reply's From (or cannot tell it for this audience): none is offered, the person
  // picks one of the mailbox's addresses.
  const fromUnknown = mode === 'reply' && (src.data?.replyFromUnavailable === true || mustPick);
  const mainRow = (aliasesOf ?? []).find((a) => a.kind === 'primary' && a.mailboxId === mb);
  const fallbackFrom = mode === 'reply' && src.data !== undefined && !replyFrom && !fromUnknown;
  // The server's From changed since the reply opened (refused 409): its band stands above From until From is picked or
  // the reply is sent again, and Send waits while the email is read again.
  const [fromChanged, setFromChanged] = useState(0);
  // The address the refused press named (expect_from): the band says what the From changed from (none known: it says only
  // that it changed).
  const [fromOld, setFromOld] = useState<string | null>(null);
  const [fromRefresh, setFromRefresh] = useState(false);
  // A send refused for a daily count (the account's or the mailbox's): Send stays off at once for that mailbox, that day
  // and as many recipients or more, before the fresh count is read.
  // `owned`: it went from the person's own mailbox; `actorLimits`: their own counts applied to it (capAfterRead).
  const [capFact, setCapFact] = useState<(DailyCapHit & { readonly usageAt: unknown; readonly owned: boolean; readonly actorLimits: boolean }) | null>(null);
  // Sending is off while the mailbox's new settings reach the mail servers: Send comes back after the wait the answer named.
  const [syncWait, setSyncWait] = useState(false);
  useEffect(() => {
    if (!syncWait) return;
    const h = setTimeout(() => setSyncWait(false), syncWaitMs.current);
    return () => clearTimeout(h);
  }, [syncWait]);
  const syncWaitMs = useRef(5000);
  // The person's fresh usage read is in. Their own count for the refused limit takes the refused draft again: that count
  // speaks for itself again ('clear'). Their own account count is used up: the refusal stops every mailbox that count
  // applies to, until the day resets or a fresh read shows room ('caller'). Otherwise it was another owner's count (or
  // one the person cannot see): it stays on the refused mailbox for that day, and another mailbox can still send.
  useEffect(() => {
    if (capFact === null || usage === capFact.usageAt) return;
    const v = capAfterRead(capFact, { sends: usage?.items.get('sends_per_account_per_day'), mbUse: usage?.mailboxes.find((m) => m.id === capFact.mb) });
    if (v === 'clear') setCapFact(null);
    else if (v === 'caller' && capFact.caller !== true) setCapFact({ ...capFact, caller: true });
  }, [usage, capFact]);
  // Presses of Send: each one's notice at the top counts as new (Drawer topNote).
  const [presses, setPresses] = useState(0);
  // A reply that needs the mailbox's addresses (its own names leave a Reply all; the main address is the fallback From) waits for them.
  const needsList = mode === 'reply' && ((all && !replyOnly) || !src.data?.replyFrom);
  const listWait = needsList && aliasesOf === undefined;
  useEffect(() => {
    if (needsList && aliases.error) setProblem(t('compose.replyAudienceFailed'));
  }, [needsList, aliases.error, t]);
  // A forward carries the original email whole (attached as it was received): its size counts, so the summary never says
  // 0 B beside "The original email is attached" and an email too big to forward is said before Send.
  const original = mode === 'forward' ? (src.data?.size ?? 0) : 0;
  const size = encodedSize(new TextEncoder().encode(text).length, uploads.map((u) => u.size)) + original;
  // Under internal-only sending, Hoody handles its offered domains and the account's own working custom domains.
  const handled = useMemo(
    () => [...(ctx.domains ?? []).map((d) => d.name), ...(customs.data ?? []).filter((d) => d.state === 'verified' || d.state === 'active').map((d) => d.name)],
    [ctx.domains, customs.data],
  );
  const isOwner = box?.role === 'owner';
  // The custom domains whose catch-all lands in this mailbox: an owner may send as any name on them.
  const catchAlls = useMemo(
    () => (customs.data ?? []).filter((d) => d.catchAll === true && d.catchAllMailboxId === mb && (d.state === 'verified' || d.state === 'active' || d.state === 'failing')),
    [customs.data, mb],
  );
  const fromOptions = useMemo(() => {
    const own = (aliasesOf ?? []).filter((a) => a.mailboxId === mb && a.kind === 'alias' && a.state === 'active');
    return [
      { value: 'mailbox', label: box?.address ?? '' },
      ...own.filter((a) => a.address !== box?.address).map((a) => ({ value: a.id, label: a.address })),
      ...(mode === 'new' && isOwner && box?.subdomain ? [{ value: 'any', label: t('compose.anyName', { domain: box.subdomain.domainName }) }] : []),
      ...(mode === 'new' && isOwner ? catchAlls.map((d) => ({ value: `any:${d.id}`, label: t('compose.anyName', { domain: d.name }) })) : []),
    ];
  }, [aliasesOf, mb, box, isOwner, mode, t, catchAlls]);
  // A reply's From: the address the server will use first (no id sent), then the mailbox's other sendable addresses.
  const replyDefault = fromUnknown ? '' : (replyFrom?.address ?? mainRow?.address ?? box?.address ?? '');
  const replyFromOptions = useMemo(() => [
    ...(fromUnknown ? [] : [{ value: 'mailbox', label: replyDefault }]),
    ...(aliasesOf ?? [])
      .filter((a) => a.mailboxId === mb && a.state === 'active' && (a.kind === 'primary' || a.kind === 'alias') && (fromUnknown || a.address.toLowerCase() !== replyDefault.toLowerCase()))
      .map((a) => ({ value: a.id, label: a.address })),
  ], [aliasesOf, mb, replyDefault, fromUnknown]);
  const replyFromWhy = mode !== 'reply' ? undefined : fromUnknown ? (from === 'mailbox' ? t('compose.fromWhy.unknown') : undefined) : from === 'mailbox' ? t(`compose.fromWhy.${replyFrom?.source ?? 'primary'}` as never) : undefined;
  // The server's From changed: a notice right under the From field (the body goes back to its top to show it). The new
  // address is a good one, so the field never takes an error look for it.
  const fromChangedText = fromChanged === 0 ? undefined : fromOld ? t('compose.fromChangedFrom', { old: fromOld }) : t('compose.fromChanged');
  useEffect(() => {
    if (fromRefresh || refusedFrom === null) return;
    if (replyFrom?.address?.toLowerCase() === refusedFrom.toLowerCase()) {
      setMustPick(true);
      setFrom('mailbox');
    }
    setRefusedFrom(null);
  }, [fromRefresh, refusedFrom, replyFrom]);
  const pickReplyFrom = (v: string) => {
    setFromChanged(0);
    setFrom(v);
  };

  // The send-From check for "any name", once typing pauses (a read; the send stays the authority).
  const [askName, setAskName] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setAskName(anyName), 400);
    return () => clearTimeout(h);
  }, [anyName]);
  const anyOn = mode === 'new' && (from === 'any' || from.startsWith('any:'));
  const anyDomain = from.startsWith('any:') ? catchAlls.find((d) => `any:${d.id}` === from) : undefined;
  const anySuffix = anyDomain ? anyDomain.name : box?.subdomain?.domainName;
  const fc = source.useQuery<FromVerdict, { mb: string; local: string; domain: 'subdomain' | 'custom'; did?: string }>(
    'fromCheck', { mb: mb ?? '', local: askName, ...(anyDomain ? { domain: 'custom' as const, did: anyDomain.id } : { domain: 'subdomain' as const }) },
    { enabled: anyOn && askName.length > 0 && Boolean(mb) },
  );
  const fromCheck: FromVerdict | null = anyOn && askName === anyName ? (fc.data ?? null) : null;

  // Staged files: on the mailbox they go from, deleted when that changes or the drawer closes without sending.
  const removeUpload = useWrite<{ mb: string; upload: string }>('uploadRemove');
  const staged = useRef<Upload[]>([]);
  staged.current = uploads;
  const sent = useRef(false);
  const dropUploads = (list: readonly Upload[]) => {
    for (const u of list) void removeUpload.run({ mb: u.mb, upload: u.id });
  };
  // A send that went closes the form once its words no longer hold the page (`closing`: not dirty from then on, so the
  // leave guard is gone). Closed at once, a slow page could see the close's own step back come after the close's
  // pass ran out, and ask Discard for an email that went.
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (closing) onClose();
  }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps -- once, after the form stopped holding the page
  const open = useRef(true);
  const mbNow = useRef(mb);
  mbNow.current = mb;
  // While a send of this draft may have gone (held, or accepted and not read yet) its files stay: the send may use them.
  const unsure = useRef(false);
  useEffect(() => {
    open.current = true;
    openDraft.current = draft;
    // A verdict of an earlier drawer never acts in this one.
    writes.send.clearCheck();
    writes.rep.clearCheck();
    writes.fw.clearCheck();
    return () => {
      open.current = false;
      if (openDraft.current === draft) openDraft.current = null;
      writes.send.clearCheck();
      writes.rep.clearCheck();
      writes.fw.clearCheck();
      if (!sent.current && !unsure.current) dropUploads(staged.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the drawer opens and closes
  // The sending mailbox can change under the draft (the picked one is no longer usable): files staged on another
  // mailbox cannot go with this email, so they are removed and the user is told, never sent without them silently.
  useEffect(() => {
    const away = uploads.filter((u) => u.mb !== mb);
    if (away.length === 0) return;
    dropUploads(away);
    setUploads((list) => list.filter((u) => u.mb === mb));
    setFileNote(t('compose.uploadsMoved', { count: away.length, names: away.map((u) => u.name).join(', ') }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on a change of the mailbox or the list only; dropUploads and t are stable in effect
  }, [mb, uploads]);
  // A send of this draft refused after it was accepted (its state), and its id: its own read says why (a block reason).
  const [gone, setGone] = useState<SendState | null>(null);
  const [goneId, setGoneId] = useState<string | null>(null);
  // Another sending mailbox: files staged on the old one cannot go with it. The effect above removes them and says so
  // beside Attach files (the list stays until then, so the notice names them). A block of the last send was about the
  // old mailbox (its filter, its webhook): its band goes with it.
  const pickMailbox = (v: string) => {
    if (v === mb) return;
    setMb(v);
    setFrom('mailbox');
    setGone(null);
    setGoneId(null);
  };
  // A mailbox made over the letter: the letter stays as it is and goes from the new one as soon as it is listed.
  const adding = useNewMailbox(pickMailbox, mode === 'new' && ctx.canManage);
  // One From field: every mailbox's own address with its active aliases, and under the sending mailbox its any-name
  // choices too (a reply or forward lists only the mailbox the email is in). Picking another mailbox's address or alias
  // moves the draft there.
  const aliasesOn = (id: string) => (aliasesOf ?? []).filter((a) => a.mailboxId === id && a.kind === 'alias' && a.state === 'active');
  const senderOptions = (fixedMb !== null ? [{ value: fixedMb, address: box?.address ?? '' }] : usable.map((m) => ({ value: m.id, address: m.address ?? '' }))).flatMap((m) =>
    m.value === mb
      ? fromOptions.map((o) => (o.value === 'mailbox' ? { value: `mb:${m.value}`, label: m.address } : o))
      : [{ value: `mb:${m.value}`, label: m.address }, ...(mode === 'new' ? aliasesOn(m.value).filter((a) => a.address !== m.address).map((a) => ({ value: a.id, label: a.address })) : [])],
  );
  const pickSender = (v: string) => {
    if (!v.startsWith('mb:')) {
      const other = mode === 'new' ? (aliasesOf ?? []).find((a) => a.id === v && a.mailboxId !== mb) : undefined;
      if (other) pickMailbox(other.mailboxId);
      return setFrom(v);
    }
    if (v.slice(3) === mb) return setFrom('mailbox');
    pickMailbox(v.slice(3));
  };
  const pick = async (files: File[]) => {
    if (!mb) return;
    const on = mb;
    setUploading(true);
    setFileNote(null);
    // The sizes so far, added up as each file goes (never the list as it was when the press began).
    let sizes = uploads.filter((u) => u.mb === on).map((u) => u.size);
    try {
      for (const f of files) {
        if (f.size === 0) {
          setFileNote(t('compose.emptyFile', { name: f.name }));
          continue;
        }
        if (ownPlan && encodedSize(0, [...sizes, f.size]) > maxBytes) {
          setFileNote(keepUnits(t('compose.tooBig', { max: String(maxMb) })));
          continue;
        }
        const r = await uploadApi<unknown>(routes.upload, { params: { id: on }, query: { filename: f.name, ...(f.type && !f.type.includes(';') ? { content_type: f.type.toLowerCase() } : {}) }, body: f });
        const d = ((r as { data?: unknown })?.data ?? r) as { upload_id?: unknown; size_bytes?: unknown };
        if (typeof d.upload_id !== 'string') {
          setFileNote(t('compose.uploadUnknown', { name: f.name }));
          continue;
        }
        const u: Upload = { id: d.upload_id, mb: on, name: f.name, size: typeof d.size_bytes === 'number' ? d.size_bytes : f.size };
        if (!open.current || mbNow.current !== on) {
          // The mailbox changed or the drawer closed while it went up: it can't go with this draft.
          dropUploads([u]);
          if (open.current) setFileNote(t('compose.uploadDropped', { name: f.name }));
          return;
        }
        sizes = [...sizes, u.size];
        setUploads((list) => [...list, u]);
      }
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setFileNote(refusalText(t, code) ?? t('compose.uploadFailed'));
      // Sending not in the plan (changed since the read): the plan is read again, as after a refused Send, so the draft
      // says receive only.
      if (code === 'MAIL_FEATURE_NOT_INCLUDED') ctx.refetch();
    } finally {
      setUploading(false);
    }
  };

  const all3 = [...toAll, ...ccAll, ...bccAll, ...typedBad.to, ...typedBad.cc, ...typedBad.bcc];
  const badAddress = all3.find((a) => !isMailAddress(a));
  const recipientsNeeded = mode !== 'reply';
  // Why Send is off, in the gate's order (the first reason only): the account and plan, then this draft; after them a
  // reply's From still being read again or still to be picked (the From field itself says which).
  // Last, a reply's own words: it is all its words (its audience is set), so an empty one never goes on a stray press.
  // Waits said last: a new email waits for the account read before it names a mailbox (the account's default may be
  // another), and the mailbox's new settings still reaching the mail servers wait the few seconds the answer named.
  // A new email's mailbox is not settled until the account read names the default or the person picks one.
  const pickWait = fixedMb === null && mbPicked === undefined && !firstPick.settled;
  const fromOff =
    pickWait ? t('mailboxes.reading')
    : syncWait ? t('compose.syncWait')
    : fromRefresh ? t('compose.fromRefreshing')
    : fromUnknown && from === 'mailbox' ? t('compose.pickFrom')
    : mode === 'reply' && text.trim() === '' && uploads.length === 0 ? t('compose.writeFirst')
    : undefined;
  const planOff =
    !usage ? t('compose.noLimits')
    : mode !== 'new' && (!src.data || listWait) ? t('compose.loadingSource')
    : smode === 'none' ? receiveOnlyText(t, usage, freeWay)
    : planHeld ? t('compose.offHeld')
    : undefined;
  // Today's limit: a send refused for it (any role that sends from this mailbox; the person's own account count stops
  // every mailbox it applies to, another owner's count or a mailbox's count only its own), or the person's own counts
  // that cannot take this draft: their account's (on their own mailbox, or a shared one their count applies to) and,
  // on their own mailbox, the mailbox's (an editor does not see the owner's counts).
  const mbUse = usage?.mailboxes.find((m) => m.id === mb);
  const room = actorLimits ? sendRoom(sends, isOwner ? mbUse : undefined, nRcpt) : null;
  const capHit = capStillHit(capFact, { mb, n: nRcpt, day: usage?.resetsAt ?? null, actorLimits });
  const capAccount = capHit && capFact?.scope === 'account';
  // The account count that stops this draft is the person's own (their own mailbox, or their own count found used up):
  // the band then says when it starts again and offers a bigger plan.
  const capMine = capAccount ? (capFact?.owned === true || capFact?.caller === true) : room?.scope === 'account';
  const capped = capHit || room?.full === true || room?.short === true;
  // Some sends are left, fewer than this draft's recipients: the way on is fewer recipients, so it says how many are left.
  const capShort = room?.short === true && room.left !== null ? room.left : null;
  // The band (with when the count starts again and a bigger plan) only when the account's day is really used up; a
  // mailbox's own count, or a draft with more recipients than the sends left, is said in the footer.
  const capBand = capShort === null && (capAccount || (!capHit && room?.full === true && room.scope === 'account'));
  const capText = capShort !== null ? t('compose.capShort', { count: capShort })
    : (capHit ? capFact?.scope === 'mailbox' : room?.scope === 'mailbox') ? t('compose.capMailbox')
    : t('compose.capFull');
  const accountOff =
    planOff ??
    (capped ? capText
    : replyOnly && (mode !== 'reply' || all) ? t('compose.replyOnlyOne')
    : sendOff(t, ctx));
  // Then this draft's own gaps (two short chains: the page's anatomy check reads each reason to its words).
  const draftStart =
    !box ? t(ctx.mailboxesComplete && ctx.mailboxes?.length === 0 ? 'compose.noBoxYet' : 'compose.noMailbox')
    : uploading ? t('compose.uploading')
    : recipientsNeeded && badAddress !== undefined ? t('compose.badAddress', { address: badAddress })
    : recipientsNeeded && nRcpt === 0 ? t('compose.noRecipients')
    : undefined;
  // The person's own recipient ceiling (To, Cc and Bcc together) wherever their own counts apply; the size ceiling is
  // the owner's, known only on the person's own mailbox.
  const rcptOver = actorLimits && nRcpt > maxRcpt;
  const sizeOver = ownPlan && size > maxBytes;
  const draftRest =
    rcptOver ? t('compose.tooMany', { max: String(maxRcpt) })
    : sizeOver ? t('compose.tooBig', { max: String(maxMb) })
    : anyOn && fromCheck?.sendable !== true ? t('compose.fromUnchecked')
    : undefined;
  const draftOff = draftStart ?? draftRest;
  const offNow = accountOff ?? draftOff;
  const w = mode === 'reply' ? writes.rep : mode === 'forward' ? writes.fw : writes.send;
  // The write outlives one drawer: only this draft's holds and this draft's checks count here.
  const mine = w.held.filter((r) => draftOf(r.identity) === draft);
  const lc = w.lastCheck !== null && w.lastCheck.draft === draft ? w.lastCheck : null;
  const notSent = lc?.verdict === 'not_applied' && mine.length === 0;
  // An accepted send whose state isn't known yet (no readable answer, still submitting, or failed unconfirmed: the relay
  // may have delivered it): read back by its key, and the draft stays locked until a read says what became of it.
  const [look, setLook] = useState<{ mb: string; key: string } | null>(null);
  const goneSend = source.useQuery<Send, string>('sendOne', goneId ?? '', { enabled: gone === 'blocked' && goneId !== null });
  const goneKey = gone === 'blocked' ? blockedKey(goneSend.data?.blockReason) : null;
  const looked = source.useQuery<SendFound, { mb: string; key: string }>('sendByKey', look ?? { mb: '', key: '' }, { enabled: look !== null });
  const settle = (answer: SendState | null, at: { mb: string; key?: string; id?: string }): void => {
    if ((answer === null || answer === 'submitting') && at.key) {
      setLook({ mb: at.mb, key: at.key });
      return;
    }
    // Without a key to read it by, an unknown state is said as accepted.
    const state = answer === 'submitting' ? null : answer;
    if (state !== null && SEND_FAILED.has(state)) {
      // Refused after it was accepted: the draft stays, to fix or close.
      setLook(null);
      setGone(state);
      setGoneId(at.id ?? null);
      return;
    }
    sent.current = true;
    // An inline reply in a known state is shown at once as the conversation's last email, which says that state: no
    // toast says it again. A forward (often filed in a conversation of its own) and a state not known keep the toast.
    const told = inline && mode === 'reply' && target !== undefined && onSent !== undefined && state !== null;
    if (!told) sayWent(t, 'mail-sent', state);
    // What went (the audience as shown, the words as typed), for the reader's conversation.
    if (told) onSent({ mode, target, sendId: at.id ?? null, state, to: toShown, text, files: uploads.length, at: Date.now() });
    setClosing(true);
  };
  useEffect(() => {
    if (look && looked.data && looked.data.state !== 'submitting' && !sendUnknown(looked.data)) settle(looked.data.state, { ...look, id: looked.data.sendId });
  }, [looked.data]); // eslint-disable-line react-hooks/exhaustive-deps -- once per read answer
  // Check again found this draft's send: said in the state it is in now (a send that never went gives the draft back,
  // and its id reads why it was stopped, as an answer that came would). One still submitting is read again by its key.
  const used = useRef<number | null>(null);
  useEffect(() => {
    if (lc === null || lc.verdict !== 'applied' || used.current === lc.seq) return;
    used.current = lc.seq;
    settle(lc.state, { mb: mb ?? '', ...(lc.id !== null ? { id: lc.id } : {}), ...(lc.key !== null ? { key: lc.key } : {}) });
  }, [lc?.seq]); // eslint-disable-line react-hooks/exhaustive-deps -- once per check of this draft
  // While a send of this draft may have gone the draft keeps its bytes: Send again resends exactly what was pressed
  // (same key), so it goes once. With no sending in the plan, the account's sending paused, or the account frozen or
  // being deleted nothing can go, so nothing is editable; a used-up day still lets a draft be written, as the count
  // starts again at the time the band says. The person's own receive-only plan stops every mailbox, a shared one
  // included; so does their held sending, except a low-pool pause on a shared mailbox (heldFor). From stays pickable
  // while some mailbox is left free (a pause on the person's own, with a shared one to send from).
  const noSending = ctx.stopped !== undefined || (usage !== undefined && usage !== null && (smode === 'none' || planHeld));
  // A send under way locks the draft too: what is sent is what was pressed.
  const sendLocked = notSent || look !== null || mine.length > 0 || w.running;
  const locked = noSending || sendLocked;
  // Nothing can be sent and nothing is written yet: every field is off in one look. With words in it the draft stays
  // read-only instead, to be selected and copied.
  const blank = mode !== 'reply' && noSending && !sendLocked && subject === '' && text === '';
  const fromLocked = ctx.stopped !== undefined || sendLocked || (usage !== undefined && usage !== null && (smode === 'none' || heldAll));
  // Why Send is off, said under it at every width: a send that may have gone comes first.
  // A reply's recipients are fixed: refused for one of them, the same reply would be refused again. Off until the reply to
  // the sender alone is taken.
  const sameAgain = mode === 'reply' && replyRefused !== null && (all || !replyRefused.other) ? replyRefused : null;
  const offWhy = mine.length > 0 || look !== null ? t('compose.heldOff') : accountOff ?? draftOff ?? fromOff ?? (sameAgain ? t('compose.sameAgain') : undefined);
  unsure.current = look !== null || mine.length > 0;
  // The From the last reply press named (expect_from), to tell a refusal the fresh read explains from one it does not.
  const sentFrom = useRef<string | null>(null);
  const after = (r: WriteResult<SendAnswer | null>, on: string) => {
    if (r.outcome === 'done') {
      // Failed unconfirmed may have gone: read back by its key, never given back as unsent.
      settle(r.data && !sendUnknown(r.data) ? r.data.state : null, { mb: on, ...(r.idem ? { key: r.idem } : {}), ...(r.data ? { id: r.data.sendId } : {}) });
      return;
    }
    if (r.outcome === 'pending') {
      // the held band above the form says it, with Check again
      return;
    }
    // The person closed a second-factor prompt: nothing went wrong, the draft stays as it is.
    if (r.cancelled) return;
    if (r.code === 'MAIL_FROM_NOT_ALLOWED') setFrom('mailbox');
    // The people a reply to all goes to are not the ones it showed: it shows the API's audience and says so; the next
    // Send replies to them. Without the audience in the answer, the reply is opened again for a fresh read.
    if (r.code === 'MAIL_REPLY_RECIPIENTS_CHANGED') {
      // Both lists or neither: a missing Cc is not an empty one.
      const got = r.refusalData;
      if (got?.to && got.cc) {
        setApiAudience({ to: got.to, cc: got.cc });
        setProblem(t('compose.rcptChanged'));
      } else if (all) {
        setRcptUnshown(true);
        setProblem(null);
      } else {
        setProblem(t('compose.rcptChangedReopen'));
      }
      return;
    }
    // The server's own From changed since this reply opened: read it again, so the From line shows what it is now; the
    // From field says so too (the body goes back to its top), and Send waits for the fresh read.
    if (r.code === 'MAIL_REPLY_FROM_CHANGED') {
      setFromChanged((n) => n + 1);
      setFromOld(sentFrom.current);
      setRefusedFrom(sentFrom.current);
      setFromRefresh(true);
      void src.refetch().finally(() => setFromRefresh(false));
    }
    // A daily count, reached by a send elsewhere: Send goes off now for this mailbox, this day and as many recipients,
    // and the count is read again. The answer names the count (the account's or the mailbox's); one that names none is
    // taken as the account's (checked first). On the person's own mailbox the account's count is theirs: it stops their
    // other mailboxes too. From a shared mailbox it may be the owner's or the person's own: the fresh read tells
    // (capAfterRead), and until it does the refusal stays on this mailbox.
    if (r.code === 'MAIL_SEND_LIMIT_REACHED') {
      const scope = capScope(r.refusalData?.limit);
      setCapFact({ scope, mb: on, n: nRcpt, day: usage?.resetsAt ?? null, usageAt: usage, owned: isOwner, actorLimits, caller: isOwner && scope === 'account' });
      ctx.refetch();
    }
    // Sending is not in the person's own plan or the owner's (a plan changed since the read): the plan is read again, so
    // the draft says receive only when it is the person's own.
    if (r.code === 'MAIL_FEATURE_NOT_INCLUDED') ctx.refetch();
    // The mailbox's new settings are still reaching the mail servers: nothing went, the draft stays as it is, and Send
    // comes back after the wait the answer named.
    if (r.code === 'MAIL_SETTINGS_SYNCING') {
      syncWaitMs.current = Math.min(60, Math.max(1, r.retryAfter ?? 5)) * 1000;
      setSyncWait(true);
    }
    // A reply refused for an address it carried over (the answer's field is to, cc or bcc; any other field, such as an
    // expired attachment, goes on below). The Hub tells the sender from the others, keyed as the API keys an address
    // (replyKey: A-Z only, so a look-alike of the sender is another address). Someone else on a reply to all, or an
    // address not handed over whole: the band says so and offers the reply to the sender. The sender: the send's line.
    if (mode === 'reply' && r.code === 'VALIDATION_ERROR' && ['to', 'cc', 'bcc'].includes(r.refusalData?.field?.[0] ?? '')) {
      const address = r.refusalData?.address?.[0] ?? null;
      const sender = new Set((src.data ? replyRecipients(src.data, { all: false, replyOnly, own: ownAddrs }).to : []).map(replyKey));
      const other = all && (address === null || !sender.has(replyKey(address)));
      setReplyRefused({ address, other });
      setProblem(other ? null : refusedWords(t, { address, other }));
      return;
    }
    // An address in To, Cc or Bcc the API cannot take: the field it named says so (the draft stays as it is), and the
    // send's own line says it was not sent.
    const field = r.code === 'VALIDATION_ERROR' ? r.refusalData?.field?.[0] : undefined;
    if (field === 'to' || field === 'cc' || field === 'bcc') setRcptRefused(field);
    // A forward over the size limit with its original attached: refused before anything went, the note can be shortened.
    setProblem(mode === 'forward' && r.code === 'MAIL_MESSAGE_TOO_LARGE' ? t('compose.forwardTooLarge') : (refusalText(t, r.code) ?? t('compose.failed')));
  };
  // What the last press sent: Send again after "not sent" resends exactly this (the draft is locked meanwhile).
  const pressed = useRef<(() => Promise<WriteResult<SendAnswer | null>>) | null>(null);
  const submit = async () => {
    if (offNow || fromOff || sameAgain || !box || !mb || look || mine.length > 0 || w.running) return;
    setPresses((n) => n + 1);
    setProblem(null);
    setRcptRefused(null);
    setReplyRefused(null);
    setGone(null);
    setGoneId(null);
    setFromChanged(0);
    // A reply left on the server's own choice sends no From (older API: the main address, by its id, as shown), and names the
    // address it showed: if the server would now use another one, the reply is refused, never sent from a different name.
    const fromAddress = from !== 'mailbox' && from !== 'any' && !from.startsWith('any:') ? from : mode === 'reply' && fallbackFrom ? mainRow?.id : undefined;
    const expectFrom = mode === 'reply' && from === 'mailbox' ? replyFrom?.address : undefined;
    sentFrom.current = expectFrom ?? null;
    const ids = uploads.filter((u) => u.mb === mb).map((u) => u.id);
    if (!notSent || pressed.current === null) {
      if (mode === 'reply' && srcRef) {
        // Every reply names the audience it showed (empty Cc included): the API sends to exactly that, or refuses with
        // the real one (a shared mailbox's owner may reply under another sending mode than the person sees).
        const v: ReplyVars = { mb: srcRef.mb, mid: srcRef.mid, draft, all, text, uploads: ids, signature, ...(fromAddress ? { fromAddress } : {}), ...(expectFrom ? { expectFrom } : {}), expectTo: toShown, expectCc: ccShown };
        pressed.current = () => writes.rep.run(v);
      } else if (mode === 'forward' && srcRef) {
        const v: ForwardVars = { mb: srcRef.mb, mid: srcRef.mid, draft, to: toAll, cc: ccAll, bcc: bccAll, text, ...(fromAddress ? { fromAddress } : {}) };
        pressed.current = () => writes.fw.run(v);
      } else {
        const v: SendVars = {
          mb, draft, fromAddress, fromLocal: anyOn ? anyName : undefined, fromDomain: anyDomain?.id, to: toAll, cc: ccAll, bcc: bccAll, subject, text, uploads: ids, signature,
          unsubscribe: unsubscribeLocked(nRcpt) ? true : unsub || undefined,
        };
        pressed.current = () => writes.send.run(v);
      }
    }
    const r = await pressed.current();
    after(r, srcRef && mode !== 'new' ? srcRef.mb : mb);
  };
  const files: ItemProps[] = uploads.map((u) => ({
    id: u.id,
    title: u.name,
    meta: [formatBytes(u.size)],
    // Removing a staged file stays possible while nothing can be sent (receive only, held): it sends nothing. Only a send
    // under way keeps its files, as it may use them.
    actions: sendLocked ? undefined : { inline: [{ id: `rm-${u.id}`, label: t('attach.remove', { name: u.name }), icon: 'x' as const, onPress: () => { setUploads((x) => x.filter((y) => y.id !== u.id)); void removeUpload.run({ mb: u.mb, upload: u.id }); } }] },
  }));
  // Anything the person typed or picked counts: a close then asks before it goes (recipients in Cc or Bcc, a From name,
  // and the choices that are not text: another sending mailbox than the default, a From other than the mailbox's own,
  // the signature switched off, the unsubscribe link switched on).
  const dirty = (fixedMb === null && mb !== firstMb) || from !== 'mailbox' || !signature || unsub || text.trim() !== '' || to.length > 0 || cc.length > 0 || bcc.length > 0 || pend.to || pend.cc || pend.bcc || anyName.trim() !== '' || (mode === 'new' && subject.trim() !== '') || uploads.length > 0;
  // Hoody-only sending: by the plan, or while sending to outside addresses is not offered yet.
  const internalOnly = smode === 'internal_only' || (usage !== undefined && usage !== null && smode !== 'none' && !usage.sending.externalAvailable);
  const mark = internalOnly ? (a: string) => (outsideHoody(a, handled) ? ('warn' as const) : undefined) : undefined;
  // Why a field's addresses are marked: a warning joined under that field (the chip says the reason is under it). An
  // address still being typed counts and goes like a chip, so it is read too.
  const outsideWhy = (list: readonly string[]) => (mark !== undefined && list.some((a) => mark(a) === 'warn') ? t('compose.outsideMark') : undefined);
  const title = mode === 'reply' ? t(all ? 'compose.replyAllTitle' : 'compose.replyTitle') : mode === 'forward' ? t('compose.forwardTitle') : t('compose.title');
  // One quiet line under the title: what this drawer sends, or, while sending reaches Hoody addresses only, that limit.
  // A reply to a Reply-To other than the sender does not go back to the sender: it says where it goes.
  const subtitle = internalOnly ? t('compose.internalOnly') : mode === 'reply' ? t(all ? 'compose.sub.replyAll' : replyToWhy ? 'compose.sub.replyTo' : 'compose.sub.reply') : mode === 'forward' ? t('compose.sub.forward') : t('compose.sub.new');
  const up = useUpgrade();
  // The fields' shared room counts the chips alone: an address still being typed never takes a field's room (that room
  // decides which typed addresses count, so counting them would flip it back and forth). The typed ones still count
  // for Send, the summary, the unsubscribe link and the limit check (nRcpt).
  const committed = new Set([...to, ...cc, ...bcc].map((a) => a.toLowerCase())).size;
  // A mailbox shared with the person: what it sends counts toward its owner's limits, and the person's own may apply too.
  const ownerLimitsNote = box !== undefined && !isOwner ? t('share.ownerLimits') : undefined;
  const shared = { used: committed, max: maxRcpt };
  // One band for the account's sending state: frozen or being deleted first, then paused, else not in the plan, else
  // today's limit used up (the owner's own mailbox says when the count starts again and offers a bigger plan; a member
  // is told it is used up, the plan being the owner's).
  const resets = usage?.resetsAt ? ` ${t('usage.resets', { when: formatShortDateTime(usage.resetsAt) })}` : '';
  // No sending in the plan and no upgrade button here: the band says where the plan changes.
  const offPlanText = up === null ? `${t('compose.offPlan')} ${t('compose.offPlanNext')}` : t('compose.offPlan');
  // The AI filter allowance a send was stopped by: a band says it, and the footer's answer keeps to one line. The
  // allowance is the plan's: the owner can turn the mailbox's outgoing filter off right here (the draft stays, and the
  // page is never left); anyone else is told who can.
  const aiQuota = goneKey === 'send.blocked.ai_filter_quota';
  // Only the outgoing switch goes (the API keeps every field left out): the rest stays as it was set, here or elsewhere.
  const filterSet = useWrite<{ mb: string }>('aiFilterOutOff');
  // The read that proves a turn-off whose answer was lost. Every draft shows that turn-off (the held band below), so its own
  // mailbox is read, whatever this draft goes from; with none unanswered, this draft's while the band offers to turn it off.
  const filterMb = (filterSet.held[0]?.identity as { mb?: string } | null | undefined)?.mb ?? (aiQuota && isOwner ? mb : undefined);
  source.useQuery<AiFilter, string>('aiFilter', filterMb ?? '', { enabled: Boolean(filterMb) });
  const outgoingOff = async () => {
    if (!mb) return;
    const r = await filterSet.run({ mb });
    if (!tell(t, t('compose.filterOffFailed'), r, () => filterSet.check())) return;
    // The block is behind the draft now: the band and the footer's answer go, and Send sends it again.
    setGone(null);
    setGoneId(null);
    showToast({ id: 'mail-filter-off', tone: 'ok', title: t('compose.filterOffDone') /* noDetails: the setting changed as asked; nothing failed */ });
  };
  // The change needs the right to manage mail (a send-only key, a paused account): the button then says why it is off.
  // While an earlier turn-off may have gone through, it waits for that check (the held band above says so).
  const filterOffWhy = manageOff(t, ctx) ?? (filterSet.held.length > 0 ? t('held.setting') : undefined);
  const quotaFix = aiQuota && isOwner && mb ? (
    <Button size="sm" busy={filterSet.running} isDisabled={filterOffWhy !== undefined} disabledReason={filterOffWhy} onPress={() => void outgoingOff()}>{t('compose.filterOff')}</Button>
  ) : undefined;
  const replySender = <Button size="sm" onPress={() => { setAll(false); setApiAudience(null); setRcptUnshown(false); setReplyRefused(null); }}>{t('compose.replySenderOnly')}</Button>;
  const support = <PageLinkTo href={supportLinks.newTicket}>{t('sus.ask')}</PageLinkTo>;
  // A pause says whose it is and what happens next in the page's own words (pauseWords).
  const pause = planHeld ? pauseWords(t, ctx) : null;
  const by = blockedBy(goneSend.data?.blockReason);
  const stateBand = ctx.stopped !== undefined
    ? { tone: 'warn' as const, text: t(`account.stopped.${ctx.stopped}`), act: 'support' as const, off: t(`account.stopped.why.${ctx.stopped}`) }
    : pause !== null
    ? { tone: pause.tone, text: pause.text, act: pause.support ? 'support' as const : undefined, off: undefined }
    // Receive only, and the API names the free server as what unlocks sending: said so, with the way to the free server
    // (never a paid plan); any other plan without sending keeps the plan's words and its upgrade.
    // An account that can't get a free server falls to the plan's words and its upgrade below (no free promise).
    : smode === 'none' && freeServerSends(usage) && freeWay !== false ? { tone: 'warn' as const, text: receiveOnlyText(t, usage, freeWay), act: 'freeServer' as const, off: receiveOnlyText(t, usage, freeWay) }
    : smode === 'none' ? { tone: 'warn' as const, text: offPlanText, act: 'upgrade' as const, off: t('compose.offPlan') }
    // The person's own count used up: when it starts again, and a bigger plan; another owner's: only that it is used up.
    : capBand ? { tone: 'warn' as const, text: t('compose.capFull') + (capMine ? resets : ''), act: capMine ? ('upgrade' as const) : null, off: capText }
    : aiQuota ? { tone: 'warn' as const, text: t(isOwner ? 'send.blocked.ai_filter_quota' : 'compose.aiQuotaMember'), act: 'quota' as const, off: undefined }
    // Blocked for another reason: who stopped it, in words (never the API's code); the footer points here.
    // (Once its read is in: no other band shows first.) Hoody's own checks, or a reason not known: support can help.
    : gone === 'blocked' && goneKey === null && (goneId === null || goneSend.data !== undefined || !goneSend.isFetching)
      ? { tone: 'warn' as const, text: blockedWords(t, by), act: by === 'policy' || by === 'other' ? ('support' as const) : null, off: undefined }
    // A reply to all refused for someone else's address it carried over: the address named, and a reply to the sender.
    : replyRefused?.other && all ? { tone: 'warn' as const, text: refusedWords(t, replyRefused), act: 'replySender' as const, off: undefined }
    // A reply to all the API named another audience for, one it could not hand over whole: a reply to the sender instead.
    : rcptUnshown && all ? { tone: 'warn' as const, text: t('compose.rcptUnshownAll'), act: 'replySender' as const, off: undefined } : null;
  // A notice that a press puts at the top of the body (the band, the held send, a From that changed) brings the body
  // back to its top, so a person who scrolled down to press Send sees it; each press counts as new.
  const pressTop = aiQuota ? 'quota' : gone === 'blocked' ? 'blocked' : capAccount ? 'cap' : mine.length > 0 ? 'held' : apiAudience !== null || rcptUnshown || replyRefused?.other === true ? 'rcpt' : fromChanged > 0 ? 'from' : null;
  const brief = inline && hostEnv().browserPage === true;
  // A reply under its email: the two addresses in one line, which opens their fields; what needs a look opens them itself.
  const short = brief && mode === 'reply';
  const addrShown = !short || addrOpen || fromUnknown || fromChangedText !== undefined;
  const docked = !inline && roomy && hostEnv().browserPage === true;
  // The window at the bottom right keeps Attach in its foot, in sight however long the email is. A forward attaches nothing.
  const attachAtFoot = docked && mode !== 'forward';
  const said = mine.length > 0 || look !== null || sameAgain !== null || (stateBand !== null && (offWhy === stateBand.text || offWhy === stateBand.off));
  // A day the last press found used up counts as full on the person's own count, whatever the usage read still says
  // (another owner's count is not the person's to raise).
  const sendMax = sends?.effectiveMax ?? sends?.max;
  const sendUsed = sends?.used === undefined ? undefined : capAccount && capMine && sendMax !== undefined ? Math.max(sends.used, sendMax) : sends.used;
  return (
    <>
    <Docked on={docked} large={large} note={pressTop === null ? null : `${pressTop}:${presses}`}>
    <Drawer sign="mail"
      resizeKey="mail-compose"
      overlayId="mail-compose"
      size="md"
      placement={inline || docked ? 'inline' : 'side'}
      {...(docked ? { actions: <IconButton icon={large ? 'minimize' : 'maximize'} label={t(large ? 'compose.small' : 'compose.large')} onPress={() => setLarge(!large)} /> } : {})}
      // Inline, picking another email or conversation leaves the form: with words in it, Discard asks first. In the side
      // drawer, so does an address of this page without the form, and while its send is out that waits, as another page
      // does: a form that goes deletes the attached files its send may still need.
      {...(inline ? { guardParams: INLINE_GUARD } : (dirty || w.running) && !closing ? { guardParams: mode === 'new' ? NEW_PARAM : mode === 'reply' ? REPLY_PARAM : FORWARD_PARAM } : {})}
      {...(returnFocus ? { returnFocus } : {})}
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={title}
      subtitle={subtitle}
      topNote={pressTop === null ? null : `${pressTop}:${presses}`}
      // Said once: the band at the top (no sending in the plan, today's limit used up), the held send's notice or the
      // pending outcome already gives the reason, so the footer does not repeat it.
      reasonIcon="info"
      reason={said ? undefined : offWhy}
      dirty={dirty && !w.running && !closing}
      busy={w.running}
      {...(short ? { secondary: (
        <>
          <FileButton label={t('compose.attachShort')} icon="paperclip" size="sm" multiple onFiles={(f) => void pick(f)} isDisabled={uploading || !mb || pickWait || locked} />
          {box?.signature && !noSending && <Button size="sm" variant="ghost" icon={signature ? 'check' : 'pen'} pressed={signature} isDisabled={locked} onPress={() => setSignature(!signature)}>{t('compose.signatureShort')}</Button>}
        </>
      ) } : attachAtFoot ? { secondary: <FileButton label={t('attach.add')} icon="paperclip" size="sm" multiple onFiles={(f) => void pick(f)} isDisabled={uploading || !mb || pickWait || locked} /> } : {})}
      discardText={t(mode === 'reply' ? 'compose.discardReply' : 'compose.discard')}
      primary={
        <Button variant="primary" icon="send" busy={w.running} isDisabled={offWhy !== undefined} disabledReason={offWhy} onPress={() => void submit()}>
          {notSent ? t('compose.sendAgain') : t('compose.send')}
        </Button>
      }
      outcome={
        // Today's limit, found by this press, and a From that changed: a band above says the reason (with the reset time,
        // with the old address), so the footer only points there.
        problem ? <Outcome outcome="failed" wrap detail={(capBand && problem === refusalText(t, 'MAIL_SEND_LIMIT_REACHED')) || fromChanged > 0 ? t('compose.seeAbove') : problem} /* noDetails: the detail is the refusal's own sentence (or the size check's); no error object reaches the form */ />
        : notSent ? <Outcome outcome="not_sent" wrap detail={t('compose.notSentBody')} /* noDetails: a read found no send with this key; the same key sends it once */ />
        : gone ? <Outcome outcome="failed" wrap detail={gone === 'blocked' ? t('compose.blockedAgain') : t('compose.notGone', { state: t(`send.state.${gone}` as never) })} /* noDetails: the send's own state (or its block reason's sentence) is the whole answer */ />
        : look ? <Outcome outcome="pending" wrap detail={t('compose.unsure')} checking={looked.isFetching} onCheck={async () => { await looked.refetch(); return false; }} /* noDetails: an accepted send not yet readable; nothing failed */ />
        : undefined
      }
    >
      {/* One column for the whole body: the drawer gives its single block the body's height, so the bands stay their own
          size and the summary docks on the footer. */}
      <Stack gap={4}>
      <HeldWrites write={w as never} text={t('held.send')} overlay="mail-compose-held" />
      <HeldWrites write={filterSet as never} text={t('held.setting')} />
      {stateBand ? (
        <Band tone={stateBand.tone} icon="warn" actions={stateBand.act === 'upgrade' ? <UpgradeButton beside={ctx.refetch} /> : stateBand.act === 'freeServer' ? <FreeServerButton beside={ctx.refetch} /> : stateBand.act === 'support' ? support : stateBand.act === 'quota' ? quotaFix : stateBand.act === 'replySender' ? replySender : undefined} /* noDetails: a state of the account or plan, or the refusal's own sentence with its way on */>
          {stateBand.text}
        </Band>
      ) : null}
      {short && (
        <div ref={tellsLine} className={dock.line}>
          <button type="button" aria-expanded={addrOpen} onClick={() => setAddrOpen(!addrOpen)}>
            <span>{t(ccShown.length > 0 ? 'compose.lineCc' : 'compose.line', { from: fromUnknown ? '…' : replyFromOptions.find((o) => o.value === from)?.label ?? replyDefault, to: toShown.join(', '), cc: ccShown.join(', ') })}</span>
            <Icon name={addrOpen ? 'chevron-up' : 'chevron-down'} size="sm" />
          </button>
          {internalOnly && <p>{t('compose.internalOnly')}</p>}
          {replyToWhy && !addrShown && <span><InfoTip text={t('compose.replyToWhy')} subject={t('compose.replyToWhyLine')}>{t('compose.replyToWhyLine')}</InfoTip></span>}
        </div>
      )}
      {addrShown && <FormSection label={t('compose.addressing')} className={brief ? `${s.addressing} ${dock.brief}` : s.addressing}>
        {mode === 'reply' ? (
          // The server's new reply address: a warning joined under the From field it is about (no error look on a good address).
          <Band tone="warn" /* noDetails: the server's new reply address, a fact of this draft; nothing failed */ attach={replyFromOptions.length > 1 || fromUnknown ? (
            <Select label={t('compose.from')} value={fromUnknown && from === 'mailbox' ? undefined : from} onChange={pickReplyFrom} isDisabled={locked} options={replyFromOptions} description={replyFromWhy} />
          ) : (
            <TextField label={t('compose.from')} value={replyDefault} isReadOnly description={replyFromWhy} />
          )}>
            {fromChangedText}
          </Band>
        ) : (
          <>
            {/* One address is no choice, unless another can be made here. */}
            {blank && fromLocked ? (
              <TextField label={t('compose.from')} value={senderOptions.find((o) => o.value === (from === 'mailbox' ? `mb:${mb ?? ''}` : from))?.label ?? senderOptions[0]?.label ?? ''} isDisabled description={ownerLimitsNote} />
            ) : senderOptions.length > (adding.add ? 0 : 1) ? (
              <Select label={t('compose.from')} value={from === 'mailbox' ? `mb:${mb ?? ''}` : from} onChange={pickSender} isDisabled={uploading || fromLocked} options={senderOptions} description={ownerLimitsNote} add={adding.add} />
            ) : (
              <TextField label={t('compose.from')} value={senderOptions[0]?.label ?? ''} isReadOnly description={ownerLimitsNote} />
            )}
            {anyOn && anySuffix && (
              <TextField
                label={t('compose.anyNameField')}
                value={anyName}
                onChange={setAnyName}
                isReadOnly={locked}
                suffix={`@${anySuffix}`}
                errorMessage={fromCheck && !fromCheck.sendable ? t('compose.fromRefused') : undefined}
                description={fromCheck?.sendable ? t('compose.fromOk') : undefined}
              />
            )}
          </>
        )}
        {mode !== 'reply' && (
          <>
            <Band tone="warn" /* noDetails: why the marked addresses are marked, a fact of the plan; nothing failed */ attach={<AddressListField label={t('compose.to')} value={to} onChange={(v) => { setTo(v); changedRcpt('to'); }} errorMessage={rcptRefused === 'to' ? t('compose.rcptRefused') : undefined} isDisabled={locked} count={actorLimits ? shared : undefined} mark={mark} onPendingChange={(p) => setPend((s) => ({ ...s, to: p }))} onPendingAddresses={(a) => setTyped((s) => ({ ...s, to: a }))} onPendingInvalid={(a) => setTypedBad((s) => ({ ...s, to: a }))} />}>{outsideWhy(toAll)}</Band>
            {ccOpen || cc.length > 0 ? <Band tone="warn" /* noDetails: why the marked addresses are marked, a fact of the plan; nothing failed */ attach={<AddressListField label={t('compose.cc')} value={cc} onChange={(v) => { setCc(v); changedRcpt('cc'); }} errorMessage={rcptRefused === 'cc' ? t('compose.rcptRefused') : undefined} isDisabled={locked} count={actorLimits ? shared : undefined} mark={mark} onPendingChange={(p) => setPend((s) => ({ ...s, cc: p }))} onPendingAddresses={(a) => setTyped((s) => ({ ...s, cc: a }))} onPendingInvalid={(a) => setTypedBad((s) => ({ ...s, cc: a }))} />}>{outsideWhy(ccAll)}</Band> : null}
            {bccOpen || bcc.length > 0 ? <Band tone="warn" /* noDetails: why the marked addresses are marked, a fact of the plan; nothing failed */ attach={<AddressListField label={t('compose.bcc')} value={bcc} onChange={(v) => { setBcc(v); changedRcpt('bcc'); }} errorMessage={rcptRefused === 'bcc' ? t('compose.rcptRefused') : undefined} isDisabled={locked} count={actorLimits ? shared : undefined} mark={mark} onPendingChange={(p) => setPend((s) => ({ ...s, bcc: p }))} onPendingAddresses={(a) => setTyped((s) => ({ ...s, bcc: a }))} onPendingInvalid={(a) => setTypedBad((s) => ({ ...s, bcc: a }))} />}>{outsideWhy(bccAll)}</Band> : null}
            {/* Cc and Bcc come on a press and go again while they are empty (one with addresses stays: its chips remove them). */}
            {cc.length > 0 && bcc.length > 0 ? null : (
              <Row gap={2}>
                {cc.length > 0 ? null : ccOpen
                  ? <Button size="sm" variant="ghost" icon="x" isDisabled={locked} onPress={() => setCcOpen(false)}>{t('compose.removeCc')}</Button>
                  : <Button size="sm" variant="ghost" icon="plus" isDisabled={locked} onPress={() => setCcOpen(true)}>{t('compose.addCc')}</Button>}
                {bcc.length > 0 ? null : bccOpen
                  ? <Button size="sm" variant="ghost" icon="x" isDisabled={locked} onPress={() => setBccOpen(false)}>{t('compose.removeBcc')}</Button>
                  : <Button size="sm" variant="ghost" icon="plus" isDisabled={locked} onPress={() => setBccOpen(true)}>{t('compose.addBcc')}</Button>}
              </Row>
            )}
          </>
        )}
        {/* One chip per address, wrapping: a long audience never clips behind the edge of a single line. */}
        {/* A reply's audience is shown read-only: its chips have no remove mark. */}
        {mode === 'reply' && <AddressListField label={t('compose.to')} description={brief || ccShown.length > 0 ? undefined : t('compose.replyFixed')} value={toShown} onChange={noChange} isReadOnly />}
        {/* Its own line under To, as wide as its words (a plain span: the form's column would stretch the button). */}
        {replyToWhy && <span><InfoTip text={t('compose.replyToWhy')} subject={t('compose.replyToWhyLine')}>{t('compose.replyToWhyLine')}</InfoTip></span>}
        {mode === 'reply' && ccShown.length > 0 && <AddressListField label={t('compose.cc')} description={brief ? undefined : t('compose.replyFixed')} value={ccShown} onChange={noChange} isReadOnly />}
      </FormSection>}
      <FormSection label={t('compose.body')} className={short ? `${s.letter} ${dock.words}` : docked ? `${s.letter} ${dock.message}${mode === 'reply' && ccShown.length > 0 ? ` ${dock.lessRoom}` : ''}` : s.letter}>
        {/* While a send of this draft may have gone, its words are off like every other field (one locked look). */}
        {mode === 'new' ? <TextField label={t('compose.subject')} value={subject} onChange={setSubject} isReadOnly={locked && !blank} isDisabled={blank} /> : null}
        {/* Under the open email its title already stands above. */}
        {mode !== 'new' && src.data && !brief ? <TextField label={t('compose.subject')} value={srcSubject} isReadOnly /> : null}
        {/* A locked message can still be selected and copied. */}
        {/* One choice for the whole body: a forward's parts or the others', never both (each with its own lines). */}
        {mode === 'forward' ? (
          <>
            {/* A forward sends the original email as an attached file under what is typed here: the box says so, so an
                empty one never looks like the email was left out. */}
            <TextField label={t('compose.note')} description={t('compose.noteHelp')} value={text} onChange={setText} isReadOnly={locked && !blank} isDisabled={blank} multiline rows={textRows} placeholder={locked ? undefined : t('compose.start')} />
            {src.data ? <OriginalEmail m={src.data} forward /> : null}
            {/* A forward always carries the mailbox's signature (the forward call has no switch for it): shown as it
                goes, read-only, as many lines as it has (up to four). */}
            {box?.signature ? <TextField label={t('compose.signatureForward')} value={box.signature} multiline rows={Math.min(4, box.signature.split('\n').length)} isReadOnly /> : null}
          </>
        ) : (
          <>
            <TextField label={t('compose.body')} value={text} onChange={setText} isReadOnly={locked && !blank} isDisabled={blank} multiline rows={textRows} placeholder={locked ? undefined : t('compose.start')} />
            {/* Under the open email the original is what stands above. */}
            {mode === 'reply' && src.data && !brief ? <OriginalEmail m={src.data} forward={false} /> : null}
            {short && signature && box?.signature ? <p className={dock.sig}>{box.signature.split('\n').filter(Boolean).join(' · ')}</p> : null}
            {files.length > 0 ? <ItemList label={t('attach.list')} items={files} /> : null}
            {/* A file that could not be attached: said joined under Attach files, never as the send failing. */}
            {short || attachAtFoot ? fileNote && <Band tone="warn">{fileNote /* noDetails: the file step's own sentence; no error object reaches here */}</Band> : <Band tone="warn" /* noDetails: the file step's own sentence (a local check or the refusal's words); no error object reaches here */ attach={<FileButton label={t('attach.add')} icon="paperclip" size="sm" multiple onFiles={(f) => void pick(f)} isDisabled={uploading || !mb || pickWait || locked} />}>
              {fileNote ?? undefined}
            </Band>}
            {box && !short && (
              <>
                <SettingSwitch label={t('compose.signature')} isSelected={signature} onChange={setSignature} isDisabled={locked}
                  // Under an email the switch says the signature itself, in one line; the window shows it in full below.
                  help={!box.signature ? t('compose.noSignature') : brief ? box.signature.split('\n').filter(Boolean).join(' · ') : t('compose.signatureHelp')} />
                {/* The signature as it goes: as many lines as it has (up to four), read-only, no handle to resize. With no
                    sending at all (off the plan, or paused) there is nothing it would go with: the switch alone stays. */}
                {signature && box.signature && !noSending && !brief ? <TextField label={t('compose.signatureText')} value={box.signature} multiline rows={Math.min(4, box.signature.split('\n').length)} isReadOnly isDisabled={locked} /> : null}
                {mode === 'new' && (
                  <SettingSwitch label={t('compose.unsub')} isSelected={unsubscribeLocked(nRcpt) || unsub} onChange={setUnsub} isDisabled={unsubscribeLocked(nRcpt) || locked} help={unsubscribeLocked(nRcpt) ? t('compose.unsubLocked') : t('compose.unsubHelp')} />
                )}
              </>
            )}
          </>
        )}
      </FormSection>
      {addrShown && <FormSection kind="summary" docked>
        <Facts
          layout="line"
          label={t('compose.sumLabel')}
          // The person's own counts (sends today, recipients) beside a mailbox they apply to; the size ceiling is the
          // owner's, shown only on the person's own mailbox. An editor on another plan sees the counts alone.
          items={[
            ...(actorLimits ? [{
              label: t('compose.sumSends'),
              value: smode === 'none' ? t('usage.notIncluded')
                : sendUsed !== undefined ? t('usage.of', { used: formatNumber(sendUsed), max: formatNumber(sendMax ?? 0) })
                : (sends?.effectiveMax ?? sends?.max) ? t('usage.upTo', { max: formatNumber(sends?.effectiveMax ?? sends?.max ?? 0) })
                : '—',
            }] : []),
            { label: t('compose.sumRcpt'), value: actorLimits ? t('usage.of', { used: formatNumber(nRcpt), max: formatNumber(maxRcpt) }) : formatNumber(nRcpt) },
            {
              label: t('compose.sumSize'),
              value: ownPlan ? t('usage.of', { used: formatBytes(text.length === 0 && files.length === 0 && original === 0 ? 0 : size), max: keepUnits(t('usage.mb', { max: String(maxMb) })) })
                : formatBytes(text.length === 0 && files.length === 0 && original === 0 ? 0 : size),
            },
          ]}
        />
      </FormSection>}
      </Stack>
    </Drawer>
    </Docked>
    <Beside panel={adding.panel} />
    </>
  );
}

/** A new email's own window at the bottom right: the list and an open email stay in use beside it. */
function Docked({ on, large, note, children }: { on: boolean; large: boolean; /** What stands at the window's top; a new one is brought into sight. */ note: string | null; children: ReactNode }) {
  const mark = useRef<HTMLSpanElement>(null);
  // The kit brings the top of an inline form into view by scrolling the page; this window scrolls inside itself.
  useEffect(() => {
    if (note === null) return;
    const body = mark.current?.parentElement?.querySelector('[data-drawer-body]');
    if (body) body.scrollTop = 0;
  }, [note]);
  useLayoutEffect(() => (on ? holdsAlert(mark.current?.parentElement ?? null) : undefined), [on]);
  return on ? <Surface className={large ? `${dock.dock} ${dock.large}` : dock.dock!}><span ref={mark} hidden />{children}</Surface> : <>{children}</>;
}

/** The email a reply or forward answers, folded under the box: who sent it, when, its file names and its text, to read
 *  again without leaving the draft. A forward also says whether its files go along (inside the attached original). */
function OriginalEmail({ m, forward }: { m: MessageDetail; forward: boolean }) {
  const t = useStrings(strings);
  // Only a picture shown in the text is no file of its own: a document marked inline (as some mail apps send a PDF) is one.
  // Shown without bidi controls, which could reorder the names around them.
  const names = m.attachmentList.filter((a) => !a.inline || !/^image\//i.test(a.contentType)).map((a) => shownFileName(a.filename));
  return (
    <Disclosure title={t('compose.original')} description={forward ? (names.length > 0 ? t('compose.originalFiles', { count: names.length }) : t('compose.originalNoFiles')) : undefined}>
      <Stack gap={3}>
        <Facts
          columns={1}
          label={t('compose.original')}
          items={[
            // The name and the address are rows of their own, as in the Reader: a right-to-left name never reorders the address.
            { label: t('reader.from'), value: m.fromName || m.from },
            ...(m.fromName ? [{ label: t('reader.fromAddress'), value: m.from, mono: true }] : []),
            { label: t('reader.date'), value: formatDateTime(m.at) },
            ...(names.length > 0 ? [{ label: t('attach.list'), value: names.join(', ') }] : []),
          ]}
        />
        {m.text.trim() !== '' ? <TextField label={t('compose.originalText')} description={m.textClipped ? t('compose.originalClipped') : undefined} value={m.text} multiline rows={Math.min(8, m.text.split('\n').length)} isReadOnly /> : null}
      </Stack>
    </Disclosure>
  );
}
