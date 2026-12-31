// The Apps section of Programs (?tab=apps): the apps opened on demand on this computer, with Details as the inspector.
// Starting one is "Run a program" (run/RunWindow, ?win=run), which Programs mounts beside this list. The host gives the
// page header and its view bar (its tabs, kit `views`); this section owns the list below them.
//
// URL keys carry an "app" prefix (appq, appf, appsort, apppage, appsel) so they never mix with the Running
// programs tab's own keys.
import type { Target } from '@core';
import {
  Button,
  CellLines,
  DataTable,
  EmptyState,
  ListDetailPage,
  MarkCell,
  PixelSign,
  RowNote,
  When,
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
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { LIVE, useFixtureBoard } from '../data';
import { links } from '../links';
import { type OpenApp, OPEN_FILTERS, heldOpen, marked, openMatches } from '../logic';
import { boardOffer } from '../parts/board';
import { Inspector, InspectorFooter, headHasAccent } from '../parts/Inspector';
import { isOpening, refresh } from '../parts/live';
import { ops } from '../parts/ops';
import strings from '../strings.en.json';
import { TONE, launchOf, opensWord, shortState } from '../parts/words';
import { AppsDialogs } from './Dialogs';
import { AppMark } from './LaunchList';
import { signOfApp } from '../../programs/look/signs';
import { useApps } from './useApps';

const openCol = createColumnHelper<OpenApp>();
/** The Action column's width until its controls are measured (useRowPrimaryWidth: null before the fonts are ready): the
 *  kit's default column floor. A first paint before the fonts load may cut a long action; a measured one never. */
const ACTION_FLOOR = 120;
/** URL key prefix of the section's list (see the file comment). */
const APP_PARAM = 'app';
const APP_SEL = `${APP_PARAM}sel`;

const NO_HEADER: PageHeaderProps = { title: '' };

export interface AppsSectionProps {
  /** A host without a lead of its own gives the kit's page header. */
  header?: PageHeaderProps;
  /** The host's frame around the list of opened apps: its lead with the tabs, and what it offers to open. `open`: an app is
   *  open beside it; `quiet`: that app carries the accent. With it no header is drawn. */
  frame?: (list: ReactNode, open: boolean, quiet: boolean) => ReactNode;
  className?: string | undefined;
  /** The host's tab bar (kit view bar), under the header; hidden with the list while a detail owns a one-pane screen. */
  views?: PageViews;
  /** The computer (undefined: the current one). */
  target?: Target | null | undefined;
}

import { hrefFor, RowPrimary, useRowPrimaryWidth } from './RowPrimary';

export { hrefFor };

/** Show opened apps and the launcher for the computer selected in Programs. */
export function AppsSection({ header = NO_HEADER, frame, className, views, target }: AppsSectionProps) {
  // The theme's arrangement of Programs' Apps tab (programs, apps/main): the list (apps-list) and the open app's footer
  // (apps-footer) are blocks it may leave out; the Inspector is hand-written. FULL draws both, as before.
  const appsArr = usePageArrangement('programs').screen('apps', 'main');  const [selected, select] = useSelection(APP_SEL);
  const go = useGo();
  const filesLink = usePageLink('files');
  const showFind = (q?: string) => go(links.find(q ?? ''));
  const a = useApps({
    target,
    nav: {
      selected,
      select,
      // A launch (or the row that holds it back) is selected in the list.
      onListed: (key) => select(key),
      onHeld: (key) => select(key),
      showFind,
      // See open apps, from a row, the open app or Recent: the list, with only the apps open now.
      showOpen: () => {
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
  const [windowName, setWindowName] = useSearchParam('win');
  const takeWindow = useCallback(() => setWindowName(undefined, { replace: true, keepScroll: true }), [setWindowName]);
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
        cell: (c) => {
          const sign = signOfApp(c.row.original.name);
          return sign ? <PixelSign name={sign} size={24} /> : <AppMark name={c.row.original.name} id={c.row.original.catalogId} agent={c.row.original.agent} />;
        },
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
      ...(stoppable ? [{ id: 'stop', label: t('menu.stop'), icon: 'stop' as const, opens: true, onAction: () => a.setStopping(r) }] : []),
      // Restart for every running app: the API restarts any app it started. Its words promise a new code only to an
      // app that asks for one. A Files launch restarts only through its plan and never while held; without its plan it
      // offers Open again from Files instead.
      ...(running && marked(r) && !r.planned
        ? filesLink ? [{ id: 'files', label: t('act.files'), icon: 'files' as const, onAction: () => a.act(r, 'files') }] : []
        : running && !(marked(r) && heldOpen(r)) ? [{ id: 'restart', label: r.asksCode ? t('act.restart') : t('menu.restart'), icon: 'reload' as const, onAction: () => void a.restart(r) }] : []),
      '-',
      // A leftover terminal's row: the entry is its Remove (it closes that terminal first, useApps).
      { id: 'forget', label: heldOpen(r) ? t('menu.dismiss') : LIVE && snap.runs.get(r.key)?.left ? t('act.remove') : t('menu.forget'), icon: 'trash', tone: 'danger', ...(heldOpen(r) ? { opens: true } : {}), onAction: () => a.askForget(r) },
    ];
  };

  const launchButton = (
    <Button variant={frame ?'secondary' : 'primary'} icon="plus" onPress={() => showFind()}>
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
      {...(frame ? { fill: false } : {})}
      empty={<EmptyState icon="apps" title={t('empty.open.title')} body={t('empty.open.body')} size="sm" action={launchButton} />}
    />
  );

  const current = selected ? rows.find((r) => r.key === selected) : undefined;
  // A link may ask a question about a row. Never route it through act or askForget,
  // which can also open a program or forget an entry without a question.
  const landing = useRef({ cid: a.cid, selected, windowName });
  useEffect(() => {
    if (landing.current.windowName !== windowName) landing.current = { cid: a.cid, selected, windowName };
    if (windowName !== 'app-stop' && windowName !== 'app-dismiss') return;
    if (opened.isPending && !current) return;
    takeWindow();
    if (!current || landing.current.cid !== a.cid || landing.current.selected !== selected) return;
    if (windowName === 'app-stop' && stoppableOf(current)) a.setStopping(current);
    if (windowName === 'app-dismiss' && heldOpen(current)) a.setDismissing(current);
  }, [a, current, opened.isPending, selected, stoppableOf, takeWindow, windowName]);
  const patchOf = current ? snap.patches.get(current.key) : undefined;
  const asIs = current ? launchOf(current, rows) : null;
  // With no app open the detail offers no See open apps either (RowPrimary's rule).
  const cv = asIs?.primary === 'apps' && a.seeOpen === null ? { ...asIs, primary: null } : asIs;
  const note = current ? a.noteOf(current) : undefined;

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
        {...(className ? { className } : {})}
        {...(frame ? {} : { header: pageHeader })}
        {...(views ? { views, viewsBelongToList: true } : {})}
        list={frame ? frame(list, selected !== undefined, detailAccent) : list}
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
      <AppsDialogs a={a} />
    </>
  );
}
