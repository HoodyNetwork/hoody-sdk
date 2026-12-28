// The Apps section of Programs (?tab=apps): the apps opened on demand on this computer, with Details as the
// inspector, and "Open an app" in a drawer: a picker (launch/pick.ts). A press on a row (or Enter) opens it at once;
// Space only picks it, and the footer's one primary, Open app, then opens the pick (the reason line names it, or says why
// it cannot open). From
// GitHub is a step with Back, and Options replaces the drawer with its own Back. The host gives the page header and its
// view bar (its tabs, kit `views`); this section owns the list below them.
//
// URL keys carry an "app" prefix (appq, appf, appsort, apppage, appsel) so they never mix with the Running
// programs tab's own keys; `launch=1` (+ `launchq`) is the drawer open with words typed in.
import type { Target } from '@core';
import {
  Button,
  CellLines,
  ComputerMark,
  DataTable,
  Drawer,
  EmptyState,
  ListDetailPage,
  MarkCell,
  RowNote,
  When,
  Stack,
  StatusPill,
  createColumnHelper,
  useDataView,
  usePageArrangement,
  useSearchParam,
  useGo,
  usePageLink,
  useSelection,
  useStrings,
  type MenuEntry,
  type PageHeaderProps,
  type PageViews,
} from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { agentById } from '../agents';
import { LIVE, useFixtureBoard, useLaunchComputer } from '../data';
import { GH_PARAM, LAUNCH_PARAM, LAUNCH_Q } from '../links';
import { type OpenApp, OPEN_FILTERS, heldOpen, marked, openMatches } from '../logic';
import { boardOffer } from '../parts/board';
import { Inspector, InspectorFooter, headHasAccent } from '../parts/Inspector';
import { isOpening, refresh } from '../parts/live';
import { ops } from '../parts/ops';
import strings from '../strings.en.json';
import { ACTION_KEY, TONE, launchOf, opensWord, shortState } from '../parts/words';
import { AppsDialogs } from './Dialogs';
import { FindPane, type FindView } from './FindPane';
import { AppMark } from './LaunchList';
import { type DrawnPart, type LaunchPick, type PickHost, openable } from './pick';
import { useApps } from './useApps';

const openCol = createColumnHelper<OpenApp>();
/** The Action column's width until its controls are measured (useRowPrimaryWidth: null before the fonts are ready): the
 *  kit's default column floor. A first paint before the fonts load may cut a long action; a measured one never. */
const ACTION_FLOOR = 120;
/** URL key prefix of the section's list (see the file comment). */
const APP_PARAM = 'app';
const APP_SEL = `${APP_PARAM}sel`;

export interface AppsSectionProps {
  header: PageHeaderProps;
  /** The host's tab bar (kit view bar), under the header; hidden with the list while a detail owns a one-pane screen. */
  views?: PageViews;
  /** The computer (undefined: the current one). */
  target?: Target | null | undefined;
  /** The host's line to its other way to start something, on top of the launcher (not on its steps). */
  otherWay?: ReactNode;
  /** The words the launcher opens with, and every change of them: the host keeps them in memory while its other form
   *  shows. '' once the person closed the launcher. */
  words?: string;
  onWords?: (q: string) => void;
}

import { cellActionOf, hrefFor, LINK_ACTIONS, RowPrimary, useRowPrimaryWidth } from './RowPrimary';

export { hrefFor };

function LaunchSubtitle({ target }: Pick<AppsSectionProps, 'target'>) {
  const t = useStrings(strings);
  const computer = useLaunchComputer(target).data;
  return (
    <>
      <ComputerMark color={computer?.color} />
      {t('launch.subtitle', { computer: computer?.name || t('launch.thisComputer') })}
    </>
  );
}

/** Show opened apps and the launcher for the computer selected in Programs. */
export function AppsSection({ header, views, target, otherWay, words, onWords }: AppsSectionProps) {
  // The theme's arrangement of Programs' Apps tab (programs, apps/main): the list (apps-list) and the open app's footer
  // (apps-footer) are blocks it may leave out; the Inspector is hand-written. FULL draws both, as before.
  const appsArr = usePageArrangement('programs').screen('apps', 'main');
  const [selected, select] = useSelection(APP_SEL);
  const [launchParam, setLaunch] = useSearchParam(LAUNCH_PARAM);
  // The words typed into Find live here, never in the URL (they can hold a secret). A link's launchq opens Find
  // with them (first render included) and is taken out of the address at once, in the same history entry.
  const [launchQ, setLaunchQ] = useSearchParam(LAUNCH_Q);
  const [findQ, setFindQState] = useState(launchQ === undefined ? (words ?? '') : String(launchQ));
  const setFindQ = useCallback((q: string) => {
    setFindQState(q);
    onWords?.(q);
  }, [onWords]);
  useEffect(() => {
    if (!launchQ) return;
    setFindQ(String(launchQ));
    setLaunchQ(undefined, { replace: true });
  }, [launchQ, setLaunchQ, setFindQ]);
  const launching = launchParam === '1';
  // From GitHub's Ready step (`gh=`): a program or repository, never typed words (links.ts GH_PARAM).
  const [ghParam, setGh] = useSearchParam(GH_PARAM);
  const gh = ghParam === undefined || ghParam === '' ? undefined : String(ghParam);
  const go = useGo();
  const filesLink = usePageLink('files');
  // The drawer's picker: Find an app or the From GitHub step, and the row picked (none when the drawer opens).
  const [findView, setFindView] = useState<FindView>('find');
  const [pick, setPick] = useState<LaunchPick | null>(null);
  const runPick = useRef<((p: LaunchPick) => void) | null>(null);
  const showFind = (q?: string) => {
    setFindQ(q ?? '');
    setFindView('find');
    setPick(null);
    setLaunch('1');
  };
  const closeFind = () => {
    setLaunch(undefined, { replace: true });
    setGh(undefined, { replace: true });
    setFindQ('');
    setFindView('find');
    setPick(null);
  };
  // A drawer closed without closeFind (the browser's Back) opens again on Find an app with nothing picked.
  useEffect(() => {
    if (launching) return;
    setFindView('find');
    setPick(null);
  }, [launching]);
  const a = useApps({
    target,
    nav: {
      selected,
      // Recent's Switch to it must reveal the list behind the drawer.
      select: (key, options) => {
        if (launching) closeFind();
        select(key, options);
      },
      // A launch (or the row that holds it back) is selected in the list, and the drawer closes.
      onListed: (key) => {
        closeFind();
        select(key);
      },
      onHeld: (key) => {
        closeFind();
        select(key);
      },
      showFind,
      // See open apps, from a row, the open app or Recent: the list, with only the apps open now.
      showOpen: () => {
        if (launching) closeFind();
        if (selected) select(undefined, { replace: true });
        view.clearAll();
        view.setFilter('f', { kind: 'single', value: 'running' });
      },
      // Open again from Files: Files on this computer (the file's folder is never stored).
      openFiles: () => {
        if (filesLink) go(filesLink.href);
      },
    },
  });
  const { t, rows, snap, opened, live } = a;
  // The pick holds only while its row is drawn and its computer is the one shown (pick.ts): the lists report what they
  // draw, the footer and the press read the pick through that, and a pick whose row went is dropped.
  const [drawn, setDrawn] = useState<Partial<Record<DrawnPart, readonly string[]>>>({});
  const onDrawn = useCallback((part: DrawnPart, keys: readonly string[]) => {
    setDrawn((d) => (JSON.stringify(d[part] ?? []) === JSON.stringify(keys) ? d : { ...d, [part]: keys }));
  }, []);
  const drawnLive = useRef(drawn);
  drawnLive.current = drawn;
  const cidLive = useRef(a.cid);
  cidLive.current = a.cid;
  const isDrawn = (d: typeof drawn, k: string) => Object.values(d).some((x) => x.includes(k));
  const shownPick = pick && pick.cid === a.cid && isDrawn(drawn, pick.key) ? pick : null;
  useEffect(() => {
    if (pick && !shownPick) setPick(null);
  }, [pick, shownPick]);
  const pickHost: PickHost = {
    picked: shownPick?.key,
    chosen: shownPick,
    // A new pick belongs to the computer shown now; a pick carried on (its row changed) keeps its own.
    onPick: (p) => setPick(p ? { ...p, cid: 'cid' in p ? p.cid : cidLive.current } : null),
    run: runPick,
    onDrawn,
    canRun: (p) => ('cid' in p ? p.cid : cidLive.current) === cidLive.current && isDrawn(drawnLive.current, p.key),
  };
  // Put on Board only where this Hub serves the Board itself (a classic Hub link cannot add a tile): kit
  // followPagePath's rule, and the add link is always a place under /board.
  const boardLink = usePageLink('board');
  /** Put on Board for a row (parts/board.ts): its Board link, the place the Board refuses, or null when it has no place. */
  const fxBoard = useFixtureBoard();
  const boardOf = (r: OpenApp) => (boardLink?.kind !== 'hub' ? null : LIVE ? boardOffer(r, snap.runs.get(r.key), live.target, isOpening(r.key)) : (fxBoard[r.key] ?? null));

  // A row's note shows in its inspector, which the action that set it selects; the row keeps its own action (RowPrimary),
  // so its recovery is never hidden and no sentence is cut to fit a cell.
  // The Action column is as wide as the widest action any row can show (every RowPrimary label in this language), as a
  // fixed px width, the column's kit floor: on the default 120 floor a 139 px "Open display" would
  // run past its cell under the row's ⋯ (axe target-size). Fixed from the words, never the
  // rows, so loaded data moves no drop or list switch. The width is the real controls' own:
  // kit Buttons drawn as RowPrimary draws them, in a probe beside the list, so the case, the
  // tracking and the face (a fallback face for another script, a font that loads late) are theirs, not a canvas guess.
  const { width: measured, probe } = useRowPrimaryWidth(t);
  const actionWidth = measured ?? ACTION_FLOOR;
  const columns = useMemo(
    () => [
      // A list row (a phone): the mark beside both lines, the name and its state, then one quiet line (where it opens and
      // since when) that ends in the row's own action, at the same place in every row.
      openCol.display({
        id: 'lead',
        header: t('col.name'),
        meta: { list: 'lead', listWraps: true, table: false },
        cell: (c) => <AppMark name={c.row.original.name} id={c.row.original.catalogId} agent={c.row.original.agent} />,
      }),
      openCol.display({
        id: 'title',
        header: t('col.name'),
        meta: { list: 'primary', listWraps: true, table: false },
        cell: (c) => c.row.original.name,
      }),
      openCol.accessor((r) => r.name, {
        id: 'name',
        header: t('col.name'),
        meta: { pinned: true, list: false, wraps: true, minWidth: 200 },
        cell: (c) => (
          <MarkCell weight="strong" mark={<AppMark name={c.getValue()} id={c.row.original.catalogId} agent={c.row.original.agent} />}>
            <CellLines>
              {c.getValue()}
              <RowNote>{c.row.original.source}</RowNote>
            </CellLines>
          </MarkCell>
        ),
      }),
      openCol.accessor((r) => r.state, {
        id: 'state',
        header: t('col.state'),
        meta: { width: '160px', list: 'status' },
        cell: (c) => {
          const v = launchOf(c.row.original, rows);
          return (
            <StatusPill tone={TONE[v.tone]} dot>
              {shortState(t, v.key)}
            </StatusPill>
          );
        },
      }),
      openCol.accessor((r) => r.opensIn, { id: 'opens', header: t('col.opens'), meta: { width: '110px', priority: 2, list: false }, cell: (c) => opensWord(t, c.row.original.opensIn) }),
      openCol.display({
        id: 'started',
        header: t('insp.started'),
        meta: { width: '208px', priority: 3, list: false },
        cell: (c) => <When at={c.row.original.startedAt} />,
      }),
      openCol.display({
        id: 'line',
        header: t('col.opens'),
        meta: { list: 'meta', listFill: true, table: false },
        cell: (c) => (
          <RowNote cut>
            {opensWord(t, c.row.original.opensIn)} · <When at={c.row.original.startedAt} />
          </RowNote>
        ),
      }),
      // Priority 1: the row's own action is the last column to drop (Opens and State go first), so a table never draws
      // a row without its recovery. In a list it ends the quiet line.
      openCol.display({ id: 'action', header: t('col.action'), meta: { width: `${actionWidth}px`, priority: 1, list: 'meta' }, cell: (c) => <RowPrimary a={a} r={c.row.original} /> }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- actions go through a.latest
    [t, rows, snap.patches, actionWidth],
  );

  const filters = useMemo(
    () => [
      {
        id: 'f',
        label: t('filter.state'),
        display: 'segmented' as const,
        value: (r: OpenApp) => OPEN_FILTERS.filter((f) => openMatches(r, f)),
        options: OPEN_FILTERS.map((f) => ({ value: f, label: t(`filter.${f}` as 'filter.running') })),
      },
    ],
    [t],
  );
  const view = useDataView<OpenApp>({
    // Keep rows undefined while loading or failed with no cached rows so filter segments omit 0 counts until known.
    rows: rows.length === 0 && (opened.isPending || opened.error) ? undefined : rows,
    columns,
    getRowId: (r) => r.key,
    search: (r) => [r.name, r.app ?? ''],
    filters,
    param: APP_PARAM,
    // 50 rows a page, like programs: an Open list seldom passes it, and a long one stays quick to scan.
    pageSize: 50,
    isLoading: opened.isPending && rows.length === 0,
    error: rows.length === 0 ? opened.error : undefined,
  });
  // Live: Stop and Restart need the core's handle (a launch not yet admitted has none)…
  const runningOf = (r: OpenApp): boolean =>
    (r.state === 'running' || r.state === 'ready' || r.state === 'started' || r.state === 'unknown') && (!LIVE || snap.runs.has(r.key)) && (snap.patches.get(r.key)?.busy ?? 'check') === 'check';
  // A record naming another launch is checked only, never stopped.
  const stoppableOf = (r: OpenApp): boolean => runningOf(r) && r.code !== 'foreign_record';
  const rowMenu = (r: OpenApp): MenuEntry[] => {
    // Live: Stop and Restart need the core's handle (a launch not yet admitted has none).
    // ... and not while another action of the row runs.
    const running = runningOf(r);
    const stoppable = stoppableOf(r);
    const board = boardOf(r);
    return [
      { id: 'details', label: t('act.details'), icon: 'info', onAction: () => select(r.key) },
      // Put on Board for every launch with a place; a place the Board refuses stays listed, disabled, with why.
      ...(board && 'refused' in board
        ? [{ id: 'board', label: t('act.board'), icon: 'board' as const, isDisabled: true, disabledReason: t('board.cantTile'), onAction: () => {} }]
        : board
          ? [{ id: 'board', label: t('act.board'), icon: 'board' as const, onAction: () => go(board.to) }]
          : []),
      ...(stoppable ? [{ id: 'stop', label: t('menu.stop'), icon: 'stop' as const, onAction: () => a.setStopping(r) }] : []),
      // Restart for every running app: the API restarts any app it started. Its words promise a new code only to an
      // app that asks for one. A Files launch restarts only through its plan and never while held; without its plan it
      // offers Open again from Files instead.
      ...(running && marked(r) && !r.planned
        ? filesLink ? [{ id: 'files', label: t('act.files'), icon: 'files' as const, onAction: () => a.act(r, 'files') }] : []
        : running && !(marked(r) && heldOpen(r)) ? [{ id: 'restart', label: r.asksCode ? t('act.restart') : t('menu.restart'), icon: 'reload' as const, onAction: () => void a.restart(r) }] : []),
      '-',
      // A leftover terminal's row: the entry is its Remove (it closes that terminal first, useApps).
      { id: 'forget', label: heldOpen(r) ? t('menu.dismiss') : LIVE && snap.runs.get(r.key)?.left ? t('act.remove') : t('menu.forget'), icon: 'trash', tone: 'danger', onAction: () => a.askForget(r) },
    ];
  };

  const launchButton = (
    <Button variant="primary" icon="plus" onPress={() => showFind()}>
      {t('launch.action')}
    </Button>
  );

  const list = (
    <DataTable
      label={t('tab.open')}
      view={view}
      search={t('search')}
      noMatch={t('nomatch.title')}
      columns={columns}
      error={rows.length === 0 ? opened.error : null}
      onRetry={() => void opened.refetch()}
      // Reload: live, every listed launch of this computer is read back; on fixtures the list is read again.
      onRefresh={() => (LIVE ? refresh(live, false) : void opened.refetch())}
      countLabel={(count) => t('count', { count })}
      onRowAction={(r) => select(r.key)}
      activeId={selected}
      actions={rowMenu}
      noViewMenu
      empty={<EmptyState icon="apps" title={t('empty.open.title')} body={t('empty.open.body')} size="sm" action={launchButton} />}
    />
  );

  const current = selected ? rows.find((r) => r.key === selected) : undefined;
  const patchOf = current ? snap.patches.get(current.key) : undefined;
  const asIs = current ? launchOf(current, rows) : null;
  // With no app open the detail offers no See open apps either (RowPrimary's rule).
  const cv = asIs?.primary === 'apps' && a.seeOpen === null ? { ...asIs, primary: null } : asIs;
  const note = current ? a.noteOf(current) : undefined;

  // The drawer's footer: one primary, Open app, that opens the pick, named in the reason line; off, with why, until a row
  // that can open is picked. An app opened recently opens its place (the app, its terminal, its screen, its address);
  // its other next step (Check again, Try again…) is in its row menu, and the reason line says so.
  const tl = useStrings(strings);
  const ghStep = findView === 'github' || gh !== undefined;
  const pickRow = shownPick?.kind === 'recent' ? rows.find((x) => x.key === shownPick.app) : undefined;
  const pickAct = pickRow ? cellActionOf(pickRow, launchOf(pickRow, rows), a.seeOpen) : null;
  const pickName = !shownPick ? '' : shownPick.kind === 'item' ? shownPick.item.name : shownPick.kind === 'coding' ? (agentById(shownPick.id)?.name ?? '') : (pickRow?.name ?? '');
  const canOpen = !shownPick ? false : shownPick.kind === 'item' ? openable(shownPick.item) : shownPick.kind === 'coding' ? true : pickAct !== null && LINK_ACTIONS.has(pickAct);
  const pickReason =
    !shownPick || (shownPick.kind === 'recent' && !pickRow)
      ? tl('pick.none')
      : canOpen
        ? tl('pick.picked', { name: pickName })
        : shownPick.kind === 'item'
          ? tl('pick.cant', { name: pickName })
          : pickAct
            ? tl('pick.inMenu', { action: tl(ACTION_KEY[pickAct] as 'act.open') })
            : tl('pick.notYet', { name: pickName });
  const backToFind = () => {
    setFindView('find');
    setGh(undefined, { replace: true });
  };

  // One accent on the screen: the empty list offers Open an app itself, so the header leaves it out; an open detail
  // with its own accent (Open) turns the header's into a plain button, still one press away.
  const emptyOffers = rows.length === 0 && !opened.isPending && !opened.error;
  const curHref = current && cv?.primary ? hrefFor(current, cv.primary) : undefined;
  const detailAccent = current !== undefined && cv !== null && headHasAccent(current, cv, curHref);
  const { primary: _hostPrimary, ...plainHeader } = header;
  const pageHeader: PageHeaderProps = emptyOffers
    ? plainHeader
    : detailAccent
      ? { ...plainHeader, actions: <>{header.actions}<Button icon="plus" onPress={() => showFind()}>{t('launch.action')}</Button></> }
      : { ...header, primary: { label: t('launch.action'), icon: 'plus', onPress: () => showFind() } };

  return (
    <>
      {/* The Action column's measure (useRowPrimaryWidth): hidden, inert, out of flow, in the page beside the list. */}
      {probe}
      <ListDetailPage
        mode="side"
        inspectorWidth={440}
        storageKey="apps"
        selectionParam={APP_SEL}
        header={pageHeader}
        {...(views ? { views, viewsBelongToList: true } : {})}
        list={list}
        arrangement={appsArr}
        blocks={{ list: 'programs.apps-list', detailFooter: 'programs.apps-footer' }}
        // The open app's one primary (Open, Check again…) in the detail's sticky footer; none when it would draw no button.
        detailFooter={current && cv && detailAccent ? <InspectorFooter app={current} v={cv} href={curHref} busy={patchOf?.busy} onPrimary={() => cv.primary && a.act(current, cv.primary)} /> : undefined}
        detail={
          selected === undefined ? null : current && cv ? (
            <Inspector
              app={current}
              onLaunch={() => showFind()}
              v={cv}
              accessCode={patchOf?.accessCode}
              busy={patchOf?.busy}
              note={note ? t(`note.${note}` as 'note.held') : undefined}
              href={curHref}
              board={boardOf(current)}
              onCheck={() => void a.check(current)}
              onRestart={() => void a.restart(current)}
              onRetry={cv.tone === 'bad' && cv.more.includes('openAgain') ? () => a.act(current, 'openAgain') : undefined}
              held={heldOpen(current)}
              onForget={() => a.askForget(current)}
              onStop={stoppableOf(current) ? () => a.setStopping(current) : undefined}
              leftover={LIVE && snap.runs.get(current.key)?.left === true}
              onCodeGone={() => ops.unset(current.key, 'accessCode')}
            />
          ) : (
            <EmptyState icon="not-found" title={t('detail.notFound')} size="sm" />
          )
        }
      />
      {/* One drawer at a time (kit): Options from Open an app replaces it, and its Back returns to it. */}
      <Drawer
        overlayId="apps-launch"
        resizeKey="apps-launch"
        isOpen={launching && !a.options}
        onOpenChange={(o) => !o && closeFind()}
        title={tl('launch.title')}
        subtitle={launching && !a.options ? <LaunchSubtitle target={target} /> : undefined}
        reasonIcon={canOpen ? 'check' : 'info'}
        size="md"
        // From GitHub is a step: its Back returns to Find an app, and its own steps carry their actions.
        onBack={ghStep ? backToFind : undefined}
        backLabel={ghStep ? tl('pick.back') : undefined}
        reason={ghStep || !shownPick ? undefined : pickReason}
        primary={
          ghStep || !shownPick ? undefined : (
            <Button variant="primary" icon="play" isDisabled={!canOpen} disabledReason={canOpen ? undefined : pickReason} onPress={() => shownPick && pickHost.canRun(shownPick) && runPick.current?.(shownPick)}>
              {t('pick.open')}
            </Button>
          )
        }
      >
        {launching && !a.options ? (
          <Stack gap={4}>
            {ghStep ? null : otherWay}
            <FindPane
              a={a}
              target={target}
              initialQ={findQ}
              onQuery={setFindQ}
              gh={gh}
              onGh={(k, o) => setGh(k, o)}
              view={ghStep ? 'github' : 'find'}
              onView={setFindView}
              pick={pickHost}
            />
          </Stack>
        ) : null}
      </Drawer>
      <AppsDialogs a={a} {...(launching ? { optionsBack: () => a.setOptions(null) } : {})} />
    </>
  );
}
