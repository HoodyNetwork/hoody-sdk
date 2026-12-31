// The mail list: conversations (or single messages with group=0, and always in Sent) newest first, a cursor stream with
// Show more (no sort and no page in the URL: the listed exception, like Logs). Folder, mailbox, +tag, unread, attachments and delivery
// status are server filters kept in the URL; the search text is sent as q and never kept. While one page is shown it
// re-reads every 30 s; once more pages are shown, Refresh reads them again from the first page (old cursors would leave
// gaps). Bulk actions act on messages: a conversation row is read for its messages in the folder shown, sent in batches
// of at most 500, and every message the API did not change is named. The reader is the detail of the selected row.
import { alive, capture, hostEnv, onBump, useAgentScopeFacts, useMailSummary } from '@core';
import {
  ActionMenu, AgentHint, Band, CellLines, DetailPage, Row, RowNote, SignText, Button, ConfirmDialog, DataTable, Icon, ListDetailPage, MarkCell, MessageLineFit, PageLinkTo, SrOnly, StatusPill, Tag, UnreadMark, When, byLocale, closeToast, createColumnHelper, formatNumber, messageColumns, messageRowMark, useContainerNarrow, useNow, formatDate, formatTime, showErrorToast, showToast, PixelSign, Tabs,
  useWindow, usePaneWidth, PaneSeparator, NoMatchState, Skeleton, EmptyState, ErrorState, type PaneRange, useDataView, useDrawerParam, useGo, useHere, usePageShown, useSearchParam, useStrings, type FilterOption, type PageViews, type RowActionEntry, type ToastAction, type ViewFilter,
} from '@kit';
import { ViewStrip } from '@kit/layouts/views';
import { MenuBesideContext } from '@kit/look/places';
import { MailboxHover } from '@kit';
import { startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ALL_PAGES_MAX, ThreadIncomplete, batchesOf, messagesBySource, source, useAllPages, useJoinedPages, useWrite, type ListParams, type MsgRef, type MsgSet } from '../data';
import {
  FOLDERS, SEND_STATES, arrivalOf, arrivalShown, batchNeeds, deliveredInternally, mailboxToShow, parseSummary, pauseOf, recipientParts, senderParts, senderText, sendingMode, sendTone, sendUnknown, heldEverywhere, type Address, type Arrival, type BatchAction, type BatchItemResult, type Domain, type Folder, type ListAction,
  type MessageRow, type Paged, type Send,
} from '../logic';
import { useSectionSlot } from './SectionStrip';
import messageStrings from '@kit/data/MessageRows.strings.en.json';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import strings from '../strings.en.json';
import { links as billingLinks } from '../../billing/links';
import { manageOff, sendOff } from './access.pure';
import { FirstMailboxState, HeldWrites, LimitBand, NotYetState, ReceiveOnlyBand, StoppedBand, addDomainOff, mailNotYet, receiveOnlyText, roleAllows, sharedToSendFrom, tell, useFreeServerWay, useMailCtx } from './common';
import { MailIdentity } from './MailIdentity';
import { headOf, type MailHeader } from './MailLead';
import { PressWords } from '@kit/controls/PressWords';
import { ONE_PANE_MAX_PX } from '../onePane';
import s from './MailList.module.css';
import { unreadMessages } from './markAll';
import { useOpenedRows } from './openedRows';
import { Reader } from './Reader';
import { ARCHIVE_ICON, Inbox, dayStart, useIsWide, type Act, type MoreAsked } from './Inbox';
import { ReadPlaceProvider } from './ReadBar';
import x from './Inbox.module.css';
import { useCanUpgradePlan } from './upgrade';
import { tells } from '@kit/tells';

/** The part of a row around its one line and its time knows that it is one (MailList.module.css). */
const tellsLine = tells('data-line-below', 2);
const col = createColumnHelper<MessageRow>();

/** An unread email's row in a terminal: the table's own mark, as Support and Notifications mark theirs (on the web the
 *  row's dot says it). Module level, so the list never gets a new function per render. */
const unreadMark = (r: MessageRow) => messageRowMark(r.unread);
/** A row the person opened, as the list shows it once it is read. */
const asRead = (r: MessageRow): MessageRow => ({ ...r, unread: false });

/** Fit measures the regular cell font; an unread row draws its date semibold, about 7% wider ("Oct 23, 2025" +6 px). */
const UNREAD_ROOM = 8;
/** The gap before a MarkCell's `after` (--sp-1), which the measured text counts as one space: the +N keeps its room. */
const AFTER_GAP = 4;
/** The rows of a list that asks for a mailbox instead (one array, so the list state does not change on every render). */
const NO_ROWS: readonly MessageRow[] = [];
/** Where a move from the list takes its emails, as the message says it. */
const MOVED: Partial<Record<ListAction, 'inbox' | 'archive' | 'spam' | 'trash' | 'restored'>> = { archive: 'archive', inbox: 'inbox', not_spam: 'inbox', spam: 'spam', trash: 'trash', restore: 'restored' };
const LIST_W: PaneRange = { min: 340, max: 620, def: 440 };
/** An unread sender is drawn semibold, about 7% wider than the regular text the column is measured in (a 27-character
 *  address: about 14 px), and its after (the screen reader's Unread) keeps the gap before it. */
const SENDER_BOLD_ROOM = 20;
/** How long before a Sent row's time its send may have been made (ms): the Delivery read looks no further back for it. */
const SEND_COPY_SLACK = 24 * 60 * 60 * 1000;

// A row's time in the table: the clock time for mail from today, else the date, so neighbouring rows read apart.
function whenText(at: MessageRow['at']): string {
  const d = new Date(at), now = new Date();
  return d.toDateString() === now.toDateString() ? formatTime(d) : formatDate(d);
}

const relative = byLocale((locale) => new Intl.RelativeTimeFormat(locale, { style: 'narrow', numeric: 'auto' }));
function compactTime(at: number, now: number) {
  const minutes = (at - now) / 60_000;
  if (Math.abs(minutes) < 1) return relative().format(0, 'second');
  if (Math.abs(minutes) < 60) return relative().format(Math.trunc(minutes), 'minute');
  if (Math.abs(minutes) < 1440) return relative().format(Math.trunc(minutes / 60), 'hour');
  return relative().format(Math.trunc(minutes / 1440), 'day');
}

/** A thread listing only knows participant addresses. Join the most recent message summaries in the
 * same folder and filters. No detail reads, pictures, mark-read effects or per-thread requests.
 * By the conversation's own id: its subject and first participant are its oldest email's and its time counts every
 * folder, so none of them has to be the newest email's here. A conversation without a match stays as it is. */
function withPreviews(rows: readonly MessageRow[] | undefined, messages: readonly MessageRow[] | undefined) {
  if (!rows || !messages) return rows;
  const recent = new Map<string, MessageRow>();
  for (const m of messages) {
    const key = `${m.mailboxId}/${m.threadId}`;
    if (!recent.has(key)) recent.set(key, m);
  }
  return rows.map((r) => {
    const m = recent.get(r.key);
    if (!m) return r;
    // Its newest email's id too: a star is set on an email, never on a conversation.
    return { ...r, from: m.from, fromName: m.fromName, snippet: m.snippet, flagged: m.flagged, newestId: m.messageId };
  });
}

/** How long a move's message stands with its Undo (ms); it waits while one points at it. */
export const UNDO_MS = 8000;
/** How many emails one page of the web's list holds. */
const PER = 50;
/** How long a row's buttons rest after the lines moved (longer than a double press). */
const ROW_SETTLE_MS = 600;
/** How long an email's action may run before the buttons of all other lines go off too. */
export const HOLD_ALL_MS = 400;
const NONE_HELD: { all: boolean; rows: ReadonlySet<string> } = { all: false, rows: new Set() };
/** The reading pane at the right, a person's choice kept on this device beside the pane widths: 1 is on. */
const PANE_ON: PaneRange = { min: 0, max: 1, def: 0 };

/** `railCompose`: the terminal rail still carries Compose when visible. */
export function MailList({ onCompose, railCompose }: { onCompose: () => void; railCompose: boolean }) {
  const t = useStrings(strings);
  const context = useSectionSlot();
  const go = useGo();
  const ctx = useMailCtx();
  const summary = useMailSummary();
  const sum = summary.data === null ? null : parseSummary(summary.data);
  // The folder is the page's view (?box, Inbox by default), its switch travels with the list.
  const [boxP, setBox] = useSearchParam('box');
  const box: Folder = (FOLDERS as readonly string[]).includes(String(boxP)) ? (boxP as Folder) : 'inbox';
  const inSent = box === 'sent';
  // Conversations, except in Sent: there each row is one sent email, so it carries its send and its delivery (a
  // conversation row has none).
  const [group] = useSearchParam('group');
  const threads = group !== '0' && !inSent;
  // In Sent, each row's delivery from the sends under the list's own Mailbox and Delivery filters, newest first, 100 a
  // page: further pages are read while a row shown has its send on none read yet (below), so older rows keep their
  // pill as the list pages. The filters are the view's, which reads these columns: they are kept below, once read.
  const [sendsAsk, setSendsAsk] = useState<{ mailbox?: string; state?: string }>({});
  const sendsBase = JSON.stringify(sendsAsk);
  const [sendsAt, setSendsAt] = useState<{ base: string; cursors: (string | undefined)[] }>({ base: '', cursors: [undefined] });
  const sendCursors = useMemo<(string | undefined)[]>(() => (sendsAt.base === sendsBase ? sendsAt.cursors : [undefined]), [sendsAt, sendsBase]);
  const sendPages = source.useQueries<Paged<Send>, { mailbox?: string; state?: string; cursor?: string }>('sends', sendCursors.map((c) => ({ ...sendsAsk, cursor: c })), { enabled: inSent });
  // The sends read so far: every page up to the first one still loading (a page being re-read counts as loading).
  const sendsRead = sendPages.findIndex((p) => !p.data);
  const sendsJoined = useJoinedPages<Send>(sendsRead === -1 ? sendPages : sendPages.slice(0, sendsRead));
  const sendById = useMemo(() => new Map((sendsJoined ?? []).map((x) => [x.id, x])), [sendsJoined]);
  const visible = usePageShown();
  const now = useNow(visible, 60_000);
  const narrow = useContainerNarrow(660);
  const tight = useContainerNarrow(780);
  const [selectedMail] = useSearchParam('sel');
  const [reply] = useDrawerParam('reply');
  const [forward] = useDrawerParam('fwd');
  const [table, setTable] = useState(false);
  const web = hostEnv().browserPage === true;
  // Tags belong to one mailbox: read for the chosen mailbox, or the only one; with several and none chosen, none.
  const [tagBox, setTagBox] = useState<string | undefined>(undefined);
  const tags = source.useQuery<readonly { tag: string; count: number }[], string | undefined>('tags', tagBox, { enabled: Boolean(tagBox) });

  const mbOptions: FilterOption[] = useMemo(
    () => (ctx.mailboxes ?? []).filter((m) => m.address !== null).map((m) => ({ value: m.id, label: m.address ?? '', count: m.unread.inbox })),
    [ctx.mailboxes],
  );
  // Several mailboxes and none picked: the Tag filter waits for one (conversations too, whose rows carry no +tag), and
  // the Mailbox filter's menu says so. Only where a +tag can be: not in Sent (mail never arrives there by a +tag), and
  // only while a mailbox takes +tag mail (plus addressing on).
  const tagNeedsBox = !tagBox && !inSent && (ctx.mailboxes?.length ?? 0) > 1 && (ctx.mailboxes ?? []).some((m) => m.plus);
  const filters: ViewFilter<MessageRow>[] = useMemo(
    () => [
      { id: 'mb', label: t('filter.mailbox'), value: (r) => r.mailboxId, options: mbOptions, anyDescription: tagNeedsBox ? t('filter.tagPickBox') : undefined },
      // +tag is offered once the chosen mailbox has tagged email, so the toolbar keeps its filters in sight.
      ...(tags.data && tags.data.length > 0 ? [{ id: 'tag', label: t('filter.tag'), value: (r: MessageRow) => r.tag ?? '', options: tags.data.map((x) => ({ value: x.tag, label: `+${x.tag}`, count: x.count })) }] : []),
      { id: 'unread', label: t('filter.unread'), value: (r) => (r.unread ? '1' : ''), options: [{ value: '1', label: t('filter.unreadOnly') }] },
      { id: 'att', label: t('filter.att'), value: (r) => (r.attachments ? '1' : ''), options: [{ value: '1', label: t('filter.attOnly') }] },
      // Delivery status is a filter of Sent only, with every state a send can be in.
      ...(inSent ? [{ id: 'status', label: t('filter.status'), value: () => '', options: SEND_STATES.map((s) => ({ value: s, label: t(`send.state.${s}`) })) }] : []),
    ],
    [t, mbOptions, tags.data, inSent, tagNeedsBox],
  );

  // The cursor stream: one read per page shown, started again whenever what is asked changes. `more`: how many pages
  // Show more added (Keep looking adds its own, so Show more counts only the person's presses).
  // `parents[i]`: the cursor of the page cursor i was read on from (null for page 1 and for a page reached through rowless
  // pages Keep looking let go): when that page reads again and ends elsewhere, the pages after it are read on afresh.
  const [asked, setAsked] = useState<{ base: string; cursors: (string | undefined)[]; parents: (string | undefined | null)[]; more: number }>({ base: '', cursors: [undefined], parents: [null], more: 0 });
  // The rows on screen, named by the folder and view they belong to: another folder or view shows none of them, even
  // before its first read answers (or when that read fails), so they can never be acted on there. `base`: what was asked
  // for them. Under another filter or search of the same folder the table keeps them until the new list is read, so the
  // actions on picked rows wait for it (`listOld`, below).
  const [seen, setSeen] = useState<{ key: string; base: string; rows: readonly MessageRow[] | undefined }>({ key: '', base: '', rows: undefined });
  const viewKey = `${box}|${threads ? 't' : 'm'}`;
  const rowsSeen = seen.key === viewKey ? seen.rows : undefined;
  // A stale cursor (422 INVALID_CURSOR) starts the list again from page 1 once per view; a second one is an error.
  const [restarted, setRestarted] = useState<string | null>(null);
  // What the list shows in place of rows: an error of a later page, or still reading the next page (set below).
  const [listState, setListState] = useState<{ error: unknown; loading: boolean }>({ error: undefined, loading: false });
  const [hasMore, setHasMore] = useState(false);
  // A conversation's sender line: its first participant whole, then how many others.
  const fromMore = useMemo(() => (first: string, others: number) => t('list.fromMore', { first, others: String(others) }), [t]);
  // Sent: who each email went to, as one line ("Bcc: " first when it went to Bcc only). Not known (an older mail
  // server): it says so, never a blank where the recipient goes.
  const toText = useMemo(() => (r: MessageRow) => {
    const p = recipientParts(r);
    if (!p) return t('list.toUnknown');
    const first = p.bcc ? t('list.bccFirst', { first: p.first }) : p.first;
    return p.others > 0 ? t('list.fromMore', { first, others: String(p.others) }) : first;
  }, [t]);
  // The full identity: the sender, always with the address (a name alone can pretend), or in
  // Sent "To …" ("Bcc: …" when it went to Bcc only), so the address there never reads as a sender's; then how many others.
  const firstWho = useMemo(() => (r: MessageRow) => {
    if (!inSent) return r.fromName ? `${r.fromName} <${r.from}>` : r.from;
    const p = recipientParts(r);
    return p ? t(p.bcc ? 'list.bccFirst' : 'reader.sentTo', { first: p.first, who: p.first }) : t('list.toUnknown');
  }, [t, inSent]);
  const whoText = useMemo(() => (r: MessageRow) => {
    const others = (inSent ? recipientParts(r) : senderParts(r))?.others ?? 0;
    return others > 0 ? fromMore(firstWho(r), others) : firstWho(r);
  }, [inSent, firstWho, fromMore]);
  // Received mail: where each email reached the person, from the row's recipients (To before Cc, at most three): one of
  // its mailbox's own addresses, or a made-up name on a catch-all domain (the account's subdomain while its catch-all is
  // on, a custom domain with the catch-all on). Said only when it tells something: a catch-all name, or an address that
  // is not the mailbox's main one. A Bcc to the person, an address past the three, or a conversation row (it carries no
  // recipients) is not seen here.
  const ownAddrs = useAllPages<Address, undefined>('addresses', undefined, { enabled: !inSent });
  const ownDomains = useAllPages<Domain, undefined>('domains', undefined, { enabled: !inSent });
  const arrivalFor = useMemo(() => {
    const byBox = new Map<string, Set<string>>();
    const mainOf = new Map((ctx.mailboxes ?? []).map((b) => [b.id, b.address] as const));
    const add = (mb: string, a: string | null | undefined): void => {
      if (!a) return;
      const s = byBox.get(mb) ?? new Set<string>();
      s.add(a.toLowerCase());
      byBox.set(mb, s);
    };
    for (const b of ctx.mailboxes ?? []) add(b.id, b.address);
    for (const a of ownAddrs.data ?? []) add(a.mailboxId, a.address);
    const catchAllDomains = [
      ...(ctx.account?.catchAll ? [ctx.account.subdomain?.domainName] : []),
      ...(ownDomains.data ?? []).filter((d) => d.catchAll === true).map((d) => d.name),
    ];
    return (r: MessageRow): Arrival | null => {
      if (inSent || !r.recipients) return null;
      const stored = byBox.get(r.mailboxId) ?? new Set<string>();
      const a = arrivalOf(r.recipients.addresses, { stored, catchAllDomains });
      // A mailbox not known yet says nothing (its main address could be the one).
      const boxMain = mainOf.get(r.mailboxId);
      return boxMain !== undefined && arrivalShown(a, boxMain) ? a : null;
    };
  }, [ctx.mailboxes, ctx.account, ownAddrs.data, ownDomains.data, inSent]);
  // The To column, account-wide (never per page, so it does not come and go between pages or filters): only when some
  // address is not a mailbox's main one, or some catch-all is on. Hidden until the mailboxes, addresses and domains have
  // all been read (a read that fails keeps it hidden).
  const arrivalsPossible = useMemo(() => {
    if (inSent || !ctx.mailboxes || !ownAddrs.data || !ownDomains.data) return false;
    const mains = new Set(ctx.mailboxes.map((b) => (b.address ?? '').toLowerCase()));
    return ctx.account?.catchAll === true
      || ownDomains.data.some((d) => d.catchAll === true)
      || ownAddrs.data.some((a) => !mains.has(a.address.toLowerCase()));
  }, [inSent, ctx.mailboxes, ctx.account, ownAddrs.data, ownDomains.data]);
  // A row's id: its conversation, or its email.
  const rowKey = useCallback((r: MessageRow) => (threads ? `${r.mailboxId}/${r.threadId}` : r.key), [threads]);
  // On the web the list and an email always stand beside each other where both fit: until the person opens one, the newest
  // is shown and stays unread (`peek`). The table view and a phone have the list alone.
  const measuredOne = useContainerNarrow(ONE_PANE_MAX_PX + 1);
  // Before the first measure a small window counts as one pane: a second pane that came and went would move the focus
  // into the search field (and open a phone's keyboard).
  const [measured, setMeasured] = useState(false);
  useLayoutEffect(() => setMeasured(true), []);
  const onePane = measured ? measuredOne : web && window.innerWidth <= ONE_PANE_MAX_PX + 320;
  const menuBeside = useContext(MenuBesideContext);
  const newest = rowsSeen?.[0];
  const wide = useIsWide(1180);
  const [paneP, setPane] = usePaneWidth('mail', 'reading', PANE_ON);
  const paneRight = web && wide && paneP === 1;
  const place = useRef<{ top: number; id: string | undefined }>({ top: 0, id: undefined });
  const [stars, setStars] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [listW, setListW] = usePaneWidth('mail', 'list', LIST_W);
  const peekId = paneRight && selectedMail === undefined && newest ? rowKey(newest) : undefined;
  const shownMail = selectedMail ?? peekId;
  const twoPanes = paneRight;
  const columns = useMemo(() => {
    // The bare address under the table's To header, and the Catch-all tag after it.
    const arrivalCell = (a: Arrival | null) => (a ? (
      <MarkCell gutter={false} weight="quiet" after={a.catchAll ? <Tag tone="neutral">{t('arrival.catchAll')}</Tag> : undefined} keepAfter={a.catchAll}>
        {a.address}
      </MarkCell>
    ) : null);
    const arrivalText = (r: MessageRow): string => arrivalFor(r)?.address ?? '';
    // The To column and a list row's tags (the +tag, then the Catch-all tag) only while an arrival can be said.
    const listTags = !inSent && arrivalsPossible;
    // How many emails the conversation has, and when the last one came.
    const split = twoPanes;
    const isOpen = (r: MessageRow) => rowKey(r) === shownMail;
    const emailCount = (r: MessageRow) => {
      const count = r.count ?? 1;
      return count > 1 && (
        <SignText key="count" sign={{ icon: 'message' }} tone="note" weight="strong">
          <bdi aria-hidden="true">{formatNumber(count)}</bdi><SrOnly>{t('reader.count', { count })}</SrOnly>
        </SignText>
      );
    };
    const emailTime = (r: MessageRow) => (
      <span className={s.time}>
        {filesAtEnd && files(r)}
        {!split && emailCount(r)}
        <RowNote><When at={r.at} text={compactTime(r.at, now)} /></RowNote>
      </span>
    );
    const files = (r: MessageRow) => r.attachments && <Icon key="files" name="paperclip" size="sm" label={t('col.attMark')} />;
    // In the list the paperclip stands at the row's end with the number of emails, so names and times keep their edges.
    const filesAtEnd = web && !split && (table || narrow);
    const marks = (r: MessageRow) => {
      const send = r.sendId ? sendById.get(r.sendId) : undefined;
      return [
        !filesAtEnd && files(r),
        !threads && r.tag && <Tag key="tag" tone="neutral">{t('tag', { tag: r.tag })}</Tag>,
        !threads && listTags && arrivalFor(r)?.catchAll && <Tag key="catchAll" tone="neutral">{t('arrival.catchAll')}</Tag>,
        inSent && send && <SendPill key="delivery" send={send} />,
      ].filter(Boolean);
    };
    const identity = (r: MessageRow, small: boolean) => (
      <MailIdentity address={inSent ? recipientParts(r)?.first ?? '' : r.from} name={inSent ? undefined : r.fromName} small={small} />
    );
    const subject = (r: MessageRow) => r.subject || t('reader.noSubject');
    // Compact rows (a phone, the list beside an open email): the name alone, the address is in the opened email. A name
    // written like an address could pass for another sender's, so there the real address stands in its place.
    const briefName = (r: MessageRow) => inSent ? firstWho(r)
      : r.fromName && !/[@\uFE6B\uFF20]/.test(r.fromName) ? r.fromName : r.from;
    const briefWho = (r: MessageRow) => {
      if (inSent) return whoText(r);
      const { others } = senderParts(r);
      const who = briefName(r);
      return others > 0 ? fromMore(who, others) : who;
    };
    const from = t(inSent ? 'col.to' : 'col.from');
    const terminalLine = (r: MessageRow) => r.snippet ? `${t('list.who', { who: whoText(r) })} ${r.snippet}` : whoText(r);
    const messages = messageColumns<MessageRow>({
      listOnly: true,
      beside: split,
      whenMiddle: true,
      labels: { mark: t('col.sender'), title: web ? from : t('col.subject'), line: web ? t('col.subject') : from, when: t('col.when') },
      unread: (r) => r.unread,
      unreadLabel: t('col.unreadMark'),
      open: isOpen,
      mark: (r) => identity(r, true),
      title: web ? briefWho : subject,
      marks,
      line: web ? (r) => (
        <MessageLineFit
          keeps={<MarkCell gutter={false} weight={r.unread ? 'strong' : 'quiet'}>{subject(r)}</MarkCell>}
          rest={r.snippet}
        />
      ) : terminalLine,
      lineText: web ? (r) => r.snippet ? `${subject(r)} ${r.snippet}` : subject(r) : terminalLine,
      when: emailTime,
      whenValue: (r) => r.at,
    });
    // Beside an open email the first line is for the sender, the participant count and the time. The marks and the number
    // of emails end the second line, and are never cut.
    if (split) return messages.filter((c) => c.meta?.list === 'primary' || c.meta?.list === 'status').map((column) => (column.meta?.list !== 'primary' ? column : {
      ...column,
      cell: ({ row: { original: r } }: { row: { original: MessageRow } }) => {
        const others = (inSent ? recipientParts(r) : senderParts(r))?.others ?? 0;
        return (
          <span ref={tellsLine} className={s.line} data-unread={r.unread ? '' : undefined} data-open={isOpen(r) ? '' : undefined}><span className={s.lineIn}>
            <span className={s.dot}>{r.unread && <span role="img" aria-label={t('col.unreadMark')} />}</span>
            <bdi className={s.who}>{briefName(r)}{others > 0 && ` ${t('list.others', { others: String(others) })}`}</bdi>
            <span className={s.what}><bdi>{subject(r)}</bdi>{r.snippet && <> <bdi className={s.first}>{r.snippet}</bdi></>}</span>
            {marks(r)}{emailCount(r)}
          </span></span>
        );
      },
    }));
    // The full list uses two-line cells on common column edges. If they don't fit, the table
    // switches to the same message rows as the reader's list. Table view keeps its own columns.
    if (web && !table && !narrow && !split) return [
      ...messages,
      col.accessor(whoText, {
        id: inSent ? 'to' : 'from', header: from, meta: { width: tight ? '248px' : '184px', priority: 1, list: false, pinned: true },
        cell: (c) => {
          const r = c.row.original;
          const { others } = senderParts(r);
          const name = inSent || !r.fromName ? whoText(r) : others ? fromMore(r.fromName, others) : r.fromName;
          return (
            <Row>
              <UnreadMark unread={r.unread} label={t('col.unreadMark')} />
              {identity(r, false)}
              <CellLines>
                <MarkCell gutter={false} weight={r.unread ? 'strong' : 'quiet'}>{name}</MarkCell>
                {!inSent && r.fromName && <RowNote cut><bdi>{r.from}</bdi></RowNote>}
              </CellLines>
            </Row>
          );
        },
      }),
      col.accessor(subject, {
        id: 'subject', header: t('col.subject'), meta: { size: 'fill', minWidth: 180, priority: 1, list: false, pinned: true },
        cell: (c) => {
          const r = c.row.original;
          return (
            <CellLines>
              <MarkCell gutter={false} weight={r.unread ? 'strong' : 'quiet'} after={marks(r)}>{subject(r)}</MarkCell>
              {r.snippet && <RowNote cut><bdi>{r.snippet}</bdi></RowNote>}
            </CellLines>
          );
        },
      }),
      col.accessor('at', { header: t('col.when'), meta: { width: tight ? '128px' : '104px', minWidth: tight ? 128 : 104, align: 'end', priority: 1, list: false, pinned: true }, cell: (c) => emailTime(c.row.original) }),
    ];
    return [
      ...messages,
      // The table view, and a wide terminal: one line per email.
      ...(inSent ? [col.accessor((r) => toText(r), {
        id: 'to', header: t('col.to'), meta: { size: 'fit', minWidth: 160, maxWidth: 280, priority: 1, list: false, fitText: (r) => toText(r), fitPad: AFTER_GAP + SENDER_BOLD_ROOM },
        cell: (c) => {
          const r = c.row.original, p = recipientParts(r);
          if (!p) return <MarkCell gutter={false} weight="quiet">{t('list.toUnknown')}</MarkCell>;
          return <MarkCell gutter={false} weight={r.unread ? 'strong' : 'quiet'} after={p.others > 0 ? t('list.others', { others: String(p.others) }) : undefined} keepAfter={p.others > 0}>{p.bcc ? t('list.bccFirst', { first: p.first }) : p.first}</MarkCell>;
        },
      })] : [col.accessor((r) => senderText(r, fromMore), {
        // The last term is the unread dot's gutter with its gap (MarkCell: 16 px and 4 px): any more is taken from the subject.
        id: 'from', header: t('col.from'), meta: { size: 'fit', minWidth: 160, maxWidth: 280, priority: 1, list: false, fitText: (r) => senderText(r, fromMore), fitPad: AFTER_GAP + SENDER_BOLD_ROOM + (web ? 20 : 24) },
        cell: (c) => {
          const r = c.row.original, p = senderParts(r);
          return (
            // The unread dot keeps one start gutter across rows. In a terminal it is the table's own row mark.
            <MarkCell mark={web ? <UnreadMark unread={r.unread} label={t('col.unreadMark')} /> : undefined} gutter={web} weight={r.unread ? 'strong' : 'quiet'} after={p.others > 0 ? t('list.others', { others: String(p.others) }) : undefined} keepAfter={p.others > 0}>
              {p.first}
            </MarkCell>
          );
        },
      })]),
      col.accessor((r) => r.subject || t('reader.noSubject'), {
        // A little less in a terminal: at 120 columns beside the rail, a row with its ⋯ menu still has its time.
        id: 'subject', header: t('col.subject'), meta: { size: 'fill', grow: 3, minWidth: web ? 200 : 176, priority: 1, list: false },
        cell: (c) => <MarkCell gutter={false} weight={c.row.original.unread ? 'strong' : 'quiet'} after={c.row.original.attachments ? <Icon name="paperclip" size="sm" label={t('col.attMark')} /> : undefined} keepAfter>{c.getValue()}</MarkCell>,
      }),
      // A conversation row carries no +tag (its emails may have several): the column is for single emails.
      ...(threads ? [] : [col.accessor('tag', { header: t('col.tag'), meta: { size: 'fit', maxWidth: 140, priority: 3, list: false, fitText: (r) => (r.tag ? t('tag', { tag: r.tag }) : '') }, cell: (c) => (c.getValue() ? <Tag tone="neutral">{t('tag', { tag: c.getValue() ?? '' })}</Tag> : null) })]),
      // Where it reached the person (received mail only): the table's fitted To column, blank where it says nothing new.
      // A list row has no room for it: a catch-all arrival shows there as its plain tag alone, after the +tag (no control
      // inside a row; the name it came to is in the reader).
      ...(!listTags ? [] : [
        col.accessor((r) => arrivalText(r), { id: 'arrival', header: t('col.to'), enableSorting: false, meta: { size: 'fit', maxWidth: 240, priority: 3, list: false, fitText: (r) => arrivalText(r) }, cell: (c) => arrivalCell(arrivalFor(c.row.original)) }),
      ]),
      ...(threads ? [col.accessor((r) => r.count ?? 1, { id: 'count', header: t('col.count'), meta: { size: 'fit', mono: true, priority: 4, align: 'end', list: false, fitText: (r) => ((r.count ?? 1) > 1 ? String(r.count ?? 1) : '') }, cell: (c) => (c.getValue() > 1 ? String(c.getValue()) : '') })] : []),
      ...(inSent
        ? [col.accessor((r) => r.sendId ?? '', {
            // In the list the delivery status follows the subject.
            id: 'delivery', header: t('col.delivery'), meta: { width: '120px', priority: 3, list: false },
            cell: (c) => { const s = sendById.get(c.getValue()); return s ? <SendPill send={s} /> : null; },
          })]
        : []),
      // The time steps down on read rows with the sender and the subject. Kept with them (priority 1): an Inbox with no
      // dates (a terminal's narrow content beside the rail) is worse than a shorter subject.
      col.accessor('at', { header: t('col.when'), meta: { size: 'fit', minWidth: 104, align: 'end', priority: 1, list: false, fitText: (r) => whenText(r.at), fitPad: UNREAD_ROOM }, cell: (c) => <MarkCell gutter={false} weight={c.row.original.unread ? 'strong' : 'quiet'}>{whenText(c.getValue())}</MarkCell> }),
    ];
  }, [t, inSent, sendById, threads, fromMore, toText, firstWho, whoText, now, web, table, narrow, tight, twoPanes, shownMail, rowKey, arrivalFor, arrivalsPossible]);
  const view = useDataView<MessageRow>({
    rows: rowsSeen,
    context: viewKey,
    columns,
    getRowId: rowKey,
    search: ['subject', 'from'],
    filters,
    more: true,
    server: { hasMore, isLoading: (rowsSeen === undefined && !listState.error) || listState.loading, error: listState.error },
  });
  // ?m= (the email a conversation was opened on, Reader.tsx) belongs to the open row: closing it, opening another row
  // and another folder drop it with ?sel, so the next open lands on the folder's newest email again.
  const [mP, setM] = useSearchParam('m');
  const dropM = () => {
    if (mP !== undefined) setM(undefined, { replace: true });
  };
  // The open row's own write first (a new history entry, or in place), then ?m= leaves that entry in place: Back still
  // returns to the email that was open.
  const openRow = (id: string | undefined, opts?: { replace?: boolean }) => {
    view.open(id, opts);
    dropM();
  };
  // Another folder starts with nothing picked, however it was reached (a tab, Open Inbox, Back or Forward, a link).
  const shownBox = useRef(box);
  useEffect(() => {
    if (shownBox.current === box) return;
    shownBox.current = box;
    view.setSelected(new Set());
  }, [box, view]);
  const f = view.query.filters;
  const onlyBox = ctx.mailboxes?.length === 1 ? ctx.mailboxes[0]?.id : undefined;
  const wantTagBox = f.mb || onlyBox;
  useEffect(() => setTagBox(wantTagBox), [wantTagBox]);
  // A +tag belongs to the mailbox it was picked in: another mailbox, or none, clears it (never kept for the next pick).
  // Read from the address itself: the Tag filter is offered only once the new mailbox's tags are read, so the view's
  // own value is empty in between. `tagAt`: the mailbox and +tag last seen; a +tag that arrives with the new mailbox
  // (a link) is that mailbox's own.
  const { setFilter } = view;
  const [tagP] = useSearchParam('tag');
  const tagNow = tagP || undefined;
  const tagAt = useRef({ box: wantTagBox, tag: tagNow });
  useEffect(() => {
    const was = tagAt.current;
    tagAt.current = { box: wantTagBox, tag: tagNow };
    if (!tagNow) return;
    const moved = was.box !== undefined && was.box !== wantTagBox && was.tag === tagNow;
    if (moved || (!wantTagBox && ctx.mailboxes !== undefined)) setFilter('tag', undefined);
  }, [wantTagBox, tagNow, ctx.mailboxes, setFilter]);
  // Delivery is a filter of Sent only: once another folder shows, its ?status goes (a later visit to Sent starts with
  // every sent email, never under a filter left behind).
  const [statusP, setStatusP] = useSearchParam('status');
  useEffect(() => {
    if (!inSent && statusP !== undefined) setStatusP(undefined, { replace: true });
  }, [inSent, statusP, setStatusP]);
  // Sent's delivery read follows the list's Mailbox and Delivery filters.
  const sendsMailbox = f.mb || undefined;
  const sendsState = inSent ? f.status || undefined : undefined;
  useEffect(() => setSendsAsk((x) => (x.mailbox === sendsMailbox && x.state === sendsState ? x : { mailbox: sendsMailbox, state: sendsState })), [sendsMailbox, sendsState]);
  // A sends page read again (a send, a cancel) can end elsewhere than when the next was read on from it: the pages after
  // it are let go and read on from its fresh end, so no send falls between two pages.
  useEffect(() => {
    for (let i = 0; i < sendCursors.length - 1; i++) {
      const pg = sendPages[i];
      if (!pg?.data || pg.isFetching) continue;
      const fresh = pg.data.next ?? undefined;
      if (fresh === sendCursors[i + 1]) continue;
      setSendsAt({ base: sendsBase, cursors: [...sendCursors.slice(0, i + 1), ...(fresh !== undefined && !sendCursors.slice(0, i + 1).includes(fresh) ? [fresh] : [])] });
      return;
    }
  }, [sendPages, sendCursors, sendsBase]);
  // Read on, one page after another, while a row shown has its send on no page read yet and older sends remain; never
  // past a day before the oldest such row's time (its send was made then or just before; an older one was let go), and
  // at most ALL_PAGES_MAX pages.
  const sendsLast = sendPages[sendPages.length - 1];
  const sendsNext = inSent && sendsRead === -1 && sendsLast?.data && !sendsLast.isFetching ? (sendsLast.data.next ?? null) : null;
  const oldestSend = sendsLast?.data?.items[sendsLast.data.items.length - 1]?.createdAt ?? null;
  const sendsOn = sendsNext !== null && !sendCursors.includes(sendsNext) && sendCursors.length < ALL_PAGES_MAX
    && (rowsSeen ?? []).some((r) => r.sendId !== null && !sendById.has(r.sendId) && (oldestSend === null || oldestSend >= r.at - SEND_COPY_SLACK));
  useEffect(() => {
    if (sendsOn && sendsNext !== null) setSendsAt({ base: sendsBase, cursors: [...sendCursors, sendsNext] });
  }, [sendsOn, sendsNext, sendCursors, sendsBase]);
  // Who wrote it, and from which day to which: asked of the server, in every page of the list.
  const [fromP, setFromP] = useSearchParam('from');
  const [sinceP, setSinceP] = useSearchParam('since');
  const [untilP, setUntilP] = useSearchParam('until');
  const whoAsked = web && fromP ? fromP : '', sinceDay = web && dayStart(sinceP) !== undefined ? sinceP! : '', untilDay = web && dayStart(untilP) !== undefined ? untilP! : '';
  const asks: MoreAsked = {
    from: whoAsked, since: sinceDay, until: untilDay,
    set: (k, v) => {
      (k === 'from' ? setFromP : k === 'since' ? setSinceP : setUntilP)(v || undefined, { replace: true });
      if (view.query.page > 1) view.setPage(1);
    },
    clear: () => { setFromP(undefined, { replace: true }); setSinceP(undefined, { replace: true }); setUntilP(undefined, { replace: true }); },
  };
  const asking = Boolean(whoAsked || sinceDay || untilDay);
  const clearAsked = () => { view.clearAll(); if (asking) asks.clear(); };
  const params: ListParams = { ...(whoAsked ? { from: whoAsked } : {}), ...(sinceDay ? { since: dayStart(sinceDay)! } : {}), ...(untilDay ? { before: dayStart(untilDay, 1)! } : {}), folder: box, mailbox: f.mb || undefined, q: view.query.q || undefined, tag: f.tag || undefined, unread: f.unread === '1', att: f.att === '1', status: inSent ? f.status || undefined : undefined };
  const base = JSON.stringify([threads, params]);
  const cursors = useMemo<(string | undefined)[]>(() => (asked.base === base ? asked.cursors : [undefined]), [asked, base]);
  const more = asked.base === base ? asked.more : 0;
  const parents = useMemo<(string | undefined | null)[]>(() => (asked.base === base ? asked.parents : [null]), [asked, base]);
  useEffect(() => {
    if (asked.base === base) return;
    setAsked({ base, cursors: [undefined], parents: [null], more: 0 });
    // A fresh visit (another folder, filter or search, or back to this one) gets its start again afresh.
    setRestarted(null);
  }, [asked.base, base]);
  // Only the first page re-reads on its own: while it is the only one shown, or while nothing is shown yet (page 1 kept
  // under Keep looking, so new mail there shows).
  const pages = source.useQueries<Paged<MessageRow>, ListParams>(threads ? 'threads' : 'messages', cursors.map((c) => ({ ...params, cursor: c })), { refetchInterval: visible && (cursors.length === 1 || (rowsSeen !== undefined && rowsSeen.length === 0)) ? 30_000 : false });
  const first = pages[0];
  const last = pages[pages.length - 1];
  // The pages read so far, up to the first one not read: a later page that fails keeps the rows above it.
  const readCount = pages.findIndex((p) => !p.data);
  const shown = readCount === -1 ? pages : pages.slice(0, readCount);
  const joined = useJoinedPages<MessageRow>(shown.length > 0 ? shown : pages);
  const previewsOn = web && visible && threads && !table && Boolean(first?.data?.items.length) && !first?.error;
  // The emails themselves, read as far back as the conversations shown (the web's further pages too).
  const [pvAsked, setPvAsked] = useState<{ base: string; cursors: (string | undefined)[] }>({ base: '', cursors: [undefined] });
  const pvCursors = useMemo<(string | undefined)[]>(() => (pvAsked.base === base ? pvAsked.cursors : [undefined]), [pvAsked, base]);
  const previews = source.useQueries<Paged<MessageRow>, ListParams>('messages', pvCursors.map((c) => ({ ...params, cursor: c })), { enabled: previewsOn });
  const pvRows = useJoinedPages<MessageRow>(previews.some((p) => p.data) ? previews.filter((p) => p.data) : previews);
  const previewRows = previewsOn && !previews[0]?.error ? pvRows : undefined;
  const pvLast = previews[previews.length - 1];
  const pvNext = pvLast?.data && !pvLast.isFetching ? pvLast.data.next ?? null : null;
  // A conversation's time counts every folder, so no time says how far to read: until each one shown has its email.
  const pvMissing = useMemo(() => {
    if (!joined || !previewRows) return false;
    const have = new Set(previewRows.map((m) => `${m.mailboxId}/${m.threadId}`));
    return joined.some((r) => !have.has(r.key));
  }, [joined, previewRows]);
  // The conversations read again say something new: their emails are read again too, so no old words stand under a new time.
  const pvFor = useRef<{ base: string; data: unknown }>({ base: '', data: undefined });
  const pvAgain = useRef<(() => unknown) | undefined>(undefined);
  pvAgain.current = previews[0]?.refetch;
  const convos = first?.data;
  useEffect(() => {
    const was = pvFor.current;
    pvFor.current = { base, data: convos };
    if (previewsOn && convos && was.base === base && was.data !== undefined && was.data !== convos) void pvAgain.current?.();
  }, [base, convos, previewsOn]);
  // A page read again (a new email) can end elsewhere than when the next was read on from it: the pages after it are let go
  // and read on from its fresh end, so no email falls between two pages.
  useEffect(() => {
    const at = pvCursors.findIndex((c, i) => i > 0 && previews[i - 1]?.data !== undefined && !previews[i - 1]!.isFetching && (previews[i - 1]!.data!.next ?? undefined) !== c);
    if (at > 0) setPvAsked({ base, cursors: pvCursors.slice(0, at) });
    else if (web && previewsOn && pvNext !== null && pvMissing && !pvCursors.includes(pvNext) && pvCursors.length < ALL_PAGES_MAX) setPvAsked({ base, cursors: [...pvCursors, pvNext] });
  }, [web, previewsOn, previews, pvNext, pvMissing, pvCursors, base]);
  // A row seen on two pages (the list moved under its cursors after a write) is shown once.
  const listed = useMemo(() => {
    const seen = new Set<string>();
    return withPreviews(joined, previewRows)?.filter((r) => {
      const k = threads ? `${r.mailboxId}/${r.threadId}` : r.key;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [joined, threads, previewRows]);
  // Under "Unread" an email opened from the list keeps its place, as read.
  const { rows, forget, reset: forgetOpened } = useOpenedRows(listed, { on: f.unread === '1', list: base, openId: selectedMail, idOf: rowKey, asRead });
  // So many accounts share their mail with this person that one list of all of them is too long (400
  // MAIL_LIST_CHOOSE_MAILBOX): no failure, the list asks for a mailbox instead.
  const chooseBox = first?.error?.code === 'MAIL_LIST_CHOOSE_MAILBOX';
  // The way on from that ask: the person's default mailbox when this session sees it (a key limited to one realm sees
  // only that realm's), else one they own, else the first they see; then the Mailbox filter shows to pick any other.
  const chooseMine = mailboxToShow(ctx.mailboxes ?? [], ctx.account?.defaultMailboxId);
  // While a page let go is read again from a fresh end (below), the rows on screen stay until that read lands: the list
  // never shrinks under the person and the open email keeps its row.
  // Named by this view and the page's own cursor: any other view, or the page let go itself (Refresh, a restart, another
  // folder, filter or search), ends the hold at once, so rows of one list never stand in for another's.
  const [replacing, setReplacing] = useState<{ base: string; cursor: string } | null>(null);
  const rp = replacing !== null && replacing.base === base ? cursors.indexOf(replacing.cursor) : -1;
  const holding = !chooseBox && rp > 0 && !pages[rp]?.data && !pages[rp]?.error;
  useEffect(() => {
    if (holding) return;
    setReplacing(null);
    setSeen({ key: viewKey, base, rows: chooseBox ? NO_ROWS : rows });
  }, [rows, chooseBox, holding, viewKey, base]);
  // The rows on screen belong to the list asked for before (another mailbox, filter or search), or none is read yet.
  const listOld = rowsSeen === undefined || seen.base !== base;
  // The next cursor of the last page read (kept while that page is read again, so a re-read never shows the list as
  // ended or empty); one the list has read already (an answer that repeats itself) ends the list there.
  const rawNext = readCount === -1 ? (last?.data?.next ?? null) : null;
  const nextCursor = rawNext !== null && !cursors.includes(rawNext) ? rawNext : null;
  // The cursor a new page is read from: only once the last page's own read has settled (a page being read again may
  // end elsewhere, and its old cursor would skip the rows in between). `nextCursor` above is for what the list says.
  const chainNext = last?.isFetching ? null : nextCursor;
  useEffect(() => setHasMore(nextCursor !== null), [nextCursor]);
  // "Look" at what was held back (`open=only`, from the menu) leads to the email itself when it is the folder's only one,
  // with its reason and its answers in sight; the arrow leads to the folder's list. Several, or none, stay the list.
  const [openP, setOpenP] = useSearchParam('open');
  useEffect(() => {
    if (!web || openP !== 'only' || listOld || readCount !== -1) return;
    const r = nextCursor === null && rowsSeen?.length === 1 ? rowsSeen[0] : undefined;
    // In place of this address: Back leads to where the person pressed, never here again.
    setOpenP(undefined, { replace: true });
    if (r) shownList.current.openRow(rowKey(r), { replace: true });
  }, [web, openP, listOld, readCount, nextCursor, rowsSeen, rowKey, setOpenP]);
  // "Show more" asks the view for one more page; the next cursor is read for it (once per press).
  const wanted = view.query.page;
  const lastBare = cursors.length > 1 && last?.data?.items.length === 0;
  useEffect(() => {
    // The web's list turns pages of PER emails: it reads on until the page asked for has its first email.
    // A page that came without any stops it: the list says so, and Keep looking reads one more per press.
    const need = web ? wanted > 1 && !lastBare && rowsSeen !== undefined && rowsSeen.length <= (wanted - 1) * PER : wanted - 1 > more;
    if (need && chainNext) setAsked({ base, cursors: [...cursors, chainNext], parents: [...parents, cursors[cursors.length - 1]], more: more + 1 });
  }, [wanted, more, chainNext, cursors, parents, base, web, rowsSeen, lastBare]);
  // The web's "Older" on a page the server filled only in part: one more read, whose emails join that page. Pressed while
  // the list is read again, it waits for the fresh end and reads on from there.
  const [onward, setOnward] = useState<string | null>(null);
  const readOn = () => setOnward(base);
  useEffect(() => {
    if (onward === null) return;
    if (onward === base && !chainNext && last?.isFetching) return;
    setOnward(null);
    if (onward === base && chainNext) setAsked({ base, cursors: [...cursors, chainNext], parents: [...parents, cursors[cursors.length - 1]], more: more + 1 });
  }, [onward, base, chainNext, last?.isFetching, cursors, parents, more]);
  // Pages let go because an earlier one ended elsewhere (below) are read on again by themselves, as many as there were:
  // the web's page never gets shorter under the person.
  const [owed, setOwed] = useState<{ base: string; pages: number }>({ base: '', pages: 0 });
  useEffect(() => {
    if (!web || owed.pages === 0 || last?.isFetching || !last?.data) return;
    const go = owed.base === base && chainNext !== null;
    setOwed({ base, pages: go ? owed.pages - 1 : 0 });
    if (go) setAsked({ base, cursors: [...cursors, chainNext], parents: [...parents, cursors[cursors.length - 1]], more: more + 1 });
  }, [web, owed, last?.isFetching, last?.data, base, chainNext, cursors, parents, more]);
  // Nothing shown yet but more on the server (a page can come back rowless with a next cursor: one call reads only so
  // far): the list says so and Keep looking reads exactly one next page per press, never on its own. Page 1 stays (the
  // list's own refresh target), with the pages that have rows; the rowless pages between are let go, so presses never
  // pile up reads.
  const keep = !chooseBox && rows !== undefined && rows.length === 0 && nextCursor !== null;
  const keepLooking = () => {
    // Pressed while the last page is read again: the press waits for nothing; the next press reads on from the fresh cursor.
    if (!chainNext) return;
    const keptAt = cursors.map((_, i) => i).filter((i) => i === 0 || (pages[i]?.data?.items.length ?? 0) > 0);
    const last = cursors.length - 1;
    // The new page's parent is the last page only when that page stays (page 1, or one with rows).
    setAsked({ base, cursors: [...keptAt.map((i) => cursors[i]), chainNext], parents: [...keptAt.map((i) => parents[i] ?? null), keptAt.includes(last) ? cursors[last] : null], more });
  };
  // A page read again (a write, the 30 s re-read, a mount) can end elsewhere than when the page after it was read on
  // from it: new mail moved its end. The pages after it are let go and the list reads on from its fresh end, so no row
  // falls between two pages; the person's Show more count stays.
  useEffect(() => {
    for (let i = 1; i < cursors.length; i++) {
      const from = parents[i];
      if (from === null) continue;
      const j = cursors.indexOf(from);
      if (j < 0 || j >= i) continue;
      const pg = pages[j];
      if (!pg?.data || pg.isFetching) continue;
      const fresh = pg.data.next ?? null;
      if (fresh === cursors[i]) continue;
      const nextC = cursors.slice(0, i);
      const nextP = parents.slice(0, i);
      const pushed = fresh !== null && !nextC.includes(fresh);
      if (fresh !== null && pushed) {
        nextC.push(fresh);
        nextP.push(from);
        setReplacing({ base, cursor: fresh });
      }
      // The pages let go beyond the one read afresh count as presses not yet answered: Show more reads them again one
      // after another, never more than the person asked for.
      if (pushed) setOwed((o) => ({ base, pages: cursors.length - nextC.length + (o.base === base ? o.pages : 0) }));
      setAsked({ base, cursors: nextC, parents: nextP, more: pushed ? Math.max(0, more - (cursors.length - nextC.length)) : more });
      return;
    }
  }, [pages, cursors, parents, base, more]);
  // 422 INVALID_CURSOR: the set of mailboxes changed while paging (one was shared, created or deleted), so the cursors
  // name nothing now. The list starts again from page 1, read afresh, once per view; a second one is an error.
  const cursorGone = pages.some((p, i) => (i > 0 || cursors[0] !== undefined) && p.error?.code === 'INVALID_CURSOR');
  const mayRestart = restarted !== base;
  const laterFailed = pages.find((p, i) => (i > 0 || cursors[0] !== undefined) && p.error && (p.error.code !== 'INVALID_CURSOR' || !mayRestart));
  const { setPage } = view;
  const toFirst = () => {
    setReplacing(null);
    setAsked({ base, cursors: [undefined], parents: [null], more: 0 });
    setPage(1);
    void first?.refetch();
  };
  useEffect(() => {
    if (!cursorGone || !mayRestart) return;
    setRestarted(base);
    setAsked({ base, cursors: [undefined], parents: [null], more: 0 });
    setPage(1);
    void first?.refetch();
  }, [cursorGone, mayRestart, base, setPage, first]);
  // Refresh (and a bulk write) starts again from page 1 with all of the list's own state; so does Try again.
  const refresh = () => {
    if (previewsOn) for (const p of previews) void p.refetch();
    setRestarted(null);
    toFirst();
  };
  // A long run (Mark all read sends one batch after another) can end when the person is in another folder already: that
  // list is read again where it stands, and only the list the run began in starts again from page 1.
  const shownList = useRef({ base, refresh, first, view, openRow });
  shownList.current = { base, refresh, first, view, openRow };
  const refreshAfterRun = () => {
    const now = shownList.current;
    if (now.base === base) now.refresh();
    else void now.first?.refetch();
  };
  // The person's own Refresh asks for the list as it is now: rows kept because they were opened go, but the open one.
  const refreshAll = () => {
    forgetOpened();
    refresh();
  };
  // With nothing shown, a later page that failed is the list's error (its Try again starts again from page 1); with
  // rows shown it is the band above them.
  const listError = chooseBox ? undefined : (first?.error ?? (rows !== undefined && rows.length === 0 ? laterFailed?.error : undefined));
  const listLoading = rows !== undefined && rows.length === 0 && !chooseBox && !keep && (last?.isFetching ?? false);
  useEffect(() => setListState((x) => (x.error === listError && x.loading === listLoading ? x : { error: listError, loading: listLoading })), [listError, listLoading]);

  const batch = useWrite<{ items: readonly MsgRef[]; action: BatchAction }, readonly BatchItemResult[]>('batch');
  // Move to Inbox has no batch action: each message's own folder change.
  const moveOne = useWrite<MsgSet>('messageSet');
  /** The last press that put an email where the list stood. */
  const openedAt = useRef(0);
  const [busy, setBusyShown] = useState(false);
  // The same, known at once: a message's Try again is no control of the list, so nothing turns it off while a run goes on.
  const running = useRef(false);
  // The lines' own buttons: the pressed email's go off at once, the others' only when the answer takes longer than a moment. A press
  // on another line before that does nothing either way (runBulk), and no line is drawn twice for an answer that is there quickly.
  const [lineHold, setLineHold] = useState<{ all: boolean; rows: ReadonlySet<string> }>(NONE_HELD);
  const holdAll = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(holdAll.current), []);
  const setBusy = (on: boolean, pressed: readonly MessageRow[] = []) => {
    running.current = on;
    setBusyShown(on);
    clearTimeout(holdAll.current);
    setLineHold(on ? { all: false, rows: new Set(pressed.map(rowKey)) } : NONE_HELD);
    // A transition: all lines are drawn for it, and nothing a person does meanwhile waits for them.
    if (on) holdAll.current = setTimeout(() => startTransition(() => setLineHold((h) => ({ ...h, all: true }))), HOLD_ALL_MS);
  };
  // When the lines last moved (an email left, or a new one came): another one stands under the pointer then, and for a
  // moment a line's own buttons take no press, so a press never moves an email nobody chose.
  const leftAt = useRef(0);
  const stood = useRef<readonly string[]>([]);
  useLayoutEffect(() => {
    const now = (rowsSeen ?? NO_ROWS).map(rowKey);
    if (stood.current.some((id, i) => now[i] !== id)) leftAt.current = Date.now();
    stood.current = now;
  }, [rowsSeen, rowKey]);
  // Delete forever: the exact messages, resolved before the dialog asks; only that set is sent. The question belongs to the
  // list its rows were picked in: with another list on screen (Back, another filter) it goes, and nothing is deleted.
  const [purging, showPurge] = useWindow('mail-bulk-purge');
  const [purge, setPurge] = useState<{ base: string; found: { ref: MsgRef; row: MessageRow }[] } | null>(null);
  useEffect(() => {
    if (!purging) setPurge(null);
  }, [purging]);
  if (purge !== null && purge.base !== base) setPurge(null);
  const confirmPurge = purging && purge !== null && purge.base === base ? purge.found : null;
  // A message whose Try again starts a run of this list (`say` shows it and gives its key). Pressed while another run goes
  // on it starts nothing beside that one: the same message comes once more. One message starts one run, however often it
  // is pressed, and only for the account and realm it was said in: a switch takes it away, and so does the end of this
  // list (another screen or page), whose rows and question it needs. A failure that arrives after that end is still said,
  // without Try again (`retry` is undefined). `asks`: Try again leads to a question over this very list (Delete forever), so
  // another mailbox, filter or search ends it as well.
  const said = useRef(new Set<() => void>());
  const saidHere = useRef(new Set<() => void>());
  const gone = useRef(false);
  useEffect(() => {
    const open = said.current;
    gone.current = false;
    return () => {
      gone.current = true;
      for (const away of [...open]) away();
    };
  }, []);
  useEffect(() => {
    const open = saidHere.current;
    return () => { for (const away of [...open]) away(); };
  }, [base]);
  const sayWithRetry = (say: (retry: ToastAction | undefined) => string, again: () => void, asks = false) => {
    if (gone.current || (asks && shownList.current.base !== base)) { say(undefined); return; }
    const at = capture();
    const show = () => {
      let used = false;
      const press = () => {
        if (used || !alive(at)) return;
        used = true;
        forgetIt();
        if (running.current) show();
        else again();
      };
      const key = say({ label: t('list.moreAgain'), onAction: press });
      const away = () => { forgetIt(); closeToast(key); };
      const stop = onBump(away);
      const forgetIt = () => { stop(); said.current.delete(away); saidHere.current.delete(away); };
      said.current.add(away);
      if (asks) saidHere.current.add(away);
    };
    show();
  };
  // A failed read of the selection changes nothing: Try again runs the same action on the same selection.
  const resolve = async (sel: MessageRow[], again: () => void, asks = false): Promise<{ ref: MsgRef; row: MessageRow }[] | null> => {
    const began = capture();
    try {
      return await messagesBySource(sel, folder, threads);
    } catch (e) {
      if (!alive(began)) return null;
      // A conversation read only in part: nothing is changed (acting on part of it would leave the rest behind).
      if (e instanceof ThreadIncomplete) {
        sayWithRetry((retry) => showErrorToast(t('bulk.threadIncomplete'), e.failure ?? e, { retry, change: false }), again, asks);
        return null;
      }
      sayWithRetry((retry) => showErrorToast(t('bulk.failed'), e, { retry, change: false }), again, asks);
      return null;
    }
  };
  const askPurge = async (sel: MessageRow[]) => {
    if (running.current) return;
    setBusy(true);
    try {
      const found = await resolve(sel, () => void askPurge(sel), true);
      // Another list came while the picks were read: no question over it.
      if (found === null || shownList.current.base !== base) return;
      if (found.length === 0) {
        showToast({ id: 'mail-bulk-none', tone: 'info', title: t('bulk.none') /* noDetails: nothing was sent; the conversations hold no email in this folder now */ });
        return;
      }
      setPurge({ base, found });
      showPurge(true);
    } finally {
      setBusy(false);
    }
  };
  // Undo of a move out of this folder: exactly these emails go back to where they were. Trash is restored (the server knows
  // the folder before it), the others are moved to the folder they stood in (`from`), which only Inbox, Archive and Spam take: none from Held or
  // Sent. Deleting for good asks first and has none. The server learns nothing from a move to Spam, so nothing else is owed.
  const undoFor = (action: string, refs: readonly MsgRef[], from: string = box): ToastAction | undefined => {
    const to = action === 'trash' && from !== 'trash' ? 'restore' as const
      : ['archive', 'spam', 'inbox', 'not_spam'].includes(action) && (from === 'inbox' || from === 'archive' || from === 'spam') ? from : undefined;
    return to && refs.length > 0 ? { label: t('inbox.undo'), onAction: () => { void undoRef.current(refs, to); } } : undefined;
  };
  const withUndo = (action: ToastAction | undefined) => (action ? { action } : {});
  const undoMove = async (refs: readonly MsgRef[], to: 'restore' | 'inbox' | 'archive' | 'spam') => {
    if (running.current) {
      showToast({ id: 'mail-undo-wait', tone: 'info', title: t('bulk.wait'), action: { label: t('inbox.undo'), onAction: () => { void undoRef.current(refs, to); } } /* noDetails: another change runs; nothing was sent */ }, UNDO_MS);
      return;
    }
    setBusy(true);
    let back = 0;
    // Moved one after the other, several take a moment: the page says how far it is until the last one is back.
    let going: string | undefined;
    const sayGoing = () => {
      if (to === 'restore' || refs.length < 2) return;
      if (going !== undefined) closeToast(going);
      going = showToast({ tone: 'info', title: t('undo.some', { back: formatNumber(back), count: refs.length }) /* noDetails: the moves are still being made; nothing failed */ }, 0); // no clock: it is closed when the last answer is in
    };
    sayGoing();
    try {
      // The first answer that was no yes: its own reason is said, under the count of what is back.
      let no: Parameters<typeof tell>[2] | undefined;
      if (to === 'restore') {
        for (const part of batchesOf([...refs])) {
          const r = await batch.run({ items: part, action: 'restore' });
          if (r.outcome !== 'done') { no = r; break; }
          back += (r.data ?? []).filter((x) => x.result === 'ok').length;
        }
      } else {
        for (const it of refs) {
          const r = await moveOne.run({ ...it, folder: to });
          if (r.outcome === 'done') { back += 1; if (back < refs.length) sayGoing(); continue; }
          no ??= r;
          // No answer, a closed question, or the minute's limit: every further one would end the same way.
          if (r.outcome !== 'failed' || r.cancelled || r.status === 429) break;
        }
      }
      if (going !== undefined) { closeToast(going); going = undefined; }
      const count = refs.length;
      const some = t('undo.some', { back: formatNumber(back), count });
      if (no) tell(t, some, no, () => (to === 'restore' ? batch : moveOne).check());
      else if (back < count) showToast({ id: 'mail-undone', tone: 'warn', title: some, body: t('undo.moved') /* noDetails: the server names no reason but the email's folder */ });
      else showToast({ id: 'mail-undone', tone: 'ok', title: t('undo.done', { count }) /* noDetails: every email is back; nothing failed */ });
      summary.refetch();
      refreshAfterRun();
    } finally {
      if (going !== undefined) closeToast(going);
      setBusy(false);
    }
  };
  // A message's Undo is pressed later: it runs with what the list knows then.
  const undoRef = useRef(undoMove);
  undoRef.current = undoMove;
  // `picks`: whether the action was for the picked rows (their picks end with it). One row's own action and Mark all read
  // leave the picks as they are, but for a row that left the folder.
  const runBulk = async (sel: MessageRow[], action: ListAction, frozen?: { ref: MsgRef; row: MessageRow }[], picks = true) => {
    if (running.current) return;
    setBusy(true, picks ? [] : sel);
    try {
      const found = frozen ?? (await resolve(sel, () => void runBulk(sel, action, undefined, picks)));
      if (found === null) return;
      const items = found.map((x) => x.ref);
      if (items.length === 0) {
        showToast({ id: 'mail-bulk-none', tone: 'info', title: t('bulk.none') /* noDetails: nothing was sent; the conversations hold no email in this folder now */ });
        return;
      }
      const failed: BatchItemResult[] = [];
      let done = 0;
      // A write that never answered (or a whole batch refused): the selection stays as it was, nothing is known to be done.
      let unsure = false;
      // The account's write limit answered (429): the rest was not sent, and the toast says to try again in a minute.
      let limited = false;
      // Several batches, and one of them did not go through: how many emails are changed, not changed and not confirmed.
      let stopped: { done: number; left: number; open: number } | null = null;
      if (action === 'inbox') {
        // One message at a time: a refused one is counted and named like a batch item; an answer that never came (or a
        // prompt closed) stops here and says so. The write limit stops it too: every further write would be refused
        // (and would hold every other change of the account for that minute), so the rest counts as not moved.
        for (const [i, it] of items.entries()) {
          const r = await moveOne.run({ ...it, folder: 'inbox' });
          if (r.outcome === 'done') done += 1;
          else if (r.outcome === 'failed' && !r.cancelled && r.status === 429) {
            limited = true;
            failed.push(...items.slice(i).map((x) => ({ mailboxId: x.mb, messageId: x.mid, result: r.code ?? 'failed' })));
            break;
          } else if (r.outcome === 'failed' && !r.cancelled) failed.push({ mailboxId: it.mb, messageId: it.mid, result: r.code ?? 'failed' });
          else {
            tell(t, t('bulk.failed'), r, () => moveOne.check());
            unsure = true;
            break;
          }
        }
      } else {
        for (const part of batchesOf(items)) {
          const r = await batch.run({ items: part, action });
          if (!tell(t, t('bulk.failed'), r)) {
            unsure = true;
            const open = r.outcome === 'pending' && !r.cancelled ? part.length : 0;
            if (done + failed.length > 0 && r.outcome !== 'stale') stopped = { done, left: items.length - done - open, open };
            break;
          }
          const answer = r.data ?? [];
          failed.push(...answer.filter((x) => x.result !== 'ok'));
          done += answer.filter((x) => x.result === 'ok').length;
        }
      }
      // Each failure is named by the row the person selected (its conversation, in conversation view).
      const failedRows = new Set(failed.map((f) => found.find((x) => x.ref.mb === f.mailboxId && x.ref.mid === f.messageId)?.row).filter((r): r is MessageRow => r !== undefined));
      if (stopped) {
        showToast({
          id: 'mail-bulk-partial', tone: 'warn', title: t('bulk.stopped', { done: formatNumber(stopped.done), left: formatNumber(stopped.left) }),
          ...(stopped.open > 0 ? { body: t('bulk.stoppedOpen', { n: formatNumber(stopped.open) }) } : {}) /* noDetails: the failed request has its own toast beside this one */,
        });
      } else if (failed.length > 0) {
        const subjects = Array.from(new Set([...failedRows].map((r) => r.subject || t('reader.noSubject')))).slice(0, 3);
        showToast({ id: 'mail-bulk-partial', tone: 'warn', title: t('bulk.partial', { count: failed.length, total: done + failed.length }), body: t(limited ? 'bulk.partialLater' : 'bulk.partialWhich', { list: subjects.join(', ') }) /* noDetails: each message the API did not change is counted; its reason is per message */ });
      }
      if (!unsure) {
        // Done: the run's own picks end, except the rows that failed (picked still, so Try again is one press); with none
        // left the list leaves selecting mode. The open email moved away from this folder: its Reader closes. Both as they
        // stand now: what was picked or opened while the run went on stays, and another list by then keeps its own.
        const moved = action !== 'read' && action !== 'unread';
        const changed = new Set(found.filter((x) => !failedRows.has(x.row)).map((x) => rowKey(x.row)));
        const failedKeys = new Set([...failedRows].map(rowKey));
        const ended = picks ? new Set([...sel.map(rowKey), ...changed].filter((id) => !failedKeys.has(id))) : moved ? changed : new Set<string>();
        const now = shownList.current;
        if (moved || action === 'unread') for (const id of changed) forget(id);
        if (now.base === base) {
          const picked = [...now.view.selected];
          if (picked.some((id) => ended.has(id))) now.view.setSelected(new Set(picked.filter((id) => !ended.has(id))));
          if (moved && now.view.activeId !== undefined && changed.has(now.view.activeId)) now.openRow(undefined);
        }
        // The web's row goes without a trace, so the page says where to (a failure has its own toast).
        const said = MOVED[action];
        if (web && said && !stopped && failed.length === 0 && done > 0) showToast({ id: 'mail-reader-moved', tone: 'ok', title: t(`reader.movedMany.${said}`, { count: done }), ...withUndo(undoFor(action, items)) /* noDetails: the move was done as asked; nothing failed */ }, UNDO_MS);
      }
      summary.refetch();
      refreshAfterRun();
    } finally {
      setBusy(false);
    }
  };
  const roleOf = (mb: string) => ctx.mailboxes?.find((m) => m.id === mb)?.role;
  const folder = box;
  // Read and unread need the read permission and edit rights; moving needs manage and edit rights; trash, restore and
  // delete forever need manage and delete rights (the API's own rules).
  const reasonOff = (sel: MessageRow[], action: ListAction): string | undefined => {
    const need = batchNeeds(action);
    // Read and unread are writes too: a frozen or purging account takes none (its band says why).
    const permOff = need.perm === 'read' ? (ctx.stopped !== undefined ? t(`account.stopped.why.${ctx.stopped}`) : ctx.canRead ? undefined : t('tok.read')) : manageOff(t, ctx);
    if (permOff !== undefined) return permOff;
    if (!sel.every((r) => roleAllows(roleOf(r.mailboxId), need.role))) return t(need.role === 'delete' ? 'role.needDelete' : 'role.needEdit');
    return undefined;
  };
  const off = (sel: MessageRow[], action: ListAction) => {
    const why = reasonOff(sel, action);
    return why === undefined && !busy ? {} : { isDisabled: true, ...(why !== undefined ? { disabledReason: why } : {}) };
  };
  // The picked rows' buttons and a row's own Archive. Under a mailbox, filter or search just changed the rows still on
  // screen are the last list's: a press there would change (or delete for good) email the page no longer names. They wait
  // for the new list.
  const bulkOff = (sel: MessageRow[], action: ListAction) => {
    const why = reasonOff(sel, action);
    return why === undefined && listOld ? { isDisabled: true, disabledReason: t('bulk.listOld') } : off(sel, action);
  };
  /** The same for a line's own buttons, which go off as `lineHold` says. */
  const lineOff = (sel: MessageRow[], action: ListAction) => {
    const why = reasonOff(sel, action) ?? (listOld ? t('bulk.listOld') : undefined);
    if (why !== undefined) return { isDisabled: true, disabledReason: why };
    return lineHold.all || sel.some((r) => lineHold.rows.has(rowKey(r))) ? { isDisabled: true } : {};
  };

  // Archive in every row's ⋯ menu (and by its key). In the wide list it is also a word on the row under the pointer or
  // with the keyboard focus. Beside an open email no row has the word: it stands in the open email's header (Reader).
  const rowActions = box !== 'inbox' ? undefined : (r: MessageRow): readonly RowActionEntry[] => [
    { id: 'archive', label: t('reader.archive'), key: 'e', onPoint: web && !narrow && tight && selectedMail === undefined, ...bulkOff([r], 'archive'), onAction: () => void runBulk([r], 'archive', undefined, false) },
  ];

  const mode = sendingMode(ctx.usage);
  // As the rail's Compose says it (view.tsx): the account and the key, then the plan, the paused sending, reply-only.
  // The person's own sending mode and holds count on every mailbox, a shared one included (the API checks both).
  const freeGo = useFreeServerWay();
  // A hold that leaves some mailbox free (the low-pool pause, with a shared mailbox to send from) keeps Compose on.
  // The account stopped and the key first (no plan or free server would lift them), then the plan's words.
  const composeOff = sendOff(t, ctx) ?? (mode === 'none' ? receiveOnlyText(t, ctx.usage, freeGo) : heldEverywhere(ctx.usage, sharedToSendFrom(ctx.mailboxes)) ? t('compose.offHeld') : mode === 'reply_only' ? t('compose.replyOnly') : undefined);
  const fullBoxes = (ctx.mailboxes ?? []).filter((m) => m.storageUsed !== null && m.storageUsed >= m.storageMax);
  const firstUse = ctx.mailboxes !== undefined && ctx.mailboxes.length === 0;
  const selected = view.activeId;
  // The opened email took the list's place: the top bar's arrow leads back to the list. Not while both stand side by side.
  useHere({ whole: web && !paneRight && selected !== undefined });
  // Mark all read: every unread email of the folder shown, in the chosen mailbox or in every one whose email this person
  // may change. The number is the API's own count (it counts the Inbox, Held and Spam; other folders have no button).
  const counted = box === 'inbox' || box === 'held' || box === 'spam' ? box : null;
  const unreadIn = counted === null ? [] : (sum?.mailboxes ?? []).filter((m) => m[counted] > 0 && (!f.mb || m.id === f.mb) && roleAllows(roleOf(m.id), 'edit'));
  const unreadCount = counted === null ? 0 : unreadIn.reduce((n, m) => n + m[counted], 0);
  // Words that reach further than the rows in sight, while a search or a filter hides some of them.
  const hidesSome = Boolean(view.query.q || f.tag || f.att || asking);
  const markAll = async () => {
    if (running.current) return;
    setBusy(true);
    // The press belongs to the account shown now: after a switch nothing more is read, sent or said.
    const pressed = capture();
    let found: { ref: MsgRef; row: MessageRow }[];
    try {
      found = await unreadMessages(unreadIn.map((m) => m.id), box, pressed);
    } catch (e) {
      if (!alive(pressed)) return;
      sayWithRetry((retry) => showErrorToast(t('bulk.failed'), e, { retry, change: false }), () => void markAll());
      return;
    } finally {
      setBusy(false);
    }
    if (!alive(pressed)) return;
    // Read elsewhere meanwhile: nothing is left to send, only the number is old.
    if (found.length === 0) {
      summary.refetch();
      refreshAfterRun();
      return;
    }
    await runBulk([], 'read', found, false);
  };
  const selRow = rowsSeen?.find((r) => (threads ? `${r.mailboxId}/${r.threadId}` : r.key) === shownMail);

  const canUpgrade = useCanUpgradePlan();
  const agentFacts = useAgentScopeFacts(null);
  const pause = pauseOf(ctx.usage, ctx.account);
  const hint = useStrings(hintStrings);
  const [agentOpen, setAgentOpen] = useWindow('mail-agent');
  const agents = <AgentHint page="mail" facts={agentFacts} note={t('agents.line')} {...(web ? { isOpen: agentOpen, onOpenChange: setAgentOpen } : {})} />;
  // With Select alone the table fits its icon or folds it into View, without a second toolbar row.
  const compactTools = web && (narrow || twoPanes);
  const markLabel = hidesSome ? t('markAll.folder', { folder: t(`box.${box}`) }) : undefined;
  const message = useStrings(messageStrings);
  const number = formatNumber(unreadCount);
  const domainOff = addDomainOff(t, ctx);
  const listMenu = web ? {
    menu: <ActionMenu items={[
      ...(compactTools && !firstUse && unreadCount > 0 ? [{
        id: 'mark-all', label: markLabel === undefined ? message('messages.markAll', { n: number }) : message('messages.markAllOf', { label: markLabel, n: number }),
        ...off([], 'read'), onAction: () => void markAll(),
      }] : []),
      ...(onePane ? [] : [{ id: 'compose', icon: 'pen' as const, label: t('compose'), isDisabled: composeOff !== undefined, disabledReason: composeOff, onAction: onCompose }]),
      ...FOLDERS.filter((x) => x !== box).map((x) => ({ id: `to-${x}`, icon: 'inbox' as const, label: t('folder.open', { name: t(`box.${x}`) }), onAction: () => switchFolder(x) })),
      { id: 'domain', icon: 'plus', label: t('domain.add'), isDisabled: domainOff !== undefined, disabledReason: domainOff, onAction: () => go('/mail/domains?new=1') },
      { id: 'agent', icon: 'agent', label: hint('hint.label'), onAction: () => setAgentOpen(true) },
    ]} />,
  } : { actions: agents };
  const folderCount = (folder: 'inbox' | 'held' | 'spam') =>
    (sum?.mailboxes ?? []).reduce((n, m) => n + (!f.mb || m.id === f.mb ? m[folder] : 0), 0);
  const held = folderCount('held');
  const switchFolder = (next: Folder) => {
    openRow(undefined, { replace: true });
    view.setSelected(new Set());
    setBox(next === 'inbox' ? undefined : next);
  };
  // The menu's panel says held mail where it stands beside the page; with one pane there is no panel.
  const review = web && onePane && box === 'inbox' && held > 0 ? (
    <PressWords className={s.held} onPress={() => switchFolder('held')}>
      <PixelSign name="shield" size={20} /><span>{t('widget.heldMail', { count: held })}</span>{t('held.review')}<Icon name="chevron-right" size="sm" />
    </PressWords>
  ) : undefined;
  const banners = (
    <>
      <HeldWrites write={batch as never} text={t('held.batch')} dismissOnly />
      <HeldWrites write={moveOne as never} text={t('held.batch')} />
      <StoppedBand />
      <ReceiveOnlyBand />
      {Array.from(fullBoxes).map((m) => (
        <Band key={m.id} tone="warn" icon="warn" actions={canUpgrade ? <PageLinkTo href={billingLinks.plans}>{t('usage.upgrade')}</PageLinkTo> : undefined} /* noDetails: the mailbox is full; a fact, not a failed request */>
          {t('band.storageFull', { address: m.address ?? '' })}
        </Band>
      ))}
      {/* The pause of everybody holds forwarding too, and the band above says so: nothing more to see on Forwarding. */}
      {sum?.forwardingPaused && pause !== 'everyone' && pause !== 'unsure' ? (
        <Band tone="warn" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={<Button size="sm" onPress={() => go('/mail/forwarding')}>{t('band.fwdOpen')}</Button>}>
          {t('band.fwdPaused')}
        </Band>
      ) : null}
      {sum !== null && sum.domainsFailing > 0 ? (
        <Band tone="warn" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={<Button size="sm" onPress={() => go('/mail/domains')}>{t('band.domainsOpen')}</Button>}>
          {t('band.domainsFailing', { count: sum.domainsFailing })}
        </Band>
      ) : null}
      {ctx.realmLimited ? <Band tone="neutral" icon="info">{t('tok.realm')}</Band> : null}
      {/* Under a filter or a search the list's no-match state has no room for Keep looking: it is said here. */}
      {!web && keep && (view.query.q || Object.values(view.query.filters).some(Boolean)) ? (
        <Band tone="neutral" icon="info" actions={<Button size="sm" onPress={keepLooking}>{t('list.keepLooking')}</Button>} /* noDetails: more mail to read; nothing failed */>
          {t('list.keepBody')}
        </Band>
      ) : null}
      {laterFailed && rows !== undefined && rows.length > 0 ? (
        <Band tone="warn" icon="warn" error={laterFailed.error} actions={<Button size="sm" onPress={() => (laterFailed.error?.code === 'INVALID_CURSOR' ? refresh() : void laterFailed.refetch())}>{t('list.moreAgain')}</Button>}>
          {t('list.moreFailed')}
        </Band>
      ) : web && first?.error && !chooseBox && rowsSeen !== undefined && rowsSeen.length > 0 ? (
        <Band tone="warn" icon="warn" error={first.error} actions={<Button size="sm" onPress={() => void first.refetch()}>{t('list.moreAgain')}</Button>}>
          {t('list.oldShown')}
        </Band>
      ) : null}
    </>
  );

  if (firstUse && !ctx.mailboxesError && mailNotYet(ctx))
    return (
      // Email is not offered to this account yet: one calm sentence where the first step would be.
      <ListDetailPage header={{ title: t('title') }} list={<NotYetState />} detail={null} />
    );

  if (firstUse && !ctx.mailboxesError)
    return (
      // The page keeps its header above the first step.
      <ListDetailPage
        {...headOf({ title: t('title'), context, ...listMenu })}
        // A plan with no mailboxes (a ceiling of zero): Create mailbox is off, and the band says why and what changes it.
        // A paused account: its band says why every change is off.
        // A receiving account a free server would let send: Receive only, with the way to the free server. On the web the first
        // step says that itself, below the mailbox (MailPitch), so there is one way to a server and not two.
        banner={<><StoppedBand /><LimitBand usage={ctx.usage} k="max_mailboxes" />{web ? null : <ReceiveOnlyBand />}</>}
        list={
          // Create mailbox; or no mailbox in this realm while others have some, with Show all realms (FirstMailboxState).
          <>{web && agents}<FirstMailboxState /></>
        }
        detail={null}
      />
    );

  const folders: PageViews<Folder> = {
    label: t('filter.box'),
    value: box,
    // Another folder starts with nothing selected: a pick in one folder never carries into the next.
    onChange: switchFolder,
    items: FOLDERS.map((x) => {
      const n = x === 'inbox' || x === 'held' || x === 'spam' ? folderCount(x) : 0;
      return { id: x, label: t(`box.${x}`), ...(n > 0 ? { badge: n } : {}) };
    }),
  };
  const sends = ctx.usage?.items.get('sends_per_account_per_day');
  const sendsMax = sends?.effectiveMax ?? sends?.max;
  const sentToday = sends?.used !== undefined && sendsMax !== undefined ? t('lead.sent', { used: formatNumber(sends.used), max: formatNumber(sendsMax) }) : undefined;
  const header: MailHeader = {
    title: web ? t(`box.${box}`) : t('title'),
    context,
    ...(selected && !web ? {} : listMenu),
    subtitle: ctx.usage && (mode === 'internal_only' || (mode !== 'none' && !ctx.usage.sending.externalAvailable)) ? t('compose.internalOnly') : web ? sentToday ?? t('lead.why') : undefined,
    // On a phone it stays in the header, never a floating button over the last rows.
    ...(railCompose ? {} : {
      primary: { label: t('compose'), icon: 'pen', onPress: onCompose, isDisabled: composeOff !== undefined, disabledReason: composeOff },
      primaryQuiet: (selected !== undefined && (!web || reply !== undefined || forward !== undefined)) || (box !== 'inbox' && rowsSeen?.length === 0),
      primaryAsFab: false,
    }),
  };
  const notes = rowsSeen?.length === 0 ? review : undefined;
  const oneBox = Boolean(f.mb);
  const purgeAsk = (
    <ConfirmDialog sign="mail"
      overlayId="mail-bulk-purge"
      isOpen={confirmPurge !== null}
      onOpenChange={(o) => { if (!o) { setPurge(null); showPurge(false); } }}
      tone="danger"
      confirmIcon="trash"
      title={t('bulk.purgeTitle', { count: confirmPurge?.length ?? 0 })}
      confirmLabel={t('bulk.delete_forever')}
      body={t('bulk.purgeBody')}
      // A run started from a message while this asks: the question stays, and its button waits for that run. Not while the
      // question leaves after its own yes: that run is the one it asked for.
      confirmDisabled={busy && confirmPurge !== null}
      confirmDisabledReason={t('bulk.wait')}
      onConfirm={() => {
        if (running.current) return;
        const frozen = confirmPurge ?? [];
        setPurge(null);
        showPurge(false);
        void runBulk([], 'delete_forever', frozen);
      }}
    />
  );
  if (web) {
    const boxName = ctx.mailboxes?.find((m) => m.id === f.mb)?.address;
    const label = (address: string) => (mbOptions.some((o) => o.label !== address && o.label.split('@')[0] === address.split('@')[0]) ? address : address.split('@')[0] ?? address);
    const title = boxName ? t('inbox.titleBox', { name: label(boxName), folder: t(`box.${box}`) }) : box === 'inbox' ? t('inbox.titleAll') : t('inbox.titleAllIn', { folder: t(`box.${box}`) });
    const all = rowsSeen ?? NO_ROWS;
    // A page past the last email read (an old link, a list that got shorter, a read that failed) shows the last one there is.
    const reading = last?.isFetching === true && !last.data;
    const page = reading || nextCursor !== null ? Math.max(1, wanted) : Math.min(Math.max(1, wanted), Math.max(1, Math.ceil(all.length / PER)));
    const start = (page - 1) * PER;
    const pageRows = all.slice(start, start + PER);
    const act = (id: Act['id'], icon: Act['icon'], action: ListAction, sel: MessageRow[], picks: boolean, words = t(`bulk.${action}`)): Act => ({
      id, icon, label: words, ...(picks ? bulkOff : lineOff)(sel, action), run: () => {
        if (!picks && Date.now() < leftAt.current + ROW_SETTLE_MS) return;
        void (action === 'delete_forever' ? askPurge(sel) : runBulk(sel, action, undefined, picks));
      },
    });
    // The folder's own way out first, then Trash, then read and unread: the same order on a row and above the list.
    const actsFor = (sel: MessageRow[], picks: boolean): Act[] => {
      const unread = sel.some((r) => r.unread);
      return [
        ...(box === 'inbox' ? [act('archive', ARCHIVE_ICON, 'archive', sel, picks)] : []),
        ...(box === 'held' ? [act('inbox', 'check', 'inbox', sel, picks, t('inbox.letIn'))] : []),
        ...(box === 'archive' ? [act('inbox', 'inbox', 'inbox', sel, picks)] : []),
        ...(box === 'spam' ? [act('notSpam', 'inbox', 'not_spam', sel, picks)] : []),
        ...(box === 'trash' ? [act('restore', 'inbox', 'restore', sel, picks)] : []),
        ...(picks && box !== 'spam' && box !== 'sent' && box !== 'trash' ? [act('spam', 'flag', 'spam', sel, picks)] : []),
        box === 'trash' ? act('purge', 'trash', 'delete_forever', sel, picks) : act('trash', 'trash', 'trash', sel, picks),
        unread ? act('read', 'mail', 'read', sel, picks) : act('unread', 'mail', 'unread', sel, picks),
      ];
    };
    const named = (r: MessageRow) => (r.fromName && !/[@\uFE6B\uFF20]/.test(r.fromName) ? r.fromName : r.from);
    const who = (r: MessageRow) => {
      const others = (inSent ? recipientParts(r) : senderParts(r))?.others ?? 0;
      return { name: inSent ? firstWho(r) : named(r), more: others > 0 ? t('list.others', { others: String(others) }) : undefined };
    };
    const star = (r: MessageRow) => {
      const mid = threads ? r.newestId : r.messageId;
      if (!mid || !roleAllows(roleOf(r.mailboxId), 'edit') || manageOff(t, ctx) !== undefined) return null;
      const id = `${r.mailboxId}/${mid}`, on = stars.get(id) ?? r.flagged;
      return { on, press: () => {
        setStars((m) => new Map(m).set(id, !on));
        void moveOne.run({ mb: r.mailboxId, mid, flagged: !on }).then((a) => { if (a.outcome !== 'done') { setStars((m) => new Map(m).set(id, on)); tell(t, t('bulk.failed'), a, () => moveOne.check()); } });
      } };
    };
    const state = first?.error && !chooseBox && !rowsSeen?.length ? <ErrorState error={first.error} onRetry={refresh} />
      : rowsSeen === undefined || (all.length === 0 && listLoading) || (pageRows.length === 0 && page > 1 && !(lastBare && nextCursor !== null)) ? <Skeleton variant="list" rows={12} />
        : listError && all.length === 0 ?<ErrorState error={listError} onRetry={refresh} />
          : chooseBox ? <EmptyState icon="inbox" title={t('list.chooseTitle')} body={t('list.chooseBody')} action={chooseMine ? <Button onPress={() => view.setFilter('mb', { kind: 'single', value: chooseMine })}>{t('list.chooseMine')}</Button> : undefined} />
            : pageRows.length > 0 ? null
              : keep || (lastBare && nextCursor !== null) ? <EmptyState icon="inbox" title={t('list.keepTitle')} body={t('list.keepBody')} action={<Button onPress={keepLooking}>{t('list.keepLooking')}</Button>} />
                : view.query.q || f.tag || f.unread || f.att || f.status || asking ? <NoMatchState title={t('list.noMatchIn', { folder: t(`box.${box}`) })} onClear={clearAsked} />
                  : <EmptyState icon="inbox" title={t(`empty.folder.${box}`)} body={box === 'inbox' && boxName ? t('empty.folder.inboxBodyOf', { address: boxName }) : t(`empty.folder.${box}Body`)} action={box === 'inbox' ? undefined : <Button onPress={() => switchFolder('inbox')}>{t('empty.openInbox')}</Button>} />;
    const go1 = (r: MessageRow | undefined) => (r ? () => openRow(rowKey(r), { replace: true }) : undefined);
    const nth = shownMail === undefined ? -1 : all.findIndex((r) => rowKey(r) === shownMail);
    const total = nextCursor === null && rowsSeen !== undefined && !holding && !reading && !laterFailed ? all.length : undefined;
    const menuItems = [
      ...(!firstUse && unreadCount > 0 ? [{
        id: 'mark-all', icon: 'mail' as const, label: markLabel === undefined ? message('messages.markAll', { n: number }) : message('messages.markAllOf', { label: markLabel, n: number }),
        ...off([], 'read'), onAction: () => void markAll(),
      }] : []),
      ...(wide ? [{ id: 'pane', icon: paneRight ? 'check' as const : 'panel-right' as const, label: t('inbox.pane'), onAction: () => void setPane(paneRight ? 0 : 1) }] : []),
      { id: 'mailbox', icon: 'mail' as const, label: t('addr.newMailbox'), onAction: () => go('/mail/addresses?new=mailbox') },
      { id: 'domain', icon: 'globe' as const, label: t('domain.add'), isDisabled: domainOff !== undefined, disabledReason: domainOff, onAction: () => go('/mail/domains?new=1') },
      { id: 'agent', icon: 'agent' as const, label: hint('hint.label'), onAction: () => setAgentOpen(true) },
    ];
    const listShown = paneRight || selected === undefined;
    return (
      <div className={x.page}>
        <div data-banners="">{banners}</div>
        <div className={x.panes} data-pane={paneRight ? 'right' : undefined} style={paneRight ? { ['--list-w' as string]: `${listW || LIST_W.def}px` } : undefined}>
          {listShown && (
            <Inbox
              title={title}
              sign={box === 'inbox' ? 'mail' : box === 'held' ? 'lock' : box}
              note={ctx.usage && (mode === 'internal_only' || (mode !== 'none' && !ctx.usage.sending.externalAvailable)) ? t('compose.internalOnly') : undefined}
              // The menu lists the folders; folded, or on a phone, they stand above the list.
              folders={menuBeside ? undefined : <ViewStrip views={folders} />}
              // The menu carries Compose; without it beside the page (folded, or a phone) the list does.
              lead={onePane || !menuBeside ? <Button variant={composeOff === undefined ? 'primary' : 'secondary'} icon="pen" chip={false} onPress={onCompose} isDisabled={composeOff !== undefined} disabledReason={composeOff}>{t('compose')}</Button> : undefined}
              rows={pageRows}
              nothing={rowsSeen !== undefined && all.length === 0 && !listLoading}
              state={state}
              view={view}
              filters={filters}
              asks={asks}
              onClear={clearAsked}
              searchLabel={box === 'inbox' && !f.mb && (ctx.mailboxes?.length ?? 0) > 1 ? t('search.allInboxes') : t('search.inFolder', { folder: t(`box.${box}`) })}
              rowKey={rowKey}
              who={who}
              subject={(r) => r.subject || t('reader.noSubject')}
              marks={(r) => (
                <>
                  {!threads && r.tag && <Tag tone="neutral">{t('tag', { tag: r.tag })}</Tag>}
                  {!threads && !inSent && arrivalsPossible && arrivalFor(r)?.catchAll && <Tag tone="neutral">{t('arrival.catchAll')}</Tag>}
                  {inSent && r.sendId && sendById.get(r.sendId) && <SendPill send={sendById.get(r.sendId)!} />}
                  {/* The emails of several mailboxes in one list: each says which one it is in, the name before the @, and on its card the
                      whole address. The name stands in the row's own button. */}
                  {!f.mb && (ctx.mailboxes?.length ?? 0) > 1 && ctx.mailboxes?.map((m) => (m.id === r.mailboxId && m.address ? (
                    <MailboxHover key={m.id} within box={{ id: m.id, address: m.address, unread: m.unread.inbox, held: m.unread.held }}><span className={x.box}>{m.address.split('@')[0]}</span></MailboxHover>
                  ) : null))}
                </>
              )}
              marksFrom={(r) => {
                const m = !f.mb && (ctx.mailboxes?.length ?? 0) > 1 ? ctx.mailboxes?.find((b) => b.id === r.mailboxId) : undefined;
                return [threads, inSent, arrivalsPossible && arrivalFor(r)?.catchAll, r.sendId && sendById.get(r.sendId), m?.address, m?.unread.inbox, m?.unread.held];
              }}
              star={star}
              acts={(r) => actsFor([r], false)}
              menu={<ActionMenu items={menuItems} />}
              // Only the ticked emails of the page in sight: the ones the bar counts. A tick on another page waits there.
              bulk={actsFor(pageRows.filter((r) => view.selected.has(rowKey(r))), true)}
              mayTick={ctx.stopped === undefined}
              onRefresh={refreshAll}
              refreshing={first?.isFetching === true && rowsSeen !== undefined && cursors.length === 1 && busy}
              range={{
                from: pageRows.length ? start + 1 : 0, to: pageRows.length ? start + pageRows.length : 0, total,
                newer: page > 1 ? () => view.setPage(page - 1) : undefined,
                older: all.length > start + PER || (nextCursor !== null && pageRows.length === PER) ? () => view.setPage(page + 1)
                  : nextCursor !== null && pageRows.length > 0 ? readOn : undefined,
              }}
              openId={shownMail}
              onOpen={(r) => { if (!paneRight) openedAt.current = Date.now(); openRow(rowKey(r)); }}
              beside={paneRight}
              now={now}
              place={place}
            />
          )}
          {paneRight && <PaneSeparator value={listW || LIST_W.def} range={LIST_W} onChange={setListW} dir={1} label={t('resize')} />}
          {shownMail !== undefined && (
            <ReadPlaceProvider value={{
              undo: undoFor,
              back: () => { place.current.id = shownMail; openRow(undefined); }, backLabel: paneRight ? t('reader.back') : t('inbox.backTo', { name: title }), beside: paneRight,
              text: nth < 0 ? '' : total !== undefined ? t('inbox.oneOf', { at: formatNumber(nth + 1), total: formatNumber(total) }) : '',
              newer: nth > 0 ? go1(all[nth - 1]) : undefined, older: nth >= 0 ? go1(all[nth + 1]) : undefined,
            }}>
              {/* Touching the shown email opens it: from then on it is the person's own pick, and read. */}
              <div className={x.read} onPointerDownCapture={selected === undefined ? () => openRow(shownMail, { replace: true }) : undefined}
                // A window opened from it is drawn elsewhere: keys typed there are none of the email's.
                onKeyDownCapture={selected === undefined ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.currentTarget.contains(e.target as Node)) openRow(shownMail, { replace: true }); } : undefined}>
                <Reader key={shownMail} id={shownMail} row={selRow} threads={threads} folder={box} peek={selected === undefined} openedAt={openedAt.current} listBusy={busy} onClose={() => { forget(shownMail); if (shownList.current.view.activeId === shownMail) shownList.current.openRow(undefined); }} />
              </div>
            </ReadPlaceProvider>
          )}
        </div>
        {agents}
        {purgeAsk}
      </div>
    );
  }
  return (
    <>
      <ListDetailPage
        mode="fill"
        listWidth={web ? 460 : undefined}
        className={web ? s.mail : undefined}
        selected={web ? selected ?? (twoPanes ? 'peek' : undefined) : undefined}
        // The open email has a Close of its own beside Hide list, so a pointer without Escape always has a way out.
        closeDetail={!web || onePane || table}
        storageKey="mail"
        header={header}
        {...(notes ? { toolbar: notes } : {})}
        viewsBelongToList
        emptyAsFrame
        views={web ? undefined : folders}
        banner={banners}
        list={(
          <DataTable
            className={web ? s.whole : undefined}
            label={t('tab.mail')}
            markAll={compactTools ? undefined : { count: unreadCount, label: markLabel, busy, ...off([], 'read'), onPress: () => void markAll() }}
            actions={rowActions}
            presentation={web && !table ? 'list' : 'auto'}
            toolbarNote={rowsSeen?.length === 0 ? undefined : review}
            toolbarActions={web && !onePane && !selected ? [
              { id: 'table', label: t('list.table'), selected: table, onSelectedChange: setTable },
            ] : undefined}
            rowMark={unreadMark}
            columns={columns}
            view={view}
            onRetry={refresh}
            onRefresh={refreshAll}
            // With another filter or a search on, the list still asks for a mailbox (the Mailbox filter is in the toolbar).
            noMatch={chooseBox ? t('list.chooseTitle') : keep ? t('list.keepTitle') : t('list.noMatchIn', { folder: t(`box.${box}`) })}
            // The search looks in the open folder only: its box says which.
            search={t('search.inFolder', { folder: t(`box.${box}`) })}
            // The open folder says it is empty in its own words; any other folder leads back to the Inbox.
            emptySpec={chooseBox ? { icon: 'inbox', title: t('list.chooseTitle'), body: t('list.chooseBody'), action: chooseMine ? { id: 'mine', label: t('list.chooseMine'), onPress: () => view.setFilter('mb', { kind: 'single', value: chooseMine }) } : 'none' } : keep ? { icon: 'inbox', title: t('list.keepTitle'), body: t('list.keepBody'), action: { id: 'keep', label: t('list.keepLooking'), onPress: keepLooking } } : {
              icon: 'inbox',
              title: t(`empty.folder.${box}`),
              body: t(`empty.folder.${box}Body`),
              action: box === 'inbox' ? 'none' : { id: 'openInbox', label: t('empty.openInbox'), onPress: () => {
                openRow(undefined, { replace: true });
                view.setSelected(new Set());
                setBox(undefined);
              } },
            }}
            // Conversations, or single emails (Sent, and conversations off): the count names what a row is.
            countLabel={(n) => (threads ? t('count', { count: n }) : t('col.countCell', { count: n }))}
            onRowAction={(r) => openRow(rowKey(r))}
            // A frozen or closing account takes no changes: every bulk action would be off, so nothing to select for.
            // In a wide inbox a checkbox starts selection. Further row presses pick, just as in the compact list.
            selectable={ctx.stopped !== undefined ? false : web && !table && !narrow && !selected && view.selected.size > 0 ? 'pick' : true}
            // Compact rows use Select in place of the wide columns’ checkboxes.
            selectInToolbar
            bulkActions={(sel) => (
              <>
                {web && !table && sel.length < (rowsSeen?.length ?? 0) && (
                  <Button size="sm" onPress={() => view.setSelected(new Set(rowsSeen?.map(rowKey)))}>{t('list.selectAll')}</Button>
                )}
                <Button size="sm" {...bulkOff(sel, 'read')} onPress={() => void runBulk(sel, 'read')}>{t('bulk.read')}</Button>
                <Button size="sm" {...bulkOff(sel, 'unread')} onPress={() => void runBulk(sel, 'unread')}>{t('bulk.unread')}</Button>
                {folder === 'inbox' ? <Button size="sm" {...bulkOff(sel, 'archive')} onPress={() => void runBulk(sel, 'archive')}>{t('bulk.archive')}</Button> : null}
                {/* Archive leads back: its mail moves to the Inbox again (Spam and Trash have Not spam and Restore). */}
                {folder === 'archive' ? <Button size="sm" {...bulkOff(sel, 'inbox')} onPress={() => void runBulk(sel, 'inbox')}>{t('bulk.inbox')}</Button> : null}
                {folder !== 'spam' && folder !== 'sent' && folder !== 'trash' ? <Button size="sm" {...bulkOff(sel, 'spam')} onPress={() => void runBulk(sel, 'spam')}>{t('bulk.spam')}</Button> : null}
                {folder === 'spam' ? <Button size="sm" {...bulkOff(sel, 'not_spam')} onPress={() => void runBulk(sel, 'not_spam')}>{t('bulk.not_spam')}</Button> : null}
                {folder !== 'trash' ? <Button size="sm" {...bulkOff(sel, 'trash')} onPress={() => void runBulk(sel, 'trash')}>{t('bulk.trash')}</Button> : null}
                {folder === 'trash' ? <Button size="sm" {...bulkOff(sel, 'restore')} onPress={() => void runBulk(sel, 'restore')}>{t('bulk.restore')}</Button> : null}
                {folder === 'trash' ? <Button size="sm" tone="danger" {...bulkOff(sel, 'delete_forever')} onPress={() => void askPurge(sel)}>{t('bulk.delete_forever')}</Button> : null}
              </>
            )}
            loadingMore={cursors.length > 1 && (pages[pages.length - 1]?.isFetching ?? false)}
            storageKey="mail"
            sortParam={false}
          />
        )}
        // The reader closes itself only when its email left this list (moved, deleted, unread again, not there any more);
        // the person's own Close is the layout's. Its answer may come when another email is open: that one stays.
        detail={shownMail === undefined ? (twoPanes ? <DetailPage header={{ title: '' }} state={{ kind: 'loading', rows: 6 }} /> : null) : (
          // Touching the shown email opens it: from then on it is the person's own pick, and read.
          <div className={s.reader} onPointerDownCapture={selected === undefined ? () => openRow(shownMail, { replace: true }) : undefined}
            onKeyDownCapture={selected === undefined ? (e) => { if (e.key === 'Enter' || e.key === ' ') openRow(shownMail, { replace: true }); } : undefined}>
            <Reader key={shownMail} id={shownMail} row={selRow} threads={threads} folder={box} peek={selected === undefined} openedAt={openedAt.current} listBusy={busy} onClose={() => { forget(shownMail); if (shownList.current.view.activeId === shownMail) shownList.current.openRow(undefined); }} />
          </div>
        )}
        onClose={() => openRow(undefined)}
      />
      {web && agents}
      {purgeAsk}
    </>
  );
}

/** A send's delivery pill, in the roll-up's words. One whose answer was lost may have gone: it is never called failed. */
export function SendPill({ send }: { send: Send }) {
  const t = useStrings(strings);
  if (sendUnknown(send)) return <StatusPill tone="warn" dot>{t('send.state.unconfirmed')}</StatusPill>;
  return <StatusPill tone={sendTone(send.state)} dot>{t(deliveredInternally(send) ? 'send.state.delivered' : `send.state.${send.state}`)}</StatusPill>;
}
