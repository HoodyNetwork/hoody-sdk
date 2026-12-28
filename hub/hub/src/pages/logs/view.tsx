// The logs page: what happened on the selected computer, newest first. The URL holds the view
// (source, how it went, when, search, program, script) through the kit's data view, so Back,
// reload and deep links work; the controller (controller.ts) reads, pages and watches it live.
import {
  AgentHint, Button, InlineActions, EmptyState, FilterChips, FiltersButton, IconButton, ListDetailPage, TablePage, ComputerRequired, LinkedComputerPage, useLinkedComputer,DateTimeField, SearchField, SegmentedControl, Select, Skeleton, Stack, Switch, TextButton, Toolbar,
  ActionMenu, ConfirmDialog, createColumnHelper, formatNumber, lazyPanel, showToast, useContainerNarrow, useDataView, useMedia, useShortScreen, useRowFit, type RowNeed, useGo, usePageLink, usePathname, usePageShortcuts, useShellData, followPageLink, useSearch, useStrings, type FilterChip, type FilterOption,
  Drawing, artLogs,
} from '@kit';
import { computerSel, computersPage, hostEnv, useAgentScopeFacts, useCore, useCurrentComputer } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { prefStore, useComputer, useLogs, useLogsApi, useSnapshot } from './data';
import { errorAlone, type Computer, type Logs } from './controller';
import { createExplainFlow, type ExplainFlow } from './explain-flow';
import { claudeRealmOf } from './explain';
import {
  DEFAULT_VIEW, MAIN, MORE, SEVERITIES, WINDOW_KEYS, filtersOff, groupItem, hrefFor, shareLink, isData, isKit, noun, searchFromView, sentence, shareSearch, sevFor, searchKind, sourceItems, viewFromSearch,
  type DataItem, type ViewState,
} from './logic';
import { programOptions, savePick, sortedViews } from './pickers';
import { ComputerPick } from './parts/ComputerPick';
import { rowLinks, sourceHome, type LinkPage } from './rowlinks';
import { handoffName } from '../scripts/links';
import { Notes, ProblemStrip, SpikeBand, StateBox, isOnlyChanges } from './parts/Bands';
import { ExportDialog, SaveViewDialog } from './parts/Dialogs';
import { Inspector, InspectorFooter } from './parts/Inspector';
import { LogList, cursorKeyOf } from './parts/LogList';
import s from './parts/Logs.module.css';
import { ProgramOutput } from './parts/ProgramOutput';
import { EMPTY_SIZE, ListGap, STATE_CLASS } from './parts/room';
import { asTx, shortClock } from './parts/words';
import { leavesOutAnswered, type ProblemGroup } from './rules';
import strings from './strings.en.json';

// Explain (and the model chooser it carries) arrives the first time a person asks for it: it is mounted only while a flow
// is open, and it keeps nothing while closed (the flow object holds the question and the answer).
const ExplainDrawer = lazyPanel(() => import('./parts/ExplainDrawer'), 'ExplainDrawer');

const col = createColumnHelper<DataItem>();

/** The saved model pick lives in the account's record for this computer, beside the saved views (never a secret). */
function savedPick(computerId: string) {
  return {
    get: (): string | null => { const m = (prefStore(computerId).read() as { model?: unknown }).model; return typeof m === 'string' ? m : null; },
    set: (spec: string): boolean => { try { return savePick(prefStore(computerId), spec); } catch { return false; } },
  };
}

/** The bar's start needs the source segments' whole width on one line (the rest of the start wraps under them). */
const srcNeed: RowNeed = (el) => el.querySelector<HTMLElement>('[data-src-group]')?.scrollWidth ?? 0;

/** The search field's share of the bar's one line (its flex basis in Logs.module.css .search). */
const SEARCH_BASIS = 160;
/** A control's share of the bar's one line: its own width, but no more than its flex basis where it has one. The computer
 *  grows into the free room once the line has broken, and that room is not what it needs (the kit ComputerPicker's `givesWay`). */
const lineShare = (k: HTMLElement): number => {
  const basis = parseFloat(getComputedStyle(k).flexBasis);
  return basis > 0 ? Math.min(k.offsetWidth, basis) : k.offsetWidth; // "auto" reads as NaN
};
/** The bar's start on one line: every control's share, the search field at its basis, and the gaps between them. */
const barNeed: RowNeed = (el) => {
  const kids = [...el.children] as HTMLElement[];
  const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
  return kids.reduce((w, k) => w + (k.hasAttribute('data-bar-search') ? SEARCH_BASIS : lineShare(k)), 0) + gap * Math.max(0, kids.length - 1);
};

/** A pane too short for the open problem list and a full page of log rows (the list would keep fewer than about 14):
 *  the list starts folded to the spike band and its "N kinds of problem" toggle. Measured on /logs. */
export const STRIP_FOLD_QUERY = '(max-height: 1249px)';

const WINDOW_MS: Record<string, number> = { '15m': 15 * 60_000, '1h': 60 * 60_000, '24h': 24 * 3600_000, '7d': 7 * 86400_000 };

/** A link that names its computer shows that computer's logs, or says why not. */
export default function LogsPage() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <Logs />;
}

function Logs() {
  const t = useStrings(strings);
  const core = useCore();
  const computer = useComputer();
  const { api, pending } = useLogsApi();
  const c = computer.data;
  if (computer.isPending || (c && pending)) {
    return <TablePage header={{ title: t('title'), subtitle: t('subtitle') }}><Skeleton variant="table" rows={10} columns={5} /></TablePage>;
  }
  const header = { title: t('title'), subtitle: t('subtitle') };
  if (computer.isError || (c && !api)) return <ComputerRequired state="failed" header={header} {...(computer.isError && 'listUnknown' in computer && computer.listUnknown ? { title: t('comp.failed') } : {})} onRetry={() => void computer.refetch()} />;
  // No computer to name: the subtitle speaks of "this computer", so another sentence says what the page is for.
  if (!c) return <ComputerRequired state="none" header={{ title: t('title'), subtitle: t('subtitle.none') }} body={t('st.pick')} />;
  if (!c.running) return <ComputerRequired state="stopped" lifecycle={c.lifecycle} header={header} name={c.name} />;
  if (!api) return null;
  return <Loaded key={`${c.id}:${core.gen}`} computer={c} api={api} />;
}

function Loaded({ computer, api }: { computer: Computer; api: NonNullable<ReturnType<typeof useLogsApi>['api']> }) {
  const t = useStrings(strings);
  const agentFacts = useAgentScopeFacts(computer.id);
  const tx = useMemo(() => asTx(t), [t]);
  const go = useGo();
  const computersLink = usePageLink('computers');
  const scriptsLink = usePageLink('scripts');
  const botsLink = usePageLink('bots');
  const programsLink = usePageLink('programs');
  const guideLink = usePageLink('guide');
  const onGuide = guideLink ? () => followPageLink(guideLink, go) : undefined;
  const pageLinks = { computers: computersLink, scripts: scriptsLink, bots: botsLink, programs: programsLink };
  const openPlace = (page: LinkPage, path: string) => { const pl = pageLinks[page]; if (!pl) return; if (pl.kind === 'hub') go(path); else followPageLink(pl, go); };
  const onComputers = computersLink ? () => followPageLink(computersLink, go) : undefined;
  const onScripts = scriptsLink ? () => followPageLink(scriptsLink, go) : undefined;
  const search = useSearch();
  const initial = useRef<ViewState>(viewFromSearch(search)); // a bare /logs is the default view: nothing is restored from storage
  const core = useCore();
  const target = useCurrentComputer();
  const logs = useLogs(computer, api, tx, initial.current);
  const snap = useSnapshot(logs);
  const [flow, setFlow] = useState<ExplainFlow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  // Remove saved views asks first (it removes every one; nothing brings them back).
  const [clearAsk, setClearAsk] = useState(false);
  const [active, setActive] = useState<string | undefined>(undefined);
  // Both newest actions (the list's Jump pill and the notes' Show newest) take the cursor with the jump: an old active
  // row would pull the view back to it.
  const toNewest = (): void => { setActive(undefined); logs?.jumpToNewest(); };
  const [aroundMs, setAroundMs] = useState<number | null>(() => Date.now());
  const [aroundOpen, setAroundOpen] = useState(false);
  const [stripOpenHere, setStripOpenHere] = useState(false);
  // The sources show as segments (with More) while they fit the bar's start, else as one Select: the kit row fit
  // measures the start group itself, never a fixed page width.
  const startRef = useRef<HTMLDivElement>(null);

  // ── The view in the URL (kit data view, server mode) ───────────────────────────────
  const columns = useMemo(() => [col.display({ id: 'what', header: t('col.what'), cell: () => null })], [t]);
  const items = snap?.items.filter(isData);
  const srcOptions: FilterOption[] = useMemo(() => [...MAIN, ...MORE].map((id) => ({ value: id, label: t(`src.${id}`) })), [t]);
  const view = useDataView<DataItem>({
    rows: items,
    columns,
    getRowId: (r) => r.k,
    search: false,
    filters: [
      { id: 'src', label: t('f.source'), value: () => '', options: srcOptions },
      { id: 'sev', label: t('f.severity'), value: () => '', options: SEVERITIES.map((v) => ({ value: v, label: t(`sev.${v}`) })) },
      { id: 'win', label: t('f.window'), value: () => '', options: WINDOW_KEYS.map((v) => ({ value: v, label: t(`win.${v}`) })) },
      // The same order as the Program picker: your programs, then the system programs (the chip menu has no headings).
      { id: 'program', label: t('prog.pick'), value: () => '', options: programOptions(snap?.programs?.list ?? [], t).map((o) => ({ value: o.value, label: o.label })) },
      // A dynamic or catch-all script is named as the Scripts page names it ("Users by id"), never by its bracket file name.
      { id: 'script', label: t('src.scripts'), value: () => '', options: search.script ? [{ value: search.script, label: handoffName(search.script) }] : [] },
    ],
    pageSize: 100,
    more: true,
    server: { total: snap?.rows ?? 0, hasMore: snap?.moreRows ?? false, isLoading: !snap || snap.loading, error: snap?.err },
  });
  const view0 = useMemo(() => viewFromSearch({ ...search, q: view.query.q }), [search, view.query.q]);

  // The URL is the one place the view lives; every control writes it in one step.
  // The search text is the one part that never goes there: the data view holds it, so a view naming a search
  // (a problem group, Reset, a saved view) hands it to view.setQ at once, in the same step as the URL (never through
  // the typing debounce), and a search still being typed is dropped by it.
  const setQ = view.setQ;
  const shownQ = view.query.q;
  const typedQ = view.q;
  // A link's computer is never part of it: LinkedComputer has taken it out of the address before this is drawn.
  const apply = useCallback((next: ViewState, opts?: { keepSel?: boolean }) => {
    if (next.search !== shownQ || typedQ !== shownQ) setQ(next.search, { now: true });
    const sp = searchFromView(next);
    go(hrefFor('/logs', { ...sp, ...(opts?.keepSel && search.sel ? { sel: search.sel } : {}) }), { replace: true });
  }, [go, search.sel, setQ, shownQ, typedQ]);

  // The view follows the URL only: a bare /logs is the default view.
  const pathname = usePathname();
  const onLogsRoute = pathname === '/logs' || pathname.startsWith('/logs/');
  useEffect(() => {
    // Only a Logs path names a view (a page held on screen while the next one loads keeps its own location). Showing a
    // view stores nothing: the URL is the only place it is kept.
    if (logs && onLogsRoute) logs.setView(view0);
  }, [logs, view0, onLogsRoute]);
  const v = snap?.v ?? view0;
  const wide = useRowFit(startRef, 1, sourceItems(v.source).map((id) => t(`src.${id}`)).join('\n'), true, srcNeed) === 0;
  // A phone-sized page region (the kit's 600 px content line): Result and When fold into Filters and the search
  // takes its own line.
  const narrow = useContainerNarrow(600);
  // The bar keeps one line: where the search field does not fit beside Live, Refresh and ⋯, it is a search button that
  // opens the field (a search being typed or shown keeps the field).
  const searchFit = useRowFit(startRef, 1, `${v.source}|${wide ? 1 : 0}`, !narrow, barNeed);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  // The search button's press opens the field and puts the caret in it.
  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen]);
  const shortPane = useMedia(STRIP_FOLD_QUERY);
  // A short terminal folds the strip the same way (its chips would take the rows the list needs); never on the web.
  const short = useShortScreen();
  const selected = search.sel;
  const current = useMemo(() => (snap && selected ? snap.items.find((x): x is DataItem => isData(x) && x.k === selected) : undefined), [snap, selected]);
  // A link naming a run (?exec=…) opens that run once its row is in the list.
  const execRow = snap && v.exec && !selected ? snap.items.find((x): x is DataItem => isData(x) && x.kind === 'script' && x.id === v.exec) : undefined;
  const execKey = execRow?.k;
  const execOpened = useRef<string | undefined>(undefined);
  useEffect(() => { if (execRow && execOpened.current !== execKey) { execOpened.current = execKey; select(execRow); } // once per run, never again after it is closed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execKey]);
  // A link straight to a script run (?sel=…) reads its output once the row is there.
  const currentKey = current?.k;
  useEffect(() => { if (logs && current && current.kind === 'script') logs.loadOutput(current); // once per opened row, never on each refresh of the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, currentKey]);
  const select = useCallback((it: DataItem | undefined) => {
    const sp = searchFromView(view0);
    go(hrefFor('/logs', { ...sp, ...(it ? { sel: it.k } : {}) }), { replace: !it || !!search.sel });
  }, [go, view0, search.sel]);

  // ── Explain ───────────────────────────────────────────────────────────────────────
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const explain = useCallback((o: { entries?: unknown[]; loaded?: number; snapshot?: string; name: string | null; subject: string }) => {
    if (!logs) return;
    const f = createExplainFlow({
      subject: o.subject, ...(o.entries ? { entries: o.entries } : {}), ...(o.loaded !== undefined ? { loaded: o.loaded } : {}), ...(o.snapshot !== undefined ? { snapshot: o.snapshot } : {}), name: o.name,
      call: logs.api.call, alive: () => aliveRef.current, target: target as { container?: { realm_ids?: unknown } } | null, realm: core.realm ?? null, saved: savedPick(computer.id), onClosed: () => setFlow(null),
    });
    setFlow(f);
    f.start();
  }, [logs, computer.id, target, core.realm]);
  // Account: older entries the read never looked at may match as well (Snapshot.newestOnly). The count is a lower bound then, with
  // every page shown too, and no row is not "no match".
  const newestOnly = typeof snap?.newestOnly === 'number';
  const moreRows = !!snap?.moreRows || newestOnly;
  const unfinished = !!snap?.unfinished || newestOnly;
  const subjectOf = useCallback(() => (snap ? sentence({
    v, err: !!snap.err, loading: snap.loading, stats: snap.stats, kinds: snap.groups ? snap.groups.groups.length : null, rows: snap.rows, moreRows, unfinished, t: tx, clock: shortClock,
  }) : ''), [snap, v, tx, moreRows, unfinished]);
  // The model chooser reads and sets up on the page's computer; the shell's selected computer is that one (Loaded's key).
  const explainTarget = target && target.container.id === computer.id ? target : null;
  // The realm of the drawer's Claude Code read: under All realms the computer's own, from the shell's computer list (read
  // only then, and only while the drawer is up; one cache entry with the shell's).
  const allRealms = core.realm === 'all' && !!flow && !!explainTarget;
  const computerList = computersPage.use(undefined, { enabled: allRealms });
  const claudeRealm = claudeRealmOf(core.realm ?? null, computer.id, allRealms && !computerList.isError ? computerList.data?.rows : undefined);
  const explainComputer = useMemo(() => (explainTarget
    ? { id: computer.id, name: computer.name, row: { id: computer.id, project_id: computer.projectId, ...(explainTarget.container.server_name !== undefined ? { server_name: explainTarget.container.server_name } : {}) } }
    : null), [explainTarget, computer.id, computer.name, computer.projectId]);
  const explainItem = useCallback((it: DataItem) => { if (logs) explain({ entries: logs.explainEntries([it]), name: computer.name, subject: subjectOf() }); }, [logs, explain, computer.name, subjectOf]);
  const explainView = useCallback(() => {
    if (!logs || !snap) return;
    const all = snap.items.filter(isData);
    explain({ entries: logs.explainEntries(all.slice(0, 200)), loaded: all.length, name: computer.name, subject: subjectOf() });
  }, [logs, snap, explain, computer.name, subjectOf]);
  const explainGroup = useCallback((g: ProblemGroup) => { if (logs) explain({ entries: logs.explainEntries([groupItem(g)]), name: computer.name, subject: subjectOf() }); }, [logs, explain, computer.name, subjectOf]);

  // ── Keys: declared with the shell (it skips typing and open overlays) ───────────────
  const dataRows = useMemo(() => (snap ? snap.items.filter(isData) : []), [snap]);
  // j and k step from the row the list shows as its cursor (cursorKeyOf: the terminal list draws it on the first row
  // before any key moved it). With no cursor yet both keys start at the newest row: k never jumps to the oldest one.
  const step = useCallback((d: 1 | -1) => {
    if (!dataRows.length) return;
    const from = cursorKeyOf(active, dataRows);
    const i = from === undefined ? -1 : dataRows.findIndex((x) => x.k === from);
    const n = dataRows[Math.min(dataRows.length - 1, Math.max(0, i < 0 ? 0 : i + d))];
    if (n) setActive(n.k);
  }, [dataRows, active]);
  // The problem strip: on a phone-sized page, or a viewport too short for it and a page of rows (STRIP_FOLD_QUERY), it
  // starts folded, so its rows never push the list below the fold, and
  // it opens for this visit only (it starts folded on the next one); opening it also drops a stored close, as on a
  // wide page. The strip's heading and the p key share this one switch.
  const folds = narrow || short || shortPane;
  const stripClosed = !!snap && (snap.stripClosed || (folds && !stripOpenHere));
  const setStripClosed = (closed: boolean): void => {
    if (!logs || !snap) return;
    if (folds) {
      setStripOpenHere(!closed);
      if (!closed && snap.stripClosed) logs.setStrip(false);
    } else logs.setStrip(closed);
  };
  // Export ends in a file saved to the device, which only a web page can (core save): a terminal has neither the key
  // nor the menu item.
  const canSave = hostEnv().browserPage === true;
  usePageShortcuts([
    { key: 'j', label: t('key.next'), run: () => step(1) },
    { key: 'k', label: t('key.prev'), run: () => step(-1) },
    { key: 'l', label: t('act.live'), run: () => logs?.toggleLive(), enabled: !!logs },
    { key: 'r', label: t('act.refresh'), run: () => logs?.refresh(), enabled: !!logs },
    { key: 'p', label: t('key.strip'), run: () => setStripClosed(!stripClosed), enabled: !!logs && !!snap },
    { key: 'e', label: t('act.explain'), run: () => { if (current) explainItem(current); }, enabled: !!current },
    { key: 'x', label: t('act.export'), run: () => setExporting(true), enabled: !!logs && canSave },
  ]);

  // ── Page pieces ───────────────────────────────────────────────────────────────────
  // The header primary is only "See what failed" / "Show all results", and only while something failed: Live is the bar's
  // switch alone (ActionBar rule: one control per action).
  const failed = !!snap && !!snap.stats && snap.stats.failed > 0;
  // This computer's log reads are stopped for a while (the band says until when): the actions that would only read
  // them again are not offered until then.
  const readsStopped = snap?.err?.code === 'quota';
  const primary = logs && snap && isKit(v.source) && failed && !readsStopped
    ? v.severity === 'failed'
      ? { label: t('act.showingFailed'), onPress: () => apply({ ...v, severity: 'all' }) }
      : { label: t('act.seeFailed'), onPress: () => apply({ ...v, severity: 'failed' }) }
    : undefined;
  // A read that failed with no rows shows its error alone. When rows are kept alongside an error, Notes shows its
  // warning band, so the header's facts stay calm (count only) and do not repeat the error.
  const stripLineShown = stripClosed && isKit(v.source) && !(short && !!current);
  const onlyChanges = !!snap && isOnlyChanges(snap);
  const notesHasErr = !!snap?.err && (v.source === 'programs' ? !!snap.programs : snap.err.code !== 'scriptUpdate' && dataRows.length > 0);
  const rowsSpanBeyond = typeof v.window === 'string' && dataRows.length >= 2 && (dataRows[0]!.t - dataRows[dataRows.length - 1]!.t) > (WINDOW_MS[v.window] ?? Infinity);
  const factsText = (() => {
    if (!snap) return t('st.loading');
    if (errorAlone(snap)) return undefined;
    if (v.source === 'programs') {
      return snap.programs?.current ? t('sum.program', { name: snap.programs.current.name }) : t('prog.title');
    }
    if (v.source === 'scripts' && v.script) {
      const scriptName = handoffName(v.script);
      return snap.rows > 0
        ? t('sc.runs', { count: snap.rows, script: scriptName })
        : t('sc.for', { script: scriptName });
    }
    if (notesHasErr) {
      return t('sum.rowsPlain', { count: formatNumber(snap.rows) + (moreRows ? '+' : ''), what: noun(onlyChanges ? 'changes' : v.source, moreRows ? 2 : snap.rows, tx) });
    }
    if (!snap.stats && snap.rows > 0 && rowsSpanBeyond) {
      return t('sum.rowsPlain', { count: formatNumber(snap.rows) + (moreRows ? '+' : ''), what: noun(v.source, moreRows ? 2 : snap.rows, tx) });
    }
    return sentence({
      v, err: !!snap.err, loading: snap.loading, stats: snap.stats, kinds: snap.groups && !stripLineShown ? snap.groups.groups.length : null, rows: snap.rows, moreRows, unfinished, t: tx, clock: shortClock,
      narrowed: view.chips.some((x) => (x.id === 'program' || x.id === 'script') && x.value !== undefined),
    });
  })();
  // The counts and failures stand in the header's context row; its subtitle always says what the page is for.
  const facts = v.source === 'scripts' && v.script && factsText && onScripts ? (
    <>
      {factsText}
      {' · '}
      <TextButton onPress={onScripts}>{t('sc.back')}</TextButton>
    </>
  ) : factsText;

  // One source control: one radio group holding every source that can be chosen right now, the chosen
  // More source included as its own selected segment, and a More menu beside it for the rest. Exactly one item is
  // selected, and pressing Everything always goes back to everything.
  const sourceControl = wide ? (
    <div className={s.srcGroup} data-src-group>
      <SegmentedControl
        label={t('f.source')}
        variant="folder"
        value={v.source}
        onChange={(id) => apply({ ...v, source: id as ViewState['source'] })}
        items={sourceItems(v.source).map((id) => ({ id, label: t(`src.${id}`) }))}
      />
      <ActionMenu
        label={t('src.more')}
        trigger={<Button size="toolbar" variant="ghost" iconEnd="chevron-down">{t('src.more')}</Button>}
        // Plain actions that choose the group's value: the radio group alone shows what is selected.
        items={MORE.map((id) => ({ id, label: t(`src.${id}`), onAction: () => apply({ ...v, source: id }) }))}
      />
    </div>
  ) : (
    <Select
      aria-label={t('f.source')}
      options={[...MAIN, ...MORE, ...(MAIN.includes(v.source) || MORE.includes(v.source) ? [] : [v.source])].map((id) => ({ value: id, label: t(`src.${id}`) }))}
      value={v.source}
      onChange={(id) => apply({ ...v, source: id })}
    />
  );
  const home = sourceHome(v.source);
  const shell = useShellData();
  const winValue = typeof v.window === 'string' ? v.window : 'around';
  const savedItems = sortedViews(snap?.saved ?? []).map((x) => ({
    id: 'v-' + (x.name ?? ''),
    label: t('v.open', { name: x.name ?? '' }),
    onAction: () => apply({ ...DEFAULT_VIEW, source: x.source ?? 'everything', severity: x.severity ?? 'all', window: x.window ?? '1h', program: x.program ?? null, script: x.script ?? null }),
  }));
  const reset = () => { view.clearAll(); apply({ ...DEFAULT_VIEW }); };
  // Result and When are the kit filter chips (the control every list page uses); on a phone they fold into the
  // kit Filters button. When always has a value (default 1 hour), so its chip is required: no Any, no ×.
  const sevChip: FilterChip | null = sevFor(v.source)
    ? {
        id: 'sev',
        label: t('f.severity'),
        options: SEVERITIES.filter((x) => x !== 'all').map((x) => ({ value: x, label: t(`sev.${x}`), ...(x === 'problems' && leavesOutAnswered(v.source) ? { description: t('sev.problemsHint') } : {}) })),
        value: v.severity === 'all' ? undefined : v.severity,
        onChange: (x) => view.setFilter('sev', x === undefined || x === 'all' ? undefined : { kind: 'single', value: x }),
      }
    : null;
  const winChip: FilterChip | null = v.source !== 'programs'
    ? {
        id: 'win',
        label: t('f.window'),
        required: true,
        options: [...WINDOW_KEYS.map((x) => ({ value: x, label: t(`win.${x}`) })), { value: 'around', label: typeof v.window === 'object' ? t('when.around', { time: shortClock(v.window.around) }) : t('win.around') }],
        value: winValue,
        onChange: (x) => { if (x === undefined) return; if (x === 'around') setAroundOpen(true); else if (typeof v.window === 'object') apply({ ...v, window: x as ViewState['window'] }); else view.setFilter('win', x === '1h' ? undefined : { kind: 'single', value: x }); },
      }
    : null;
  const barChips = [sevChip, winChip].filter((x): x is FilterChip => x !== null);
  const filters = barChips.length === 0 ? null : narrow ? <FiltersButton filters={barChips} /> : <FilterChips filters={barChips} />;
  // The bar's ⋯: what you do with this view. Refresh stays the bar's own button at every width (one entry point).
  const at = hostEnv().pageAddress ?? null;
  const moreItems = [
    ...(canSave ? [{ id: 'export', label: t('act.export'), icon: 'download' as const, shortcut: 'X', opens: true, onAction: () => setExporting(true) }] : []),
    // Program output has its own Explain beside the output (it reads the lines shown there, not this list).
    ...(v.source === 'programs' ? [] : [{ id: 'explain', label: t('act.explain'), icon: 'sparkle' as const, shortcut: 'E', isDisabled: !snap || !snap.items.length, disabledReason: !snap ? t('act.explainWait') : !snap.items.length ? t('act.explainEmpty') : undefined, opens: true, onAction: explainView }]),
    ...(filtersOff(v) ? [{ id: 'reset', label: t('act.reset'), onAction: reset }] : []),
    '-' as const,
    { id: 'save', label: t('v.save'), opens: true, onAction: () => setSaving(true) },
    // A link needs the address this Hub is open at: a host without one (a terminal) has no such item.
    ...(at ? [{ id: 'link', label: t('v.copy'), description: t('v.copyDesc'), icon: 'link' as const, copy: shareLink(hrefFor('/logs', shareSearch(view0, computerSel(computer))), at), isDisabled: !shareLink('/logs', at), onAction: () => undefined }] : []),
    ...savedItems,
    ...(savedItems.length ? [{ id: 'clear', label: t('v.clear'), tone: 'danger' as const, opens: true, onAction: () => setClearAsk(true) }] : []),
  ];
  // What you look at, then what you do: Live, Refresh and frameless ⋯ sit at the toolbar's end on one line.
  const bar = (
    <Toolbar
      label={t('title')}
      className={s.bar}
      start={
        <div ref={startRef} className={s.barStart}>
          {sourceControl}
          {!narrow && <ComputerPick shell={shell} currentId={computer.id} onPick={(id) => shell.setComputer?.(id)} t={(k) => t(k)} />}
          {filters}
          {searchKind(v.source) && (narrow || searchFit === 0 || searchOpen || view.q !== '' ? (
            <SearchField
              data-bar-search=""
              className={narrow ? s.searchRow : s.search}
              size="toolbar"
              aria-label={t(v.source === 'programs' ? 'prog.title' : 'f.what')}
              value={view.q}
              onChange={(x) => view.setQ(x)}
              inputRef={searchInput}
              onBlur={() => { if (view.q === '') setSearchOpen(false); }}
            />
          ) : (
            <IconButton icon="search" size="toolbar" label={t('act.search')} aria-expanded={false} onPress={() => setSearchOpen(true)} />
          ))}
          <div className={s.barActs}>
            {isKit(v.source) && snap && <Switch isSelected={snap.liveOn} onChange={() => logs?.toggleLive()} label={t('act.live')} />}
            <IconButton icon="reload" size="toolbar" label={t('act.refresh')} shortcut="R" onPress={() => logs?.refresh()} />
            <ActionMenu plain size="toolbar" label={t('act.barMore')} items={moreItems} />
          </div>
        </div>
      }
    />
  );

  const around = aroundOpen && (
    <div className={s.around} role="group" aria-label={t('win.around')}>
      <DateTimeField label={t('win.around')} value={aroundMs} onChange={setAroundMs} />
      <InlineActions
        label={t('act.around')}
        actions={[{ id: 'close', label: t('act.close'), dismiss: true, onPress: () => setAroundOpen(false) }]}
        {...(aroundMs === null ? {} : { primary: { id: 'around', label: t('act.around'), onPress: () => { apply({ ...v, window: { around: aroundMs } }); setAroundOpen(false); } } })}
      />
    </div>
  );

  // Never draw a chip that repeats a visible picker (Program on Programs tab).
  const chips = view.chips.filter((x) => {
    if (x.value === undefined) return false;
    if (x.id === 'program' && v.source === 'programs') return false;
    return x.id === 'program' || x.id === 'script';
  });
  // Show "Clear all" only at the end of a non-empty chip row (never floating alone on a blank line).
  const clearAll = chips.length === 1 && filtersOff(v) ? <Button size="sm" variant="ghost" onPress={reset}>{t('act.reset')}</Button> : null;

  let body: React.ReactNode;
  if (!logs || !snap) body = <Skeleton variant="table" rows={10} columns={5} immediate />;
  else if (v.source === 'programs') {
    body = snap.err && !snap.programs
      ? <StateBox t={t} err={snap.err} onRetry={() => logs.refresh()} onHome={onComputers} onScripts={onScripts} onGuide={onGuide} />
      : (
        <ProgramOutput
          t={t}
          state={snap.programs}
          failed={!!snap.err}
          channel={v.chan}
          port={v.port}
          find={view.q}
          onProgram={(id) => apply({ ...v, program: id, port: null })}
          onChannel={(ch) => apply({ ...v, chan: ch })}
          onPort={(p) => apply({ ...v, port: p })}
          onRefresh={() => logs.refresh()}
          onExplain={(lines, name) => explain({ snapshot: lines.join('\n'), name: computer.name, subject: name })}
        />
      );
  } else if (snap.err && !snap.items.length) {
    // Told to slow down in the middle of a search that found nothing yet: Retry goes on from there, not from the start.
    body = <div className={STATE_CLASS}><StateBox t={t} err={snap.err} onRetry={() => (snap.unfinished && snap.err?.code === 'rate_limited' ? logs.older() : logs.refresh())} onHome={onComputers} onScripts={onScripts} onGuide={onGuide} /></div>;
  } else if (!snap.loading && !snap.items.length) {
    // An unfinished search has not reached the oldest entry yet: never "no matches", and the way on is right here. An account
    // read of the newest entries only (newestOnly) says the same; its way on is in the line above.
    const more = snap.unfinished;
    const filtered = v.severity !== 'all' || v.search !== '' || chips.length > 0;
    const whenText = t(typeof v.window === 'object' ? 'when.around' : (`when.${v.window}` as never), typeof v.window === 'object' ? { time: shortClock(v.window.around) } : undefined);
    body = (
      <div className={STATE_CLASS}>
        <EmptyState
          place="frame"
          icon={filtered || unfinished ? 'search' : 'logs'}
          picture={!filtered && !unfinished ? <Drawing art={artLogs} /> : undefined}
          title={t(unfinished ? 'st.noneYetTitle' : filtered ? 'st.noMatchesTitle' : 'st.emptyTitle')}
          body={unfinished ? t('st.noneYet', { when: whenText }) : filtered ? t('st.emptyFiltered', { when: whenText }) : home && pageLinks[home.page] ? `${t('st.empty', { when: whenText })} ${t('lk.empty')}` : t('st.empty', { when: whenText })}
          size={EMPTY_SIZE}
          {...(more
            ? { action: <Button variant="secondary" busy={snap.olderBusy} onPress={() => logs.older()}>{t('act.searchOlder')}</Button> }
            : filtered ? { action: <Button onPress={() => { view.clearAll(); apply({ ...DEFAULT_VIEW, source: v.source, window: v.window }); }}>{t('clear')}</Button> }
            : home && pageLinks[home.page] ? { action: <Button variant="secondary" onPress={() => openPlace(home.page, home.path)}>{t(home.label)}</Button> } : {})}
        />
      </div>
    );
  } else {
    body = (
      <LogList
        t={t}
        snap={snap}
        selected={selected}
        active={active}
        onActive={setActive}
        onSelect={(it) => select(it)}
        onOlder={() => logs.older()}
        onNewer={() => logs.newer()}
        // The newest end, cursor included: an old active row would pull the view back to it (and pause Live again).
        onJump={toNewest}
        onReading={(r) => logs.setReading(r)}
      />
    );
  }

  const staleKit = !!snap?.err && onlyChanges;
  const activeSpike = !staleKit && snap?.spike ? snap.spike : null;
  const hasGroups = !staleKit && !!snap?.groups?.groups.length && isKit(v.source);
  const strip = logs && snap && snap.groups && hasGroups && (
    <ProblemStrip
      t={t}
      groups={snap.groups}
      closed={stripClosed}
      onToggle={setStripClosed}
      onGroup={(g: ProblemGroup) => apply({ ...v, severity: g.cls === '5xx' ? 'failed' : 'problems', search: g.path })}
      onAround={(g) => { if (typeof g.newest.tsMs === 'number') apply({ ...v, window: { around: g.newest.tsMs } }); }}
      onExplain={explainGroup}
      spike={activeSpike}
      {...(readsStopped ? {} : { onSpikeAround: (ms: number) => apply({ ...v, window: { around: ms } }) })}
    />
  );

  // The virtual stream needs the pane's remaining height. Keep the toolbar in
  // its stack and let the stream flex next to it in the pane itself.
  const list = (
    <>
    <Stack gap={2}>
      {bar}
      {around}
      {chips.length > 0 && (
        <div className={s.chipRow}>
          <FilterChips filters={chips} onClearAll={reset} />
          {clearAll}
        </div>
      )}
      {/* The burst is a row of the open problem list; with no list, or the list folded, it is a band of its own (which
          then carries the list's toggle). */}
      {logs && snap && activeSpike && (!hasGroups || stripClosed) && (
        <SpikeBand
          t={t}
          snap={snap}
          {...(hasGroups && snap.groups ? { problems: { count: snap.groups.groups.length, onOpen: () => setStripClosed(false) } } : {})}
          {...(readsStopped ? {} : { onAround: (ms: number) => apply({ ...v, window: { around: ms } }) })}
        />
      )}
      {!(activeSpike && hasGroups && stripClosed) && strip}
      {logs && snap && <Notes t={t} snap={snap} onRetry={() => logs.refresh()} onGuide={onGuide} onResume={() => logs.startLive()} onNewest={toNewest} onVisits={() => apply({ ...v, source: 'visits' })} />}
      <ListGap />
    </Stack>
    {body}
    </>
  );

  // Where the open row leads (its computer, program, Bot or script), for the inspector's ⋯ and its footer.
  const placeLinks = current ? rowLinks(current, { handle: computerSel(computer), script: v.script }).filter((l) => pageLinks[l.page]).map((l) => ({ id: l.id, label: t(l.label), onPress: () => openPlace(l.page, l.path) })) : [];
  const onAroundRow = (ms: number): void => apply({ ...v, window: { around: ms } });

  return (
    <>
      <ListDetailPage
        mode="side"
        storageKey="logs"
        onClose={() => select(undefined)}
        inspectorWidth={480}
        header={{ title: t('title'), subtitle: t('subtitle'), ...(facts ? { context: facts } : {}), actions: <AgentHint page="logs" facts={agentFacts} />, primaryAsFab: false, /* quiet beside another accent: an open row's Explain, the open Around this moment form, the new-activity pill */ primaryQuiet: !!current || aroundOpen || (snap?.newCount ?? 0) > 0, ...(primary ? { primary } : {}) }}
        list={list}
        detail={current && logs ? (
          <Inspector
            t={t}
            kinds={short ? snap?.groups?.groups.length : undefined}
            item={current}
            out={snap?.outs[current.k]}
            onAround={onAroundRow}
            onExplain={explainItem}
            onRetryOut={() => logs.loadOutput(current)}
            links={placeLinks}
          />
        ) : null}
        // The open row's actions, in the pane's sticky footer (Explain the primary, last).
        detailFooter={current && logs ? <InspectorFooter key={current.k} t={t} item={current} onAround={onAroundRow} onExplain={explainItem} /> : undefined}
      />
      {flow && <ExplainDrawer flow={flow} onClose={() => { flow.close(); setFlow(null); }} target={explainTarget} computer={explainComputer} realm={explainTarget ? claudeRealm : null} />}
      {logs && snap && <ExportDialog t={t} snap={snap} logs={logs} isOpen={exporting} onClose={() => setExporting(false)} />}
      <ConfirmDialog overlayId="logs-views-clear" confirmIcon="trash"
        isOpen={clearAsk}
        onOpenChange={setClearAsk}
        title={t('v.clearAsk', { count: savedItems.length, n: String(savedItems.length) })}
        body={t('v.clearAskBody')}
        confirmLabel={t('v.clearGo')}
        tone="danger"
        onConfirm={() => {
          setClearAsk(false);
          // Only the views the question counted: one saved in another tab meanwhile stays.
          showToast(logs?.clearViews((snap?.saved ?? []).flatMap((x) => x.name ?? [])) ? { title: t('v.cleared') } : { title: t('v.clearFail'), tone: 'warn' /* noDetails: the browser did not remove the saved views; there is no rejection */ });
        }}
      />
      {logs && <SaveViewDialog t={t} logs={logs} isOpen={saving} onClose={() => setSaving(false)} onSaved={(name) => showToast({ title: t('v.done', { name }) })} />}
    </>
  );
}

export type { Logs };
