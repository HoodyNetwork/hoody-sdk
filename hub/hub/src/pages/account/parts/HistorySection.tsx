// Security history: the account's sign-ins (GET /users/me/security-history), newest first; Everything adds the refused
// attempts and the other security events. Read only: the server keeps this trail and nobody edits it. A country the
// server could not place says so, never a guessed place. A refused attempt is marked: its own words carry the warning
// mark when they already say refused ("Sign-in refused"), else a Refused mark follows them, so refused is said once.
// An event this page has no words for is shown as its cleaned name, capitalised like the rest.
import { hostEnv } from '@core';
import { DataTable, EmptyState, ErrorState, FilterChips, RowNote, StatusPill, When, createColumnHelper, formatRelative, useDataView, useSearchParam, useStrings } from '@kit';
import { useContentNarrow } from '@kit/media';
import { useMemo } from 'react';
import type { HistoryEntry, useHistoryPages } from '../data';
import { cleanLabel, historyChannel, historyChoice, historyEventKey } from '../logic';
import strings from '../strings.en.json';
import m from './Mono.module.css';
import { countryName, placeText } from './place';
import { HISTORY_EVENT_FIT, HISTORY_FIT, HISTORY_WHOLE_EVENTS, historyEventFloor, historyFromFloor } from './tableShape';

const col = createColumnHelper<HistoryEntry>();
/** A 'fit' From column's widest ask for an address and its country without a cut. */
const WHERE_MAX_W = 360;
/** A 'fit' Event column's widest ask: its longest words ("Two-step sign-in removed with the alert email link") whole. */
const EVENT_MAX_W = 440;

/** A cleaned event name with its first letter in upper case, as the page's own event labels are written. */
const sentenceCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// The view's URL prefix and its Sign-ins | Everything filter: the view keeps the choice under PARAM + FILTER, and the
// list to load is read from that same key. An older link's `?history=all` (the key before the prefix) still opens
// Everything: it is the filter's default while the view's own key is absent.
const PARAM = 'hist';
const FILTER = 'history';

/** The events whose own words already say refused ("Sign-in refused", "Code refused"): the words take the mark. */
const SAYS_REFUSED: ReadonlySet<string> = new Set(['login_failed', 'otp_verify_failed']);

/** The history choice in the URL, as the section's filter reads it. */
function useHistoryChoice() {
  const [own] = useSearchParam(PARAM + FILTER);
  const [legacy] = useSearchParam('history');
  return historyChoice(own, legacy);
}

/** Whether the section shows Everything (not only sign-ins): the page words the section's description by it. */
export function useHistoryEverything(): boolean {
  return useHistoryChoice().which === 'all';
}

type HistoryProps = { q: ReturnType<typeof useHistoryPages> };

/** Read-only security history list with Sign-ins | Everything filter and relative timestamps. */
export function HistorySection({ q }: HistoryProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const [narrowRef, narrow] = useContentNarrow(760);
  // The view's own URL key for the required Sign-ins | Everything filter picks which list is loaded (the view reads the
  // same key, with the same default, so the chip and the list never disagree).
  const { fallback } = useHistoryChoice();
  const hasRows = (q.entries?.length ?? 0) > 0;
  // The shown events whose words differ from another's only at the end: Event keeps them whole (a terminal's floor).
  const eventFloor = useMemo(() => {
    const words = (q.entries ?? []).flatMap((r) => {
      const key = HISTORY_WHOLE_EVENTS.has(r.event) ? historyEventKey(r.event) : undefined;
      return key ? [t(key)] : [];
    });
    return historyEventFloor(words);
  }, [q.entries, t]);
  // Every shown address whole in From (a terminal's floor): only the country after it may be cut.
  const fromFloor = useMemo(() => historyFromFloor((q.entries ?? []).flatMap((r) => (r.ip ? [cleanLabel(r.ip, 45)] : []))), [q.entries]);

  const columns = useMemo(() => {
    // An event's words as its cell draws them (the refused mark included), for a column sized to its words.
    const eventLabel = (r: HistoryEntry): string => {
      const key = historyEventKey(r.event);
      return key ? t(key) : sentenceCase(cleanLabel(r.event.replace(/_/g, ' '), 40));
    };
    const eventText = (r: HistoryEntry): string =>
      r.failed ? (historyEventKey(r.event) && SAYS_REFUSED.has(r.event) ? `! ${eventLabel(r)}` : `${eventLabel(r)} ! ${t('h.refused')}`) : eventLabel(r);
    return [
      col.accessor((r) => r.event, {
        id: 'event',
        header: t('h.col.event'),
        meta: HISTORY_EVENT_FIT
          ? { pinned: true, size: 'fit' as const, fitText: eventText, maxWidth: EVENT_MAX_W, list: 'primary' as const, ...(eventFloor === undefined ? {} : { minWidth: eventFloor }) }
          : { pinned: true, list: 'primary' as const, ...(web ? { listWraps: true } : {}) },
        cell: (c) => {
          const r = c.row.original;
          const key = historyEventKey(r.event);
          if (key && r.failed && SAYS_REFUSED.has(r.event)) return <StatusPill tone="warn" dot={web}>{t(key)}</StatusPill>;
          return (
            <span className={m.line}>
              <bdi>{key ? t(key) : sentenceCase(cleanLabel(r.event.replace(/_/g, ' '), 40))}</bdi>
              {r.failed && <StatusPill tone="warn" dot={web}>{t('h.refused')}</StatusPill>}
            </span>
          );
        },
      }),
      col.accessor((r) => r.at ?? '', {
        id: 'when',
        header: t('h.col.when'),
        meta: HISTORY_FIT ? { size: 'fit' as const, fitText: (r: HistoryEntry) => (r.at ? formatRelative(r.at) : ''), list: 'meta' as const } : { width: '130px', list: 'meta' as const },
        cell: (c) => {
          const v = c.getValue();
          return v ? <When at={v} /> : null;
        },
      }),
      col.accessor((r) => r.ip ?? '', {
        id: 'where',
        header: t('h.col.where'),
        meta: HISTORY_FIT
          ? { size: 'fit' as const, fitText: (r: HistoryEntry) => placeText(r.ip, r.country, t('h.noCountry'), web), maxWidth: WHERE_MAX_W, mono: true, priority: 2 as const, list: 'meta' as const, ...(fromFloor === undefined ? {} : { minWidth: fromFloor }) }
          // Wide enough for an address and a long country name ("United Kingdom"); Event has room to spare.
          : { width: web ? '300px' : '200px', mono: true, priority: 2 as const, list: 'meta' as const, ...(web ? { listWraps: true } : {}) },
        cell: (c) => placeText(c.row.original.ip, c.row.original.country, t('h.noCountry'), web) || null,
      }),
      // The sessions table's words, which the column also sorts by; a channel the server did not know ("unknown",
      // empty) is the no-value dash. The search still matches the raw channel too.
      col.accessor((r) => historyChannel(r.client, t) ?? '', {
        id: 'client',
        header: t('h.col.client'),
        meta: HISTORY_FIT ? { size: 'fit' as const, fitText: (r: HistoryEntry) => historyChannel(r.client, t) ?? '—', priority: 3 as const, list: 'meta' as const } : { width: '110px', priority: 3 as const, list: 'meta' as const },
        cell: (c) => c.getValue() || '—',
      }),
    ];
  }, [t, eventFloor, fromFloor, web]);

  const view = useDataView<HistoryEntry>({
    rows: q.entries,
    columns,
    getRowId: (r) => r.id,
    search: (r) => [r.event, r.ip ?? '', r.country ?? '', countryName(r.country), r.client ?? '', historyChannel(r.client, t) ?? ''],
    param: PARAM,
    sort: '-when',
    pageSize: web ? 6 : 50,
    more: true,
    filters: [
      {
        id: FILTER,
        label: t('h.which'),
        // The same two-way list switch as Sessions' Active | Ended: a segmented control on a wide toolbar.
        display: 'segmented',
        required: true,
        defaultValue: fallback,
        // Which list to load; the rows are not filtered by it.
        apply: false,
        options: [
          { value: 'signins', label: t('h.signins') },
          { value: 'all', label: t('h.all') },
        ],
        value: () => '',
      },
    ],
    isLoading: q.isPending,
    error: q.error,
  });
  const failed = web && !hasRows && Boolean(q.error);

  return (
    <>
      {web && <span ref={narrowRef} hidden />}
      {/* The switch chooses which list is loaded: when this one can't be read, the other one stays one press away. */}
      {failed && <FilterChips filters={view.chips} />}
      <DataTable
        label={t('h.title')}
        view={view}
        columns={columns}
        presentation={web && narrow ? 'list' : 'auto'}
        bare={failed}
        search={web && (q.entries?.length ?? 0) <= 10 && !view.q ? false : undefined}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        countLabel={(n) => t('count.events', { count: n })}
        toolbarNote={q.capped ? <RowNote>{t('h.capped')}</RowNote> : undefined}
        fill={false}
        noViewMenu
        empty={<EmptyState icon="history" size={web ? 'compact' : 'sm'} title={t('h.none')} />}
      />
      {q.moreError && <ErrorState size="sm" title={t('h.moreFailed')} error={q.moreError} onRetry={() => void q.refetch()} />}
    </>
  );
}
