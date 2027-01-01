// The computers page: a list/detail layout. The list is a DataTable; the selection (a short
// handle, never the full id) and the tab live in the URL, so Back and deep links work. The Servers
// view is the second half of the page.
import { followPageLink, serverStep, usePageLink, type PageViews, useKeepPage, usePageShown, ActionMenu, AgentHint, BackButton, Band, Button, EmptyState, ErrorDetails, ErrorState, ListDetailPage, Faq, OutcomeBanner, SR_ONLY, TablePage, useGo, useLiveLocation, useLocationEntry, useWindow, useSearchParam, usePageShortcuts, useStrings, useSubPath, usePageArrangement, ConfirmDialog, type PageHeaderProps, type ToolbarAction, useContainerNarrow, useMedia, openOutside, Drawing, artComputerNone } from '@kit';
import { useAnswersHeard } from '@kit/heard';
import { LookPage, PageLead } from '@kit/look';
import { keepSlot } from '../../kit/layouts/annotate';
import { useNewVersions, useVersionsHeard, chooseComputer, goneFrom, hostEnv, isGone, namesOneComputer, restartOff, useAgentScopeFacts, useCan, useComputersAll, useSettling, useSetupState } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { placeWait, pressBefore, useAllProjects, useAllUsage, useCaps, useComputers, useCurrentComputerId, useEveryComputer, useProjects, useProjectsById, useRealms, usePlaceServers, useServers, useShownRealm, useSubscriptions } from './data';
import { allowedOps, allows, canForceStop, findByHandle, handleOf, missingProjectIds, pickByHandle, projectsInView, selOf, type Op } from './logic';
import { links } from './links';
import { useOut } from './parts/useOut';
import strings from './strings.en.json';
import type { Computer, Project } from './types';
import { programUrl } from './urls';
import { GroupQuestion, useVersionUpdates } from './parts/VersionUpdates';
import { ComputersList, type ComputersListProps } from './parts/ComputersList';
import { AllComputers, type Sort } from './parts/inside/all';
import { useComputerOrder } from '../../kit/data/computerOrder';
import { ComputersAhead } from './ahead';
import { CreateDrawer } from './parts/CreateDrawer';
import { ColourDialog, DeleteComputer, RenameDialog, StopConfirm } from './parts/Dialogs';
import { DefaultDelete, MakeDefaultConfirm, useDeleteGate } from './parts/DefaultSwitch';
import { DetailView } from './parts/DetailView';
import type { PortsOverlay } from './parts/Ports';
import { useProgramOps } from './parts/programOps';
import { AliasDrawer, CopyDrawer, ImportDrawer, RealmsDrawer, RemoveAlias, SshDrawer } from './parts/Drawers';
import { AliasEditDrawer } from './parts/AliasEdit';
import { DomainDrawer } from './parts/DomainDrawer';
import { serverOf } from './parts/upgrade';
import type { ComputerAction } from './parts/menu';
import { HeldDeletes } from './parts/HeldDeletes';
import { HeldRedeem } from './parts/HeldRedeem';
import { MakingNote } from './parts/MakingNote';
import { isOut, triedOp, useLifecycleOps } from './parts/ops';
import { PickComputer } from './parts/PickComputer';
import { ProjectsView } from './parts/ProjectsView';
import { ServersView } from './parts/ServersView';
import { StatStrip } from './parts/StatStrip';
import { WallLine, WallWords } from './parts/wall/WallHead';
import wall from './parts/wall/wall.module.css';
import { useViewSwitch, type View } from './parts/ViewSwitch';
import { useComputersView } from './viewRoute';
import { isNoServer } from './parts/NoServer';
import { ZeroState } from './parts/ZeroState';
import { ZeroWrap } from './parts/ZeroBits';
import { pageFaq } from './faq';
import { serverFilterOptions, serverWordsOf } from './parts/serverShown';

/** The block each view's table screen draws in the table's place (catalogue: computers.table, servers-table, projects-table). */
const TABLE_BLOCK = { computers: 'computers.table', servers: 'computers.servers-table', projects: 'computers.projects-table' } as const;

type Overlay = { kind: 'create' | 'import'; from?: Computer; server?: string } | { kind: PortsOverlay | 'removeAlias'; c: Computer; port?: number; alias?: string; add?: string; expired?: boolean; guided?: boolean } | { kind: 'stop' | 'restart' | 'force-stop' | 'makeDefault'; c: Computer } | { kind: 'defaultDelete'; c: Computer; n: number; refused?: string } | null;

export default function ComputersPage() {
  useKeepPage('recent');
  const t = useStrings(strings);
  const { items } = pageFaq(t);
  const go = useGo();
  const out = useOut();
  const sub = useSubPath('/computers');
  // The view drawn and the view switch's choice (viewRoute.ts: the route first, then the theme's default view).
  const { view, choose: chooseView } = useComputersView(sub);
  // The browser has one page in three orders: the address of one order says it, else the choice the left menu follows too.
  const [order] = useComputerOrder();
  const onePageHere = hostEnv().browserPage === true;
  const sort: Sort = view === 'servers' ? 'server' : view === 'projects' ? 'project' : onePageHere ? order : 'used';
  // The theme's arrangement of this page's screens (FULL when there is no theme: every block in today's place).
  const arrangement = usePageArrangement('computers');
  const computers = useComputers();
  const projects = useProjects();
  const realms = { data: useRealms() };
  const servers = useServers();
  const narrow = useContainerNarrow(600);
  const phone = useMedia('(width < 768px)');
  const subs = useSubscriptions();
  // Where a computer may go (create, copy, the plan filter): the servers list and the live paid subscriptions' servers.
  const place = usePlaceServers();
  const placeRefetch = place.refetch;
  const caps = useCaps();
  const currentId = useCurrentComputerId();
  const [sel, select] = useSearchParam('sel');
  const [wantNew, setWantNew] = useSearchParam('new');
  const [wantOn, setWantOn] = useSearchParam('server');
  const [serverAsked] = useSearchParam('at');
  const [windowAsked] = useSearchParam('win');
  const [wantGet, setWantGet] = useSearchParam('get');
  const [wantSnapshots, setWantSnapshots] = useSearchParam('snapshots');
  const [wantAlias, setWantAlias] = useSearchParam('alias');
  const [usageOn, setUsageOn] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [getWindow, setGetWindow] = useWindow('get-computer');
  const entry = useLocationEntry();
  const activeEntry = useRef(entry);
  activeEntry.current = entry;
  const getOpen = getWindow && allows(caps, 'create') && overlay === null;
  const liveLocation = useLiveLocation();
  // The drawer has already saved or asked about edits. Remove its nested steps in the same move.
  const closeForm = (name: string) => {
    const { pathname, searchStr } = liveLocation();
    const search = new URLSearchParams(searchStr);
    if (entry !== activeEntry.current || search.get('win') !== name) return;
    search.delete('win');
    search.delete('getProject');
    search.delete('getStep');
    go(search.size ? pathname + '?' + search.toString() : pathname, { gone: true, keepScroll: true, replace: true });
  };
  const getComputer = () => {
    setOverlay(null);
    setGetWindow(true);
  };
  /** The same, starting with the server that needs one before its last computer can go. */
  const getComputerOn = (server?: string) => (server ? setOverlay({ kind: 'create', server }) : getComputer());
  // Opening Get a computer or Copy reads the servers again (a plan bought a moment ago, in another page or tab, is there).
  // Until that read answers the drawer is given no servers (it shows them loading), so it never picks a default from the
  // older list.
  const placeOpen = getOpen ? 'create' : overlay?.kind === 'create' || overlay?.kind === 'copy' ? overlay.kind : null;
  // The project choice of those two drawers offers every project: the page's own list at once, the others behind it.
  const everyProject = useAllProjects(projects.data, placeOpen !== null);
  // `freshFor`: the drawer whose opening read has answered; from the first render of an opening it is not that one.
  const [freshFor, setFreshFor] = useState<string | null>(null);
  useEffect(() => {
    if (!placeOpen) return;
    let live = true;
    const done = () => { if (live) setFreshFor(placeOpen); };
    // A read that does not answer never keeps the drawer waiting: after placeWait.ms it shows what is known.
    const late = setTimeout(done, placeWait.ms);
    void placeRefetch().finally(done);
    return () => { live = false; clearTimeout(late); setFreshFor(null); };
  }, [placeOpen, placeRefetch]);
  const placeShown = placeOpen !== null && freshFor !== placeOpen ? undefined : place.data;
  // The switch's spoken answer (its result shows in place, with no toast): one polite status line, kept mounted.
  const [said, setSaid] = useState('');
  const [newProject, setNewProject] = useWindow('new-project');
  const canNewProject = useCan('projects.create');
  // The same gate as the access drawer: Explain with the Agent reads the computers' access rules.
  const canAccess = useCan('resources.proxy_aliases');
  // A bulk confirm holds the ids it was opened on and the way to clear the list's selection; the rows it would act on are
  // read from the live list, so a row that left, or whose state or rights no longer allow the change, closes it.
  const [batch, setBatch] = useSearchParam('bulk');
  type Batch = { address: string; op: 'stop' | 'restart'; ids: ReadonlySet<string>; clear?: () => void };
  const pressed = useRef<Batch | null>(null);
  const [captured, setCaptured] = useState<Batch | null>(null);
  const usage = useAllUsage(usageOn);
  // A create, copy or delete moves a free slice's used/total (servers' computer_capacity): both lists re-read.
  // The realm's later pages (core's walk, page 1 shared with the top bar's read): the list, its search and a detail
  // link reach a computer past the first API page too. Walked unless the page's own answer is a short page whose own
  // pagination names no later page (pressBefore, listWholeOf), so a realm that fits one page sends no other read and a
  // short page that names a later one is walked.
  const allPages = useComputersAll({ enabled: computers.data !== undefined && pressBefore(computers.data) === undefined });
  const reload = useCallback(() => { allPages.retry(); return Promise.all([computers.refetch(), placeRefetch()]); }, [computers, placeRefetch, allPages]);
  // The page's own first page, and the rows only the walk reached: those say no reading time, so theirs is when they last changed.
  const walked = useMemo(() => ({ rows: (allPages.rows ?? []) as unknown as readonly Computer[], at: Date.now() }), [allPages.rows]);
  const lists = useMemo(() => {
    const own = computers.data ?? [], ids = new Set(own.map((c) => c.id));
    return [{ rows: own, at: computers.dataUpdatedAt }, { rows: walked.rows.filter((c) => !ids.has(c.id)), at: walked.at }];
  }, [computers.data, computers.dataUpdatedAt, walked]);
  const lifecycle = useLifecycleOps(reload, lists);
  const programOps = useProgramOps();

  // Page 1 is the page's own read (the proofs and pressBefore read it). It is the whole list when it is a short page and
  // its own answer's pagination names no later page (`onePage`). Otherwise the rows the walk read are added after it,
  // each computer once, so a realm of more than one page shows, searches and links every computer the walk has read.
  const page1 = computers.data;
  const onePage = page1 !== undefined && pressBefore(page1) !== undefined;
  // A deleted computer is left out at once, also while a list still has it (core/settling.ts).
  const settling = useSettling();
  // Only a page that is the whole list proves a delete: on one page of several the computer may stand on a later one.
  useEffect(() => { if (page1 && onePage) goneFrom(page1, computers.dataUpdatedAt); }, [page1, onePage, computers.dataUpdatedAt]);
  const list = useMemo(() => {
    const own = page1?.some(isGone) ? page1.filter((c) => !isGone(c)) : page1;
    if (!page1 || !allPages.rows || onePage) return own;
    const ids = new Set(page1.map((c) => c.id));
    const later = (allPages.rows as unknown as Computer[]).filter((c) => !ids.has(c.id) && !isGone(c));
    return later.length ? [...own!, ...later] : own;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `settling`: what isGone reads
  }, [page1, allPages.rows, onePage, settling]);
  // A failed read keeps the last rows (TanStack): those rows prove nothing once the refetch failed, so the zero state, the
  // header's Get a computer and the detail's 'gone' all wait for a list that read.
  const listRead = list !== undefined && !computers.isError;
  const noComputers = listRead && list.length === 0;
  // Where an account with no computer stands (its free server, a plan): read only then, and only by its own login.
  const ownAccount = useCan('account');
  const setup = useSetupState({ enabled: noComputers && ownAccount });
  // Whether a computer missing from the list is known to be gone: when page 1 is the whole list (onePage), or the walk's
  // page 1 is (a full page whose pagination says it is the only one). Otherwise the walk decides: pages still out
  // (loading: nothing is said), a page that failed (the list's own stale band carries its error, Details and a Try again
  // of the walk), or every page in yet read at different moments, or the walk capped: a missing computer is unknown.
  const absence: 'gone' | 'loading' | 'failed' | 'unknown' = onePage || allPages.complete ? 'gone' : allPages.loading || allPages.more ? 'loading' : allPages.failed ? 'failed' : 'unknown';
  const listError = computers.error ?? (absence === 'failed' ? allPages.error ?? new Error('computers: a later page failed') : null);
  const listShown = usePageShown() && (view === 'computers' || onePageHere) && sel === undefined;
  const asked = listShown && listRead && !listError && (onePage || (!allPages.loading && !allPages.more)) ? list : undefined;
  const versions = useNewVersions(asked);
  const versionsRead = useVersionsHeard(asked, asked !== undefined);
  // A list that could not be read to its end is not asked for versions: nobody can say that all is well then.
  // A computer that does not answer at all is named here as on every other page.
  const answers = useAnswersHeard();
  const versionsKnown = {
    // Once one is known to be silent its name does not wait for the versions of the others.
    reading: !listError && (answers.reading || (versionsRead.reading && answers.unread.length === 0)),
    unread: [...new Set([...answers.unread, ...(asked ?? []).filter((c) => versionsRead.unread.includes(c.id)).map((c) => c.name)])],
    unsure: !!listError || versionsRead.late,
  };
  const versionReady = [...versions.values()].some((v) => v.programs?.ready === true);
  const retryList = () => { allPages.retry(); void computers.refetch(); };
  // The realm's projects list names only projects tagged with that realm; a listed computer's project it lacks is
  // read by id (only then), so Projects and a computer's Project fact show it.
  const shownRealm = useShownRealm();
  const missingIds = missingProjectIds(projects.data, list);
  const missingReads = useProjectsById(missingIds);
  const found = missingReads.map((q) => q.data).filter((p): p is Project => !!p);
  // Keyed on every answer's whole content (name, colour, realms), so a fresh answer for the same id is shown.
  const foundKey = JSON.stringify(found);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shownProjects = useMemo(() => projectsInView(projects.data, found, list, shownRealm === 'all' ? undefined : shownRealm), [projects.data, foundKey, list, shownRealm]);
  // Projects is known only once every list it is built from answered: the realm's, the computers' and each missing
  // project's read. Until then it loads, and while any of them is read again with nothing to show it loads too (a
  // kept empty answer is not shown as "No projects" before the fresh one); a failed one is an error with a retry.
  const projectsRefreshing = projects.isFetching || computers.isFetching || missingReads.some((q) => q.isFetching);
  const projectsLoading = projects.isPending || computers.isPending || missingReads.some((q) => q.isPending) || (projectsRefreshing && (shownProjects?.length ?? 0) === 0);
  const projectsError = projects.error ?? computers.error ?? missingReads.find((q) => q.isError)?.error ?? null;
  // Retry, Refresh and the refresh after a rename or delete: the realm's list and every by-id read are read again,
  // the computers list when it failed.
  const retryProjects = () => {
    void projects.refetch();
    if (computers.isError) void computers.refetch();
    for (const q of missingReads) void q.refetch();
  };
  // The link's name may be from before a rename: findByHandle then finds the computer by its id tail, and the URL
  // takes the current handle in place (no new history entry, the other keys kept). An ask in such a link (`alias=`,
  // `take=1`) is not carried over to the computer the tail found: the asks are dropped first and the detail waits for
  // that, so nothing opens ready to change a computer the link did not name.
  // The tail stands for a computer only once every page is in: a page not read yet may hold the exact match or a
  // second computer with the same tail. Until then only a link that names one computer for certain (selOf) selects; a
  // link from before waits, and when two computers match it (or part of the list cannot be read) the person picks.
  const readToEnd = absence === 'gone' || (absence === 'unknown' && !allPages.capped);
  // How many computers are on a server counts every realm's (a reboot stops them all), and only from a list read to its
  // end. Under All realms this page's own list is that one; with a realm picked the account's list is read for it, on the
  // Servers view only and only by the account's own login (a token sees its realm). undefined: not known, no number.
  const whole = listRead && readToEnd;
  const inRealm = shownRealm !== 'all';
  const every = useEveryComputer(sort === 'server' && inRealm && ownAccount);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `settling`: what isGone reads
  const everyRow = useMemo(() => every.rows?.filter((c) => !isGone(c)), [every.rows, settling]);
  const everyone = inRealm ? everyRow : whole ? list : undefined;
  // That list fit one page: only then is the number said as the whole one in the question before a reboot.
  const sure = inRealm ? every.sure : listRead && absence === 'gone';
  // Offline, a page still to come is not being read: part of the list is missing, as after a page that failed.
  const waiting = absence === 'loading' && !allPages.paused;
  const firstOut = computers.isPending && computers.fetchStatus !== 'paused';
  const howRead = whole ? 'whole' : !computers.isError && (waiting || firstOut) ? 'counting' : 'partial';
  const pick = pickByHandle(list ?? [], sel, readToEnd ? 'whole' : waiting ? 'reading' : 'partial');
  const undecided = pick.length > 0 || (absence === 'loading' && sel !== undefined && !namesOneComputer(sel));
  const named = undecided ? undefined : findByHandle(list ?? [], sel, { byTail: readToEnd });
  const namedHandle = named ? selOf(named) : undefined;
  const byTail = named !== undefined && sel !== namedHandle && sel !== handleOf(named) && sel !== named.name;
  const [wantTake, setWantTake] = useSearchParam('take');
  const selected = byTail && (wantAlias !== undefined || wantTake !== undefined) ? undefined : named;
  useEffect(() => {
    if (sel === undefined || namedHandle === undefined || sel === namedHandle) return;
    if (byTail && wantAlias !== undefined) setWantAlias(undefined, { replace: true });
    if (byTail && wantTake !== undefined) setWantTake(undefined, { replace: true });
    // The same computer under its present name: nothing on the page goes, so an open form's `guardParams` don't hold it.
    select(namedHandle, { replace: true, keepScroll: true, gone: true });
  }, [sel, namedHandle, byTail, wantAlias, wantTake, select, setWantAlias, setWantTake]);
  // Each server by its own name, else its place (a paid plan's server is never named by the machine it runs on).
  const serverOptions = useMemo(() => serverFilterOptions(list, place.data, t('fact.server')), [list, place.data, t]);
  // Free or paid: the computer's server among the servers (by id, else by name); unknown until they load.
  const planOf = useMemo(() => (c: Computer) => {
    const row = serverOf(c, place.data);
    return row ? row.free ? 'free' : 'paid' : undefined;
  }, [place.data]);

  const openOverlay = (o: Overlay) => setOverlay(o);
  // A window closes itself only: its answer may come after the person left it and opened another one.
  const closeOverlay = useCallback(() => setOverlay((now) => (now === overlay ? null : now)), [overlay]);
  const selNow = useRef(sel);
  selNow.current = sel;
  // The account's default (parts/DefaultSwitch.tsx): Delete on a live default is never the plain delete. The owner's,
  // in a sign-in session under All realms, is the guided delete, mounted once per opening (`n` keys it); anywhere else,
  // or while whose it is is not known, its menu entry is off with why and the handler does nothing.
  const gateOf = useDeleteGate(shownProjects);
  const openings = useRef(0);
  const openGuided = useCallback((c: Computer, refused?: string) => setOverlay({ kind: 'defaultDelete', c, n: ++openings.current, ...(refused ? { refused } : {}) }), []);
  const openDelete = useCallback((c: Computer) => setOverlay({ kind: 'delete', c, guided: true }), []);

  // A start, stop or restart of this computer out or held: no lifecycle press acts and no confirm opens, from any entry
  // point (head, menu, tab actions, page keys); the controls say why (menu.lifecycleWait).
  const lifecycleOut = (c: Computer | undefined | null): boolean => !!c && isOut(lifecycle.ops[c.id]);
  // The one eligibility rule of a lifecycle change on a row: its state and this sign-in's rights allow it (allowedOps)
  // and no start, stop or restart of it is out or held. Single presses, bulk admission, bulk membership and an open
  // confirm all read it, so a hold that arrives while a confirm is open drops its row (or closes it).
  const canRun = (c: Computer, op: Op): boolean => allowedOps(c, caps).includes(op) && !lifecycleOut(c);
  const updates = useVersionUpdates({
    computers: listShown ? list : undefined,
    versions,
    available: (c) => canRun(c, 'restart'),
    serverOf: (c) => serverWordsOf(c, serverOf(c, place.data)),
  });
  const onAction = (c: Computer, a: ComputerAction) => {
    switch (a) {
      case 'start':
      case 'resume':
        if (lifecycleOut(c)) break;
        void lifecycle.run(c, a);
        break;
      case 'stop':
      case 'restart':
        if (lifecycleOut(c)) break;
        openOverlay({ kind: a, c });
        break;
      case 'force-stop':
        openOverlay({ kind: a, c });
        break;
      case 'makeCurrent':
        // At once, without a question: nothing on a computer changes and the way back is the same press. Only for a
        // computer the list still holds. No toast after it: the result shows where the action was (the detail's Current
        // computer, the row's Current chip, the top bar).
        if (c.id !== currentId && liveOf(c) && chooseComputer(c)) setSaid(t('said.current', { name: c.name }));
        break;
      case 'openTerminal': {
        const u = restartOff(c.id) ?'' : programUrl(c, 'terminal');
        if (u) openOutside(u);
        break;
      }
      case 'logs':
        out.logsOf(selOf(c));
        break;
      case 'makeDefault':
        // Asked first (MakeDefaultConfirm, bound to this computer). The top bar's current computer never changes here.
        openOverlay({ kind: 'makeDefault', c });
        break;
      case 'delete': {
        const gate = gateOf(c);
        if (gate.kind === 'guided') openGuided(c);
        else if (gate.kind === 'plain') openOverlay({ kind: a, c });
        break;
      }
      case 'rename':
      case 'realms':
      case 'copy':
        openOverlay({ kind: a, c });
        break;
      case 'ssh':
        openOverlay({ kind: 'ssh', c });
        break;
      case 'snapshot':
        // The Snapshots tab's own Take drawer (one form, one hold): the tab opens it once its list is read.
        go(`/computers?sel=${encodeURIComponent(selOf(c))}&tab=backups&take=1`);
        break;
    }
  };

  // A bulk change runs only on the rows canRun allows: a stopped computer gets no Stop, a token without restart no
  // Restart, a computer whose restart is held no second one. The confirm counts those rows; none, nothing is asked.
  const onBulk = (op: 'start' | 'stop' | 'restart', rows: Computer[], clear: () => void) => {
    if (op === 'start') {
      for (const c of rows) {
        const start = c.status === 'paused' ? 'resume' : 'start';
        if (canRun(c, start)) void lifecycle.run(c, start);
      }
      clear();
      return;
    }
    const fit = rows.filter((c) => canRun(c, op));
    if (!fit.length) return;
    const address = [op, ...fit.map(selOf)].join(',');
    pressed.current = { address, op, ids: new Set(fit.map((c) => c.id)), clear };
    setBatch(address, { keepScroll: true });
  };
  // A link can open the question only. Resolve all handles once, then bind the question to the exact ids.
  useEffect(() => {
    if (!batch || !(view === 'computers' || onePageHere)) {
      pressed.current = null;
      setCaptured(null);
      return;
    }
    if (captured?.address === batch) return;
    if (pressed.current?.address === batch) {
      setCaptured(pressed.current);
      pressed.current = null;
      return;
    }
    if (!listRead || absence !== 'gone') return;
    const [op, ...handles] = batch.split(',');
    const wanted = new Set(handles);
    if ((op !== 'stop' && op !== 'restart') || !wanted.size || wanted.size !== handles.length) return;
    const matches = list.filter((c) => wanted.has(selOf(c)));
    if (matches.length !== wanted.size || new Set(matches.map(selOf)).size !== wanted.size) return;
    setCaptured({ address: batch, op, ids: new Set(matches.map((c) => c.id)) });
  }, [batch, captured, view, onePageHere, listRead, absence, list]);
  const bulk = captured && captured.address === batch && (view === 'computers' || onePageHere) ? captured : null;
  const bulkRows = bulk ? (list ?? []).filter((c) => bulk.ids.has(c.id) && canRun(c, bulk.op)) : [];
  const bulkStale = bulk !== null && bulkRows.length !== bulk.ids.size;
  const closeBatch = useCallback(() => setBatch(undefined, { replace: true, keepScroll: true }), [setBatch]);
  useEffect(() => {
    if (bulkStale) closeBatch();
  }, [bulkStale, closeBatch]);
  // A one-computer confirm (Stop, Restart) acts on the live row: one that left the list, or whose state or rights no
  // longer allow the change, closes it.
  // Before the first list read the opened row stands (nothing to compare it with yet).
  const liveOf = (c: Computer) => (list ? list.find((x) => x.id === c.id) : c);
  const stopOp = overlay?.kind === 'stop' || overlay?.kind === 'restart' || overlay?.kind === 'force-stop' ? overlay.kind : null;
  const stopRow = stopOp && overlay && 'c' in overlay && overlay.c ? liveOf(overlay.c) : undefined;
  const stopFor = stopOp && stopRow && (stopOp === 'force-stop' ? canForceStop(stopRow, caps, triedOp(lifecycle.ops[stopRow.id])) : canRun(stopRow, stopOp)) ? stopRow : null;
  const confirmGone = stopOp !== null && stopFor === null;
  useEffect(() => {
    if (confirmGone) setOverlay(null);
  }, [confirmGone]);

  useEffect(() => {
    if (sub[0] && sub[0] !== 'servers' && sub[0] !== 'projects') go(`/computers?sel=${encodeURIComponent(sub[0])}`, { replace: true });
  }, [sub, go]);
  // links.create (`?new=1`) and links.get (`?get=1`, the shell's Get a computer link): another page, the shell or an
  // empty state asks for the Get a computer drawer. The key is dropped once read, so a reload does not reopen it.
  useEffect(() => {
    if (wantNew === undefined) return;
    setWantNew(undefined, { replace: true });
    // `&server=<id>`: the server it starts with, where that one is offered; else the form's own first choice.
    if (wantOn !== undefined) setWantOn(undefined, { replace: true });
    if (allows(caps, 'create')) setOverlay({ kind: 'create', ...(wantOn ? { server: wantOn } : {}) });
  }, [wantNew, setWantNew, wantOn, setWantOn, caps]);
  useEffect(() => {
    if (wantGet === undefined) return;
    setWantGet(undefined, { replace: true });
    // `&server=<name or id>`: the left menu's "+" beside a server.
    if (wantOn !== undefined) setWantOn(undefined, { replace: true });
    if (allows(caps, 'create')) setOverlay({ kind: 'create', ...(wantOn ? { server: wantOn } : {}) });
  }, [wantGet, setWantGet, wantOn, setWantOn, caps]);

  // `?server=<id, or the name shown>` on the list itself is its server filter, which stands under `at` in the browser (there `server` opens
  // a server's window). Where none of the computers is found on it, the list has nothing to show: Servers looks for it and opens its window.
  const onServer = onePageHere && view === 'computers' && sel === undefined && wantNew === undefined && wantGet === undefined ? wantOn : undefined;
  useEffect(() => {
    if (onServer === undefined) return;
    const byName = serverOptions.filter((o) => o.name === onServer);
    const hit = serverOptions.find((o) => o.key === onServer) ?? (byName.length === 1 ? byName[0] : undefined);
    // Not from a list that was not read: that one says so itself, and is read again there.
    if (!hit && (list === undefined || waiting)) return;
    // Only while the address still asks for just this: another way may have been taken meanwhile.
    const { pathname, searchStr } = liveLocation();
    const search = new URLSearchParams(searchStr);
    if (pathname !== '/computers' || search.get('server') !== onServer || ['sel', 'new', 'get'].some((k) => search.has(k))) return;
    if (hit) {
      search.delete('server');
      search.set('at', hit.key);
    } else search.delete('view');
    go(`${hit ? '/computers' : '/computers/servers'}?${search.toString()}`, { replace: true });
  }, [onServer, serverOptions, waiting, list, liveLocation, go]);

  // An account's only computer opens at once: a wall of one screen says nothing the computer itself does not. Not where the address asks
  // for a server's computers, or for a window that only the list draws and this sign-in may open.
  const overList = onePageHere && (wantOn !== undefined || serverOptions.some((o) => o.key === serverAsked) || windowAsked === 'computer-agent'
    || (windowAsked === 'new-project' && canNewProject) || (windowAsked === 'computer-access-review' && canAccess));
  const only = view === 'computers' && listRead && absence === 'gone' && list.length === 1 && listShown && !batch && wantSnapshots === undefined && !overList ? list[0] : undefined;
  const onlyHandle = only && selOf(only);
  useEffect(() => {
    if (onlyHandle !== undefined) select(onlyHandle, { replace: true });
  }, [onlyHandle, select]);

  // `?snapshots=1` (Jump to's "Snapshots of the current computer"): the current computer's Snapshots tab, or the only
  // computer's when none is current; otherwise the list, to pick one. Read once the list has answered; a current computer
  // that the first page does not hold is waited for while later pages are still being read.
  useEffect(() => {
    if (wantSnapshots === undefined || (list === undefined && !computers.isError)) return;
    const mine = list?.find((x) => x.id === currentId);
    if (list && !mine && absence === 'loading') return;
    const c = mine ?? (list?.length === 1 ? list[0] : undefined);
    if (c) go(`/computers?sel=${encodeURIComponent(selOf(c))}&tab=backups`, { replace: true });
    else setWantSnapshots(undefined, { replace: true });
  }, [wantSnapshots, setWantSnapshots, list, computers.isError, currentId, absence, go]);

  // links.alias (`?sel=<handle>&alias=<port>`): another page (Programs' per-port Create alias) asks for the alias drawer
  // for that port of the selected computer; `alias=new` asks for it with no port, where the person types one (an alias
  // needs nothing running). Read once the list has answered; the key is dropped either way, and any other value (a
  // port that is not one: 1-65535, digits only) or a computer the list does not hold opens nothing.
  useEffect(() => {
    if (wantAlias === undefined || (list === undefined && !computers.isError) || undecided) return;
    setWantAlias(undefined, { replace: true });
    const port = /^[0-9]{1,5}$/.test(wantAlias) ? Number(wantAlias) : 0;
    if (selected && wantAlias === 'new') setOverlay({ kind: 'alias', c: selected });
    else if (selected && port >= 1 && port <= 65535) setOverlay({ kind: 'alias', c: selected, port });
  }, [wantAlias, setWantAlias, list, computers.isError, selected, undecided]);

  const ops = allowedOps(selected, caps);
  const start = ops.find((o) => o === 'start' || o === 'resume');
  usePageShortcuts([
    { key: 'n', label: t('key.new'), run: getComputer, enabled: allows(caps, 'create') },
    // In the browser an opened computer is a page: Escape closes windows and menus there, never the page. The terminal
    // draws the computer beside its list, where Escape leads back to the row.
    { key: 'Escape', label: t('key.back'), enabled: !!selected && hostEnv().browserPage !== true, run: () => select(undefined) },
    { key: 's', label: t('key.start'), run: () => selected && start && onAction(selected, start), enabled: !!selected && !!start && !lifecycleOut(selected) },
    { key: 'x', label: t('key.stop'), run: () => selected && onAction(selected, 'stop'), enabled: !!selected && ops.includes('stop') && !lifecycleOut(selected) },
    { key: 't', label: t('key.terminal'), run: () => selected && onAction(selected, 'openTerminal'), enabled: !!selected && !!programUrl(selected, 'terminal') },
    // No copy key: a page key has no kit way to copy. The menus' Copy terminal URL copies the link (its item copies on
    // its own, then calls onAction, so onAction never copies).
  ]);

  const agentFacts = useAgentScopeFacts(null);
  const [hintOpen, setHintOpen] = useWindow('computer-agent');
  // The list draws the drawer (ComputersList); the page head's menu opens it.
  const [, setReview] = useWindow('computer-access-review');
  // Uncontrolled mode owns the header trigger and its per-page visibility preference.
  const hint = <AgentHint page="computers" facts={agentFacts} {...(hintOpen ? { isOpen: true, onOpenChange: setHintOpen } : {})} />;
  const localViews = useViewSwitch(view, chooseView);
  const vms = usePageLink('vms');
  const views: PageViews<View | 'vms'> = {
    label: localViews.label,
    value: localViews.value,
    items: vms ? [...localViews.items, { id: 'vms', label: t('views.vms') }] : localViews.items,
    onChange: (id) => {
      if (id !== 'vms') chooseView(id);
      else if (vms) followPageLink(vms, go);
    },
  };
  const header: PageHeaderProps = {
    title: t('title'),
    subtitle: view === 'computers' ? t('subtitle') : t(`subtitle.${view}`),
    actions: hint,
    // The page's one primary: the floating button at phone width; with a detail open it turns secondary.
    ...(allows(caps, 'create') && !noComputers
      ? sel === undefined
        ? {
            primary: { label: t('action.get'), icon: 'plus' as const, onPress: getComputer },
            // The browser's head has Rent servers itself (below); in the terminal the servers' own view has it as its first button.
            ...(hostEnv().browserPage !== true && view === 'computers' && ownAccount && out.has.market
              ? { actions: <>{hint}<Button variant="secondary" onPress={() => out.market()}>{t('srv.market')}</Button></> } : {}),
          }
        : {
            actions: (
              <>
                {hint}
                <Button variant="secondary" icon="plus" onPress={getComputer}>{t('action.get')}</Button>
              </>
            ),
          }
      : {}),
  };

  const overlays = (
    <>
      <span className={SR_ONLY} role="status">{said}</span>{/* spoken result of Switch to this computer, which answers in place with no toast */}
      <CreateDrawer
        isOpen={getOpen || overlay?.kind === 'create'}
        {...(overlay?.kind === 'create' && overlay.server ? { startServer: placeShown?.find((x) => x.name === overlay.server)?.id ?? overlay.server } : {})}
        servers={placeShown}
        serversError={place.isError}
        serverError={place.error}
        onServersRetry={placeRefetch}
        projects={everyProject.rows}
        projectsMore={everyProject.more}
        realms={realms.data}
        computers={list}
        counted={everyone}
        canCopy={allows(caps, 'copy')}
        projectsBusy={projects.isFetching}
        projectsError={projects.isError ? (projects.error ?? true) : undefined}
        // Resolves with the read (joining one in flight): Get a computer judges a project made there by it.
        onProjectsRetry={() => projects.refetch({ cancelRefetch: false })}
        onClose={getOpen ? () => closeForm('get-computer') : closeOverlay}
        onDone={() => void reload()}
      />
      {updates.choices && <GroupQuestion choices={updates.choices} eligible={updates.eligible} versions={versions} realmsOf={updates.realmsOf} close={updates.close} />}
      <StopConfirm c={stopFor} op={stopOp ?? 'stop'} onClose={closeOverlay} onConfirm={(c) => void (stopOp === 'force-stop' ? lifecycle.force(c) : lifecycle.run(c, stopOp ?? 'stop', true))} />
      <ConfirmDialog sign="computer" overlayId="computers-view-confirm-dialog"
        key={batch}
        isOpen={bulk !== null && !bulkStale}
        onOpenChange={(o) => !o && closeBatch()}
        title={bulk ? t(`bulk.${bulk.op}.title`, { count: bulkRows.length }) : ''}
        body={t('bulk.body')}
        consequences={bulkRows.map((c) => c.name)}
        confirmIcon={bulk?.op === 'stop' ? 'stop' : 'reload'}
        confirmLabel={bulk ? t(`menu.${bulk.op}`) : ''}
        onConfirm={() => {
          if (bulk && !bulkStale) {
            for (const c of bulkRows) void lifecycle.run(c, bulk.op);
            bulk.clear?.();
          }
          closeBatch();
        }}
      />
      <RenameDialog c={overlay?.kind === 'rename' ? overlay.c : null} onClose={closeOverlay} onDone={() => void reload()} />
      <ColourDialog c={overlay?.kind === 'colour' ? overlay.c : null} onClose={closeOverlay} onDone={() => void reload()} />
      {/* One delete dialog for the page: a project's Computers tab opens it for an expired computer too (expired: the base
          host's delete). Keyed by that, so a mount never switches its change. */}
      <DeleteComputer key={overlay?.kind === 'delete' && overlay.expired ? 'expired' : 'live'} c={overlay?.kind === 'delete' ? overlay.c : null} expired={overlay?.kind === 'delete' && overlay.expired === true} onClose={closeOverlay} onDone={() => { if (selNow.current === sel) select(undefined); void reload(); }} onStale={() => void reload()}
        {...(allows(caps, 'create') ? { onGet: getComputerOn } : {})}
        {...(overlay?.kind === 'delete' && overlay.guided ? { onRefused: openGuided } : {})} />
      <MakeDefaultConfirm c={overlay?.kind === 'makeDefault' ? overlay.c : null} onClose={closeOverlay} />
      {/* The guided delete of the default, mounted only while open and once per opening; once another computer is the
          default, the normal typed delete above opens for the same computer as its own confirmation. */}
      {overlay?.kind === 'defaultDelete' ? (
        <DefaultDelete
          key={`${overlay.c.id}:${overlay.n}`}
          c={overlay.c}
          opening={overlay.n}
          {...(overlay.refused ? { refused: overlay.refused } : {})}
          onClose={closeOverlay}
          onDelete={openDelete}
          {...(allows(caps, 'create') ? { onGet: getComputerOn } : {})}
        />
      ) : null}
      <SshDrawer c={overlay?.kind === 'ssh' ? overlay.c : null} canChange={allows(caps, 'sshKey')} onClose={closeOverlay} onDone={reload} />
      <RealmsDrawer
        c={overlay?.kind === 'realms' ? overlay.c : null}
        realms={realms.data}
        add={overlay?.kind === 'realms' ? overlay.add : undefined}
        // Reached from Add one you already have: its Back returns to that list with the same computer picked.
        {...(overlay?.kind === 'realms' && overlay.add !== undefined ? { onBack: () => openOverlay({ kind: 'import', from: overlay.c }) } : {})}
        onClose={closeOverlay}
        onDone={() => void reload()}
      />
      {/* A computer from another realm, then the Realms drawer with the realm shown now ticked. */}
      <ImportDrawer isOpen={overlay?.kind === 'import'} realms={realms.data} {...(overlay?.kind === 'import' && overlay.from ? { initial: overlay.from.id } : {})} onClose={closeOverlay} onPick={(c) => openOverlay({ kind: 'realms', c, add: shownRealm })} />
      <CopyDrawer c={overlay?.kind === 'copy' ? overlay.c : null} projects={everyProject.rows} projectsMore={everyProject.more} projectsError={projects.isError ? (projects.error ?? true) : undefined} projectsBusy={projects.isFetching} onProjectsRetry={() => void projects.refetch()} servers={placeShown} serversError={place.isError} serverError={place.error} onServersRetry={() => void placeRefetch()} onClose={closeOverlay} onDone={() => void reload()} />
      <AliasDrawer c={overlay?.kind === 'alias' ? overlay.c : null} port={overlay?.kind === 'alias' ? (overlay.port ?? null) : null} onClose={closeOverlay} onDone={() => undefined} />
      <RemoveAlias c={overlay?.kind === 'removeAlias' ? overlay.c : null} alias={overlay?.kind === 'removeAlias' ? (overlay.alias ?? null) : null} onClose={closeOverlay} onDone={() => undefined} />
      <AliasEditDrawer c={overlay?.kind === 'editAlias' ? overlay.c : null} alias={overlay?.kind === 'editAlias' ? (overlay.alias ?? null) : null} onClose={closeOverlay} />
      <DomainDrawer c={overlay?.kind === 'domain' ? overlay.c : null} alias={overlay?.kind === 'domain' ? (overlay.alias ?? null) : null} onClose={closeOverlay} />
    </>
  );

  // The page's recovery bands, in every layout (the empty list included): held deletes of computers the list no longer
  // shows (their rows are gone, so their bands show above the list) and a held invite code (the account's). Under them, the
  // word about a new computer that takes long to be made.
  const heldDeletes = (
    <>
      <HeldRedeem />
      <HeldDeletes listed={listRead && absence !== 'loading' ? list.map((c) => c.id) : undefined} onDone={() => void reload()} />
      {/* On the page of one computer only what concerns that one. */}
      <MakingNote computers={selected ? list?.filter((c) => c.id === selected.id) : list} />
    </>
  );

  // The page has one FAQ root: the table views are rendered here, and the list beside a selected computer
  // (ListDetailPage, below) shows the same questions in its list pane. The views are exclusive, so one Questions section shows.
  // `notice` names which notice the view shows, so the page's notices slot holds only kit notices it can read: the
  // recovery bands, or the note about projects outside the realm.
  // Each slot holds one block of the theme's arrangement of the view's table screen (computers/table, servers/main,
  // projects/main), named in `blocks`: TablePage leaves out a slot whose block the arrangement leaves out. FULL draws
  // every one, as before. The header always draws (a required block). Both roots keep `faq={{ items }}` as written, the
  // form the FAQ check reads as one root over the list and its detail; the template drops it when the theme leaves it out.
  const tableArr = arrangement.screen(view, view === 'computers' ? 'table' : 'main');
  const tableRoot = (tableHeader: PageHeaderProps, body: ReactNode, extra: { notice?: 'held' | 'outside'; strip?: boolean } = {}) => {
    const blocks = { notice: extra.notice === 'outside' ? 'computers.projects-note' : 'computers.held', stats: 'computers.stats', children: TABLE_BLOCK[view], faq: 'computers.faq' };
    const notice = extra.notice === 'held' ? heldDeletes : extra.notice === 'outside' ? <Band>{t('proj.outsideNote')}</Band> : undefined;
    const strip = extra.strip && list && list.length > 0 ? list : undefined;
    // The browser has the Hub's shared page head; the terminal keeps the table page.
    if (hostEnv().browserPage === true) {
      // Rent servers stands beside New computer while there is room, else first behind "...". The page of an account without a
      // server shows the plans itself.
      const rentable = ownAccount && out.has.market, rentInHead = rentable && !phone && !narrow && ((list?.length ?? 0) > 0 || (servers.data?.length ?? 0) > 0);
      // The two other sorts have no block of their own for the counts: they follow the head they share.
      const counted = view === 'computers' ? keepSlot(strip, 'stats', tableArr, blocks) : strip;
      // While the list is on its way its line has its place already, or the counts would push the list down when they come.
      const lineAhead = extra.strip === true && howRead === 'counting' && (view !== 'computers' || keepSlot(true, 'stats', tableArr, blocks) === true);
      const primary = tableHeader.primary;
      return (
        <>
          <LookPage>
            <PageLead
              // All, by server and by project are one page in three sorts: one head.
              title={t('title')}
              // What the page is for; what needs the person stands after it, the counts over the list. A phone has the plain sentence
              // behind the "?", and what needs the person over the list.
              why={phone ? tableHeader.subtitle : (
                <span className={wall.says} data-press-room="lines">
                  <span className={wall.sentence}>{tableHeader.subtitle}</span>
                  {counted ? <WallWords part="needs" computers={counted} whole={whole} servers={servers.data} /> : null}
                </span>
              )}
              scene="computers"
              // The Hub's left menu switches between computers, projects, servers and VMs.
              more={(
                <>
                  {hintOpen ? hint : null}
                  <ActionMenu label={t('head.more')} items={[
                    ...(rentable && !rentInHead ? [{ id: 'server', label: t('srv.market'), icon: 'server' as const, onAction: () => out.market() }] : []),
                    ...(canNewProject && list !== undefined && list.length > 0 ? [{ id: 'project', label: t('proj.new'), icon: 'plus' as const, opens: true, onAction: () => setNewProject(true) }] : []),
                    { id: 'hint', label: t('head.agent'), icon: 'agent', opens: true, onAction: () => setHintOpen(true) },
                    ...(canAccess && counted ? [{ id: 'access', label: t('head.askAccess'), icon: 'sparkle' as const, opens: true, onAction: () => setReview(true) }] : []),
                  ]} />
                </>
              )}
              action={primary || rentInHead ? (
                <>
                  {rentInHead ? <Button variant="secondary" iconEnd="chevron-right" onPress={() => out.market()}>{t('srv.market')}</Button> : null}
                  {primary ? <Button variant="primary" {...(primary.icon ? { icon: primary.icon } : {})} onPress={primary.onPress}>{primary.label}</Button> : null}
                </>
              ) : undefined}
            />
            {counted || lineAhead ? (
              <div className={wall.line} data-over-list="" {...(lineAhead ? { 'data-ahead': '' } : {})}>
                {/* As many as the rows on a phone: room, counts, who has not answered. */}
                {lineAhead ? [0, 1, 2].map((row) => <span key={row} className={wall.unheard} aria-hidden="true">{'\u00a0'}</span>) : null}
                {counted ? <WallLine heard={versionsKnown} ready={versionReady} shown={listShown} phone={phone} computers={counted} whole={whole} servers={servers.data} onGet={allows(caps, 'create') ? getComputer : undefined} /> : null}
              </div>
            ) : null}
            {keepSlot(notice, 'notice', tableArr, blocks)}
            <div data-head-main="">{keepSlot(body, 'children', tableArr, blocks)}</div>
            {keepSlot(<Faq faq={{ items }} titleLevel={2} />, 'faq', tableArr, blocks)}
          </LookPage>
          {overlays}
        </>
      );
    }
    return (
      <>
        <TablePage
          faq={{ items }}
          header={tableHeader}
          views={views}
          notice={notice}
          stats={strip ? <StatStrip computers={strip} servers={servers.data} /> : undefined}
          arrangement={tableArr}
          blocks={blocks}
        >
          {body}
        </TablePage>
        {overlays}
      </>
    );
  };

  const zero = (
    <ZeroState onDone={() => void reload()} onCreate={allows(caps, 'create') ? getComputer : undefined} onImport={allows(caps, 'realms') ? () => openOverlay({ kind: 'import' }) : undefined} realmCount={realms.data?.length ?? 0} />
  );
  // An account with no server at all: Servers and Projects have nothing to list, and say what Computers says.
  const noServer = noComputers && ownAccount && !setup.isError && (isNoServer(setup.data?.kind) || serverStep(setup.data) === 'claim') && !setup.data?.preparing && servers.data?.length === 0 && !servers.isError
    && !subs.isError && !!subs.data && !subs.data.settling && !subs.data.failed && !subs.data.more && subs.data.items.length === 0;
  const zeroIn = <ZeroWrap><HeldRedeem />{zero}</ZeroWrap>;

  // The list's switches and actions sit in its toolbar while there is room and in the view menu when it is tight
  // (ComputersList adds Ask the Agent, at every width: the kit folds it into the view menu when the toolbar is tight).
  const canExplainAll = canAccess && list !== undefined && list.length > 0;
  const toolbarActions: ToolbarAction[] = [
    { id: 'usage', label: t('usage.show'), selected: usageOn, onSelectedChange: setUsageOn },
  ];
  // One Refresh in the toolbar (the kit's, at the end): while usage shows it reads the usage again too, so the toolbar has
  // no second reload icon of its own.
  const refreshList = () => {
    retryList();
    if (sort === 'project') retryProjects();
    // By server: the servers, their subscriptions and the account's own list stand on the page too.
    if (sort === 'server') { void servers.refetch(); subs.refetch(); every.retry(); }
    if (usageOn) void usage.refetch();
  };
  const listProps: ComputersListProps = {
    computers: list,
    versions,
    projects: shownProjects,
    realms: realms.data,
    caps,
    currentId,
    toolbarNote: updates.note,
    newVersion: updates.newVersion,
    loading: computers.isPending,
    error: listError,
    onRetry: retryList,
    onRefresh: refreshList,
    ops: lifecycle.ops,
    usage: usageOn ? usage.data : undefined,
    usageOn,
    servers: serverOptions,
    planOf: place.data ? planOf : undefined,
    serverFor: (c: Computer) => serverOf(c, place.data),
    onAction,
    onBulk,
    ...(allows(caps, 'create') ? { onGetOn: (server: string) => openOverlay({ kind: 'create', server }) } : {}),
    toolbarActions: sel === undefined && !narrow ? toolbarActions : undefined,
    explainAll: sel === undefined && canExplainAll,
    usageFilter: sel === undefined && narrow ? { on: usageOn, onChange: setUsageOn } : undefined,
    empty: (
      <EmptyState
        icon="computer"
        picture={<Drawing art={artComputerNone} />}
        title={t('empty.title')}
        body={t('empty.body')}
        action={allows(caps, 'create') ? <Button icon="plus" onPress={getComputer}>{t('action.get')}</Button> : undefined}
      />
    ),
  };
  // Once read, the card stays through a re-read (projectsLoading is true again then): a half-typed code is kept.
  const zeroHere = noServer && !projects.isPending && !projectsError && shownProjects?.length === 0;
  const projectsProps: ComponentProps<typeof ProjectsView> = {
    projects: projectsLoading && (shownProjects?.length ?? 0) === 0 ? undefined : shownProjects,
    computers: list,
    everyone,
    realms: realms.data,
    loading: projectsLoading,
    error: projectsError,
    onRetry: retryProjects,
    newOpen: newProject && canNewProject && !zeroHere,
    onNewClose: () => closeForm('new-project'),
    onDeleteExpired: (c) => openOverlay({ kind: 'delete', c, expired: true }),
    zero: zeroHere ? zeroIn : undefined,
  };
  const serversProps: ComponentProps<typeof ServersView> = {
    servers: servers.data,
    subs: subs.data,
    subsError: subs.error,
    computers: list,
    read: howRead,
    everyone,
    sure,
    known: { computers: !computers.isError, subs: !subs.isError },
    loading: servers.isPending,
    error: servers.error,
    onRetry: () => (void servers.refetch(), subs.refetch(), retryList(), every.retry()),
    zero: noServer ? zeroIn : undefined,
    serverFilters: onServer !== undefined,
  };
  const web = hostEnv().browserPage === true;
  // All computers are one picture in three orders and two forms (parts/inside/all).
  const sorted = (by: Sort) => (
    <AllComputers sort={by} list={listProps} servers={serversProps} projects={projectsProps} onNewProject={canNewProject ? () => setNewProject(true) : undefined} />
  );

  if (view === 'projects') {
    // In the terminal the header keeps the title (the switch is the page's view tabs) and its primary is New project, never Get a
    // computer. A note about projects outside the realm goes in the page's notice slot, never flush against the table.
    const outside = shownProjects?.some((p) => p.outside) ?? false;
    return tableRoot(
      web ? header : { title: header.title, subtitle: header.subtitle, actions: hint, ...(canNewProject && !zeroHere ? { primary: { label: t('proj.new'), icon: 'plus' as const, onPress: () => setNewProject(true) } } : {}) },
      sorted('project'),
      { notice: outside ? 'outside' : undefined, strip: web },
    );
  }

  if (view === 'servers') {
    return tableRoot(
      !web && out.has.market && !noServer ? { ...header, primary: { label: t('srv.market'), onPress: () => out.market() } } : header,
      sorted('server'),
      { strip: web },
    );
  }

  if (noComputers) {
    return tableRoot(
      header,
      <ZeroWrap>{zero}</ZeroWrap>,
      { notice: 'held' },
    );
  }

  if (sel === undefined) {
    return tableRoot(header, sorted(sort), { strip: true, notice: 'held' });
  }
  const listEl = <ComputersList {...listProps} />;

  // The item screen's blocks (computers/item), named in `blocks`: a block the theme's arrangement leaves out is not
  // drawn; FULL draws every one, as before. The header always draws, as on the table screens.
  const itemArr = arrangement.screen('computers', 'item');
  const opened = selected ? (
    <DetailView
      c={selected}
      projects={shownProjects}
      realms={realms.data}
      caps={caps}
      current={selected.id === currentId}
      op={lifecycle.ops[selected.id]}
      usageOn={usageOn}
      onUsageOn={setUsageOn}
      onAction={onAction}
      onOverlay={(kind, extra) => openOverlay({ kind, c: selected, ...extra })}
      onCheck={() => void lifecycle.check(selected)}
      onDismiss={() => lifecycle.dismiss(selected)}
      onForget={() => lifecycle.forget(selected)}
      programOps={programOps}
    />
  ) : null;
  // The left menu holds the other computers, so in the browser an opened one is a page of its own.
  if (opened && hostEnv().browserPage === true) {
    const itemBlocks = { banner: 'computers.held', faq: 'computers.faq' };
    return (
      <>
        <LookPage>
          {opened}
          {keepSlot(heldDeletes, 'banner', itemArr, itemBlocks)}
          {keepSlot(<Faq faq={{ items }} titleLevel={2} />, 'faq', itemArr, itemBlocks)}
        </LookPage>
        {overlays}
        {hintOpen ? hint : null}
      </>
    );
  }
  return (
    <>
      <ListDetailPage
        storageKey="computers"
        // The opened computer has the whole page: the menu names the others, the wall shows them.
        detailAt="replace"
        faq={{ items }}
        header={header}
        // On a phone with a computer open, only "< Computers" leads back (as Programs): no page tabs above it.
        banner={heldDeletes}
        list={listEl}
        arrangement={itemArr}
        blocks={{ banner: 'computers.held', list: 'computers.list', faq: 'computers.faq' }}
        detail={
          opened ? opened : pick.length > 0 ? (
            <PickComputer computers={pick} partial={!readToEnd && !waiting} serverFor={(c) => serverOf(c, place.data)} />
          ) : listRead && !named && absence !== 'loading' ? (
            // A failed later page carries its Details fold here too: the one-pane layout hides the list's band.
            <EmptyState
              icon={absence === 'gone' ? 'warn' : 'info'}
              title={absence === 'gone' ? t('detail.gone') : t('detail.notListed')}
              body={absence === 'gone' ? t('detail.goneBody') : absence === 'failed' ? <>{t('detail.listFailed')}{listError ? <> <ErrorDetails error={listError} mode="button" /></> : null}</> : t('detail.notListedBody')}
              action={absence === 'gone' ? <BackButton onPress={() => select(undefined)}>{t('detail.back')}</BackButton> : <Button onPress={retryList}>{t('detail.readAgain')}</Button>}
            />
          ) : null
        }
      />
      {overlays}
    </>
  );
}

ComputersPage.Ahead = ComputersAhead;

export { ErrorState, OutcomeBanner };
