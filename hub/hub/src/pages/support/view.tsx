// The Support page: your tickets with support, a thread per ticket and
// a New ticket drawer. The list: one exact API filter per segment (a filter change reads page one again,
// the cursor is bound to its filter), search over the loaded subjects only, Load more while a cursor comes back and no
// total (the API sends none). The thread is parts/Thread.tsx, the drawer parts/NewTicket.tsx.
// Account-wide: a token session, a realm sign-in or an account that cannot use support sees why instead.
import {
  Band,
  Button,
  DataTable,
  DetailPage,
  Faq,
  FirstUseState,
  LeaveGuard,
  ListDetailPage,
  MarkCell,
  MessageLineFit,
  NoAccessState,
  Row,
  RowNote,
  SegmentedControl,
  TextButton,
  UnreadMark,
  createColumnHelper,
  formatRelative,
  lazyPanel,
  messageColumns,
  messageRowMark,
  showErrorToast,
  When,
  useContainerNarrow,
  useDataView,
  useDrawerParam,
  useGo,
  usePageLink,
  useSearchParam,
  useStrings,
  type ViewFilter,
  Drawing,
  artSupport,
} from '@kit';
import { capture, hostEnv } from '@core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { links as guide } from '../guide/links';
import { useUnreadIds } from './count';
import { pageFaq } from './faq';
import { useMarkTicketsRead, useTickets } from './data';
import { categoryKey, noAccessOf, statusWord, type Ticket, type TicketStatus } from './logic';
import { CategoryMark } from './parts/CategoryMark';
import { Desk } from './parts/Desk';
import desk from './parts/desk.module.css';
import { Known, hasLooked, type KnownThing } from './parts/Known';
import { CategoryWord, TicketStatus as StatusOf } from './parts/Status';
import { Thread } from './parts/Thread';
import strings from './strings.en.json';

// The New ticket drawer (mounted only while open) arrives the first time it opens; held sends live in storage, not in it.
const NewTicket = lazyPanel(() => import('./parts/NewTicket'), 'NewTicket');

type Filter = 'all' | TicketStatus;
const FILTERS: readonly Filter[] = ['all', 'waiting_user', 'open', 'closed'];
const FILTER_KEY = { all: 'filter.all', waiting_user: 'filter.waitingYou', open: 'filter.waitingSupport', closed: 'filter.closed' } as const;
const NO_TICKETS: readonly Ticket[] = [];
const col = createColumnHelper<Ticket>();
/** The search value that opens another ticket on the same page (as in parts/ReplyBox). */
const TICKET = ['sel'] as const;

export default function SupportPage() {
  const t = useStrings(strings);
  const [raw, setRaw] = useSearchParam('status');
  const [selectedId] = useSearchParam('sel');
  const filter: Filter = FILTERS.includes(raw as Filter) ? (raw as Filter) : 'all';
  const status = filter === 'all' ? null : filter;
  const list = useTickets(status);
  const unread = useUnreadIds();
  const markRead = useMarkTicketsRead();
  const [table, setTable] = useState(false);
  const narrow = useContainerNarrow(720);
  const web = hostEnv().browserPage === true;
  const [newOpen, openNew, closeNew] = useDrawerParam('new');
  const [followUp, setFollowUp] = useState<Ticket | undefined>(undefined);
  // The text of a reply its ticket refused for good: the new ticket started from there begins with it.
  const [unsent, setUnsent] = useState<string | undefined>(undefined);
  // The words typed into "What is wrong?": the new ticket's subject.
  const [words, setWords] = useState('');
  const [known, setKnown] = useState<readonly KnownThing[]>([]);
  const [looked, setLooked] = useState(hasLooked);
  const lookedNow = useCallback(() => setLooked(true), []);
  // That text still stands in the open thread only: another ticket or another page asks first.
  const [unsentThere, setUnsentThere] = useState(false);
  // A created ticket to open once the drawer has closed: the close may step back in history, which lands later, so
  // opening it at once would race the close, and the drawer's guard would ask to discard what was just sent.
  const [openAfterClose, setOpenAfterClose] = useState<string | null>(null);
  const guideLink = usePageLink('guide');
  const go = useGo();

  // A Load more cursor the server no longer takes (INVALID_CURSOR): start again from page one, on its own once per
  // visit to a filter (any filter change, back to an earlier one too, gives the next visit its own). A refusal after
  // that is the partial band's error, whose Try again starts again from page one too (reading the refused cursor
  // again cannot help).
  const [restartedFor, setRestartedFor] = useState<Filter | null>(null);
  const [visiting, setVisiting] = useState<Filter>(filter);
  if (visiting !== filter) {
    setVisiting(filter);
    setRestartedFor(null);
  }
  const refused = list.cursorRefused;
  const { restart } = list;
  useEffect(() => {
    if (refused && restartedFor !== filter) {
      setRestartedFor(filter);
      restart();
    }
  }, [refused, restartedFor, filter, restart]);

  const asList = web && !table;
  // The short row: beside an open ticket, and on a phone, where the subject needs the whole width.
  const split = web && (selectedId !== undefined || narrow);
  const columns = useMemo(
    () => [
      // The list: the kit's message row. The subject with its status, then what it is about and what happens next.
      // Beside an open ticket: the subject alone, then the status and the time on one line; the icon says what it is about.
      ...messageColumns<Ticket>({
        listOnly: true,
        // On a phone the subject has two lines (`split` keeps the status and the time on one).
        beside: split && !narrow,
        whenMiddle: true,
        labels: { mark: t('col.category'), title: t('col.subject'), line: t('col.category'), when: t('col.last') },
        unread: (r) => r.unread,
        unreadLabel: t('unread'),
        open: (r) => r.id === selectedId,
        mark: (r) => <CategoryMark category={r.category} label={web ? t(categoryKey(r.category)) : undefined} />,
        title: (r) => r.subject,
        marks: (r) => (web ? [] : [<StatusOf key="status" ticket={r} />]),
        line: (r) => split
          ? <MessageLineFit keeps={<StatusOf ticket={r} />} ends={formatRelative(r.lastMessageAt)} />
          : web ? t(`next.${statusWord(r)}`) : `${t(categoryKey(r.category))} · ${t(`next.${statusWord(r)}`)}`,
        when: (r) => {
          if (split) return null;
          const when = <When at={r.lastMessageAt} text={formatRelative(r.lastMessageAt)} />;
          return web ? <span className={desk.turn}><StatusOf ticket={r} /><span>{when}</span></span> : when;
        },
        whenValue: (r) => r.lastMessageAt,
      }),
      // The table view, and the terminal: one line per ticket.
      col.accessor('subject', {
        header: t('col.subject'),
        meta: { pinned: true, list: false },
        // The unread dot keeps one start gutter across rows. In a terminal it is the table's own row mark.
        cell: (c) => (
          <MarkCell mark={web ? <UnreadMark unread={c.row.original.unread} label={t('unread')} /> : undefined} gutter={web} weight={c.row.original.unread ? 'strong' : 'quiet'}>
            {c.getValue()}
          </MarkCell>
        ),
      }),
      col.accessor('category', {
        header: t('col.category'),
        meta: { width: '140px', priority: 3, list: false },
        cell: (c) => <CategoryWord category={c.getValue()} />,
      }),
      col.accessor('lastMessageAt', { header: t('col.last'), meta: { width: '140px', align: 'end', priority: 2, list: false }, cell: (c) => <When at={c.getValue()} text={formatRelative(c.getValue())} /> }),
      col.accessor('status', {
        header: t('col.status'),
        meta: { width: '200px', priority: 1, list: false },
        cell: (c) => <StatusOf ticket={c.row.original} />,
      }),
    ],
    [t, web, split, narrow, selectedId],
  );

  // The status filter is the table's own segmented filter (it folds into Filters when the list pane is narrow, as on
  // every list page). It only picks what to load: each value is one exact API filter, read from ?status above.
  const filters = useMemo<ViewFilter<Ticket>[]>(
    () => [
      {
        id: 'status',
        label: t('filter.status'),
        display: 'segmented',
        required: true,
        defaultValue: 'all',
        apply: false,
        value: () => filter,
        options: FILTERS.map((f) => ({ value: f, label: t(FILTER_KEY[f]) })),
      },
    ],
    [t, filter],
  );
  // A full list shares the page scroll with Questions. Cursor lists keep their own Load more action.
  const preview = web && !selectedId && !list.paged && !list.nextCursor;
  const view = useDataView<Ticket>({
    pageSize: preview ? 6 : undefined,
    more: preview,
    rows: list.rows,
    columns,
    getRowId: (r) => r.id,
    search: ['subject'],
    filters,
    isLoading: list.isPending,
    error: list.error,
  });

  // The list toolbar folds all its filters. Keep the status choices one press away
  // when there is room, using the very same filter and cursor reset as the tray.
  const statusChip = web && !narrow && !view.activeId ? view.chips.find((chip) => chip.id === 'status') : undefined;

  useEffect(() => {
    if (openAfterClose === null || newOpen !== undefined) return;
    setOpenAfterClose(null);
    view.open(openAfterClose);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the close has landed, not on every view change
  }, [openAfterClose, newOpen]);

  // However the drawer went (its own close, or an address without it after Discard), the next one starts afresh. Only when
  // it goes: startNew sets both before it opens the drawer.
  useEffect(() => {
    if (newOpen !== undefined) return;
    setFollowUp(undefined);
    setUnsent(undefined);
    setWords('');
  }, [newOpen]);

  const created = (ticket: Ticket | undefined) => {
    if (ticket) setOpenAfterClose(ticket.id);
    closeNew();
    setFollowUp(undefined);
    setUnsent(undefined);
  };
  const startNew = (from?: Ticket, text?: string) => {
    setFollowUp(from);
    setUnsent(text);
    openNew('1');
  };

  // A session that cannot use Support keeps the page header and explains why with a way out.
  const noAccessHeader = { title: t('title'), subtitle: t('subtitle') };
  if (!list.account) {
    return (
      <DetailPage header={noAccessHeader}>
        <NoAccessState body={t('access.signIn')} signOut />
      </DetailPage>
    );
  }
  const err = list.error as { code?: string | null; status?: number | null } | null;
  const no = err ? noAccessOf(err.code, err.status) : null;
  if (no) {
    return (
      <DetailPage header={noAccessHeader}>
        <NoAccessState body={t(`access.${no}`)} signOut />
      </DetailPage>
    );
  }

  const markAllRead = async (ids: readonly string[]) => {
    // The tickets are this account's, whatever the realm: Try again goes on after a switch of realm, and asks for none
    // of them under another account.
    const pressed = capture().account;
    const r = await markRead.run(ids);
    if (r) showErrorToast(t('markAll.failed'), r.error, { retry: { from: 'any', label: t('action.retry'), onAction: () => { if (capture().account === pressed) void markAllRead(r.left); } }, change: false });
  };
  // Some unread ticket is not in this list (a status, a search, not loaded yet): the button then says it means every one.
  const listed = new Set(view.matchedRows.map((r) => r.id));
  const hidesUnread = Boolean(unread?.some((id) => !listed.has(id)));
  const isEmpty = filter === 'all' && list.rows?.length === 0 && !list.nextCursor;
  const badgeUnchecked = unread === null && Boolean(list.rows);
  const banner =
    list.dropped > 0 || badgeUnchecked || list.partial ? (
      <>
        {list.dropped > 0 && (
          <Band
            tone="warn"
            // noDetails: the list answered; a ticket it could not read comes without a rejection, so the count says how many.
            actions={
              <Button size="sm" icon="reload" onPress={() => void list.refetch()}>
                {t('action.refresh')}
              </Button>
            }
          >
            {t('list.dropped', { count: list.dropped })}
          </Band>
        )}
        {list.partial ? (
          <Band
            tone="warn"
            error={list.partialError}
            actions={
              <Button size="sm" onPress={list.retryPartial}>
                {t('action.retry')}
              </Button>
            }
          >
            {badgeUnchecked ? t('list.partialBoth') : t('list.partial')}
          </Band>
        ) : badgeUnchecked ? (
          <Band tone="neutral" /* noDetails: the unread-count check failed in the background; no rejection object is kept and the list itself stays usable */>
            {t('list.badgePartial')}
          </Band>
        ) : null}
      </>
    ) : undefined;
  // With a next cursor the API sends no total: what is loaded, and that more can be loaded (said once). A
  // search counts its matches; the foot says which loaded tickets it searched.
  const countLabel = (n: number) => (list.nextCursor && !view.query.q ? t('countMore', { count: n }) : t('count', { count: n }));
  const tickets = (
    <>
      <DataTable
        label={t('title')}
        columns={columns}
        presentation={asList ? 'list' : 'auto'}
        fill={!web || Boolean(selectedId)}
        toolbarActions={web && !narrow && !view.activeId ? [{ id: 'table', label: t('list.table'), selected: table, onSelectedChange: setTable }] : undefined}
        rowMark={(r) => messageRowMark(r.unread)}
        view={statusChip ? { ...view, chips: view.chips.filter((chip) => chip !== statusChip) } : view}
        toolbarEnd={statusChip ? (
          <SegmentedControl
            label={statusChip.label}
            variant="folder"
            value={filter}
            onChange={(id) => statusChip.onChange(id)}
            items={statusChip.options.map((option) => ({ id: option.value, label: option.label }))}
          />
        ) : undefined}
        // Every unread ticket, whatever the filter shows: the number says how many.
        markAll={unread?.length ? { count: unread.length, label: hidesUnread ? t('markAll.every') : undefined, busy: markRead.running, onPress: () => void markAllRead(unread) } : undefined}
        onRetry={list.refetch}
        onRefresh={web && list.error && !list.rows?.length ? undefined : list.refetch}
        noMatch={t('noMatch')}
        countLabel={countLabel}
        onRowAction={(r) => view.open(r.id)}
        storageKey="support"
        search={t('search')}
        empty={
          <FirstUseState
            icon="message"
            picture={filter === 'all' ? <Drawing art={artSupport} /> : undefined}
            title={filter === 'all' ? t('empty.title') : t(`empty.${filter}`)}
            body={filter === 'all' ? t('empty.body') : t('empty.filteredBody')}
            action={
              // No ticket at all: the first step. An empty status only: the way back to every ticket (New ticket
              // stays the header's one filled button).
              filter === 'all' ? (
                <Button variant="primary" icon="plus" onPress={() => startNew()}>
                  {t('action.new')}
                </Button>
              ) : (
                <Button onPress={() => setRaw(undefined)}>{t('empty.showAll')}</Button>
              )
            }
            {...(guideLink && filter === 'all'
              ? {
                  learn: <TextButton onPress={() => go(guide.supportTopic)}>{t('empty.learn')}</TextButton>,
                }
              : {})}
          />
        }
      />
      {/* The count is the toolbar's; the foot says only what a search covers, and holds Load more. */}
      {list.rows && list.rows.length > 0 && (Boolean(view.query.q) || Boolean(list.nextCursor)) ? (
        <Row gap={2} wrap justify="between">
          <RowNote>{view.query.q ? t('search.note', { count: list.rows.length }) : ''}</RowNote>
          {list.nextCursor ? (
            <Button size="sm" onPress={list.loadMore} busy={list.loadingMore}>
              {t('action.loadMore')}
            </Button>
          ) : null}
        </Row>
      ) : null}
    </>
  );
  return (
    <>
      <LeaveGuard active={unsentThere} params={TICKET} />
      <Known onKnown={setKnown} onLooked={lookedNow} />
      {web && view.activeId === undefined ? (
        <Desk empty={isEmpty} tickets={list.rows ?? NO_TICKETS} known={known} looking={!looked} unread={unread?.length ?? 0} banner={banner} questions={<Faq faq={{ items: pageFaq(t).items }} />} onNew={(typed) => { setWords(typed); startNew(); }}>{tickets}</Desk>
      ) : <ListDetailPage
        mode="fill"
        className={web ? desk.open : undefined}
        // The menu lists the tickets: an open one has the page to itself, with the way back to all.
        detailAt={web ? 'replace' : undefined}
        emptyAsFrame
        storageKey="support"
        faq={{ items: pageFaq(t).items }}
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          actions: web ? (
            <>
              {!narrow && !view.activeId && !!unread?.length && (
                <RowNote sign={{ pixel: 'headset' }}>{t('nav.countTip', { count: unread.length })}</RowNote>
              )}
              {guideLink && !isEmpty && !view.activeId && (
                <Button variant="ghost" onPress={() => go(guide.supportTopic)}>{t('empty.learn')}</Button>
              )}
            </>
          ) : undefined,
          primary: isEmpty ? undefined : { label: t('action.new'), icon: 'plus', onPress: () => startNew() },
          // An open ticket's reply box owns the one filled button (Send); New ticket stays, quiet.
          primaryQuiet: view.activeId !== undefined,
        }}
        banner={banner}
        list={tickets}
        detail={view.activeId === undefined ? null : <Thread key={view.activeId} id={view.activeId} onBack={() => view.open(undefined)} onNewTicket={startNew} onUnsent={setUnsentThere} covered={newOpen !== undefined} />}
      />}
      {newOpen !== undefined && (
        <NewTicket
          key={followUp?.id ?? 'new'}
          onClose={() => {
            closeNew();
            setFollowUp(undefined);
            setUnsent(undefined);
          }}
          onCreated={created}
          known={known}
          words={words}
          {...(followUp ? { followUp } : {})}
          {...(unsent !== undefined ? { unsent } : {})}
        />
      )}
    </>
  );
}
