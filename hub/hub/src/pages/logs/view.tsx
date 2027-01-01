// The logs page: what happened on the selected computer, newest first. The URL holds the view
// (source, how it went, when, search, program, script) through the kit's data view, so Back,
// reload and deep links work; the controller (controller.ts) reads, pages and watches it live.
import {
  AgentHint, Button, ComputerLink, InlineActions, EmptyState, Faq, FilterChips, IconButton, ListDetailPage, ComputerRequired, LinkedComputerPage, useLinkedComputer, SearchField, SegmentedControl, Skeleton, Stack, Switch, TextButton,
  ActionMenu, ConfirmDialog, askOn, createColumnHelper, formatNumber, lazyPanel, showToast, useAskDock, useContainerNarrow, useDataView, useShortScreen, useGo, usePageLink, usePathname, usePageShortcuts, useShellData, followPageLink, useSearch, useStringParts, useStrings, type FilterOption,
  PixelSign, useSearchParam, useShutOut, webCallStrings as callStrings,
} from '@kit';
import { computerSel, computersPage, hostEnv, useAgentScopeFacts, useCore, useCurrentComputer } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { prefStore, useComputer, useLogs, useLogsApi, useSnapshot } from './data';
import { errorAlone, type Computer, type Logs } from './controller';
import { createExplainFlow, type ExplainFlow } from './explain-flow';
import { claudeRealmOf } from './explain';
import { pageFaq } from './faq';
import {
  DEFAULT_VIEW, MAIN, MORE, SEVERITIES, WINDOW_KEYS, cap, filtersOff, forAgent, groupItem, hrefFor, shareLink, isData, isKit, noun, outcomeOf, searchFromView, sentence, shareSearch, sevFor, searchKind, supportLine, viewFromSearch,
  type DataItem, type ViewState,
} from './logic';
import { linesThatFit, useMarks } from './marks';
import { programOptions, savePick, sortedViews } from './pickers';
import { rowLinks, sourceHome, type LinkPage } from './rowlinks';
import { handoffName } from '../scripts/links';
import { Area, EmptyScene, LookPage, PageLead } from '../../kit/look';
import { links as programLinks } from '../programs/links';
import { DateTimePick, PickField, PlainPick } from '../../kit/pick';
import { CallLog } from './parts/CallLog';
import { Elsewhere } from './parts/Elsewhere';
import { Thing } from './parts/Thing';
import { TimeLine } from './parts/TimeLine';
import { Notes, StateBox, isOnlyChanges } from './parts/Bands';
import { ExportDialog, SaveViewDialog } from './parts/Dialogs';
import { Inspector, InspectorFooter } from './parts/Inspector';
import { LogList, cursorKeyOf } from './parts/LogList';
import { Nearby } from './parts/Nearby';
import { Wrote, answererOf } from './parts/Wrote';
import { logsLinkFor } from './links';
import { backOf, hostOf, keptThing, kindSearch, portOf, showsAddress } from './thing';
import s from './parts/Logs.module.css';
import { ProgramOutput, outputLines } from './parts/ProgramOutput';
import { EMPTY_SIZE, ListGap, STATE_CLASS } from './parts/room';
import { asTx, shortClock } from './parts/words';
import { blankText, pathInWords, pathOnly, searchPath } from './address';
import { leavesOutAnswered, type ProblemGroup, type Source } from './rules';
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

const WINDOW_MS: Record<string, number> = { '15m': 15 * 60_000, '1h': 60 * 60_000, '24h': 24 * 3600_000, '7d': 7 * 86400_000 };

/** A link that names its computer shows that computer's logs, or says why not. */
export default function LogsPage() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), leading: <PixelSign name="logs" />, subtitle: t('subtitle.none') }} /> : <Logs />;
}

/** The page's head over what shows no lines (a state, the web requests): the same head as with lines, so nothing jumps when they come. */
function Waiting({ why, children }: { why: ReactNode; children: ReactNode }) {
  const t = useStrings(strings);
  return <LookPage><PageLead title={t('title')} why={why} scene="programs" sign="logs" /><Questions />{children}</LookPage>;
}

/** What people ask here, behind the "?" of the head. */
function Questions() {
  const t = useStrings(strings);
  return <Faq faq={{ items: pageFaq(t).items }} />;
}

function Logs() {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const core = useCore();
  const search = useSearch();
  const computer = useComputer();
  const { api, pending } = useLogsApi();
  const c = computer.data;
  const subtitle = tp('subtitle', { computer: c?.name?.trim() ? <ComputerLink name={c.name.trim()} id={c.id} /> : t('explain.judge.thisComputer') });
  if (computer.isPending || (c && pending)) {
    return <Waiting why={subtitle}><Skeleton variant="table" rows={10} columns={5} /></Waiting>;
  }
  if (computer.isError || (c && !api)) return <Waiting why={subtitle}><ComputerRequired inline state="failed" {...(computer.isError && 'listUnknown' in computer && computer.listUnknown ? { title: t('comp.failed') } : {})} onRetry={() => void computer.refetch()} /></Waiting>;
  if (!c) return <Waiting why={t('subtitle.none')}><ComputerRequired inline state="none" body={t('st.pick')} /></Waiting>;
  if (!api) return null;
  if (!c.running || search.call) {
    return (
      <Waiting why={subtitle}>
        {c.running ? <Calls key={`${c.id}:${core.gen}`} api={api} /> : <ComputerRequired inline state="stopped" lifecycle={c.lifecycle} name={c.name} computerId={c.id} />}
      </Waiting>
    );
  }
  return <Loaded key={`${c.id}:${core.gen}`} computer={c} api={api} />;
}

/** The source list, the same over the lines and over the web requests (which are no lines: an address of their own). */
function SourcePick({ value, onChange }: { value: Source | 'calls'; onChange: (id: Source | 'calls') => void }) {
  const t = useStrings(strings);
  const tc = useStrings(callStrings);
  const known: readonly Source[] = [...MAIN, ...MORE];
  const ids = value === 'calls' || known.includes(value) ? known : [...known, value];
  return (
    <PlainPick
      {...(value === 'calls' ? { size: 'toolbar' as const } : { className: s.source })}
      label={t('f.source')}
      options={[
        ...ids.map((id): { value: Source | 'calls'; label: string; description: string } => ({ value: id, label: t(`src.${id}`), description: t(`src.${id}.what` as never) })),
        { value: 'calls', label: tc('source'), description: tc('sourceWhat') },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

/** What the scheduled web requests got back (?call=<schedule>, or "all"), under the page's head. */
function Calls({ api }: { api: NonNullable<ReturnType<typeof useLogsApi>['api']> }) {
  const t = useStrings(strings);
  const go = useGo();
  const search = useSearch();
  const back = backOf(search.from);
  const backPage = usePageLink(back?.page ?? 'logs');
  return (
    <CallLog
      api={api}
      call={search.call === 'all' ? undefined : search.call}
      source={<SourcePick value="calls" onChange={(id) => { if (id !== 'calls') go(hrefFor('/logs', { src: id })); }} />}
      refreshLabel={t('act.refresh')}
      onCall={(call) => go(logsLinkFor({ call }), { replace: true })}
      onBack={back && backPage ? () => (backPage.kind === 'hub' ? go(back.path) : followPageLink(backPage, go)) : undefined}
      onAll={() => go('/logs')}
    />
  );
}

function Loaded({ computer, api }: { computer: Computer; api: NonNullable<ReturnType<typeof useLogsApi>['api']> }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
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
  const shut = useShutOut(computer.id, () => logs?.refresh()) ? computer.id : undefined;
  const [flow, setFlow] = useState<ExplainFlow | null>(null);
  // win is the time filter on Logs. Keep the dialog separate so closing it retains the range.
  const [sheet, setSheet] = useSearchParam('sheet');
  const closeSheet = useCallback(() => setSheet(undefined, { replace: true, keepScroll: true }), [setSheet]);
  const exporting = sheet === 'export' && hostEnv().browserPage === true;
  const saving = sheet === 'save-view';
  const clearAsk = sheet === 'clear-views';
  const [active, setActive] = useState<string | undefined>(undefined);
  // Both newest actions (the list's Jump pill and the notes' Show newest) take the cursor with the jump: an old active
  // row would pull the view back to it.
  const toNewest = (): void => { setActive(undefined); logs?.jumpToNewest(); };
  const [aroundMs, setAroundMs] = useState<number | null>(() => Date.now());
  const [aroundOpen, setAroundOpen] = useState(false);
  const [stripOpenHere, setStripOpenHere] = useState(false);
  const ask = useAskDock();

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
  // "Output of web": what was searched among the calls is no text of the output. Emptied once the output is the place shown, so
  // that Back still finds the search where it was typed. It holds the program that was asked for: any other place shown in
  // between forgets it, so a search typed later is never emptied by it.
  const toOutput = useRef('');
  useEffect(() => {
    const asked = toOutput.current;
    toOutput.current = '';
    if (asked && search.src === 'programs' && search.program === asked) setQ('', { now: true });
  }, [search.src, search.program, setQ]);
  // A link's computer is never part of it: LinkedComputer has taken it out of the address before this is drawn.
  const apply = useCallback((next: ViewState, opts?: { keepSel?: boolean }) => {
    if (next.search !== shownQ || typedQ !== shownQ) setQ(next.search, { now: true });
    const sp = searchFromView(next);
    go(hrefFor('/logs', { ...sp, ...keptThing(search, next), ...(opts?.keepSel && search.sel ? { sel: search.sel } : {}) }), { replace: true });
  }, [go, search, setQ, shownQ, typedQ]);

  // The view follows the URL only: a bare /logs is the default view.
  const pathname = usePathname();
  const onLogsRoute = pathname === '/logs' || pathname.startsWith('/logs/');
  useEffect(() => {
    // Only a Logs path names a view (a page held on screen while the next one loads keeps its own location). Showing a
    // view stores nothing: the URL is the only place it is kept.
    if (logs && onLogsRoute) logs.setView(view0);
  }, [logs, view0, onLogsRoute]);
  const v = snap?.v ?? view0;
  // A phone-sized page region: the kinds of problem start folded under the time line.
  const narrow = useContainerNarrow(600);
  // A short terminal folds them the same way (they would take the rows the list needs); never on the web.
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
  // A line opened by a link or from "Just before and after" is brought into view in the list, as a pressed one is.
  useEffect(() => { if (currentKey) setActive(currentKey); }, [currentKey]);
  useEffect(() => { if (logs && current && current.kind === 'script') logs.loadOutput(current); // once per opened row, never on each refresh of the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, currentKey]);
  const select = useCallback((it: DataItem | undefined) => {
    const sp = searchFromView(view0);
    go(hrefFor('/logs', { ...sp, ...keptThing(search, view0), ...(it ? { sel: it.k } : {}) }), { replace: !it || !!search.sel });
  }, [go, view0, search]);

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

  // A link can open the consent screen. It never chooses a model or sends text.
  const explained = useRef(false);
  // Before its first read the list is empty and not loading: that is not yet an answer, and the link waits for one.
  const readBegan = useRef<unknown>(null);
  useEffect(() => {
    if (snap && (snap.loading || snap.err || snap.items.length > 0)) readBegan.current = logs;
    if (sheet !== 'explain') { explained.current = false; return; }
    if (explained.current || readBegan.current !== logs || !logs || !snap || snap.loading || flow) return;
    const output = snap.programs;
    if (v.source === 'programs' && !snap.err && (!output?.snap || 'busy' in output.snap)) return;
    explained.current = true;
    closeSheet();
    if (selected) {
      if (current) explainItem(current);
    } else if (v.source === 'programs') {
      if (!output?.current) return;
      const lines = outputLines(output.snap, view.q.trim().toLowerCase());
      if (lines.length) explain({ snapshot: lines.join('\n'), name: computer.name, subject: output.current.name });
    } else if (snap.items.some(isData)) explainView();
  }, [sheet, logs, snap, flow, v.source, closeSheet, selected, current, explainItem, explainView, explain, view.q, computer.name]);

  // ── "Let an agent look at it" ──────────────────────────────────────────────────────
  // Opens the chat with the facts written in (scrubbed as Copy for support is, no visitor address); the person sends it.
  const canAsk = askOn();
  const toAgent = useCallback((text: string) => ask.open({ text, source: t('title'), computer: computer.id }), [ask, t, computer.id]);
  const plainLine = useCallback((it: DataItem) => supportLine(forAgent(it), tx), [tx]);
  const agentOnLine = useCallback((it: DataItem) => toAgent(t('agent.line', { line: plainLine(it) })), [toAgent, t, plainLine]);
  const agentOnGroup = useCallback((g: ProblemGroup) => toAgent(t('agent.kind', {
    n: formatNumber(g.count), what: `${g.program ? cap(g.program) : t('row.web')} ${g.method} ${pathOnly(g.path)}`, line: plainLine(groupItem(g)),
  })), [toAgent, t, plainLine]);
  const agentOnView = (): void => {
    const o = snap?.over;
    if (!o) return;
    const list = (o.groups?.groups ?? []).slice(0, 5).map((g) => `- ${formatNumber(g.count)} x ${g.program ? cap(g.program) : t('row.web')} ${g.method} ${pathOnly(g.path)} (${typeof g.newest.status === 'number' ? g.newest.status : g.cls})`).join('\n');
    toAgent(t('agent.view', { when: t(typeof v.window === 'object' ? 'when.around' : (`when.${v.window}` as never), typeof v.window === 'object' ? { time: shortClock(v.window.around) } : undefined), failed: formatNumber(o.stats.failed), total: formatNumber(o.stats.total), list }));
  };

  // ── Keys: declared with the shell (it skips typing and open overlays) ───────────────
  const dataRows = useMemo(() => (snap ? snap.items.filter(isData) : []), [snap]);
  // Lines marked for an agent. They are written as Copy for support writes them, without a visitor's address.
  const marks = useMarks(useMemo(() => dataRows.map((x) => x.k), [dataRows]));
  const markedRows = (): DataItem[] => dataRows.filter((x) => marks.keys.has(x.k)).reverse();
  const markedLine = (it: DataItem): string => supportLine(forAgent(it), tx, true);
  const markedToAgent = (): void => {
    const rows = markedRows();
    const fit = linesThatFit(rows.map(markedLine));
    const older = rows.slice(0, fit.left);
    const left = older.length > 0 ? [t('mark.left', { count: older.length, n: formatNumber(older.length), from: new Date(older[0]!.t).toISOString(), to: new Date(older[older.length - 1]!.t).toISOString() })] : [];
    toAgent(t('mark.agent', { lines: [...fit.lines, ...left].join('\n') }));
    marks.stop();
  };
  const markedText = (): string => t('mark.copied', { computer: computer.name?.trim() || computer.id, lines: markedRows().map(markedLine).join('\n') });
  // An open line has its own button for the agent: marking closes it, so the two never stand side by side.
  const marking = marks.on;
  useEffect(() => { if (marking && selected) select(undefined); }, [marking, selected, select]);
  // Another source has other lines: marking ends there.
  const stopMarks = marks.stop;
  useEffect(() => { stopMarks(); }, [v.source, stopMarks]);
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
  const folds = short;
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
  // A terminal's list has no lines to press or to hold Shift on.
  const canMark = canSave;
  usePageShortcuts([
    { key: 'j', label: t('key.next'), run: () => step(1) },
    { key: 'k', label: t('key.prev'), run: () => step(-1) },
    { key: 'l', label: t('act.live'), run: () => logs?.toggleLive(), enabled: !!logs },
    { key: 'r', label: t('act.refresh'), run: () => logs?.refresh(), enabled: !!logs },
    { key: 'p', label: t('key.strip'), run: () => setStripClosed(!stripClosed), enabled: !!logs && !!snap },
    { key: 'e', label: t('act.explain'), run: () => { if (current) explainItem(current); }, enabled: !!current },
    { key: 'x', label: t('act.export'), run: () => setSheet('export'), enabled: !!logs && canSave },
    ...(marking ? [{ key: 'Escape', label: t('mark.stop'), run: marks.stop }] : []),
  ]);

  // ── Page pieces ───────────────────────────────────────────────────────────────────
  // The one yellow button hands what failed to an agent, and stands only while something failed; which lines show is the
  // list's own switch (All, Problems, Failed).
  const over = snap && isKit(v.source) ? snap.over : null;
  // This computer's log reads are stopped for a while (the band says until when): the actions that would only read
  // them again are not offered until then.
  const readsStopped = snap?.err?.code === 'quota';
  // A read that failed with no rows shows its error alone. When rows are kept alongside an error, Notes shows its
  // warning band, so the list's facts stay calm (count only) and do not repeat the error.
  const onlyChanges = !!snap && isOnlyChanges(snap);
  const notesHasErr = !!snap?.err && (v.source === 'programs' ? !!snap.programs : snap.err.code !== 'scriptUpdate' && dataRows.length > 0);
  const rowsSpanBeyond = typeof v.window === 'string' && dataRows.length >= 2 && (dataRows[0]!.t - dataRows[dataRows.length - 1]!.t) > (WINDOW_MS[v.window] ?? Infinity);
  const factsText = (() => {
    if (!snap) return t('st.loading');
    if (errorAlone(snap)) return undefined;
    if (v.source === 'programs') {
      return snap.programs?.current ? t('sum.program', { name: snap.programs.current.name }) : undefined; // the head of the list says "Program output" already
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
    // What failed most, by name, once every problem of the window was read.
    const o = snap.over, top = o?.groups?.exact ? o.groups.groups.filter((g) => g.cls === '5xx').sort((a, b) => b.count - a.count)[0] : undefined;
    if (o && top && !o.stats.atLeast && !snap.err && (v.source === 'everything' || v.source === 'visits') && o.stats.failed > 1 && top.count * 2 > o.stats.failed) {
      return t(top.count >= o.stats.failed ? 'sum.failedAll' : 'sum.failedMost', {
        count: formatNumber(o.stats.failed), what: `${top.method} ${pathInWords(top.path)}`.trim(),
        when: t(typeof v.window === 'object' ? 'when.around' : (`when.${v.window}` as never), typeof v.window === 'object' ? { time: shortClock(v.window.around) } : undefined),
      });
    }
    return sentence({
      v, err: !!snap.err, loading: snap.loading, stats: snap.stats, kinds: null, rows: snap.rows, moreRows, unfinished, t: tx, clock: shortClock,
      narrowed: !!v.bot || showsAddress(v) || view.chips.some((x) => (x.id === 'program' || x.id === 'script') && x.value !== undefined),
    });
  })();
  // The counts and failures stand under the head of the list; the line under the page's name always says what the page is for.
  // One way back: a link that says where it came from has its own, beside the script's name.
  const facts = v.source === 'scripts' && v.script && factsText && onScripts && !backOf(search.from) ? (
    <>
      {factsText}
      {' · '}
      <TextButton onPress={onScripts}>{t('sc.back')}</TextButton>
    </>
  ) : factsText;

  // One dropdown for the source: each says in a few words what it holds. A source only a link leads to (one script's
  // visits) is in the list while it is chosen.
  const sourceControl = <SourcePick value={v.source} onChange={(id) => (id === 'calls' ? go(logsLinkFor({ call: 'all' })) : apply({ ...v, source: id }))} />;
  const home = sourceHome(v.source);
  const shell = useShellData();
  const goElsewhere = (id: string): void => {
    const c = shell.computers.find((x) => x.id === id);
    if (c) go(hrefFor('/logs', { ...searchFromView(v), q: v.search, computer: computerSel(c) }));
  };
  const winValue = typeof v.window === 'string' ? v.window : 'around';
  const savedItems = sortedViews(snap?.saved ?? []).map((x) => ({
    id: 'v-' + (x.name ?? ''),
    icon: 'filter' as const,
    label: t('v.open', { name: x.name ?? '' }),
    onAction: () => apply({ ...DEFAULT_VIEW, source: x.source ?? 'everything', severity: x.severity ?? 'all', window: x.window ?? '1h', program: x.program ?? null, script: x.script ?? null }),
  }));
  const reset = () => { view.clearAll(); apply({ ...DEFAULT_VIEW }); };
  // How it went: three choices in sight, each with its number once the window is counted (the time line's numbers, so they
  // stay while the list is narrowed).
  const counts = over && !over.stats.atLeast ? { all: over.stats.total, problems: over.stats.problems, failed: over.stats.failed } : null;
  const severity = sevFor(v.source) && (
    <SegmentedControl
      label={t('f.severity')}
      value={v.severity}
      onChange={(x) => view.setFilter('sev', x === 'all' ? undefined : { kind: 'single', value: x })}
      items={SEVERITIES.map((x) => ({ id: x, label: t(x === 'failed' ? 'out.failed' : `sev.${x}`), ...(counts ? { count: counts[x] } : {}) }))}
    />
  );
  // When: the window of the time line and of the list. A chosen moment has its way back to the whole hour beside it.
  const when = v.source !== 'programs' && (
    <>
      {typeof v.window === 'object' && <Button variant="ghost" size="toolbar" onPress={() => apply({ ...v, window: '1h' })}>{t('tl.whole')}</Button>}
      <PlainPick
        className={s.whenPick}
        size="toolbar"
        label={t('f.window')}
        options={[...WINDOW_KEYS.map((x) => ({ value: x as string, label: t(`last.${x}`) })), { value: 'around', label: typeof v.window === 'object' ? t('last.around', { time: shortClock(v.window.around) }) : t('win.around') }]}
        value={winValue}
        onChange={(x) => { if (x === 'around') setAroundOpen(true); else if (typeof v.window === 'object') apply({ ...v, window: x as ViewState['window'] }); else view.setFilter('win', x === '1h' ? undefined : { kind: 'single', value: x }); }}
      />
    </>
  );
  // The bar's ⋯: what you do with this view. Refresh stays the bar's own button at every width (one entry point).
  const at = hostEnv().pageAddress ?? null;
  const moreItems = [
    ...(canSave ? [{ id: 'export', label: t('act.export'), icon: 'download' as const, shortcut: 'X', opens: true, onAction: () => setSheet('export') }] : []),
    // Program output has its own Explain beside the output (it reads the lines shown there, not this list).
    ...(v.source === 'programs' ? [] : [{ id: 'explain', label: t('act.explain'), icon: 'sparkle' as const, shortcut: 'E', isDisabled: !snap || !snap.items.length, disabledReason: !snap ? t('act.explainWait') : !snap.items.length ? t('act.explainEmpty') : undefined, opens: true, onAction: explainView }]),
    ...(canMark && !marking && v.source !== 'programs' && dataRows.length > 0 ? [{ id: 'mark', label: t('mark.start'), icon: 'agent' as const, onAction: marks.start }] : []),
    ...(filtersOff(v) ? [{ id: 'reset', label: t('act.reset'), onAction: reset }] : []),
    '-' as const,
    { id: 'save', label: t('v.save'), icon: 'filter' as const, opens: true, onAction: () => setSheet('save-view') },
    // A link needs the address this Hub is open at: a host without one (a terminal) has no such item.
    ...(at ? [{ id: 'link', label: t('v.copy'), description: t('v.copyDesc', { computer: computer.name?.trim() || t('explain.judge.thisComputer') }), icon: 'link' as const, copy: shareLink(hrefFor('/logs', shareSearch(view0, computerSel(computer))), at), isDisabled: !shareLink('/logs', at), onAction: () => undefined }] : []),
    ...savedItems,
    ...(savedItems.length ? [{ id: 'clear', label: t('v.clear'), tone: 'danger' as const, opens: true, onAction: () => setSheet('clear-views') }] : []),
  ];
  // The search first, then what it looks through and how it went.
  const bar = (
    <div className={s.tools} role="group" aria-label={t('title')}>
      {searchKind(v.source) && (
        <SearchField
          placeholder={t(v.source === 'programs' ? 'search.output' : 'search.logs')}
          className={s.search}
          size="toolbar"
          aria-label={t(v.source === 'programs' ? 'prog.title' : 'act.search')}
          value={view.q}
          onChange={(x) => view.setQ(x)}
        />
      )}
      {sourceControl}
      {severity}
    </div>
  );
  // Live, Refresh and the rest act on the whole list: they stand in its head.
  const listActs = (
    <>
      {isKit(v.source) && snap && <Switch isSelected={snap.liveOn} onChange={() => logs?.toggleLive()} label={t('act.live')} />}
      <IconButton icon="reload" size="toolbar" label={t('act.refresh')} shortcut="R" onPress={() => logs?.refresh()} />
      <ActionMenu plain size="toolbar" label={t('act.barMore')} items={moreItems} />
    </>
  );

  const around = aroundOpen && (
    <div className={s.around} role="group" aria-label={t('win.around')}>
      <PickField label={t('win.around')}>{(field) => <DateTimePick {...field} value={aroundMs} onChange={setAroundMs} />}</PickField>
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
      ? <StateBox t={t} computer={computer.name} err={snap.err} shut={shut} onRetry={() => logs.refresh()} onHome={onComputers} onScripts={onScripts} onGuide={onGuide} />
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
          end={snap.programEnd}
          programHref={programsLink?.kind === 'hub' ? programLinks.program : undefined}
          {...(canAsk ? { onAgent: (lines: string[], name: string, ended: string | null) => {
            const last = blankText(lines.slice(-20).join('\n')).slice(-3000);
            toAgent(ended ? t('agent.repairText', { program: name, end: ended, lines: last }) : t('agent.output', { program: name, lines: last }));
          } } : {})}
        />
      );
  } else if (snap.err && !snap.items.length) {
    // Told to slow down in the middle of a search that found nothing yet: Retry goes on from there, not from the start.
    body = <div className={STATE_CLASS}><StateBox t={t} computer={computer.name} err={snap.err} shut={shut} onRetry={() => (snap.unfinished && snap.err?.code === 'rate_limited' ? logs.older() : logs.refresh())} onHome={onComputers} onScripts={onScripts} onGuide={onGuide} /></div>;
  } else if (!snap.loading && !snap.items.length) {
    // An unfinished search has not reached the oldest entry yet: never "no matches", and the way on is right here. An account
    // read of the newest entries only (newestOnly) says the same; its way on is in the line above.
    const more = snap.unfinished;
    const filtered = v.severity !== 'all' || v.search !== '' || !!v.bot || showsAddress(v) || chips.length > 0;
    const whenText = t(typeof v.window === 'object' ? 'when.around' : (`when.${v.window}` as never), typeof v.window === 'object' ? { time: shortClock(v.window.around) } : undefined);
    // Nothing at all: the drawn state, once per page. Nothing found: a small one, the filters stay in reach above it.
    body = !filtered && !unfinished ? (
      <EmptyScene scene="programs" title={t('st.empty', { when: whenText })} why={t('lk.empty')} {...(home && pageLinks[home.page] ? { action: <Button variant="secondary" onPress={() => openPlace(home.page, home.path)}>{t(home.label)}</Button> } : {})} />
    ) : (
      <div className={STATE_CLASS}>
        <EmptyState
          place="frame"
          icon={filtered || unfinished ? 'search' : 'logs'}
          title={t(unfinished ? 'st.noneYetTitle' : 'st.noMatchesTitle')}
          body={unfinished ? t('st.noneYet', { when: whenText }) : t('st.emptyFiltered', { when: whenText })}
          size={EMPTY_SIZE}
          {...(more
            ? { action: <Button variant="secondary" busy={snap.olderBusy} onPress={() => logs.older()}>{t('act.searchOlder')}</Button> }
            : { action: <Button onPress={() => { view.clearAll(); apply({ ...DEFAULT_VIEW, source: v.source, window: v.window }); }}>{t('clear')}</Button> })}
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
        {...(canMark ? { marks, markedText, ...(canAsk ? { onMarkedToAgent: markedToAgent } : {}) } : {})}
      />
    );
  }

  const staleKit = !!snap?.err && onlyChanges;
  const answerer = current && outcomeOf(current) === 'failed' ? answererOf(current) : null;
  const pathOf = (g: ProblemGroup): string => kindSearch(showsAddress(v) ? v.address : undefined, searchPath(g.path), g.newest.url);
  const showsKind = (g: ProblemGroup): boolean => v.search !== '' && v.search === pathOf(g);
  // While a search looks at every line, a kind can be another address's: its path must not bring this one back.
  const kindView: ViewState = { ...v };
  if (!showsAddress(v)) delete kindView.address;
  // The time line stands where the log itself is read and could be counted; an empty window has none.
  const lineWaits = !!snap && isKit(v.source) && !over && !snap.err && (snap.loading || snap.overWaits);
  const line = over && !staleKit && over.stats.total > 0 ? (
    <Area sign="clock" title={t('tl.title')} tools={when} className={s.lineArea}>
      {around}
      <TimeLine
        t={t}
        over={over}
        turns={snap?.turns ?? []}
        closed={stripClosed}
        searched={v.search !== '' || showsAddress(v)}
        brief={!!current}
        onToggle={setStripClosed}
        shown={over.groups?.groups.find(showsKind)?.path}
        // A second press on the kind that shows takes the filter off again, and the address it was pressed at is back.
        onGroup={(g) => apply(showsKind(g) ? { ...v, severity: 'all', search: '' } : { ...kindView, severity: g.cls === '5xx' ? 'failed' : 'problems', search: pathOf(g) })}
        onAround={readsStopped ? undefined : (ms) => apply({ ...v, window: { around: Math.round(ms) } })}
        onExplain={explainGroup}
        onAgent={canAsk ? agentOnGroup : undefined}
      />
    </Area>
  ) : lineWaits ? <Area sign="clock" title={t('tl.title')} tools={when}><div className={s.lineWaits}><Skeleton variant="list" rows={4} /></div></Area> : null;

  // The virtual stream needs the pane's remaining height. Keep the toolbar in
  // its stack and let the stream flex next to it in the pane itself.
  // What a link opened Logs for, while the view still shows it.
  const back = backOf(search.from);
  const backPage = usePageLink(back?.page ?? 'logs');
  // A Bot's address without a name yet stands under its id: a narrowed page always says so and has the way out.
  const botHost = view0.bot ? hostOf(search.host) ?? view0.bot : undefined;
  const about: { kind: 'web' | 'bot' | 'program' | 'script'; name: string; port?: number | undefined } | null =
    botHost ? { kind: 'bot', name: botHost } : showsAddress(view0) ? { kind: 'web', name: hostOf(search.host) ?? '', port: portOf(search.behind) }
      : back && v.source === 'programs' && search.program && snap?.programs?.current?.id === search.program ? { kind: 'program', name: snap.programs.current.name }
        : back && v.source === 'scripts' && v.script ? { kind: 'script', name: handoffName(v.script) } : null;
  const nothing = !!snap && v.source !== 'programs' && !snap.err && !snap.loading && !snap.items.length;
  const list = (
    <>
    <Stack gap={2}>
      {bar}
      {!line && around}
      {logs && v.search !== '' && about?.kind !== 'web' && !v.bot && isKit(v.source) && <Elsewhere t={t} api={logs.api} v={v} currentId={computer.id} onPick={goElsewhere} />}
      {chips.length > 0 && (
        <div className={s.chipRow}>
          <FilterChips filters={chips} onClearAll={reset} />
          {clearAll}
        </div>
      )}
      {logs && snap && <Notes t={t} computer={computer.name} snap={snap} shut={shut} onRetry={() => logs.refresh()} onGuide={onGuide} onResume={() => logs.startLive()} onNewest={toNewest} onVisits={() => apply({ ...v, source: 'visits' })} />}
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
        className={s.whole}
        // The head and the time line stand above the lines, which keep the rest of the window; an opened line stands beside them.
        list={
          <div className={s.page}>
            <PageLead
              title={t('title')}
              why={tp('subtitle', { computer: computer.name?.trim() ? <ComputerLink name={computer.name.trim()} id={computer.id} /> : t('explain.judge.thisComputer') })}
              scene="programs"
              sign="logs"
              // An opened line has this button for itself: two of the same name side by side would not say which asks about what.
              action={canAsk && !current && !(marking && dataRows.length > 0) && over && over.stats.failed > 0 && !readsStopped ? <Button variant={aroundOpen || (snap?.newCount ?? 0) > 0 ? 'secondary' : 'primary'} icon="agent" onPress={agentOnView}>{t('agent.look')}</Button> : undefined}
              more={<AgentHint page="logs" facts={agentFacts} {...(sheet === 'agent' ? { isOpen: true, onOpenChange: (open: boolean) => { if (!open) closeSheet(); } } : {})} />}
            />
            <Questions />
            {about && (
              <Thing
                api={api}
                {...about}
                backElsewhere={about.kind === 'program' && back?.page !== 'programs'}
                onBack={back && backPage ? () => (backPage.kind === 'hub' ? go(back.path) : followPageLink(backPage, go)) : undefined}
                onAll={reset}
                onOutput={(program, port) => { toOutput.current = program; go(logsLinkFor({ program, ...(port === undefined ? {} : { port }), ...(back ? { from: back.path } : {}) })); }}
              />
            )}
            {line}
            <Area sign={v.source === 'programs' ? 'terminal' : 'list'} title={t(v.source === 'programs' ? 'prog.title' : 'area.lines')} note={facts} tools={<>{!line && !lineWaits && when}{listActs}</>} className={nothing ? `${s.streamArea} ${s.nothing}` : s.streamArea}>{list}</Area>
          </div>
        }
        detail={current && logs ? (
          <Inspector
            t={t}
            wrote={answerer && <Wrote t={t} api={logs.api} by={answerer} onOpen={(id, port) => go(logsLinkFor({ program: id, output: 'errors', ...(port !== undefined ? { port } : {}) }))} />}
            nearby={<Nearby t={t} api={logs.api} item={current} items={snap?.items ?? []} onOpen={(it) => go(hrefFor('/logs', { at: String(it.t), sel: it.k }), { replace: true })} />}
            kinds={short ? snap?.groups?.groups.length : undefined}
            item={current}
            out={snap?.outs[current.k]}
            onAround={onAroundRow}
            onExplain={explainItem}
            onRetryOut={() => logs.loadOutput(current)}
            links={placeLinks}
          />
        ) : null}
        // The open row's actions, in the pane's sticky footer (the agent the primary, last).
        detailFooter={current && logs ? <InspectorFooter key={current.k} t={t} item={current} onAround={onAroundRow} onExplain={explainItem} onAgent={canAsk ? agentOnLine : undefined} /> : undefined}
      />
      {flow && <ExplainDrawer flow={flow} onClose={() => { flow.close(); setFlow(null); }} target={explainTarget} computer={explainComputer} realm={explainTarget ? claudeRealm : null} />}
      {logs && snap && <ExportDialog t={t} snap={snap} logs={logs} isOpen={exporting} onClose={closeSheet} />}
      <ConfirmDialog sign="logs" overlayId="logs-views-clear" confirmIcon="trash"
        isOpen={clearAsk && savedItems.length > 0}
        onOpenChange={(open) => { if (!open) closeSheet(); }}
        title={t('v.clearAsk', { count: savedItems.length, n: String(savedItems.length) })}
        body={t('v.clearAskBody')}
        confirmLabel={t('v.clearGo')}
        tone="danger"
        onConfirm={() => {
          closeSheet();
          // Only the views the question counted: one saved in another tab meanwhile stays.
          showToast(logs?.clearViews((snap?.saved ?? []).flatMap((x) => x.name ?? [])) ? { title: t('v.cleared') } : { title: t('v.clearFail'), tone: 'warn' /* noDetails: the browser did not remove the saved views; there is no rejection */ });
        }}
      />
      {logs && <SaveViewDialog t={t} logs={logs} isOpen={saving} onClose={closeSheet} onSaved={(name) => showToast({ title: t('v.done', { name }) })} />}
    </>
  );
}

export type { Logs };
