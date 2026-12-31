// Open an app, shared by Programs' drawer (variant 'table'), the Board's Add a tile panel
// (variant 'list') and Files' Open an app here (the Board panel with `cwd`). The subtitle names the computer.
// The embedded launcher switches between Find an app and From GitHub (GitHubPane). Find an app has one
// search and one Category menu. Below FIND_MIN letters it shows sections: what was opened recently on
// this computer, the coding agents, the ready-to-install apps by category, Install from GitHub, and where else a typed name is
// looked for. From FIND_MIN letters every source is searched and the results are grouped by where they come from.
// Each row has Open as its one inline action and Options in its ⋯ menu (std row actions); Open goes
// through the launcher's one send (useApps). As Programs' picker (`pick`, the drawer) the mode leaves the body for the
// drawer (From GitHub is a step with the drawer's Back): a press on a row or Enter opens it at once; Space only picks it
// (one pick across the lists), and the drawer's one primary opens the pick; no
// row draws Open, Options stays in its ⋯ menu. Category sits beside search. The results have Search sources and
// Refresh results above the list, Show hidden and From GitHub below it. The words typed are this pane's
// own (not the URL): the pane lives in places whose URLs it must not touch. The search (its pause after typing, the
// catalogue, the sources and their warming retries) is mounted only in Find an app; the words stay here, so the way
// back from From GitHub finds them.
// A host that draws the parts as section cards (`cards`, the Board's Add a tile) chooses the mode itself and is
// search-first: with nothing typed it shows the coding agents and Install from GitHub only; the catalogue's entries
// show for typed words alone, and the sources' chips stand in a card after the results.
import { hostEnv, maskAddress, reachOf, type Target } from '@core';
import {
  ActionMenu,
  AnatomySection,
  Button,
  CardGrid,
  PickCard,
  Popover,
  SignText,
  CardScope,
  Dialog,
  Facts,
  EmptyState,
  ErrorState,
  IconButton,
  SearchField,
  Switch,
  SectionGroup,
  Row,
  RowNote,
  SegmentedControl,
  Skeleton,
  StatusPill,
  TextButton,
  UnreachableState,
  createColumnHelper,
  matchesSearch,
  openOutside,
  useContainerNarrow,
  useDataView,
  useShellData,
  useStrings,
  type RowActionEntry,
  type TableGroup,
} from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AGENTS } from '../agents';
import { CATEGORIES, CATEGORY_OPTIONS, categoryKeeps, categoryOf, type CategoryOption } from '../categories';
import { useCatalog, useFind, useLaunchComputer } from '../data';
import { FIND_MIN, availability, type FindResult, type FindSource, type Item, findNote, findView } from '../logic';
import { SourceStrip } from '../parts/SourceStrip';
import s from '../parts/parts.module.css';
import { type T, launchOf, opensWord, sourceWord } from '../parts/words';
import strings from '../strings.en.json';
import { GitHubPane } from '../github/GitHubPane';
import { AgentsPane } from './AgentsPane';
import { BoardAppsCards } from './BoardApps';
import type { Placement } from './placement';
import { findOutcome } from './findOutcome';
import { type LaunchPick, type PickHost, itemKey, openable, useDrawn } from './pick';
import { AppMark, LaunchEnd, LaunchList, cardMark } from './LaunchList';
import { RECENT_MAX, RecentSection } from './RecentSection';
import { LINK_ACTIONS, cellActionOf, hrefFor } from './RowPrimary';
import type { Apps } from './useApps';
import type { LauncherCards } from './AppLauncher';
import l from './launch.module.css';

const findCol = createColumnHelper<Item>();
const NONE: readonly Item[] = [];
/** How long typing pauses before the catalogue and the sources are asked. */
export const FIND_DEBOUNCE_MS = 300;
const nowhere = () => undefined;
/** Rows the compact list adds per "Show more". */
const LIST_STEP = 50;

export interface FindPaneProps {
  a: Apps;
  /** The computer searched (undefined: the current one). */
  target?: Target | null | undefined;
  /** The words typed in when the pane opens. */
  initialQ?: string;
  variant?: 'table' | 'list';
  /** The words as typed (the host may keep them, so Back from Options finds them again). */
  onQuery?: (q: string) => void;
  /** Find an app or From GitHub (the host keeps it, so Back from a launch finds the same mode). */
  view?: FindView;
  onView?: (v: FindView) => void;
  /** Launch an app here: the folder every Open runs in (the subtitle says so). */
  cwd?: string | undefined;
  /** From GitHub's Ready step (`gh=`, links.ts GH_PARAM), when the host keeps it in the URL: a key opens From GitHub on
   *  it; leaving From GitHub drops it. */
  gh?: string | undefined;
  onGh?: (key: string | undefined, o?: { replace?: boolean }) => void;
  /** False: the host draws the search field (the Board's Add a program step, one field over its own rows and the apps)
   *  and gives the words as `initialQ`; the pane draws none. */
  search?: boolean;
  cards?: LauncherCards | undefined;
  /** The tiles' "Choose options before opening", kept by the host (it outlives the pane while Options is shown). */
  optionsFirst?: boolean;
  onOptionsFirst?: (on: boolean) => void;
  /** With `cards`: an app that runs already goes to its place at once. */
  onPlaced?: ((at: Placement, key: string) => void) | undefined;
  /** Programs' drawer: the pane is a picker (launch/pick.ts). The drawer draws the From GitHub step's Back and the
   *  primary; give `view` and `onView` with it. */
  pick?: PickHost | undefined;
}

/** The pane's mode: find an app (search, sections, results), or install a GitHub repository. */
export type FindView = 'find' | 'github';

/** Source for Details and for compact search results without group headings. */
const whereOf = (t: T, i: Item, computer: string): string => (i.type === 'starter' ? t('src.catalogue') : sourceWord(t, i.provider, computer));

export { openable };

/** A result's group from FIND_MIN letters: on this computer, a Hoody app, or a source that downloads it first. */
type ResultGroup = 'installed' | 'hoody' | 'other';
const resultGroupOf = (i: Item): ResultGroup => {
  const v = availability(i);
  return v === 'installed' ? 'installed' : v === 'ready' || v === 'unavailable' ? 'hoody' : 'other';
};

/** The coding agents whose name or program the words name (the four agents are matched by name, never searched),
 *  with the kit's own word match (every word, any order, accents and case folded). */
const agentsNamed = (q: string): string[] => AGENTS.filter((x) => matchesSearch([x.name, x.exe], q)).map((x) => x.id);

export function FindPane({ a, target, initialQ = '', variant = 'table', onQuery, view: viewIn, onView, cwd, gh, onGh, search = true, cards, optionsFirst, onOptionsFirst, onPlaced, pick }: FindPaneProps) {
  const t = useStrings(strings);
  const [viewOwn, setViewOwn] = useState<FindView>('find');
  // A host that shows the parts as cards chooses the mode itself (its own tabs).
  const shown: FindView = cards ? (cards.show === 'github' ? 'github' : 'find') : onGh && gh ? 'github' : (viewIn ?? viewOwn);
  const setShown = (v: FindView) => {
    setViewOwn(v);
    onView?.(v);
    if (v !== 'github' && onGh && gh) onGh(undefined);
  };
  // A key opened From GitHub: it stays the mode once the key is gone (Library takes the key out of the address).
  // A host that keeps the mode (`onView`) is told too, so its Back and its footer follow.
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  useEffect(() => {
    if (!onGh || !gh) return;
    setViewOwn('github');
    onViewRef.current?.('github');
  }, [gh, onGh]);
  const [q, setQState] = useState(initialQ);
  const setQ = (v: string) => {
    setQState(v);
    onQuery?.(v);
  };
  // Words given from outside while open ("Choose a version" searches the app's name) replace the typed ones.
  useEffect(() => {
    setQState(initialQ);
  }, [initialQ]);
  const [category, setCategory] = useState<CategoryOption>('all');
  const computer = useLaunchComputer(target).data ?? null;
  // The name in the list of computers: known at once, and the one of the computer picked in this window.
  const listed = useShellData().computers.find((c) => c.id === target?.container.id)?.name;
  const name = listed || computer?.name || t('launch.thisComputer');
  // A host with its own field supplies the current words directly, so ReadyFind can reject stale results.
  const find = (
    <ReadyFind onPlaced={onPlaced} a={a} target={target} variant={variant} search={search} q={search ? q : initialQ} setQ={setQ} optionsFirst={optionsFirst} onOptionsFirst={onOptionsFirst} category={category} setCategory={setCategory} computer={name} onGitHub={() => (cards?.toGitHub ? cards.toGitHub() : setShown('github'))} cards={cards} pick={cards ? undefined : pick} />
  );

  return (
    <div className={cards ? (shown === 'github' ? l.hosted : l.bare) : variant === 'list' ? `${l.find} ${l.findList}` : l.find}>
      {cards || pick ? null : <p className={l.subtitle}>
        <SignText sign={{ computer: computer?.color }}>
          {t('launch.subtitle', { computer: name })}
          {cwd ? ` ${t('launch.subtitleHere', { folder: cwd })}` : ''}
        </SignText>
      </p>}
      {cards || pick ? null : <SegmentedControl<FindView>
        label={t('launch.mode')}
        items={[{ id: 'find', label: t('launch.mode.find') }, { id: 'github', label: t('gh.tab') }]}
        value={shown}
        onChange={setShown}
        fullWidth
      />}
      {/* layout.explainGap counts this pane's older texts in AppLauncher.tsx: no wrapper hides them from the rule any more. */}
      {shown === 'github' ? (
        <GitHubPane a={a} target={target} {...(onGh ? { ready: gh, onReady: onGh } : {})} compact={!!cards} {...(cards?.onGhText ? { text: cards.ghText ?? '', onText: cards.onGhText, onLibraryCount: cards.onLibraryCount } : {})} />
      ) : (
        cards ? find : <CardScope panelSections>{find}</CardScope>
      )}
    </div>
  );
}

interface ReadyFindProps {
  a: Apps;
  target: Target | null | undefined;
  variant: 'table' | 'list';
  /** Draw the search field (false: the host has it, FindPaneProps.search). */
  search: boolean;
  q: string;
  setQ: (v: string) => void;
  category: CategoryOption;
  setCategory: (c: CategoryOption) => void;
  /** The computer's name as the subtitle says it. */
  computer: string;
  onGitHub: () => void;
  cards?: LauncherCards | undefined;
  optionsFirst?: boolean | undefined;
  onOptionsFirst?: ((on: boolean) => void) | undefined;
  onPlaced: FindPaneProps['onPlaced'];
  pick?: PickHost | undefined;
}

/** Search and catalogue headings already identify available starters and installed programs.
 *  Keep exceptions on the row as plain words (none asks for anything, so none has a dot); source names live in meta. */
function rowSignal(t: T, i: Item, installed: ReadonlySet<string>): string | null {
  if (!i.runnable) return t('row.notApp');
  if (i.unsure) return t('row.maybe');
  if (i.type !== 'starter') return null;
  if (!i.ready) return t('row.unavailable');
  const onComputer = i.installed || installed.has(i.id.toLowerCase()) || installed.has(i.name.toLowerCase());
  return onComputer ? t('avail.installed') : null;
}

function ReadyFind({ a: raw, target, variant, search, q, setQ, category, setCategory, computer, onGitHub, cards, optionsFirst, onOptionsFirst, onPlaced, pick }: ReadyFindProps) {
  const t = useStrings(strings);
  const [showAll, setShowAll] = useState(false);
  // The tiles view: a press shows the app's Options before it opens (one switch for the whole kind, no control per
  // tile). The host keeps it (it outlives this part while Options is shown); without one it lasts as long as this part.
  const [optOwn, setOptOwn] = useState(false);
  const optFirst = optionsFirst ?? optOwn;
  const setOptFirst = onOptionsFirst ?? setOptOwn;
  // The sources and the catalogue are asked once typing pauses (the box follows each key); words kept from before
  // are asked at once.
  const [qSent, setQSent] = useState(q);
  useEffect(() => {
    const id = setTimeout(() => setQSent(q), FIND_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [q]);
  // The results answer the words they were asked for: while the field holds other words (the pause before they are
  // asked), nothing on them opens. Every Open, Options and launch of this part goes through `a.latest` (the table's
  // row actions, the list's buttons and menus, the cards, the host's Enter), so the check sits there, read at the press.
  const asked = useRef(true);
  asked.current = qSent === q;
  const a = useMemo(() => ({ ...raw, latest: heldWhileStale(raw.latest, asked) }), [raw]);
  // The picker (Programs' drawer): what a pick opens, through this part's `a`, so a result opens only for the words it
  // answers. An agent opens through its pane (its program is looked for first); an app opened recently opens its place
  // (the app, its terminal, its screen or its address) in a new tab, as its row's link did.
  const agentOpen = useRef<((id: string) => void) | null>(null);
  // A found app opens as the list draws it now, never as it was when picked: a row that went (folded into its installed
  // copy, a source's new answer, a failed read) opens nothing. Any pick opens only while the drawer still draws its row.
  const listNow = useRef<readonly Item[]>([]);
  const runPick = (p: LaunchPick) => {
    if (pick && !pick.canRun(p)) return;
    if (p.kind === 'item') {
      const i = listNow.current.find((x) => itemKey(x) === p.key);
      if (i && openable(i)) a.latest.current.open(i);
      return;
    }
    if (p.kind === 'coding') {
      agentOpen.current?.(p.id);
      return;
    }
    // An app opened recently opens its place only; its other next step is in its row menu (RecentSection).
    const r = a.rows.find((x) => x.key === p.app);
    const act = r ? cellActionOf(r, launchOf(r, a.rows), a.seeOpen) : null;
    const href = r && act && LINK_ACTIONS.has(act) ? hrefFor(r, act) : undefined;
    // A program's address holds its computer's ids: a terminal that cannot open it shows the mask, never the address.
    if (href) openOutside(href, { shownAs: maskAddress(href) });
  };
  if (pick) pick.run.current = runPick;
  const catalog = useCatalog(qSent, target);
  const { find, retry } = useFind(qSent, target);
  const starters = useMemo(() => catalog.data ?? [], [catalog.data]);
  const fv = useMemo(() => findView(q, starters, find ?? {}, { all: showAll, pending: catalog.isPending }), [q, starters, find, showAll, catalog.isPending]);
  const list = useMemo(() => fv.list.filter((i) => categoryKeeps(category, i)), [fv.list, category]);
  const long = q.trim().length >= FIND_MIN;
  // The found apps a picker table draws now: none while the catalogue is read or failed (its state stands in the
  // table's place), or when the category leaves the table out.
  const drawsFound = !!pick && variant === 'table' && (long
    ? category !== 'agents' && !(catalog.error && !find) && !(catalog.isPending && !find)
    : category !== 'installed' && category !== 'agents' && !catalog.error && !catalog.isPending);
  const [folded, setFolded] = useState<string[]>([]);
  const groupOf = long ? resultGroupOf : (i: Item) => categoryOf(i.id);
  const drawnList = useMemo(() => drawsFound
    ? list.filter((i) => !folded.includes(long ? resultGroupOf(i) : categoryOf(i.id)))
    : NONE, [drawsFound, list, folded, long]);
  listNow.current = drawnList;
  useDrawn(pick, 'find', useMemo(() => drawnList.map(itemKey), [drawnList]));
  const note = find ? findNote(fv) : null;
  // The compact list shows LIST_STEP rows at a time; "Show more" reaches the rest. New words start over.
  const [cap, setCap] = useState(LIST_STEP);
  // The compact list's scroll cue (MoreBelow): drawn as this pane's last child, so it sticks to the bottom edge of
  // whatever scrolls the pane, wherever the list sits among the sections above it.
  const [below, setBelow] = useState(false);
  useEffect(() => {
    setCap(LIST_STEP);
  }, [q]);
  // A pick belongs to the list it was made in: new words, another category or the hidden rows shown start with none.
  const onPick = useRef(pick?.onPick);
  onPick.current = pick?.onPick;
  const chosen = pick?.chosen;
  const dropped = useRef<typeof chosen>(undefined);
  useEffect(() => {
    setFolded([]);
    dropped.current = chosen;
    onPick.current?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the pick as it was when the list changed
  }, [q, category, showAll]);
  // A found app's pick follows its row: a row that changed is picked as it is now (on the computer it was picked on). One
  // the table no longer draws is dropped by the drawer (pick.ts), so Open app is off until the next pick.
  useEffect(() => {
    // Just dropped above, in this same pass: its row in the new list does not bring it back.
    if (chosen?.kind !== 'item' || chosen === dropped.current) return;
    const now = drawnList.find((x) => itemKey(x) === chosen.key);
    if (now && now !== chosen.item) onPick.current?.({ ...chosen, item: now });
  }, [drawnList, chosen]);
  const [detailKey, setDetailKey] = useState<string>();
  // Resolve catalogue links against the displayed results only, never from a typed command.
  const landing = useRef({ cid: a.cid, q });
  useEffect(() => {
    const name = pick?.windowName;
    if (!name || !/^(details|options|share)-starter:/.test(name)) return;
    if (catalog.isPending) return;
    pick?.takeWindow?.();
    if (landing.current.cid !== a.cid || landing.current.q !== q || qSent !== q) return;
    const item = drawnList.find((i) => i.type === 'starter' && itemKey(i) === name.slice(name.indexOf('-') + 1));
    if (!item) return;
    if (name.startsWith('details-')) setDetailKey(itemKey(item));
    else if (openable(item) && name.startsWith('options-')) a.latest.current.setOptions(item);
    else if (openable(item) && a.needsShare(item)) a.setShare({ item, o: {} });
  }, [a, catalog.isPending, drawnList, pick, q, qSent]);
  const detail = detailKey ? drawnList.find((i) => itemKey(i) === detailKey) : undefined;
  const picker = !!pick;
  const latest = a.latest;
  // findView folds an installed program into a matching catalogue entry. Only the system
  // search for these words can confirm that exception to "Ready to install".
  const system = find?.system;
  const installed = useMemo(() => new Set(
    system?.state === 'done' ? system.rows
      .filter((r) => r.provider === 'system' && r.runnable === true)
      .map((r) => r.title.toLowerCase()) : [],
  ), [system]);
  const itemRows = {
    pick,
    choice: (item: Item): LaunchPick => ({ kind: 'item', key: itemKey(item), item }),
    confirm: (_: Item, p: LaunchPick) => runPick(p),
    ...(pick ? { collapsedGroups: folded, onCollapsedGroupsChange: setFolded }
      : { onRowAction: (i: Item) => { if (openable(i)) a.latest.current.open(i); } }),
  };

  const columns = useMemo(
    () => [
      findCol.display({
        id: 'lead',
        header: t('col.name'),
        meta: { list: 'lead', table: false },
        cell: ({ row }) => <AppMark name={row.original.name} id={row.original.type === 'starter' ? row.original.id : undefined} agent={row.original.agent} />,
      }),
      findCol.accessor((i) => i.name, {
        id: 'name',
        header: t('col.name'),
        meta: { pinned: true, list: 'primary' },
        cell: ({ row }) => <bdi>{row.original.name}</bdi>,
      }),
      findCol.accessor((i) => whereOf(t, i, computer), {
        id: 'source',
        header: t('col.source'),
        meta: { width: '150px', priority: 2, list: 'status' },
        cell: ({ row }) => {
          const i = row.original;
          const state = rowSignal(t, i, installed);
          const signal = state ? <StatusPill plain>{state}</StatusPill> : null;
          return picker ? (
            <LaunchEnd name={i.name} items={[
              ...findActions(t, latest, i, true),
              { id: 'details', label: t('act.details'), icon: 'info', opens: true, onAction: () => setDetailKey(itemKey(i)) },
            ]}>
              {signal}
            </LaunchEnd>
          ) : signal;
        },
      }),
      findCol.accessor((i) => i.opensIn, {
        id: 'opens',
        header: t('col.opens'),
        meta: { priority: 2, list: 'meta', listFill: picker },
        cell: ({ row }) => {
          const i = row.original;
          const summary = [
            resultGroupOf(i) === 'other' ? whereOf(t, i, computer) : '',
            opensWord(t, i.opensIn),
            i.shares ? t('chip.shares') : i.description,
          ].filter(Boolean).join(' · ');
          return picker ? <bdi className={l.summary}>{summary}</bdi> : summary;
        },
      }),
    ],
    [t, latest, picker, installed, computer],
  );

  // The Find list is local (client mode), so the header sorts it. Its rows already answer `q` (the
  // sources searched for it, tags and paths included), so the view keeps every row. Its sort and page keys carry
  // a prefix: the place it is mounted in has its own.
  const view = useDataView<Item>({
    rows: list,
    columns,
    getRowId: itemKey,
    param: 'find',
    isLoading: catalog.isPending && !find,
  });
  const resultGroups = useMemo<TableGroup[]>(
    () => [
      { id: 'installed', label: t('cat.installed') },
      { id: 'hoody', label: t('src.catalogue') },
      { id: 'other', label: t('launch.group.other') },
    ],
    [t],
  );

  // The catalogue is the computer's run kit: no answer at all is the shared not-reachable state; any other
  // failure is worded from its facts (never "the Hub couldn't reach the server"). Shown while the sources search too.
  const catalogFailed = (size: 'sm' | 'compact') =>
    reachOf(catalog.error) === 'unreachable' ? (
      <UnreachableState size={size} onRetry={() => void catalog.refetch()} retrying={catalog.isFetching} error={catalog.error} />
    ) : (
      <ErrorState title={t('error.catalog.title')} onRetry={() => void catalog.refetch()} error={catalog.error} size={size} />
    );

  const outcome = findOutcome({ q, sent: qSent, searched: !!find, catalog: { failed: !!catalog.error, pending: catalog.isPending }, sources: fv.statuses });
  const empty =
    outcome === 'looking' ? (
      <EmptyState icon="search" title={t('find.looking')} size="sm" />
    ) : outcome === 'none' || outcome === 'unanswered' || outcome === 'partial' ? (
      // A place that did not answer was not searched, and a partial one gave only some of its list: "nothing" is
      // scoped to the places that answered; only 'none' says every place was searched.
      <EmptyState
        icon="search"
        title={t(outcome === 'none' ? 'find.noneTitle' : 'find.noneTitleIncomplete', { q })}
        body={t(outcome === 'none' ? 'find.noneBody' : outcome === 'unanswered' ? 'find.noneSomeFailed' : 'find.nonePartial')}
        size="sm"
      />
    ) : outcome === 'short' ? (
      // Below FIND_MIN only the catalogue is asked: never say the other places were searched.
      <EmptyState icon="search" title={t('find.shortTitle', { q: q.trim() })} body={t('find.shortBody', { min: FIND_MIN })} size="sm" />
    ) : (
      <EmptyState icon="apps" title={t('empty.catalog.title')} body={t('empty.catalog.body')} size="sm" />
    );

  // The Board panel's compact list (variant 'list'): LIST_STEP rows at a time, then "Show more", with its scroll cue.
  const compact = (items: readonly Item[]) => (
    <div className={l.results}>
      <p className={l.total}>{t('find.total', { count: items.length })}</p>
      <ul className={l.list} aria-label={t('tab.find')}>
        {items.slice(0, cap).map((i) => (
          <li key={`${i.type}:${i.id}`} className={l.row}>
            <span className={l.rowText}>
              <span className={l.rowName}>{i.name}</span>
              <span className={l.rowMeta}>
                {long ? <StatusPill wrap>{whereOf(t, i, computer)}</StatusPill> : null}
                {i.shares ? <StatusPill plain tip={t('chip.sharesTip')}>{t('chip.shares')}</StatusPill> : null}
                {!i.runnable ? t('row.notApp') : i.unsure ? t('row.maybe') : i.type === 'starter' && !i.ready ? t('row.unavailable') : opensWord(t, i.opensIn)}
              </span>
            </span>
            <RowActions a={a} i={i} />
          </li>
        ))}
      </ul>
      {items.length > cap ? (
        <Button size="sm" variant="ghost" literal onPress={() => setCap(cap + LIST_STEP)}>
          {t('find.more', { count: Math.min(LIST_STEP, items.length - cap) })}
        </Button>
      ) : null}
      <MoreBelow onBelow={setBelow} />
    </div>
  );

  const tools = useRef<HTMLDivElement>(null);
  const narrow = useContainerNarrow(510, tools);
  const categoryName = category === 'all' ? t('cat.any') : t(`cat.${category}`);
  const categoryMenu = (
    <ActionMenu
      label={t('cat.label')}
      trigger={
        <Button literal iconEnd="chevron-down" chip={false} aria-label={t('cat.current', { name: categoryName })}>
          {categoryName}
        </Button>
      }
      items={[{
        id: 'category', name: t('cat.label'), select: 'one', current: category,
        items: CATEGORY_OPTIONS.map((c) => ({
          id: c, label: t(`cat.${c}`), description: t(`cat.${c}.desc`), onAction: () => setCategory(c),
        })),
      }]}
    />
  );

  // The apps ready to install (the catalogue's starters the words and the category keep), by category.
  const starterGroups = useMemo<TableGroup[]>(() => CATEGORIES.map((c) => ({ id: c, label: t(`cat.${c}`) })), [t]);
  const byCategory = useMemo(() => CATEGORIES.flatMap((c) => list.filter((i) => categoryOf(i.id) === c)), [list]);
  const hoodyApps =
    catalog.error ? (
      catalogFailed('sm')
    ) : catalog.isPending ? null : list.length === 0 ? (
      empty
    ) : variant === 'list' ? (
      // The compact list keeps the category order; its group headings come with the list presentation.
      compact(byCategory)
    ) : (
      <LaunchList
        label={t('tab.find')}
        // The same view as the results table, so the header sort (kept in the URL) orders the rows inside each group.
        view={view}
        search={false}
        noViewMenu
        columns={columns}
        bare
        fill={false}
        onRefresh={() => void catalog.refetch()}
        groupBy={groupOf}
        groups={starterGroups}
        {...itemRows}
        actions={(i) => findActions(t, latest, i, picker)}
      />
    );

  const agentsFor = long ? agentsNamed(q) : undefined;
  const showAgents = (category === 'all' || category === 'agents' || category === 'installed') && (agentsFor === undefined || agentsFor.length > 0);
  const agents = showAgents ? (
    <div className={l.part}>
      <AnatomySection id="launch-agents" title={t('agents.tab')} info={t('agents.intro')} flush>
        <AgentsPane a={a} target={target} {...(agentsFor ? { only: agentsFor } : {})} {...(category === 'installed' ? { installedOnly: true } : {})} {...(pick ? { pick, openRef: agentOpen } : {})} />
      </AnatomySection>
    </div>
  ) : null;

  // The host's tabs show how many apps the words keep and how many were opened here.
  const agentN = agentsFor === undefined ? AGENTS.length : agentsFor.length;
  // For typed words the apps opened here that they name stand among the finds, so they count as well.
  const recentN = q.trim() ? Math.min(RECENT_MAX, a.rows.filter((r) => matchesSearch([r.name], q)).length) : 0;
  const countApps = (catalog.isPending ? 0 : list.length) + agentN + recentN;
  const countRecent = a.rows.length;
  // With nothing typed the list is the whole catalogue: what one press installs.
  const countReady = q.trim() || catalog.isPending || catalog.error ? null : starters.length;
  const onCounts = cards?.onCounts;
  useEffect(() => {
    onCounts?.({ apps: countApps, recent: countRecent, ready: countReady, outcome, q });
  }, [onCounts, countApps, countRecent, countReady, outcome, q]);

  if (cards) {
    const appCard = (i: Item) => (
      <PickCard
        title={i.name}
        mark={cardMark(cards, i.name, i.type === 'starter' ? i.id : undefined, i.agent)}
        end={!i.runnable ? undefined : <StatusPill><bdi className={s.appState}>{i.unsure ? t('row.maybe') : i.type === 'starter' && !i.ready ? t('row.unavailable') : opensWord(t, i.opensIn)}</bdi></StatusPill>}
        note={i.description || whereOf(t, i, computer)}
      />
    );
    const grid = (id: string, title: string, items: readonly Item[]) =>
      items.length === 0 ? null : (
        <AnatomySection key={id} id={id} title={t('cards.count', { title, count: items.length })}>
          <CardGrid className={cards.grid} label={title} items={items} keyOf={(i) => `${i.type}:${i.id}`} textOf={(i) => i.name} renderCard={appCard} onPick={(k) => { const i = items.find((x) => `${x.type}:${x.id}` === k); if (i && openable(i)) { if (optFirst) a.latest.current.setOptions(i); else a.latest.current.open(i); } }} />
        </AnatomySection>
      );
    const gh = [{ id: 'github' }];
    return (
      <>
        {cards.show !== 'apps' && (q.trim() || cards.show === 'recent') ? <RecentSection a={a} computer={computer} cards={cards} q={q} /> : null}
        {cards.show !== 'recent' ? (
          <>
            {/* `raw`: these tiles answer no typed words, so a press on one (or its later answer) is never held for them. */}
            {!target ? null : <BoardAppsCards hidden={q.trim() !== ''} a={raw} target={target} computer={computer} grid={cards.grid} card={cards.card} onShelf={cards.onShelf} asked={cards.asked} onInstall={cards.onInstall} onPlaced={onPlaced ?? nowhere}
              after={(shown) => <RecentSection a={a} computer={computer} cards={cards} but={shown} />} />}
            {q.trim() && agentN > 0 ? (
              <AnatomySection id="launch-agents" title={t('cards.count', { title: t('agents.tab'), count: agentN })}>
                <AgentsPane a={a} target={target} {...(agentsFor ? { only: agentsFor } : {})} cards={cards} />
              </AnatomySection>
            ) : null}
            {catalog.error ? catalogFailed('sm') : catalog.isPending && q.trim() ? <Skeleton rows={4} /> : null}
            {/* The catalogue is searched, never browsed here: its entries show only for typed words. */}
            {catalog.isPending || !q.trim() ? null : long
              ? resultGroups.map((g) => grid('launch-' + g.id, g.label, list.filter((i) => resultGroupOf(i) === g.id)))
              : grid('launch-hoody', t('launch.hoody'), list)}
            {/* Where the words were looked for, after what they found. */}
            {long && find ? (
              <AnatomySection id="launch-sources" title={t('src.strip')}>
                <div className={l.sources}><SourceStrip computer={computer} view={fv} showAll={showAll} onToggleAll={() => setShowAll(!showAll)} onRetry={(k) => retry(k)} /></div>
              </AnatomySection>
            ) : null}
            {catalog.isPending || !q.trim() || list.length === 0 ? null : (
              <AnatomySection id="launch-options" title={t('act.options')}>
                <Switch label={t('cards.optionsFirst')} description={t('cards.optionsFirst.hint')} isSelected={optFirst} onChange={setOptFirst} />
              </AnatomySection>
            )}
            {cards.show === 'apps' && !q.trim() ? (
              <AnatomySection id="launch-github" title={t('cards.other')}>
                <CardGrid className={cards.grid} label={t('cards.other')} items={gh} keyOf={(x) => x.id} textOf={() => t('cards.github.title')} onPick={onGitHub} renderCard={() => <PickCard title={t('cards.github.title')} mark={cards.mark('github')} note={t('launch.github.body', { computer })} />} />
              </AnatomySection>
            ) : null}
          </>
        ) : null}
      </>
    );
  }

  return (
    <>
      <div ref={tools} className={l.tools}>
        {search ? <SearchField className={l.search} label={t('launch.search')} placeholder={t(narrow ? 'launch.searchShort' : 'launch.search')} value={q} onChange={setQ} /> : null}
        {categoryMenu}
      </div>
      {!long ? (
        // GitHub never reports empty, so the group's first-use card is only its required fallback.
        <SectionGroup firstUse={{ title: t('launch.firstUse'), body: t('launch.footer'), action: 'none' }}>
          {category === 'all' || category === 'installed' ? <RecentSection a={a} computer={computer} {...(pick ? { pick, onRun: runPick } : {})} /> : null}
          {agents}
          {category !== 'installed' && category !== 'agents' ? (
            <div className={l.part}>
              <AnatomySection
                id="launch-hoody"
                flush
                title={t('launch.hoody')}
                info={t('avail.ready.tip')}
                // While the catalogue is read the section's own loading state shows; a failure keeps its worded state below.
                state={catalog.isPending && !catalog.error ? { kind: 'loading', rows: 4 } : { kind: 'ready' }}
              >
                <div className={l.grouped}>{hoodyApps}</div>
              </AnatomySection>
            </div>
          ) : null}
          {category === 'all' ? (
            <div className={l.part}>
              <AnatomySection
                id="launch-github"
                title={t('launch.github')}
                description={t('launch.github.body', { computer })}
                // In the picker the drawer's footer holds the one primary: this way out is a quiet link-styled button in the
                // section's body, so it stays in sight at every width (a header action folds into ⋯ on a phone).
                {...(pick ? {} : { actions: { primary: { id: 'launch-github-choose', label: t('launch.github.action'), onPress: onGitHub } } })}
              >
                {pick ? <TextButton onPress={onGitHub}>{t('launch.github.action')}</TextButton> : null}
              </AnatomySection>
            </div>
          ) : null}
          {/* Where else a typed name is looked for (Installed: how many letters start that search). */}
          {category !== 'agents' ? (
            <div className={l.part}>
              <AnatomySection
                id="launch-more"
                title={t('launch.more')}
                description={category === 'installed' ? t('launch.typeMore', { min: FIND_MIN, computer }) : t('launch.footer')}
              />
            </div>
          ) : null}
        </SectionGroup>
      ) : (
        <>
          {agents}
          {category === 'agents' ? null : catalog.error && !find ? (
            catalogFailed('sm')
          ) : (
            <>
              {catalog.error ? catalogFailed('compact') : null}
              {/* The picker folds the sources into one button in the list's toolbar; a list with no rows draws no toolbar, so
                  there the sources and their Try again stand above the empty list, as its words say. */}
              {find && (!pick || list.length === 0) ? <SourceStrip computer={computer} view={fv} showAll={showAll} onToggleAll={() => setShowAll(!showAll)} onRetry={(k) => retry(k)} {...(pick ? { toggle: false } : {})} /> : null}
              {/* Nothing found is said by the empty list below, with where it looked; the line above would repeat it. */}
              {note && note.key !== 'none' ? (
                <p className={s.note} role="status" /* reason: a one-line search hint above the list; the sources' outcomes live in SourceStrip */>
                  {t(`find.${note.key}` as 'find.none', { name: q })}
                </p>
              ) : null}
              {variant === 'table' ? (
                <>
                  {pick && list.length > 0 ? (
                    <Row justify="between" wrap>
                      <RowNote>{t('count', { count: list.length })}</RowNote>
                      <Row>
                        {find ? <SourcesButton computer={computer} openAsked={pick?.windowName === 'sources'} takeWindow={pick?.takeWindow} view={fv} showAll={showAll} onToggleAll={() => setShowAll(!showAll)} onRetry={(k) => retry(k)} /> : null}
                        <IconButton icon="reload" label={t('launch.refresh')} onPress={() => (find ? retry() : void catalog.refetch())} />
                      </Row>
                    </Row>
                  ) : null}
                  <LaunchList
                    bare={!!pick}
                    fill={false}
                    label={t('tab.find')}
                    view={view}
                    // The words go to the sources through the field above; the table adds no second search.
                    search={false}
                    columns={columns}
                    onRetry={() => void catalog.refetch()}
                    onRefresh={() => (find ? retry() : void catalog.refetch())}
                    countLabel={(count) => t('count', { count })}
                    {...itemRows}
                    actions={(i) => findActions(t, latest, i, picker)}
                    groupBy={groupOf}
                    groups={resultGroups}
                    noViewMenu
                    empty={empty}
                  />
                </>
              ) : catalog.isPending && !find ? (
                <Skeleton rows={4} />
              ) : list.length === 0 ? (
                empty
              ) : (
                compact(list)
              )}
            </>
          )}
          {pick ? (
            // The picker's ways out, under the list: the rows left out, and installing from GitHub.
            <Row gap={2} wrap>
              {category !== 'agents' && find && (fv.hidden > 0 || showAll) ? <HiddenToggle hidden={fv.hidden} showAll={showAll} onToggle={() => setShowAll(!showAll)} /> : null}
              <TextButton onPress={onGitHub}>{t('launch.github')}</TextButton>
            </Row>
          ) : null}
        </>
      )}
      {detail ? (
        <Dialog sign="apps" overlayId="apps-launch-details" title={detail.name} isOpen onOpenChange={() => setDetailKey(undefined)}
          body={detail.description || undefined} cancelLabel={t('launch.close')}>
          <Facts layout="spec" items={[
            { label: t('col.source'), value: whereOf(t, detail, computer) },
            { label: t('col.opens'), value: opensWord(t, detail.opensIn) },
            ...(detail.detail ? [{ label: t('act.details'), value: detail.detail }] : []),
            ...(detail.also.length ? [{ label: t('launch.also'), value: detail.also.map((k) => sourceWord(t, k as 'nix', computer)).join(', ') }] : []),
          ]} />
          {detail.shares ? <RowNote>{t('chip.sharesTip')}</RowNote> : null}
          {detail.type === 'starter' && !detail.ready ? <RowNote>{t('avail.unavailable.tip')}</RowNote> : null}
        </Dialog>
      ) : null}
      {below ? <span className={l.fade} data-more-below aria-hidden /> : null}
    </>
  );
}

/** The compact list's scroll cue: it marks the list's end and reports whether that end is out of view of the box that
 *  scrolls the list (the Board picker's popover or sheet; the window when nothing inside scrolls), so ReadyFind draws a
 *  fade on that box's bottom edge while rows or "Show more" sit below. Without IntersectionObserver there is no cue,
 *  and nothing else changes. */
function MoreBelow({ onBelow }: { onBelow: (below: boolean) => void }) {
  const end = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = end.current;
    // A terminal has no IntersectionObserver, and even `typeof` of it is a trap there: no cue, as in a browser
    // without one.
    if (!el || hostEnv().browserPage !== true || typeof IntersectionObserver === 'undefined') return;
    let box: HTMLElement | null = el.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    // The document's own scroller scrolls as the window does (its scroll events go to the document).
    const root = box && box !== document.scrollingElement && box !== document.body ? box : null;
    // Below only while the end is past the box's bottom edge: an end scrolled above its top (sections follow the list)
    // has nothing of the list left below. An end that moves from one side of the box to the other never intersects,
    // so the edge is read again on every scroll of the box and every size change of the box or of what holds the
    // list, not only when the observer sees it cross.
    const read = () => {
      // The box's scrollport: inside its border and any horizontal scrollbar, as the observer's root bounds.
      const bottom = root ? root.getBoundingClientRect().top + root.clientTop + root.clientHeight : window.innerHeight;
      onBelow(el.getBoundingClientRect().top >= bottom);
    };
    const io = new IntersectionObserver(read, { root });
    io.observe(el);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    if (ro && el.parentElement) ro.observe(el.parentElement);
    if (ro && root) ro.observe(root);
    const scroller: HTMLElement | Window = root ?? window;
    scroller.addEventListener('scroll', read, { passive: true });
    if (!root) window.addEventListener('resize', read);
    return () => {
      io.disconnect();
      ro?.disconnect();
      scroller.removeEventListener('scroll', read);
      if (!root) window.removeEventListener('resize', read);
      onBelow(false);
    };
  }, [onBelow]);
  return <span ref={end} className={l.end} data-list-end aria-hidden />;
}

/** The launcher's handlers as this part's results may use them: Open, Options and launch do nothing while `asked` is
 *  false (the words in the field are not the ones the results answer). Read at the press, never at render. */
function heldWhileStale(latest: Apps['latest'], asked: { readonly current: boolean }): Apps['latest'] {
  return {
    get current() {
      const l = latest.current;
      return {
        ...l,
        open: (...x: Parameters<typeof l.open>) => { if (asked.current) l.open(...x); },
        launch: async (...x: Parameters<typeof l.launch>) => { if (asked.current) await l.launch(...x); },
        setOptions: (...x: Parameters<typeof l.setOptions>) => { if (asked.current) l.setOptions(...x); },
      };
    },
  };
}

/** A Find row's actions (std row actions): Open inline, Options in the row's ⋯ menu; none for what cannot be opened
 *  from here (its Opens cell says why). In the picker the row has no Open: a press picks it and the footer opens it. */
function findActions(t: ReturnType<typeof useStrings<typeof strings>>, latest: Apps['latest'], i: Item, picker = false): RowActionEntry[] {
  if (!openable(i)) return [];
  return [
    ...(picker ? [] : [{ id: 'open', label: t('act.open'), inline: true, onAction: () => latest.current.open(i) }]),
    { id: 'options', label: t('act.options'), opens: true, onAction: () => latest.current.setOptions(i) },
  ];
}

/** The picker's search sources in one button (its one filter row never wraps): the popover lists every source with its
 *  count, zero included, or its state, and Try again for the ones that didn't answer. */
function SourcesButton({ computer, view, showAll, onToggleAll, onRetry, openAsked, takeWindow }: { computer: string; openAsked?: boolean; takeWindow?: () => void; view: FindResult; showAll: boolean; onToggleAll: () => void; onRetry: (kinds: FindSource[]) => void }) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(!!openAsked);
  useEffect(() => {
    if (openAsked) takeWindow?.();
  }, [openAsked, takeWindow]);
  const trouble = view.statuses.some((x) => x.state === 'failed' || x.state === 'warming');
  return (
    <Popover
      isOpen={open}
      onOpenChange={setOpen}
      label={t('src.strip')}
      title={t('src.strip')}
      width="lg"
      trigger={
        // A source that didn't answer or is getting ready marks the button; the popover says which.
        <Button size="toolbar" variant="secondary" iconEnd="chevron-down" {...(trouble ? { icon: 'warn' as const } : {})}>
          {t('src.strip')}
        </Button>
      }
    >
      <SourceStrip computer={computer} view={view} showAll={showAll} onToggleAll={onToggleAll} onRetry={onRetry} toggle={false} />
    </Popover>
  );
}

/** Show the libraries, plugins and data packages left out of the results, or hide them again. */
function HiddenToggle({ hidden, showAll, onToggle }: { hidden: number; showAll: boolean; onToggle: () => void }) {
  const t = useStrings(strings);
  return (
    <Button size="sm" variant="ghost" icon="eye" onPress={onToggle}>
      {showAll ? t('src.hidden.hide') : t('src.hidden.show', { count: hidden })}
    </Button>
  );
}

/** A compact list row's actions: the same two as a table row's, Open as its button and Options in its ⋯ menu. */
function RowActions({ a, i }: { a: Apps; i: Item }) {
  const t = useStrings(strings);
  if (!openable(i)) return null;
  return (
    <span className={s.actions}>
      <Button size="sm" variant="row" onPress={() => a.latest.current.open(i)}>
        {t('act.open')}
      </Button>
      <ActionMenu label={t('act.menu', { name: i.name })} about={{ name: i.name, sign: 'window' }} size="sm" items={[{ id: 'options', label: t('act.options'), opens: true, onAction: () => a.latest.current.setOptions(i) }]} />
    </span>
  );
}
