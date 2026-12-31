// Transfers (tab=transfers): what is moving on the
// computers, as the Backups and Storage tabs show their collections. "At a glance" counts what is moving, what may
// have gone through and what did not finish; one Transfers table lists, with a row each: the Files changes on their
// way (core sendingChanges, any tab), the link downloads this tab sent, follows or a hold keeps (link/LinkBand's
// useLinkLines, the same reads the folder band uses), and the downloads running on the shown computers that this tab
// does not follow (GET /api/v1/downloads), each with its progress and state. Cancel or Check again is on the row;
// Stop tracking (warned) and Clear are in its menu. Downloads show their file name and folder only, never the link or
// the program's error text. Held Files changes and uploads keep their own lines with Check again (changes.tsx
// HeldBand, as in Browse), in the table's notices under their computer. Computers listed: the panes' computers, then
// any computer something is on its way, held or followed on, in any realm (transfers stay listed under their
// computer after a realm switch), or has a result on that nobody dismissed yet.
import { AnatomySection, Band, CellLines, createColumnHelper, DataTable, Facts, fitWidth, LinkButton, Meter, RowNote, Stack, StatusPill, TextButton, hubLocale, useDrawnType, useSearch, useStrings, type Fact, type SectionState } from '@kit';
import { EmptyScene, Surface } from '@kit/look';
import { hostEnv, sendingChanges, useAttemptsVersion, useChangesVersion, useCurrentComputer, useShownRealm } from '@core';
import { useContext, useMemo, useState } from 'react';
import { HeldBand } from '../changes';
import type { ExtractRun } from '../archive';
import { FILES_LOCK, stateOf, useComputersWithResults, useExtractRuns, useHeldOn, useUploadsOn, type ChangeIdentity, type FilesComputer, type FilesComputers } from '../data';
import { paneNamed, panesOf } from '../logic';
import { RestDialog } from '../Rest';
import { computerWhy } from '../reach/reach.pure';
import { useBatches, useComputersWithUploads } from '../uploadRun';
import { busyComputers, useRoutes } from './routes';
import { useHeldLinks, useLinkEntries, useRunning } from '../link/data';
import { useLinkLines } from '../link/LinkBand';
import { useSayMade } from '../made';
import { DETAIL_ROOM } from './detailRoom';
import { MovingRows } from './MovingRows';
import { ExtractRow, GLANCE_OF, HeldLinkRow, KeyedStore, LinkEntryRow, RowStore, RunningRow, STATE_TONE, orderOf, sendingRow, useStore, usePut, type TransferRow } from './rows';
import strings from './transfers.strings.en.json';
import { AroundTransfers } from './waits';

type T = ReturnType<typeof useStrings<typeof strings>>;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The Files changes on their way to a computer now (any tab), newest identity shape only. */
const sendingOn = (computer: string) => sendingChanges(FILES_LOCK).filter((x) => x.attributed && text(obj(x.identity).computer) === computer && typeof obj(x.identity).kind === 'string');

/** The computers the panel lists: the panes' computers first, then those with something on its way, held or
 *  followed here, or with a result nobody dismissed yet (an upload, an extract, a copy that was not made): its line is
 *  the only place that says it. One outside the shown realm is addressed by the route kept while it was shown (routes.ts); with
 *  none kept it is named from what its transfer recorded (its reads then fail and nothing it holds is freed). */
export function useTransferComputers(computers: FilesComputers, single: boolean): { readonly list: readonly FilesComputer[]; readonly shown: ReadonlySet<string> } {
  useAttemptsVersion();
  useChangesVersion();
  const entries = useLinkEntries();
  const routed = useRoutes();
  const search = useSearch();
  const rows = computers.rows ?? [];
  const panes = panesOf(search);
  // An address that names none (the menu's own line) is about the top bar's computer: else what runs there would not be read.
  const top = useCurrentComputer()?.container.id;
  const named = [panes.a, ...(single ? [] : [panes.b])].flatMap((u) => { const c = paneNamed(computers, u); return c ? [c.id] : []; });
  const own = !panes.a.handle && !panes.a.id ? rows.filter((c) => c.id === top).map((c) => c.id) : [];
  const shown = new Set([...own, ...named]);
  const uploads = useComputersWithUploads();
  const results = useComputersWithResults(useShownRealm());
  const listed = new Map([...results, ...uploads, ...busyComputers(entries)]);
  const first = rows.filter((c) => shown.has(c.id));
  const rest = [...listed].filter(([id]) => !shown.has(id))
    .map(([id, name]): FilesComputer => rows.find((c) => c.id === id) ?? routed(id) ?? { id, name: name || id.slice(-4), project_id: '', server_name: '', status: '', rules: 'unknown' });
  return { list: [...first, ...rest.sort((a, b) => a.name.localeCompare(b.name, hubLocale()))], shown };
}

/** No folder is drawn on this tab. */
const NO_FOLDER: readonly string[] = [];

/** One computer's held changes; a copy or move proved made is said, with the way to its folder. */
function HeldHere({ c, onRest }: { c: FilesComputer; onRest: (id: ChangeIdentity) => void }) {
  const sayMade = useSayMade(c, NO_FOLDER);
  return <HeldBand c={c} onMade={sayMade} onRest={onRest} />;
}

/** One computer's read of its running downloads, and what its held changes and uploads add to the glance. */
interface ComputerState {
  readonly key: string;
  readonly order: string;
  readonly name: string;
  /** Shown and running: its running downloads are read. */
  readonly on: boolean;
  readonly reading: boolean;
  /** The last read failed; `stale`: an earlier answer is still shown. */
  readonly failed: boolean;
  readonly stale: boolean;
  readonly error: unknown;
  readonly retry: () => void;
  /** Something is on its way, held or followed here (the rows, the held changes, the uploads). */
  readonly busy: boolean;
  /** Uploads running here, and held changes and uploads that may have gone through (they keep their own lines). */
  readonly moving: number;
  readonly unknown: number;
}

const COL = createColumnHelper<TransferRow>();
const itemText = (r: TransferRow) => (r.to === null ? r.item : `${r.item} → ${r.to}`);

/** The empty state on the web, unless files that wait stand on the page already. */
function NothingMoves() {
  const t = useStrings(strings);
  const { waits, files } = useContext(AroundTransfers);
  return waits ? null : <Surface><EmptyScene scene="files" picture="transfer" title={t('empty.title')} why={t('empty.body')} action={files ? <LinkButton href={files}>{t('empty.open')}</LinkButton> : undefined} /></Surface>;
}

export function Transfers({ computers, single }: { computers: FilesComputers; single: boolean }) {
  const t = useStrings(strings);
  const { list, shown } = useTransferComputers(computers, single);
  const [rest, setRest] = useState<{ c: FilesComputer; id: ChangeIdentity } | null>(null);
  const [rowStore] = useState(() => new RowStore());
  const [stateStore] = useState(() => new KeyedStore<ComputerState>());
  const rows = useStore(rowStore);
  const states = useStore(stateStore).filter((x) => list.some((c) => c.id === x.key));
  useChangesVersion();
  // A change core cannot attribute is on no computer: its notice says so, and it still counts as moving.
  const unattributed = sendingChanges(FILES_LOCK).filter((x) => !x.attributed).length;
  const drawn = useDrawnType();
  // The name sets the preferred width. Progress sets the minimum, including the meter and gap when present.
  const progressWidth = useMemo(() => Math.max(
    220,
    fitWidth(rows.map((r) => r.progress?.pct != null ? r.progress.words : ''), { drawn, extra: 72, max: 280 }),
    fitWidth(rows.map((r) => r.progress?.pct === null ? r.progress.words : ''), { drawn, max: 280 }),
  ), [drawn, rows]);
  // A state may break between its words, never inside one: the widest word with the dot, its gap and the cell's padding.
  const stateWidth = useMemo(() => fitWidth(rows.flatMap((r) => t(`state.${r.state}`).split(' ')), { drawn, extra: 14 }), [drawn, rows, t]);
  const columns = useMemo(() => [
    // A list row's line 2 holds three fields: "computer · what", the progress and the details (never cut off).
    COL.display({ id: 'onWhat', header: t('col.computer'), meta: { list: 'meta', table: false, label: t('col.computer') }, cell: (x) => t('list.onWhat', { computer: x.row.original.computer, what: t(`what.${x.row.original.what}`) }) }),
    COL.display({ id: 'on', header: t('col.computer'), meta: { list: false, label: t('col.computer'), priority: 2, size: 'fit', minWidth: 60, fitText: (r) => r.computer, maxWidth: 200 }, cell: (x) => x.row.original.computer }),
    COL.display({ id: 'what', header: t('col.what'), meta: { list: false, label: t('col.what'), priority: 3, size: 'fit', minWidth: 60, fitText: (r) => t(`what.${r.what}`) }, cell: (x) => t(`what.${x.row.original.what}`) }),
    COL.display({ id: 'listItem', header: t('col.item'), meta: { list: 'primary', table: false, label: t('col.item') }, cell: (x) => itemText(x.row.original) }),
    COL.display({
      id: 'item',
      header: t('col.item'),
      meta: { pinned: true, list: false, label: t('col.item'), size: 'fit', fitText: itemText, minWidth: progressWidth, maxWidth: 360 },
      cell: (x) => {
        const p = x.row.original.progress;
        if (!p) return itemText(x.row.original);
        return <CellLines>{itemText(x.row.original)}<RowNote>{p.pct === null ? null : <Meter value={p.pct} tone="neutral" label={t('progress.meter', { name: x.row.original.item, done: p.words })} />} {p.words}</RowNote></CellLines>;
      },
    }),
    COL.display({
      id: 'progress',
      header: t('col.progress'),
      meta: { list: 'meta', table: false, listWraps: true, label: t('col.progress') },
      cell: (x) => {
        const p = x.row.original.progress;
        if (!p) return null;
        return <>{p.pct === null ? null : <Meter value={p.pct} tone="neutral" label={t('progress.meter', { name: x.row.original.item, done: p.words })} />} {p.words}</>;
      },
    }),
    COL.display({
      id: 'state',
      header: t('col.state'),
      meta: { list: 'status', label: t('col.state'), size: 'fit', fitText: (r) => t(`state.${r.state}`), fitPad: 24, minWidth: stateWidth },
      cell: (x) => <StatusPill tone={STATE_TONE[x.row.original.state]} fullWidth>{t(`state.${x.row.original.state}`)}</StatusPill>,
    }),
    // Details take the remaining room and wrap in both layouts.
    COL.display({ id: 'detail', header: t('col.detail'), meta: { list: 'meta', listWraps: true, wraps: true, label: t('col.detail'), priority: 1, size: 'fill', ...DETAIL_ROOM }, cell: (x) => x.row.original.detail }),
  ], [t, progressWidth, stateWidth]);

  if (list.length === 0 && unattributed === 0) {
    return hostEnv().browserPage === true ? <NothingMoves /> : (
      <AnatomySection
        id="files-transfers-none"
        title={t('title')}
        headless
        state={{ kind: 'notHere', icon: 'download', title: t('empty.title'), body: t('empty.body') }}
      />
    );
  }

  const reading = states.filter((x) => x.reading);
  const failed = states.filter((x) => x.failed);
  // Each quiet computer still says it is quiet beside an unattributed change.
  const busy = states.some((x) => x.busy);
  const quiet = rows.length === 0 && !busy && reading.length === 0 && failed.length === 0 && states.length === list.length;
  const quietOn = list.filter((c) => shown.has(c.id));
  // With no row yet and one computer, its failed read is the table's own state; otherwise every failed read is a notice
  // that names its computer, each with its own Check again.
  const ownFailed = rows.length === 0 && list.length === 1 ? failed[0] : undefined;
  const scene = hostEnv().browserPage === true;
  const state: SectionState = rows.length > 0 ? { kind: 'ready' }
    : ownFailed ? { kind: 'failed', error: ownFailed.error, onRetry: () => void ownFailed.retry() }
      : reading.length > 0 ? { kind: 'loading', variant: 'table', rows: 1 }
        : quiet && unattributed === 0
          ? scene ? { kind: 'ready' } : { kind: 'notHere', icon: 'download', title: t('empty.title'), body: t('empty.body') }
          : { kind: 'ready' };

  // Every notice of the table: a change on no computer, a failed read beside rows, then each computer's held Files
  // changes and uploads (changes.tsx HeldBand, the lines Browse shows above the folder).
  const notices = (
    <>
      {unattributed > 0 ? <Band tone="neutral" size="table">{t('sending.unknown')}</Band> : null}
      {(ownFailed ? [] : failed).map((x) => (
        <Band key={`failed:${x.key}`} tone="warn" size="table" error={x.error} actions={<TextButton onPress={() => void x.retry()}>{t('running.retry')}</TextButton>}>
          {x.stale ? t('running.stale', { computer: x.name }) : t('running.failed', { computer: x.name })}
        </Band>
      ))}
      {list.map((c) => <HeldHere key={`held:${c.id}`} c={c} onRest={(id) => setRest({ c, id })} />)}
    </>
  );

  return (
    <Stack>
      {list.map((c, i) => <OnComputer key={c.id} c={c} index={i} shown={shown.has(c.id)} away={computerWhy(computers, c.id)} rowStore={rowStore} stateStore={stateStore} />)}
      {scene ? null : <Glance t={t} rows={rows} states={states} unattributed={unattributed} />}
      <AnatomySection
        id="files-transfers"
        title={t('title')}
        description={scene || (quiet && unattributed === 0) ? undefined : t('lede')}
        headless={scene || (quiet && unattributed === 0)}
        state={state}
        note={reading[0] ? t('running.reading', { computer: reading[0].name }) : rows.length > 0 || failed.length > 0 || (quiet && unattributed === 0) ? undefined : !quiet ? t('empty.others') : quietOn.length === 1 ? t('quiet', { computer: quietOn[0]!.name }) : t('empty.title')}
        notices={notices}
        flush
      >
        {scene && rows.length === 0 && !ownFailed && reading.length === 0 && quiet && unattributed === 0 ? <NothingMoves /> : null}
        {rows.length > 0 && scene ? <MovingRows rows={rows} store={rowStore} /> : rows.length > 0 ? (
        <DataTable
          label={t('title')}
          data={rows}
          columns={columns}
          getRowId={(r) => r.key}
          fill={false}
          bare
          noViewMenu
          sortParam={false}
          onRowAction={false}
          actions={rowStore.actionsOf}
        />
        ) : null}
      </AnatomySection>
      {rest ? <RestDialog c={rest.c} id={rest.id} onClose={() => setRest(null)} /> : null}
    </Stack>
  );
}

/** Moving, outcome unknown, didn't finish. Moving is a floor while a computer's running downloads are read or their
 *  read failed (they may add to it); an unknown outcome is counted as unknown, never as not finished. */
function Glance({ t, rows, states, unattributed }: { t: T; rows: readonly TransferRow[]; states: readonly ComputerState[]; unattributed: number }) {
  // A row from an answer a failed read could not renew may have finished: it is not counted (its read is open).
  const count = (k: 'moving' | 'unknown' | 'failed') => rows.filter((r) => GLANCE_OF[r.state] === k && !r.stale).length;
  const moving = count('moving') + unattributed + states.reduce((n, x) => n + x.moving, 0);
  const unknown = count('unknown') + states.reduce((n, x) => n + x.unknown, 0);
  const failed = count('failed');
  const stale = rows.some((r) => r.stale);
  const open = stale || states.some((x) => x.reading || x.failed);
  if (moving === 0 && unknown === 0 && failed === 0 && !open) return null;
  const items: Fact[] = [
    { label: t('glance.moving'), value: !open ? String(moving) : moving > 0 ? t('glance.atLeast', { count: moving }) : stale || states.some((x) => x.failed) ? t('glance.cantTell') : t('glance.reading') },
    { label: t('glance.unknown'), value: String(unknown) },
    { label: t('glance.failed'), value: String(failed) },
  ];
  return (
    <AnatomySection id="files-transfers-glance" title={t('glance.title')} state={{ kind: 'ready' }}>
      <Facts items={items} columns={3} label={t('glance.title')} />
    </AnatomySection>
  );
}

/** One computer's rows and read state: its changes on their way, its link downloads, and (shown computers only) the
 *  downloads running there that this tab is not following (another tab, a reload, another client). Draws only its
 *  rows' dialogs. A shown computer is quiet only after its running downloads were read, and never while the last
 *  read failed. `away`: why its files can't be looked at now, or null. */
function OnComputer({ c, index, shown, away, rowStore, stateStore }: { c: FilesComputer; index: number; shown: boolean; away: 'elsewhere' | 'notRunning' | null; rowStore: RowStore; stateStore: KeyedStore<ComputerState> }) {
  const t = useStrings(strings);
  useChangesVersion();
  const on = shown && stateOf(c) === 'running';
  const q = useRunning(c, on);
  const entries = useLinkEntries(c.id);
  const lines = useLinkLines(c);
  const sending = sendingOn(c.id);
  const heldChanges = useHeldOn(c.id);
  const uploads = useUploadsOn(c.id);
  const batches = useBatches(c.id);
  const mine = new Set(entries.map((e) => e.id));
  const busy = sending.length + heldChanges.length + uploads.length + useHeldLinks(c.id).length + entries.length > 0;
  const running = on ? (q.data ?? []).filter((r) => r.status === 'downloading' && !mine.has(r.id)) : [];
  const failed = on && q.isError;
  // Uploads: this tab's running batches move; a held batch with files that may have gone through is unknown (one sent
  // from another tab moves; one with only files never sent is neither).
  const moving = batches.filter((b) => b.phase === 'running').length + uploads.filter((h) => h.hold.inFlight === 'elsewhere').length;
  const unknown = heldChanges.length + uploads.filter((h) => !h.hold.inFlight && (!h.meta || h.meta.files.length > 0)).length;
  usePut(stateStore.put, c.id, {
    key: c.id, order: orderOf(index, 0, 0), name: c.name, on, reading: on && q.data === undefined && !failed, failed, stale: failed && q.data !== undefined,
    error: failed ? q.error : null, retry: () => void q.refetch(), busy, moving, unknown,
  });
  const put = rowStore.put;
  // An extract this tab sent is one row: the computer's own, with how far it is and Stop. One that may have gone through keeps its
  // line above, which has both already.
  const isRun = (id: unknown, r: ExtractRun) => { const o = obj(id); return o.kind === 'extract' && text(o.path) === r.archive; };
  const runs = useExtractRuns(c, on).filter((r) => !heldChanges.some((h) => isRun(h.identity, r)));
  const sendRows = sending.filter((x) => !runs.some((r) => isRun(x.identity, r))).map((x, i) => sendingRow(t, c, obj(x.identity), `send:${c.id}:${i}`, orderOf(index, 1, i)));
  return (
    <>
      {sendRows.map((r) => <Put key={r.key} put={put} row={r} />)}
      {lines.mine.map(({ e, rec, retry }, i) => <LinkEntryRow key={e.id} c={c} e={e} rec={rec} retry={retry} away={away} put={put} order={orderOf(index, 2, i)} />)}
      {lines.held.map((h, i) => <HeldLinkRow key={h.hold.id} c={c} held={h} put={put} order={orderOf(index, 3, i)} />)}
      {running.map((r, i) => <RunningRow key={r.id} c={c} r={r} put={put} order={orderOf(index, 4, i)} stale={failed} />)}
      {runs.map((r, i) => <ExtractRow key={r.id} c={c} r={r} own={sending.some((x) => isRun(x.identity, r))} put={put} order={orderOf(index, 5, i)} />)}
    </>
  );
}

function Put({ put, row }: { put: RowStore['put']; row: TransferRow }) {
  usePut(put, row.key, row);
  return null;
}
