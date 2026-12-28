// The mail list: conversations (or single messages with group=0, and always in Sent) newest first, a cursor stream with
// Show more (no sort and no page in the URL: the listed exception, like Logs). Folder, mailbox, +tag, unread, attachments and delivery
// status are server filters kept in the URL; the search text is sent as q and never kept. While one page is shown it
// re-reads every 30 s; once more pages are shown, Refresh reads them again from the first page (old cursors would leave
// gaps). Bulk actions act on messages: a conversation row is read for its messages in the folder shown, sent in batches
// of at most 500, and every message the API did not change is named. The reader is the detail of the selected row.
import { alive, capture, hostEnv, onBump, useAgentScopeFacts, useMailSummary } from '@core';
import {
  AgentHint, Band, Button, ConfirmDialog, DataTable, Icon, ListDetailPage, MarkCell, MessageLineFit, PageLinkTo, SrOnly, StatusPill, Tag, UnreadMark, When, byLocale, closeToast, createColumnHelper, formatNumber, messageColumns, messageRowMark, useContainerNarrow, useNow, formatDate, formatTime, showErrorToast, showToast,
  useDataView, useGo, usePageShown, useSearchParam, useStrings, type FilterOption, type RowActionEntry, type ToastAction, type ViewFilter,
} from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_PAGES_MAX, ThreadIncomplete, batchesOf, messagesBySource, source, useAllPages, useJoinedPages, useWrite, type ListParams, type MsgRef, type MsgSet } from '../data';
import {
  FOLDERS, SEND_STATES, arrivalOf, arrivalShown, batchNeeds, deliveredInternally, mailboxToShow, parseSummary, pauseOf, recipientParts, senderParts, senderText, sendingMode, sendTone, sendUnknown, heldEverywhere, type Address, type Arrival, type BatchAction, type BatchItemResult, type Domain, type Folder, type ListAction,
  type MessageRow, type Paged, type Send,
} from '../logic';
import strings from '../strings.en.json';
import { links as billingLinks } from '../../billing/links';
import { manageOff, sendOff } from './access.pure';
import { FirstMailboxState, HeldWrites, LimitBand, NotYetState, ReceiveOnlyBand, StoppedBand, mailNotYet, receiveOnlyText, roleAllows, sharedToSendFrom, tell, useFreeServerWay, useMailCtx } from './common';
import { MailIdentity } from './MailIdentity';
import s from './MailList.module.css';
import { unreadMessages } from './markAll';
import { useOpenedRows } from './openedRows';
import { Reader } from './Reader';
import { useCanUpgradePlan } from './upgrade';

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
 * A missing or stale match leaves the original row alone, including its participant order. */
function withPreviews(rows: readonly MessageRow[] | undefined, messages: readonly MessageRow[] | undefined) {
  if (!rows || !messages) return rows;
  const recent = new Map<string, MessageRow>();
  for (const m of messages) {
    const key = `${m.mailboxId}/${m.threadId}`;
    if (!recent.has(key)) recent.set(key, m);
  }
  return rows.map((r) => {
    const m = recent.get(r.key);
    if (!m || m.at !== r.at || m.from !== r.from || m.subject !== r.subject) return r;
    return { ...r, fromName: m.fromName, snippet: m.snippet };
  });
}

/** `railCompose`: the page rail carries Compose (wide), so the header carries none; narrow, the header's primary is it. */
export function MailList({ onCompose, railCompose }: { onCompose: () => void; railCompose: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const ctx = useMailCtx();
  const summary = useMailSummary();
  const sum = summary.data === null ? null : parseSummary(summary.data);
  // The folder is the page's view (?box, Inbox by default), its switch under the header at every width.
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
  const [selectedMail] = useSearchParam('sel');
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
  // The second line of a list row: the sender, always with the address (a name alone can pretend), or in
  // Sent "To …", so the address there never reads as a sender's; then how many others.
  const whoText = useMemo(() => (r: MessageRow) => {
    const p = inSent ? recipientParts(r) : senderParts(r);
    const who = !inSent ? (r.fromName ? `${r.fromName} <${r.from}>` : r.from)
      : p ? t('reader.sentTo', { who: 'bcc' in p && p.bcc ? t('list.bccFirst', { first: p.first }) : p.first }) : t('list.toUnknown');
    return p && p.others > 0 ? fromMore(who, p.others) : who;
  }, [t, inSent, fromMore]);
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
    const split = web && selectedMail !== undefined;
    const emailTime = (r: MessageRow) => {
      const count = r.count ?? 1;
      return (
        <span className={s.time}>
          {count > 1 && <span className={s.thread}>
            <Icon name="message" size="sm" /><bdi aria-hidden="true">{formatNumber(count)}</bdi><SrOnly>{t('reader.count', { count })}</SrOnly>
          </span>}
          <When at={r.at} text={compactTime(r.at, now)} />
        </span>
      );
    };
    return [
      // The list: the kit's message row, as every message list. The subject with what belongs to the email (files, its
      // tags, its delivery), then who it is from (or went to) and how it starts.
      ...messageColumns<MessageRow>({
        listOnly: true,
        beside: split,
        whenMiddle: true,
        labels: { mark: t('col.sender'), title: t('col.subject'), line: t(inSent ? 'col.to' : 'col.from'), when: t('col.when') },
        unread: (r) => r.unread,
        unreadLabel: t('col.unreadMark'),
        open: (r) => (threads ? `${r.mailboxId}/${r.threadId}` : r.key) === selectedMail,
        mark: (r) => <MailIdentity address={inSent ? recipientParts(r)?.first ?? '' : r.from} name={inSent ? undefined : r.fromName} small />,
        title: (r) => r.subject || t('reader.noSubject'),
        marks: (r) => {
          const send = r.sendId ? sendById.get(r.sendId) : undefined;
          return [
            r.attachments && <Icon key="files" name="paperclip" size="sm" label={t('col.attMark')} />,
            !threads && r.tag && <Tag key="tag" tone="neutral">{t('tag', { tag: r.tag })}</Tag>,
            !threads && listTags && arrivalFor(r)?.catchAll && <Tag key="catchAll" tone="neutral">{t('arrival.catchAll')}</Tag>,
            inSent && send && <SendPill key="delivery" send={send} />,
          ].filter(Boolean);
        },
        line: (r) => {
          // Beside an open email: the name gives way, the address never does, and the preview takes the room left.
          if (split) {
            const named = !inSent && Boolean(r.fromName), others = senderParts(r).others;
            const address = `<${r.from}>`;
            return (
              <MessageLineFit
                gives={named ? r.fromName ?? undefined : undefined}
                keeps={named ? <><bdi>{address}</bdi>{others > 0 && <> <bdi dir="ltr">{t('list.others', { others: String(others) })}</bdi></>}</> : <bdi>{whoText(r)}</bdi>}
                rest={r.snippet}
              />
            );
          }
          if (!r.snippet) return whoText(r);
          if (!web) return `${t('list.who', { who: whoText(r) })} ${r.snippet}`;
          // The name and the preview each in their own direction; what stands between them is the page's.
          const [before, after] = t('list.who', { who: '\n' }).split('\n');
          return <><span>{before}<bdi>{whoText(r)}</bdi>{after}</span> <bdi>{r.snippet}</bdi></>;
        },
        lineEndsIn: (r) => r.snippet || undefined,
        lineText: (r) => (r.snippet ? `${t('list.who', { who: whoText(r) })} ${r.snippet}` : whoText(r)),
        when: emailTime,
        whenValue: (r) => r.at,
      }),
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
  }, [t, inSent, sendById, threads, fromMore, toText, whoText, now, web, selectedMail, arrivalFor, arrivalsPossible]);
  // A row's id: its conversation, or its email.
  const rowKey = useCallback((r: MessageRow) => (threads ? `${r.mailboxId}/${r.threadId}` : r.key), [threads]);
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
  const params: ListParams = { folder: box, mailbox: f.mb || undefined, q: view.query.q || undefined, tag: f.tag || undefined, unread: f.unread === '1', att: f.att === '1', status: inSent ? f.status || undefined : undefined };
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
  const preview = source.useQuery<Paged<MessageRow>, ListParams>('messages', params, { enabled: previewsOn });
  const previewRows = previewsOn && !preview.error ? preview.data?.items : undefined;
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
  // "Show more" asks the view for one more page; the next cursor is read for it (once per press).
  const wanted = view.query.page;
  useEffect(() => {
    if (wanted - 1 > more && chainNext) setAsked({ base, cursors: [...cursors, chainNext], parents: [...parents, cursors[cursors.length - 1]], more: more + 1 });
  }, [wanted, more, chainNext, cursors, parents, base]);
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
    if (previewsOn) void preview.refetch();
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
  const [busy, setBusyShown] = useState(false);
  // The same, known at once: a message's Try again is no control of the list, so nothing turns it off while a run goes on.
  const running = useRef(false);
  const setBusy = (on: boolean) => { running.current = on; setBusyShown(on); };
  // Delete forever: the exact messages, resolved before the dialog asks; only that set is sent. The question belongs to the
  // list its rows were picked in: with another list on screen (Back, another filter) it goes, and nothing is deleted.
  const [purge, setPurge] = useState<{ base: string; found: { ref: MsgRef; row: MessageRow }[] } | null>(null);
  if (purge !== null && purge.base !== base) setPurge(null);
  const confirmPurge = purge !== null && purge.base === base ? purge.found : null;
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
    } finally {
      setBusy(false);
    }
  };
  // `picks`: whether the action was for the picked rows (their picks end with it). One row's own action and Mark all read
  // leave the picks as they are, but for a row that left the folder.
  const runBulk = async (sel: MessageRow[], action: ListAction, frozen?: { ref: MsgRef; row: MessageRow }[], picks = true) => {
    if (running.current) return;
    setBusy(true);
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

  // Archive in every row's ⋯ menu (and by its key). In the wide list it is also a word on the row under the pointer or
  // with the keyboard focus. Beside an open email no row has the word: it stands in the open email's header (Reader).
  const rowActions = box !== 'inbox' ? undefined : (r: MessageRow): readonly RowActionEntry[] => [
    { id: 'archive', label: t('reader.archive'), key: 'e', onPoint: web && !narrow && selectedMail === undefined, ...bulkOff([r], 'archive'), onAction: () => void runBulk([r], 'archive', undefined, false) },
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
  // Mark all read: every unread email of the folder shown, in the chosen mailbox or in every one whose email this person
  // may change. The number is the API's own count (it counts the Inbox, Held and Spam; other folders have no button).
  const counted = box === 'inbox' || box === 'held' || box === 'spam' ? box : null;
  const unreadIn = counted === null ? [] : (sum?.mailboxes ?? []).filter((m) => m[counted] > 0 && (!f.mb || m.id === f.mb) && roleAllows(roleOf(m.id), 'edit'));
  const unreadCount = counted === null ? 0 : unreadIn.reduce((n, m) => n + m[counted], 0);
  // Words that reach further than the rows in sight, while a search or a filter hides some of them.
  const hidesSome = Boolean(view.query.q || f.tag || f.att);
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
  const selRow = rowsSeen?.find((r) => (threads ? `${r.mailboxId}/${r.threadId}` : r.key) === selected);

  const canUpgrade = useCanUpgradePlan();
  const agentFacts = useAgentScopeFacts(null);
  const pause = pauseOf(ctx.usage, ctx.account);
  // On the list and above the first mailbox alike (an open email keeps the height): agents can do this work too. Its
  // button opens the prompts, the set-up and the limits.
  const agents = <Band tone="neutral" icon="agent" live="off" actions={<AgentHint page="mail" facts={agentFacts} />}>{t('agents.line')}</Band>;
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
      {keep && (view.query.q || Object.values(view.query.filters).some(Boolean)) ? (
        <Band tone="neutral" icon="info" actions={<Button size="sm" onPress={keepLooking}>{t('list.keepLooking')}</Button>} /* noDetails: more mail to read; nothing failed */>
          {t('list.keepBody')}
        </Band>
      ) : null}
      {laterFailed && rows !== undefined && rows.length > 0 ? (
        <Band tone="warn" icon="warn" error={laterFailed.error} actions={<Button size="sm" onPress={() => (laterFailed.error?.code === 'INVALID_CURSOR' ? refresh() : void laterFailed.refetch())}>{t('list.moreAgain')}</Button>}>
          {t('list.moreFailed')}
        </Band>
      ) : null}
      {selected ? null : agents}
    </>
  );

  if (firstUse && !ctx.mailboxesError && mailNotYet(ctx))
    return (
      // Email is not offered to this account yet: one calm sentence where the first step would be.
      <ListDetailPage header={{ title: t('tab.mail') }} list={<NotYetState />} detail={null} />
    );

  if (firstUse && !ctx.mailboxesError)
    return (
      // The page keeps its header above the first step.
      <ListDetailPage
        header={{ title: t('tab.mail') }}
        // A plan with no mailboxes (a ceiling of zero): Create mailbox is off, and the band says why and what changes it.
        // A paused account: its band says why every change is off.
        // A receiving account a free server would let send: Receive only, with the way to the free server.
        banner={<><StoppedBand /><LimitBand usage={ctx.usage} k="max_mailboxes" /><ReceiveOnlyBand />{agents}</>}
        list={
          // Create mailbox; or no mailbox in this realm while others have some, with Show all realms (FirstMailboxState).
          <FirstMailboxState />
        }
        detail={null}
      />
    );

  return (
    <>
      <ListDetailPage
        mode="fill"
        // The open email has a Close of its own beside Hide list, so a pointer without Escape always has a way out.
        closeDetail
        storageKey="mail"
        header={{
          title: t('tab.mail'),
          subtitle: ctx.usage && (mode === 'internal_only' || (mode !== 'none' && !ctx.usage.sending.externalAvailable)) ? t('compose.internalOnly') : undefined,
          // Wide, Compose is the rail's head. Narrow (no rail) it is this header's primary, quiet with an email open (the
          // reader's Reply is the one accent) and in an empty folder other than the Inbox (its way back is).
          // On a phone it stays in the header, never a floating button over the last rows.
          ...(railCompose ? {} : {
            primary: { label: t('compose'), icon: 'pen', onPress: onCompose, isDisabled: composeOff !== undefined, disabledReason: composeOff },
            primaryQuiet: (selected !== undefined && selected !== null) || (box !== 'inbox' && rowsSeen?.length === 0),
            primaryAsFab: false,
          }),
        }}
        // The folders: the page's views, in sight at every width of the list; Inbox, Held and Spam count their unread email.
        // They belong to the list: an open email that takes the whole screen (one pane) hides them, "‹ Mail" is the way out.
        viewsBelongToList
        emptyAsFrame
        views={{
          label: t('filter.box'),
          value: box,
          // Another folder starts with nothing selected: a pick in one folder never carries into the next.
          onChange: (v) => {
            openRow(undefined, { replace: true });
            view.setSelected(new Set());
            setBox(v === 'inbox' ? undefined : v);
          },
          items: FOLDERS.map((x) => {
            const n = x === 'inbox' || x === 'held' || x === 'spam' ? (sum?.mailboxes ?? []).reduce((k, m) => k + m[x], 0) : 0;
            return { id: x, label: t(`box.${x}`), ...(n > 0 ? { badge: n } : {}) };
          }),
        }}
        banner={banners}
        list={
          <DataTable
            label={t('tab.mail')}
            markAll={{ count: unreadCount, label: hidesSome ? t('markAll.folder', { folder: t(`box.${box}`) }) : undefined, busy, ...off([], 'read'), onPress: () => void markAll() }}
            actions={rowActions}
            presentation={web && !table ? 'list' : 'auto'}
            toolbarActions={web && !narrow && !selected ? [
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
            selectable={ctx.stopped === undefined}
            // Selecting is a labelled button in sight, not only an item of the view menu.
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
        }
        // The reader closes itself only when its email left this list (moved, deleted, unread again, not there any more);
        // the person's own Close is the layout's. Its answer may come when another email is open: that one stays.
        detail={selected === undefined ? null : <Reader key={selected} id={selected} row={selRow} threads={threads} folder={box} onClose={() => { forget(selected); if (shownList.current.view.activeId === selected) shownList.current.openRow(undefined); }} />}
        onClose={() => openRow(undefined)}
      />
      <ConfirmDialog
        overlayId="mail-bulk-purge"
        isOpen={confirmPurge !== null}
        onOpenChange={(o) => (o ? undefined : setPurge(null))}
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
          void runBulk([], 'delete_forever', frozen);
        }}
      />
    </>
  );
}

/** A send's delivery pill, in the roll-up's words. One whose answer was lost may have gone: it is never called failed. */
export function SendPill({ send }: { send: Send }) {
  const t = useStrings(strings);
  if (sendUnknown(send)) return <StatusPill tone="warn" dot>{t('send.state.unconfirmed')}</StatusPill>;
  return <StatusPill tone={sendTone(send.state)} dot>{t(deliveredInternally(send) ? 'send.state.delivered' : `send.state.${send.state}`)}</StatusPill>;
}
