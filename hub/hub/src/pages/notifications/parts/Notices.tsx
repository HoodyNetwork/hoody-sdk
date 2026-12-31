// The Notices view of the notifications page: the notices Hoody sent
// this account about one of its servers. A table (useDataView + DataTable: search, a status filter, sort, paging and
// the open row live in the URL) and, for the open row, a drawer with the notice, its messages and the reply box
// (NoticeDrawer). It shows only what the owner answer carries.
import { hostEnv } from '@core';
import {
  AnatomySection,
  DataTable,
  IconMark,
  MarkCell,
  Disclosure,
  EmptyState,
  ErrorState,
  IconButton,
  Skeleton,
  ListDetailPage,
  NoAccessState,
  RowNote,
  TextButton,
  When,
  createColumnHelper,
  useDataView,
  useSearchParam,
  useStrings,
  type DataView,
} from '@kit';
import { Area, EmptyScene, LookPage, PageLead } from '@kit/look';
import { useMemo, useState } from 'react';
import { useAbuseAccount, useAbuseNotices, type NoticeList } from '../abuse';
import { useUnreadCount } from '../data';
import type { AbuseNotice } from '../abuseLogic';
import strings from '../strings.en.json';
import { NoticeDrawer, NoticeStatus } from './NoticeDrawer';
import { usePageViews, useTabUnread } from './PageTabs';
import { PlaceLinks } from './PlaceLinks';
import { feedColumn } from './noticeBits';
import { Waiting } from './Waiting';
import { shortWhen } from './when';

const col = createColumnHelper<AbuseNotice>();

function useNoticeColumns() {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  return useMemo(() => {
    // A notice about the account's email has no server: it says so in the same place.
    const server = (n: AbuseNotice) => (n.about === 'mail' ? t('an.mail') : n.serverLabel ?? t('an.serverShort'));
    return [
      // The web's row is a message row (as the Inbox and Support): a mark, the title over what it is about, the date at
      // the end. The mark says open or resolved, and the word stands in the second line.
      ...(web
        ? [
            col.display({
              id: 'mark',
              header: t('an.col.status'),
              enableSorting: false,
              meta: { list: 'lead', listWraps: true },
              cell: (c) => (c.row.original.status === 'open' ? <IconMark icon="warn" tone="warn" /> : <IconMark icon="check" />),
            }),
          ]
        : []),
      col.accessor('title', {
        header: t('an.col.title'),
        meta: { pinned: true, minWidth: 220, size: 'fill', list: 'primary', listWraps: true },
        cell: (c) => (
          <MarkCell weight={c.row.original.status === 'open' ? 'strong' : 'quiet'} gutter={false}>
            {c.getValue()}
          </MarkCell>
        ),
      }),
      // Server outranks Updated: the same notice title repeats, and the server is what tells those rows apart.
      col.accessor(server, {
        id: 'server',
        header: t('an.col.server'),
        meta: { width: '160px', size: 'fit', fitText: server, priority: 1, list: 'meta' },
      }),
      // The pill's room beside its word: the web's frame, dot and gaps; in the terminal its mark and a space (2 cells of
      // 8 px). Any more is taken from the title there.
      col.accessor('status', {
        header: t('an.col.status'),
        meta: { width: '112px', size: 'fit', fitText: (n: AbuseNotice) => t(n.status === 'open' ? 'an.status.open' : 'an.status.resolved'), fitPad: web ? 54 : 16, priority: 1, list: 'meta' },
        cell: (c) => (web ? t(c.getValue() === 'open' ? 'an.status.open' : 'an.status.resolved') : <NoticeStatus status={c.getValue()} />),
      }),
      col.accessor('updatedAt', {
        id: 'updated',
        header: t('an.col.updated'),
        meta: { width: '112px', align: 'end', size: 'fit', fitText: (n: AbuseNotice) => (n.updatedAt ? shortWhen(n.updatedAt) : t('an.timeUnknown')), priority: 2, list: web ? 'status' : 'meta', listMiddle: web },
        cell: (c) => {
          const v = c.getValue();
          const when = v ? <When at={v} text={shortWhen(v)} /> : t('an.timeUnknown');
          return web ? <RowNote>{when}</RowNote> : when;
        },
      }),
    ];
  }, [t, web]);
}

/** The rows in the order the address asks for (a column, "-" before it: the other way round); as they came without one. */
export function sortedAs(rows: readonly AbuseNotice[], sort: string | undefined): AbuseNotice[] {
  const id = sort?.replace(/^-/, '');
  const of = id === 'title' ? (n: AbuseNotice) => n.title : id === 'server' ? (n: AbuseNotice) => n.serverLabel ?? '' : undefined;
  const at = (n: AbuseNotice) => (n.updatedAt ? new Date(n.updatedAt).getTime() : 0);
  const compare = of ? (a: AbuseNotice, b: AbuseNotice) => of(a).localeCompare(of(b)) : id === 'updated' ? (a: AbuseNotice, b: AbuseNotice) => at(a) - at(b) : undefined;
  const turn = sort?.startsWith('-') ? -1 : 1;
  return compare ? [...rows].sort((a, b) => turn * compare(a, b)) : [...rows];
}

export function Notices() {
  const t = useStrings(strings);
  const account = useAbuseAccount();
  const list = useAbuseNotices();
  // The list's own selection (?sel=): the drawer closes by taking it out, once it has asked (`gone`).
  const [selected, select] = useSearchParam('sel');
  const unread = useTabUnread(useUnreadCount());
  // An address may ask for one state, a search or an order. The table reads the last two itself; the open ones above it follow.
  const [status, setStatus] = useSearchParam('status');
  const [q] = useSearchParam('q');
  const [sort] = useSearchParam('sort');
  const [askedQ] = useState(q ?? '');
  const [cameAsked] = useState(Boolean(q || sort));

  const columns = useNoticeColumns();

  const rows = list.data?.rows;
  const settled = useMemo(() => rows?.filter((n) => n.status !== 'open'), [rows]);
  const view = useDataView<AbuseNotice>({
    // The web's table holds the resolved ones: what is open stands above it (Waiting).
    rows: (hostEnv().browserPage === true ? settled : rows) as AbuseNotice[] | undefined,
    columns,
    getRowId: (n) => n.id,
    search: (n) => [n.title, n.about === 'mail' ? t('an.mail') : n.serverLabel ?? ''],
    filters: hostEnv().browserPage === true ? [] : [
      {
        id: 'status',
        label: t('an.filter.status'),
        value: (n) => n.status,
        options: [
          { value: 'open', label: t('an.status.open') },
          { value: 'resolved', label: t('an.status.resolved') },
        ],
      },
    ],
    sort: '-updated',
    pageSize: 25,
    isLoading: account && list.isPending,
    error: list.error,
  });

  const total = list.data?.total;
  // Only when the list stopped at its page cap (MAX_PAGES) with more left: every notice is read otherwise.
  const capped = list.data?.capped ? list.data : undefined;
  const shown = rows?.find((n) => n.id === selected);
  const views = usePageViews('notices', unread);
  const web = hostEnv().browserPage === true;
  // A notice of the table opens as a window over the page, which stays where it is behind it.
  const openWindow = (n: AbuseNotice) => select(n.id, { keepScroll: true });

  if (web && account) {
    const open = sortedAs((rows ?? []).filter((n) => n.status === 'open'), sort);
    const inPlace = open.some((n) => n.id === selected);
    // ?status= shows one half alone and says so. The one that is open keeps its place: a text may stand in it.
    const only = status === 'open' || status === 'resolved' ? status : undefined;
    const showOpen = only !== 'resolved' || inPlace;
    return (
      <LookPage>
        <PageLead title={t('h.tab.notices')} sign="server" why={t('an.why')} tabs={<PlaceLinks current="notices" />} more={<IconButton icon="reload" label={t('an.refresh')} onPress={() => void list.refetch()} />} />
        {list.error ? <ErrorState title={t('an.failed')} error={list.error} onRetry={() => void list.refetch()} />
          : !rows ? <Skeleton variant="table" />
            : (
              <>
                {only && !(only === 'resolved' && showOpen) && <RowNote>{t(only === 'open' ? 'an.onlyOpen' : 'an.onlyResolved')} <TextButton onPress={() => setStatus(undefined)}>{t('an.showAll')}</TextButton></RowNote>}
                {!showOpen ? null : open.length > 0 ? <Waiting rows={open} asked={askedQ} selected={inPlace ? selected : undefined} select={(id) => select(id, { replace: true })} />
                  : <Area title={t('an.wait')} sign="bolt" flush><EmptyScene scene="vms" title={t(rows.length ? 'an.noneOpen' : 'an.none')} why={t('an.noneBody')} /></Area>}
                {capped && <RowNote>{t('an.showing', { n: capped.rows.length, total: capped.total })}</RowNote>}
                {only !== 'open' && (rows.length > open.length || only === 'resolved') && (
                  <Disclosure key={only ?? 'all'} defaultExpanded={only === 'resolved' || cameAsked} title={t('an.doneList', { n: rows.length - open.length })}>
                    <NoticesTable view={view} columns={columns} total={total} capped={capped} onOpen={openWindow} onReload={() => void list.refetch()} />
                  </Disclosure>
                )}
              </>
            )}
        {/* A resolved one, or one the list does not hold, opens as a window; an open one under its row. */}
        <NoticeDrawer id={list.isPending || inPlace ? undefined : selected} title={shown?.title} onClose={() => select(undefined, { replace: true, gone: true })} />
      </LookPage>
    );
  }
  return (
    <>
      <ListDetailPage
        mode="side"
        {...(web ? {} : { header: { title: t('title'), subtitle: t('an.lead') }, views })}
        // A shared-access session: where the notices are, and the way out (Inbox's own control; Leave in the terminal).
        list={feedColumn(<>
          {web && <PageLead title={t('an.listName')} sign="server" why={t('an.lead')} tabs={<PlaceLinks current="notices" />} />}
          {account ? <NoticesTable view={view} columns={columns} total={total} capped={capped} onOpen={openWindow} onReload={() => void list.refetch()} /> : <NoAccessState title={t('an.noTokenTitle')} body={t('an.noToken')} signOut />}
        </>)}
        detail={null}
      />
      {account && <NoticeDrawer id={selected} title={shown?.title} onClose={() => select(undefined, { replace: true, gone: true })} />}
    </>
  );
}

function NoticesTable({ view, columns, total, capped, onOpen, onReload }: { view: DataView<AbuseNotice>; columns: ReturnType<typeof useNoticeColumns>; total: number | undefined; capped: NoticeList | undefined; onOpen: (n: AbuseNotice) => void; onReload: () => void }) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  return (
    <AnatomySection id="notices-list" title={t('an.s.list')} state={{ kind: 'ready' }} headless flush>
      <DataTable
        // No total yet (loading, or the list did not load): name the list without a count, never "0 in all".
        label={total === undefined ? t('an.listName') : t('an.list', { n: total })}
        view={view}
        onRowAction={onOpen}
        columns={columns}
        presentation={web ? 'list' : 'auto'}
        rowMark={web ? undefined : (n) => (n.status === 'open' ? 'ink' : false)}
        countLabel={(n) => (capped ? t('an.countOf', { n, total: capped.total }) : t('an.count', { count: n }))}
        onRetry={onReload}
        onRefresh={onReload}
        noMatch={t('an.noMatch')}
        {...(web ? { search: t('list.search') } : {})}
        storageKey="notifications-notices"
        fill={!web}
        {...(capped ? { toolbarNote: t('an.showing', { n: capped.rows.length, total: capped.total }) } : {})}
        empty={<EmptyState icon="check-circle" title={t('an.none')} body={t('an.noneBody')} />}
      />
    </AnatomySection>
  );
}
