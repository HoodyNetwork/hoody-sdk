// The computers page: a list/detail layout. The list is a DataTable; the selection (a short
// handle, never the full id) and the tab live in the URL, so Back and deep links work. The Servers
// view is the second half of the page.
import { AgentHint, Band, Button, EmptyState, ErrorDetails, ErrorState, ListDetailPage, OutcomeBanner, SR_ONLY, TablePage, useGo, useSearchParam, usePageShortcuts, useStrings, useSubPath, usePageArrangement, ConfirmDialog, type PageHeaderProps, type ToolbarAction, useContainerNarrow, openOutside, Drawing, artComputerNone } from '@kit';
import { chooseComputer, hostEnv, namesOneComputer, useAgentScopeFacts, useCan, useComputersAll, useSetupState } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { placeWait, pressBefore, useAllProjects, useAllUsage, useCaps, useComputers, useCurrentComputerId, useEveryComputer, useProjects, useProjectsById, useRealms, usePlaceServers, useServers, useShownRealm, useSubscriptions } from './data';
import { allowedOps, allows, findByHandle, handleOf, missingProjectIds, pickByHandle, projectsInView, selOf, type Op } from './logic';
import { useOut } from './parts/useOut';
import strings from './strings.en.json';
import type { Computer, Project } from './types';
import { programUrl } from './urls';
import { ComputersList } from './parts/ComputersList';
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
import { useLifecycleOps } from './parts/ops';
import { PickComputer } from './parts/PickComputer';
import { ProjectDrawer } from './parts/ProjectDrawers';
import { ProjectsView } from './parts/ProjectsView';
import { ServersView } from './parts/ServersView';
import { StatStrip } from './parts/StatStrip';
import { useViewSwitch } from './parts/ViewSwitch';
import { useComputersView } from './viewRoute';
import { isNoServer } from './parts/NoServer';
import { ZeroState } from './parts/ZeroState';
import { ZeroWrap } from './parts/ZeroBits';
import { pageFaq } from './faq';
import { serverFilterOptions } from './parts/serverShown';

// 'create' and 'newProject' may carry the computer Get a computer is copying, so New project returns to that copy.
/** The block each view's table screen draws in the table's place (catalogue: computers.table, servers-table, projects-table). */
const TABLE_BLOCK = { computers: 'computers.table', servers: 'computers.servers-table', projects: 'computers.projects-table' } as const;

type Overlay = { kind: 'create' | 'newProject' | 'import'; from?: Computer } | { kind: PortsOverlay | 'removeAlias' | 'copyNewProject'; c: Computer; port?: number; alias?: string; add?: string; expired?: boolean; guided?: boolean } | { kind: 'stop' | 'restart' | 'makeDefault'; c: Computer } | { kind: 'defaultDelete'; c: Computer; n: number; refused?: string } | null;

export default function ComputersPage() {
  const t = useStrings(strings);
  const { items } = pageFaq(t);
  const go = useGo();
  const out = useOut();
  const sub = useSubPath('/computers');
  // The view drawn and the view switch's choice (viewRoute.ts: the route first, then the theme's default view).
  const { view, choose: chooseView } = useComputersView(sub);
  // The theme's arrangement of this page's screens (FULL when there is no theme: every block in today's place).
  const arrangement = usePageArrangement('computers');
  const computers = useComputers();
  const projects = useProjects();
  const realms = { data: useRealms() };
  const servers = useServers();
  const narrow = useContainerNarrow(600);
  const subs = useSubscriptions();
  // Where a computer may go (create, copy, the plan filter): the servers list and the live paid subscriptions' servers.
  const place = usePlaceServers();
  const placeRefetch = place.refetch;
  const caps = useCaps();
  const currentId = useCurrentComputerId();
  const [sel, select] = useSearchParam('sel');
  const [wantNew, setWantNew] = useSearchParam('new');
  const [wantGet, setWantGet] = useSearchParam('get');
  const [wantSnapshots, setWantSnapshots] = useSearchParam('snapshots');
  const [wantAlias, setWantAlias] = useSearchParam('alias');
  const [usageOn, setUsageOn] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  // Opening Get a computer or Copy reads the servers again (a plan bought a moment ago, in another page or tab, is there).
  // Until that read answers the drawer is given no servers (it shows them loading), so it never picks a default from the
  // older list.
  const placeOpen = overlay?.kind === 'create' || overlay?.kind === 'copy' ? overlay.kind : null;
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
  const [newProject, setNewProject] = useState(false);
  const canNewProject = useCan('projects.create');
  // The same gate as the access drawer: Explain with the Agent reads the computers' access rules.
  const canAccess = useCan('resources.proxy_aliases');
  // A bulk confirm holds the ids it was opened on and the way to clear the list's selection; the rows it would act on are
  // read from the live list, so a row that left, or whose state or rights no longer allow the change, closes it.
  const [bulk, setBulk] = useState<{ op: 'stop' | 'restart'; ids: ReadonlySet<string>; clear: () => void } | null>(null);
  const usage = useAllUsage(usageOn);
  // A create, copy or delete moves a free slice's used/total (servers' computer_capacity): both lists re-read.
  // The realm's later pages (core's walk, page 1 shared with the top bar's read): the list, its search and a detail
  // link reach a computer past the first API page too. Walked unless the page's own answer is a short page whose own
  // pagination names no later page (pressBefore, listWholeOf), so a realm that fits one page sends no other read and a
  // short page that names a later one is walked.
  const allPages = useComputersAll({ enabled: computers.data !== undefined && pressBefore(computers.data) === undefined });
  const reload = useCallback(() => { allPages.retry(); return Promise.all([computers.refetch(), placeRefetch()]); }, [computers, placeRefetch, allPages]);
  const lifecycle = useLifecycleOps(reload);
  const programOps = useProgramOps();

  // Page 1 is the page's own read (the proofs and pressBefore read it). It is the whole list when it is a short page and
  // its own answer's pagination names no later page (`onePage`). Otherwise the rows the walk read are added after it,
  // each computer once, so a realm of more than one page shows, searches and links every computer the walk has read.
  const page1 = computers.data;
  const onePage = page1 !== undefined && pressBefore(page1) !== undefined;
  const list = useMemo(() => {
    if (!page1 || !allPages.rows || onePage) return page1;
    const ids = new Set(page1.map((c) => c.id));
    const later = (allPages.rows as unknown as Computer[]).filter((c) => !ids.has(c.id));
    return later.length ? [...page1, ...later] : page1;
  }, [page1, allPages.rows, onePage]);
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
  const every = useEveryComputer(view === 'servers' && inRealm && ownAccount);
  const everyone = inRealm ? every.rows : whole ? list : undefined;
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
    select(namedHandle, { replace: true, keepScroll: true });
  }, [sel, namedHandle, byTail, wantAlias, wantTake, select, setWantAlias, setWantTake]);
  // Each server by its own name, else its place (a paid plan's server is never named by the machine it runs on).
  const serverOptions = useMemo(() => serverFilterOptions(list, place.data, t('fact.server')), [list, place.data, t]);
  // Free or paid: the computer's server among the servers (by id, else by name); unknown until they load.
  const planOf = useMemo(() => (c: Computer) => {
    const row = serverOf(c, place.data);
    return row ? row.free ? 'free' : 'paid' : undefined;
  }, [place.data]);

  const openOverlay = (o: Overlay) => setOverlay(o);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  // The account's default (parts/DefaultSwitch.tsx): Delete on a live default is never the plain delete. The owner's,
  // in a sign-in session under All realms, is the guided delete, mounted once per opening (`n` keys it); anywhere else,
  // or while whose it is is not known, its menu entry is off with why and the handler does nothing.
  const gateOf = useDeleteGate(shownProjects);
  const openings = useRef(0);
  const openGuided = useCallback((c: Computer, refused?: string) => setOverlay({ kind: 'defaultDelete', c, n: ++openings.current, ...(refused ? { refused } : {}) }), []);
  const openDelete = useCallback((c: Computer) => setOverlay({ kind: 'delete', c, guided: true }), []);

  // A start, stop or restart of this computer out or held: no lifecycle press acts and no confirm opens, from any entry
  // point (head, menu, tab actions, page keys); the controls say why (menu.lifecycleWait).
  const lifecycleOut = (c: Computer | undefined | null): boolean => !!c && (lifecycle.ops[c.id]?.kind === 'busy' || lifecycle.ops[c.id]?.kind === 'pending');
  // The one eligibility rule of a lifecycle change on a row: its state and this sign-in's rights allow it (allowedOps)
  // and no start, stop or restart of it is out or held. Single presses, bulk admission, bulk membership and an open
  // confirm all read it, so a hold that arrives while a confirm is open drops its row (or closes it).
  const canRun = (c: Computer, op: Op): boolean => allowedOps(c, caps).includes(op) && !lifecycleOut(c);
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
      case 'makeCurrent':
        // At once, without a question: nothing on a computer changes and the way back is the same press. Only for a
        // computer the list still holds. No toast after it: the result shows where the action was (the detail's Current
        // computer, the row's Current chip, the top bar).
        if (c.id !== currentId && liveOf(c) && chooseComputer(c)) setSaid(t('said.current', { name: c.name }));
        break;
      case 'openTerminal': {
        const u = programUrl(c, 'terminal');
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
    if (fit.length > 0) setBulk({ op, ids: new Set(fit.map((c) => c.id)), clear });
  };
  const bulkRows = bulk ? (list ?? []).filter((c) => bulk.ids.has(c.id) && canRun(c, bulk.op)) : [];
  const bulkStale = bulk !== null && bulkRows.length !== bulk.ids.size;
  useEffect(() => {
    if (bulkStale) setBulk(null);
  }, [bulkStale]);
  // A one-computer confirm (Stop, Restart) acts on the live row: one that left the list, or whose state or rights no
  // longer allow the change, closes it.
  // Before the first list read the opened row stands (nothing to compare it with yet).
  const liveOf = (c: Computer) => (list ? list.find((x) => x.id === c.id) : c);
  const stopOp = overlay?.kind === 'stop' || overlay?.kind === 'restart' ? overlay.kind : null;
  const stopRow = stopOp && overlay && 'c' in overlay && overlay.c ? liveOf(overlay.c) : undefined;
  const stopFor = stopOp && stopRow && canRun(stopRow, stopOp) ? stopRow : null;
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
    if (allows(caps, 'create')) setOverlay({ kind: 'create' });
  }, [wantNew, setWantNew, caps]);
  useEffect(() => {
    if (wantGet === undefined) return;
    setWantGet(undefined, { replace: true });
    if (allows(caps, 'create')) setOverlay({ kind: 'create' });
  }, [wantGet, setWantGet, caps]);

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
    { key: 'n', label: t('key.new'), run: () => setOverlay({ kind: 'create' }), enabled: allows(caps, 'create') },
    {
      key: 'Escape',
      label: t('key.back'),
      enabled: !!selected,
      run: () => {
        if (!selected) return;
        const handle = selOf(selected);
        select(undefined);
        // A terminal has no frames and no document (the list-and-detail layout gives the row its focus back there).
        if (hostEnv().browserPage === true) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${handle}"]`)?.focus());
      },
    },
    { key: 's', label: t('key.start'), run: () => selected && start && onAction(selected, start), enabled: !!selected && !!start && !lifecycleOut(selected) },
    { key: 'x', label: t('key.stop'), run: () => selected && onAction(selected, 'stop'), enabled: !!selected && ops.includes('stop') && !lifecycleOut(selected) },
    { key: 't', label: t('key.terminal'), run: () => selected && onAction(selected, 'openTerminal'), enabled: !!selected && !!programUrl(selected, 'terminal') },
    // No copy key: a page key has no kit way to copy. The menus' Copy terminal URL copies the link (its item copies on
    // its own, then calls onAction, so onAction never copies).
  ]);

  const agentFacts = useAgentScopeFacts(null);
  const hint = <AgentHint page="computers" facts={agentFacts} />;
  // Computers | Servers | Projects: the kit's view tabs under the subtitle, in every layout the page draws.
  const views = useViewSwitch(view, chooseView);
  const header: PageHeaderProps = {
    title: t('title'),
    subtitle: view === 'computers' ? t('subtitle') : t(`subtitle.${view}`),
    actions: hint,
    // The page's one primary: the floating button at phone width; with a detail open it turns secondary.
    ...(allows(caps, 'create') && !noComputers
      ? sel === undefined
        ? { primary: { label: t('action.get'), icon: 'plus' as const, onPress: () => openOverlay({ kind: 'create' }) } }
        : {
            actions: (
              <>
                {hint}
                <Button variant="secondary" icon="plus" onPress={() => openOverlay({ kind: 'create' })}>{t('action.get')}</Button>
              </>
            ),
          }
      : {}),
  };

  const overlays = (
    <>
      <span className={SR_ONLY} role="status">{said}</span>{/* spoken result of Switch to this computer, which answers in place with no toast */}
      <CreateDrawer
        isOpen={overlay?.kind === 'create'}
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
        startFrom={overlay?.kind === 'create' ? overlay.from : undefined}
        projectsBusy={projects.isFetching}
        projectsError={projects.isError ? (projects.error ?? true) : undefined}
        // Resolves with the read (joining one in flight): Get a computer judges a project made there by it.
        onProjectsRetry={() => projects.refetch({ cancelRefetch: false })}
        onNewProject={(from) => openOverlay({ kind: 'newProject', from })}
        onClose={closeOverlay}
        onDone={() => void reload()}
      />
      {/* New project from Get computer: back to Get computer after (the same copy, when it was copying), which reads the new list. */}
      <ProjectDrawer isOpen={overlay?.kind === 'newProject'} project={null} projects={projects.data} onClose={() => openOverlay({ kind: 'create', from: overlay?.kind === 'newProject' ? overlay.from : undefined })} onDone={() => void projects.refetch()} />
      {/* New project from Copy: back to the same computer's Copy after, which reads the new list. */}
      <ProjectDrawer isOpen={overlay?.kind === 'copyNewProject'} project={null} projects={projects.data} onClose={() => (overlay?.kind === 'copyNewProject' ? openOverlay({ kind: 'copy', c: overlay.c }) : closeOverlay())} onDone={() => void projects.refetch()} />
      <StopConfirm c={stopFor} op={overlay?.kind === 'restart' ? 'restart' : 'stop'} onClose={closeOverlay} onConfirm={(c) => void lifecycle.run(c, overlay?.kind === 'restart' ? 'restart' : 'stop')} />
      <ConfirmDialog overlayId="computers-view-confirm-dialog"
        isOpen={bulk !== null}
        onOpenChange={(o) => !o && setBulk(null)}
        title={bulk ? t(`bulk.${bulk.op}.title`, { count: bulkRows.length }) : ''}
        body={t('bulk.body')}
        confirmIcon={bulk?.op === 'stop' ? 'stop' : 'reload'}
        confirmLabel={bulk ? t(`menu.${bulk.op}`) : ''}
        onConfirm={() => {
          if (bulk) {
            for (const c of bulkRows) void lifecycle.run(c, bulk.op);
            bulk.clear();
          }
          setBulk(null);
        }}
      />
      <RenameDialog c={overlay?.kind === 'rename' ? overlay.c : null} onClose={closeOverlay} onDone={() => void reload()} />
      <ColourDialog c={overlay?.kind === 'colour' ? overlay.c : null} onClose={closeOverlay} onDone={() => void reload()} />
      {/* One delete dialog for the page: a project's Computers tab opens it for an expired computer too (expired: the base
          host's delete). Keyed by that, so a mount never switches its change. */}
      <DeleteComputer key={overlay?.kind === 'delete' && overlay.expired ? 'expired' : 'live'} c={overlay?.kind === 'delete' ? overlay.c : null} expired={overlay?.kind === 'delete' && overlay.expired === true} onClose={closeOverlay} onDone={() => { select(undefined); void reload(); }} onStale={() => void reload()}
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
          {...(allows(caps, 'create') ? { onGet: () => openOverlay({ kind: 'create' }) } : {})}
        />
      ) : null}
      <SshDrawer c={overlay?.kind === 'ssh' ? overlay.c : null} onClose={closeOverlay} onDone={() => void reload()} />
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
      <CopyDrawer c={overlay?.kind === 'copy' ? overlay.c : null} projects={everyProject.rows} projectsMore={everyProject.more} projectsError={projects.isError ? (projects.error ?? true) : undefined} projectsBusy={projects.isFetching} onProjectsRetry={() => void projects.refetch()} servers={placeShown} serversError={place.isError} serverError={place.error} onServersRetry={() => void placeRefetch()} onClose={closeOverlay} onDone={() => void reload()} onNewProject={overlay?.kind === 'copy' ? () => openOverlay({ kind: 'copyNewProject', c: overlay.c }) : undefined} />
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
      <MakingNote computers={list} />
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
  const tableRoot = (tableHeader: PageHeaderProps, body: ReactNode, extra: { notice?: 'held' | 'outside'; strip?: boolean } = {}) => (
    <>
      <TablePage
        faq={{ items }}
        header={tableHeader}
        views={views}
        notice={extra.notice === 'held' ? heldDeletes : extra.notice === 'outside' ? <Band>{t('proj.outsideNote')}</Band> : undefined}
        stats={extra.strip && list && list.length > 0 ? <StatStrip computers={list} servers={servers.data} /> : undefined}
        arrangement={tableArr}
        blocks={{ notice: extra.notice === 'outside' ? 'computers.projects-note' : 'computers.held', stats: 'computers.stats', children: TABLE_BLOCK[view], faq: 'computers.faq' }}
      >
        {body}
      </TablePage>
      {overlays}
    </>
  );

  const zero = (
    <ZeroState onDone={() => void reload()} onCreate={allows(caps, 'create') ? () => openOverlay({ kind: 'create' }) : undefined} onImport={allows(caps, 'realms') ? () => openOverlay({ kind: 'import' }) : undefined} realmCount={realms.data?.length ?? 0} />
  );
  // An account with no server at all: Servers and Projects have nothing to list, and say what Computers says.
  const noServer = noComputers && ownAccount && !setup.isError && isNoServer(setup.data?.kind) && !setup.data?.preparing && servers.data?.length === 0 && !servers.isError
    && !subs.isError && !!subs.data && !subs.data.settling && !subs.data.failed && !subs.data.more && subs.data.items.length === 0;
  const zeroIn = <ZeroWrap><HeldRedeem />{zero}</ZeroWrap>;

  if (view === 'projects') {
    // Once read, the card stays through a re-read (projectsLoading is true again then): a half-typed code is kept.
    const zeroHere = noServer && !projects.isPending && !projectsError && shownProjects?.length === 0;
    // The header keeps the title (the switch is the page's view tabs); its primary is New project, never Get a computer. A note about
    // projects outside the realm goes in the page's notice slot, never flush against the table.
    const outside = shownProjects?.some((p) => p.outside) ?? false;
    return tableRoot(
      { title: header.title, subtitle: header.subtitle, actions: hint, ...(canNewProject && !zeroHere ? { primary: { label: t('proj.new'), icon: 'plus' as const, onPress: () => setNewProject(true) } } : {}) },
      <ProjectsView
        projects={projectsLoading && (shownProjects?.length ?? 0) === 0 ? undefined : shownProjects}
        computers={list}
        everyone={everyone}
        realms={realms.data}
        loading={projectsLoading}
        error={projectsError}
        onRetry={retryProjects}
        newOpen={newProject}
        onNewClose={() => setNewProject(false)}
        onDeleteExpired={(c) => openOverlay({ kind: 'delete', c, expired: true })}
        zero={zeroHere ? zeroIn : undefined}
      />,
      { notice: outside ? 'outside' : undefined },
    );
  }

  if (view === 'servers') {
    return tableRoot(
      out.has.market && !noServer ? { ...header, primary: { label: t('srv.market'), onPress: () => out.market() } } : header,
      <ServersView servers={servers.data} subs={subs.data} subsError={subs.error} computers={list} read={howRead} everyone={everyone} sure={sure} known={{ computers: !computers.isError, subs: !subs.isError }} loading={servers.isPending} error={servers.error} onRetry={() => (void servers.refetch(), subs.refetch(), retryList(), every.retry())} zero={noServer ? zeroIn : undefined} />,
    );
  }

  // The list's switches and actions sit in its toolbar while there is room and in the view menu when it is tight
  // (ComputersList adds Ask the Agent, at every width: the kit folds it into the view menu when the toolbar is tight).
  const canExplainAll = canAccess && list !== undefined && list.length > 0;
  const toolbarActions: ToolbarAction[] = [
    { id: 'usage', label: t('usage.show'), selected: usageOn, onSelectedChange: setUsageOn },
  ];
  // One Refresh in the toolbar (the kit's, at the end): while usage shows it reads the usage again too, so the toolbar has
  // no second reload icon of its own.
  const refreshList = () => { retryList(); if (usageOn) void usage.refetch(); };

  if (noComputers) {
    return tableRoot(
      header,
      <ZeroWrap>{zero}</ZeroWrap>,
      { notice: 'held' },
    );
  }

  const listEl = (
    <ComputersList
      computers={list}
      projects={shownProjects}
      realms={realms.data}
      caps={caps}
      currentId={currentId}
      loading={computers.isPending}
      error={listError}
      onRetry={retryList}
      onRefresh={refreshList}
      ops={lifecycle.ops}
      usage={usageOn ? usage.data : undefined}
      usageOn={usageOn}
      servers={serverOptions}
      planOf={place.data ? planOf : undefined}
      serverFor={(c: Computer) => serverOf(c, place.data)}
      onAction={onAction}
      onBulk={onBulk}
      toolbarActions={sel === undefined && !narrow ? toolbarActions : undefined}
      explainAll={sel === undefined && canExplainAll}
      usageFilter={sel === undefined && narrow ? { on: usageOn, onChange: setUsageOn } : undefined}
      empty={
        <EmptyState
          icon="computer"
          picture={<Drawing art={artComputerNone} />}
          title={t('empty.title')}
          body={t('empty.body')}
          action={allows(caps, 'create') ? <Button icon="plus" onPress={() => openOverlay({ kind: 'create' })}>{t('action.get')}</Button> : undefined}
        />
      }
    />
  );

  if (sel === undefined) {
    return tableRoot(header, listEl, { strip: true, notice: 'held' });
  }

  // The item screen's blocks (computers/item), named in `blocks`: a block the theme's arrangement leaves out is not
  // drawn; FULL draws every one, as before. The header always draws, as on the table screens.
  const itemArr = arrangement.screen('computers', 'item');
  return (
    <>
      <ListDetailPage
        storageKey="computers"
        listWidth={288}
        faq={{ items }}
        header={header}
        // On a phone with a computer open, only "< Computers" leads back (as Programs): no page tabs above it.
        views={narrow ? undefined : views}
        banner={heldDeletes}
        list={listEl}
        arrangement={itemArr}
        blocks={{ banner: 'computers.held', list: 'computers.list', faq: 'computers.faq' }}
        detail={
          selected ? (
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
          ) : pick.length > 0 ? (
            <PickComputer computers={pick} partial={!readToEnd && !waiting} serverFor={(c) => serverOf(c, place.data)} />
          ) : listRead && !named && absence !== 'loading' ? (
            // A failed later page carries its Details fold here too: the one-pane layout hides the list's band.
            <EmptyState
              icon={absence === 'gone' ? 'warn' : 'info'}
              title={absence === 'gone' ? t('detail.gone') : t('detail.notListed')}
              body={absence === 'gone' ? t('detail.goneBody') : absence === 'failed' ? <>{t('detail.listFailed')}{listError ? <> <ErrorDetails error={listError} mode="button" /></> : null}</> : t('detail.notListedBody')}
              action={<Button onPress={absence === 'gone' ? () => select(undefined) : retryList}>{absence === 'gone' ? t('detail.back') : t('detail.readAgain')}</Button>}
            />
          ) : null
        }
      />
      {overlays}
    </>
  );
}

export { ErrorState, OutcomeBanner };
