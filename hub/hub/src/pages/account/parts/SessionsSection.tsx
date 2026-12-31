// Sign-in sessions: one row per browser or device signed in to the account. End one you do not recognise, or
// all but this one. This browser's own session is never ended from here (signing out does that). The block opens
// with this browser's address as the Hoody API sees it, the address IP allow lists take.
import { hostEnv } from '@core';
import { Button, DataTable, EmptyState, ErrorState, SignText, IpInfo, SettingRow, Spinner, StatusPill, Tag, When, createColumnHelper, formatRelative, useDataView, useSearchParam, useStrings } from '@kit';
import { useContentNarrow } from '@kit/media';
import { useEffect, useMemo } from 'react';
import { type Session, useMyAddress, useSessionPages } from '../data';
import { type SessionRow, cleanLabel, knownEndReason, knownMethod, otherActiveCount, sessionRows } from '../logic';
import strings from '../strings.en.json';
import m from './Mono.module.css';
import { countryName, placeText } from './place';
import { REASON_FIT, REASON_WHOLE, SESSION_PRIORITY, WHERE_WHOLE } from './tableShape';

const col = createColumnHelper<SessionRow>();
const MAX_PAGES = 20;
/** A 'fit' column's widest ask for an address and its country without a cut. */
const WHERE_MAX_W = 360;
/** The device column's least width so tabular layouts retain key columns at desktop widths. */
const DEVICE_MIN_W = 140;

/** Up to this many sessions show without a search field. */
const FEW = 10;

export interface SessionsSectionProps {
  onEnd: (row: Session) => void;
  onEndOthers: () => void;
  /** The card around the list carries "End all other sessions" in its head. */
  ownHead?: boolean;
}

/** Copy and guidance share the address read. A failed refresh never leaves a stale address on screen. */
function MyAddress() {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const q = useMyAddress();
  const address = q.error ? null : q.data;
  const help = t('s.ip.info');
  return (
    <SettingRow
      data-row-of="my-address"
      label={t('s.ip.label')}
      info={address && web ? undefined : help}
      wide
      actions={
        !address && !q.isPending && (
          <Button size="sm" busy={q.isFetching} onPress={() => void q.refetch()}>
            {t('sum.tryAgain')}
          </Button>
        )
      }
    >
      {address ? (
        <IpInfo details={address} note={web ? help : undefined} />
      ) : q.isPending ? (
        <Spinner label={t('s.ip.reading')} />
      ) : (
        <SignText sign={{ icon: 'warn', tone: 'warn' }}><bdi>{t('s.ip.failed')}</bdi></SignText>
      )}
    </SettingRow>
  );
}

/** Active and ended sign-in sessions list with this browser's address and session revocation triggers. */
export function SessionsSection({ onEnd, onEndOthers, ownHead }: SessionsSectionProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const [narrowRef, narrow] = useContentNarrow(760);
  // The view's own URL key for the required Active | Ended filter; it picks which list is loaded.
  const [stateParam] = useSearchParam('state');
  const kind = stateParam === 'ended' ? 'ended' : 'active';
  const q = useSessionPages(kind);
  const rows = useMemo(() => (q.sessions ? sessionRows(q.sessions, t) : undefined), [q.sessions, t]);
  // The server has no search or sort on this list, so the view works on the rows held and every page is fetched
  // as soon as the one before it arrived (capped: the server also caps how many sessions an account keeps).
  const { more, hasMore, loadingMore, loaded } = q;
  useEffect(() => {
    if (hasMore && !loadingMore && loaded < MAX_PAGES) more();
  }, [hasMore, loadingMore, loaded, more]);
  const others = q.sessions ? otherActiveCount(q.sessions) : 0;

  const columns = useMemo(() => {
    // The words a cell draws, shared by the cell and its 'fit' measure.
    const methodText = (r: SessionRow) => {
      const known = knownMethod(r.session.method);
      return known ? t(`s.m.${known}`) : cleanLabel(r.session.method, 24);
    };
    const reasonText = (r: SessionRow) => {
      const known = knownEndReason(r.session.endReason ?? null);
      return known ? t(`s.r.${known}`) : '';
    };
    const whereText = (r: SessionRow) => placeText(r.session.lastIp, r.session.lastCountry, undefined, web);
    return [
      col.accessor('device', {
        header: t('s.col.device'),
        meta: { pinned: true, minWidth: DEVICE_MIN_W, list: 'primary' },
        cell: (c) => (
          <span className={m.line}>
            <bdi>{c.getValue()}</bdi>
            {c.row.original.tag && <Tag>{c.row.original.tag}</Tag>}
            {c.row.original.session.current && (web ? <StatusPill tone="ok" dot>{t('s.this')}</StatusPill> : <Tag tone="mark">{t('s.this')}</Tag>)}
          </span>
        ),
      }),
      col.accessor((r) => r.session.method, {
        id: 'method',
        header: t('s.col.method'),
        meta: { size: 'fit', fitText: (r: SessionRow) => methodText(r), priority: kind === 'ended' ? SESSION_PRIORITY.endedMethod : 2, list: 'meta' },
        cell: (c) => {
          const known = knownMethod(c.getValue());
          return known ? t(`s.m.${known}`) : cleanLabel(c.getValue(), 24);
        },
      }),
      col.accessor((r) => r.when ?? '', {
        id: 'when',
        header: t(kind === 'active' ? 's.col.lastSeen' : 's.col.endedOn'),
        meta: { size: 'fit', fitText: (r: SessionRow) => (r.when ? formatRelative(r.when) : ''), list: 'meta' },
        cell: (c) => {
          const v = c.getValue();
          return v ? <When at={v} /> : null;
        },
      }),
      col.accessor((r) => r.session.lastIp ?? '', {
        id: 'where',
        header: t('s.col.where'),
        meta: {
          size: 'fit',
          fitText: (r: SessionRow) => whereText(r),
          maxWidth: WHERE_MAX_W,
          mono: true,
          priority: SESSION_PRIORITY.where,
          list: 'meta',
          ...(web ? { listWraps: true } : {}),
          ...(WHERE_WHOLE && kind === 'ended' ? { cut: 'never' as const } : {}),
        },
        cell: (c) => whereText(c.row.original) || null,
      }),
      // On the web row list, zero-key sessions omit the count so an all-zero column never clutters the list;
      // non-zero sessions show "N API keys" in the row's meta line. The terminal keeps its compact numeric column.
      col.accessor((r) => r.session.keysMade, {
        id: 'keys',
        header: t('s.col.keys'),
        meta: {
          size: 'fit',
          fitText: (r: SessionRow) => (web ? (r.session.keysMade > 0 ? t('s.keysCount', { count: r.session.keysMade }) : '') : String(r.session.keysMade)),
          align: 'end',
          mono: !web,
          priority: SESSION_PRIORITY.keys,
          list: 'meta',
          // A wrapping field passes the list's three-field cap, so "N API keys" always reaches line 2.
          ...(web ? { listWraps: true } : {}),
        },
        cell: (c) => {
          const n = c.getValue();
          return web ? (n > 0 ? t('s.keysCount', { count: n }) : null) : n;
        },
      }),
      ...(kind === 'ended'
        ? [
            col.accessor((r) => r.session.endReason ?? '', {
              id: 'reason',
              header: t('s.col.ended'),
              // Why the session ended wraps on the web list, so the list's three-field cap keeps it on line 2.
              meta: REASON_FIT
                ? { size: 'fit' as const, fitText: (r: SessionRow) => reasonText(r), priority: SESSION_PRIORITY.reason, list: 'meta' as const, ...(REASON_WHOLE ? { cut: 'never' as const } : {}), ...(web ? { listWraps: true } : {}) }
                : { width: '220px', priority: SESSION_PRIORITY.reason, list: 'meta' as const, ...(web ? { listWraps: true } : {}) },
              cell: (c) => reasonText(c.row.original) || null,
            }),
          ]
        : []),
    ];
  }, [t, kind, web]);

  const view = useDataView<SessionRow>({
    rows,
    columns,
    getRowId: (r) => r.session.id,
    search: (r) => [r.device, r.tag ?? '', r.session.lastIp ?? '', r.session.lastCountry ?? '', countryName(r.session.lastCountry)],
    sort: '-when',
    pageSize: web ? 8 : 50,
    more: true,
    filters: [
      {
        id: 'state',
        label: t('s.which'),
        display: 'segmented',
        required: true,
        defaultValue: 'active',
        // Which list to load; the rows are not filtered by it.
        apply: false,
        options: [
          { value: 'active', label: t('s.active') },
          { value: 'ended', label: t('s.ended') },
        ],
        value: () => '',
      },
    ],
    isLoading: q.isPending,
    error: q.error,
  });

  const endAction =
    kind === 'active' && others > 0 ? (
      <Button tone="danger" icon="logout" size="toolbar" onPress={onEndOthers}>
        {t('s.endOthers')}
      </Button>
    ) : undefined;
  return (
    <>
      {web ? <span ref={narrowRef} hidden /> : <MyAddress />}
      <DataTable
        label={t('s.title')}
        view={view}
        columns={columns}
        // On a phone two columns would be left: a row of two lines says all of it.
        presentation={web && narrow ? 'list' : 'auto'}
        // A handful is read at a glance: the search comes with the eleventh.
        search={web && (rows?.length ?? 0) <= FEW && !view.q ? false : t('s.search')}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        countLabel={(n) => t('count.sessions', { count: n })}
        fill={false}
        lines="solid"
        rowMark={(r) => (r.session.current ? 'acc' : undefined)}
        noViewMenu
        onRowAction={(r) => {
          if (r.canEnd) onEnd(r.session);
        }}
        // A suspended account's page has no card head to carry it (AccountTabs).
        toolbarEnd={ownHead && web ? undefined : endAction}
        actions={(r) =>
          r.canEnd
            ? [
                {
                  id: 'end',
                  label: t('s.endNamed', { device: r.device }),
                  icon: 'logout',
                  tone: 'danger',
                  opens: true,
                  // The one thing a row offers stands in it, as on the page's first view; on a phone it would take a line of
                  // its own in every row, so it waits behind "..." there.
                  ...(web && narrow ? {} : web ? { inline: true, short: t('s.end'), icon: undefined, tone: undefined } : { hover: true }),
                  onAction: () => onEnd(r.session),
                },
              ]
            : []
        }
        empty={<EmptyState icon="devices" size={web ? 'compact' : 'sm'} title={t(kind === 'active' ? 's.noneActive' : 's.noneEnded')} />}
      />
      {q.moreError && <ErrorState size="sm" title={t('s.moreFailed')} error={q.moreError} onRetry={() => void q.refetch()} />}
      {/* For IP allow lists, not for reading the table: it stands under it. */}
      {web && <div className={m.under}><MyAddress /></div>}
    </>
  );
}
