// Apps: the shelf. One field, the apps that open in one press, what was opened here, and the GitHub library; an app's own
// view, a GitHub program's view and the whole library stand at the same address (`?app=`, shelf/things.ts). Everything
// that opens, stops or checks an app goes through launch/useApps.ts, the launcher Programs and the Board use too.
// Old links keep their meaning: `sel` is an opened app, `q` (and `tab=find`) words in the field. The words never stay in
// the address: they can hold a secret.
import { hostEnv, useCurrentComputer } from '@core';
import { ComputerLink, ComputerRequired, ErrorState, Faq, LinkButton, SearchField, Skeleton, useGo, useIsPhone, usePageLink, usePageShortcuts, useSearchParam, useShellData, useStringParts, useStrings } from '@kit';
import { Area, Areas, Box, Boxes, CardRows, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import { ComputerPick, PlainPick, type PickComputer } from '@kit/pick';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppPitch } from './AppPitch';
import { AGENTS, agentBadge, type AgentBadge } from './agents';
import { useAgentSearch, useCatalog, useLaunchComputer } from './data';
import { pageFaq } from './faq';
import { GitHubPane } from './github/GitHubPane';
import { LibraryView, START, useLibrary, type Browse } from './github/Library';
import type { LibraryProgram } from './github/library';
import { AppsDialogs } from './launch/Dialogs';
import { useApps, type Apps } from './launch/useApps';
import { links } from './links.pure';
import { findView, heldOpen } from './logic';
import { useStoredBoards } from '../board/data';
import { holdPresses, pressedApp } from '../board/links';
import { useNewComputer } from '../computers/links';
import { tilePlace } from './launch/placed';
import { appOnBoard, boardsInOrder } from './onBoards';
import { copiesOf } from './shelf/copies';
import { AppLogo } from './shelf/AppLogo';
import { useAgentOpen } from './shelf/agentOpen';
import { AppView } from './shelf/AppView';
import { AllOpened } from './shelf/AllOpened';
import { TileList } from './shelf/TileFrame';
import { OpenedRows, canStop, thingOf } from './shelf/OpenedRows';
import { Results, keptResult } from './shelf/Results';
import strings from './shelf/strings.en.json';
import { Tile, type Shelving } from './shelf/Tile';
import { APP_PARAM, KINDS, appHref, shelfOf, shownOf, type Kind, type Thing } from './shelf/things';
import s from './shelf/shelf.module.css';

/** An app's card, in px: its name stands whole beside one button (New goes into the menu there), and it is never mostly empty. */
const TILE = { least: 285, most: 480 };
const OPENED_MAX = 5;
/** Other apps under an app's own view. */
const MORE_MAX = 6;
/** Three rows of six on the widest screen; Boxes leaves out what fills no row. A terminal draws all it gets, so it gets fewer. */
const GITHUB_MAX = 18, GITHUB_MAX_TERM = 9;

export default function AppsPage() {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const go = useGo();
  const phone = useIsPhone();
  const filesLink = usePageLink('files');
  const [appParam] = useSearchParam(APP_PARAM);
  const [sel] = useSearchParam('sel');
  const [oldQ, setOldQ] = useSearchParam('q');
  const [q, setQ] = useState(oldQ === undefined ? '' : String(oldQ));
  useEffect(() => { if (oldQ) { setQ(String(oldQ)); setOldQ(undefined, { replace: true }); } }, [oldQ, setOldQ]);
  const shown = shownOf(appParam ? String(appParam) : sel ? `run:${String(sel)}` : '');

  const read = useLaunchComputer();
  const computer = read.data ?? null;
  // The name of the computer chosen (the top bar's), so the words change with the choice and not only with the answer.
  const { computers, computerId, computersRead } = useShellData();
  const target = useCurrentComputer();
  const name = computers.find((c) => c.id === target?.container.id)?.name || computer?.name || '';
  // The list of computers has answered once, or failed.
  const stood = useRef(false);
  useEffect(() => { if (computersRead !== 'loading') stood.current = true; }, [computersRead]);
  const a = useApps({
    nav: {
      selected: shown.view === 'run' ? shown.id : undefined,
      select: (key, o) => go(key ? appHref.run(key) : appHref.shelf, o?.replace ? { replace: true } : undefined),
      onListed: (key) => go(appHref.run(key), { replace: shown.view !== 'shelf' }),
      onHeld: (key) => go(appHref.run(key), { replace: shown.view !== 'shelf' }),
      showFind: (words) => { setQ(words ?? ''); go(appHref.shelf); },
      showOpen: () => go(links.list),
      openFiles: () => { if (filesLink) go(filesLink.href); },
    },
  });

  // A link may ask about an opened app (`win=app-stop`, `win=app-dismiss`): the question comes, nothing is done by it.
  const [win, setWin] = useSearchParam('win');
  const asked = win === 'app-stop' || win === 'app-dismiss' ? String(win) : undefined;
  const askedOf = asked && shown.view === 'run' ? a.rows.find((r) => r.key === shown.id) : undefined;
  const settled = !a.opened.isPending;
  useEffect(() => {
    if (!asked || (!settled && !askedOf)) return;
    setWin(undefined, { replace: true });
    if (!askedOf) return;
    if (asked === 'app-stop' && canStop(a, askedOf)) a.setStopping(askedOf);
    if (asked === 'app-dismiss' && heldOpen(askedOf)) a.askForget(askedOf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per question: `a` is new on every draw
  }, [asked, askedOf, settled]);

  const catalog = useCatalog();
  const things = useMemo(() => shelfOf(findView('', catalog.data ?? [], {}).list), [catalog.data]);
  // In the browser an app's view is a page: Escape closes windows and menus there, never the page. In the terminal it leads back to
  // the shelf, as the way "All apps" does, with the focus on that app's tile, once; words still in the field show their results instead.
  // An app opened from the list of opened apps leads back to that list, the focus in its row.
  const [backAt, setBackAt] = useState<string>();
  const fromList = useRef(false);
  useEffect(() => { if (shown.view !== 'run') fromList.current = shown.view === 'opened'; }, [shown.view]);
  usePageShortcuts([{
    key: 'Escape', label: t('back'), enabled: hostEnv().browserPage !== true && (shown.view === 'run' || shown.view === 'thing' || shown.view === 'found' || shown.view === 'opened'),
    run: () => {
      if (shown.view === 'run' && fromList.current) { setBackAt(shown.id); return go(appHref.opened); }
      const row = shown.view === 'run' ? a.rows.find((r) => r.key === shown.id) : undefined;
      if (!q.trim()) setBackAt(shown.view === 'thing' ? shown.id : row && thingOf(things, row)?.key);
      go(appHref.shelf);
    },
  }]);
  const forgetBack = useCallback(() => setBackAt(undefined), []);
  const asks = useAgentSearch(AGENTS.map((x) => x.exe), undefined, { enabled: computer?.status === 'running' });
  const badges = Object.fromEntries(AGENTS.map((x, i) => [x.id, agentBadge(x, asks[i])])) as Record<string, AgentBadge | null>;
  // A tile has no room to say why nothing opened: the app's own page does, with a way to look again. Only while the shelf still stands.
  const agent = useAgentOpen(a, asks, (id) => {
    const x = shown.view === 'shelf' ? things.find((y) => y.agent?.id === id) : undefined;
    if (x) go(appHref.thing(x));
  });
  const library = useLibrary();
  const [kind, setKind] = useState<Kind | 'all'>('all');
  // Forgotten also when the computer does not run: its apps are drawn much later, or never.
  useEffect(forgetBack, [forgetBack, q, kind, computerId, computer?.status]);

  const stored = useStoredBoards();
  /** The app on the Board: where it stands already, else as a new tile, which opens it first when it does not run. */
  const onBoard = (x: Thing) => {
    if (!target) return;
    const live = copiesOf(a.rows, x).find((r) => r.state === 'ready' || r.state === 'running');
    // A second click belongs to this Open, wherever the first one has led by then.
    holdPresses();
    go(pressedApp(appOnBoard(boardsInOrder(stored), target.container.id, live ? `run:${live.key}` : x.key, live ? tilePlace(a, target, live) : undefined), live?.name ?? x.name));
  };
  // A terminal's Board can't draw an app: there Open opens it and Show hands its address to the person's own browser.
  const on: Shelving = { a, computer: name, cid: target?.container.id, badges, openAgent: agent.open, onBoard: hostEnv().browserPage === true ? onBoard : undefined };
  const dialogs = <AppsDialogs a={a} />;
  // What is no app here (a Docker image, a command of one's own) starts in Programs' "Run a program".
  const { items } = pageFaq(t);
  const head = (
    <>
      <PageLead title={t('title')} sign="apps" why={name ? tp('why', { computer: <ComputerLink name={name} id={target?.container.id} /> }) : undefined} more={<LinkButton variant="ghost" href={links.launch}>{t('runElse')}</LinkButton>} />
      <Faq faq={{ items }} />
    </>
  );
  const kinds = KINDS.filter((k) => things.some((x) => x.kind === k));
  const seek = (
    <div className={s.seek} data-said={name ? '' : undefined}>
      <div><SearchField label={t('search')} placeholder={t('search')} value={q} onChange={setQ} /></div>
      {shown.view === 'shelf' && !q.trim() && kinds.length > 1 ? (
        <div className={s.kind}><PlainPick<Kind | 'all'> label={t('kind')} value={kind} onChange={setKind} options={[{ value: 'all', label: t('kind.all') }, ...kinds.map((k) => ({ value: k, label: t(`kind.${k}`) }))]} /></div>
      ) : null}
      <OnPick />
    </div>
  );

  // While the list of computers first comes, no computer chosen says nothing yet; asked again by Try again, what stands stays.
  if (read.isPending || (!read.error && !computer && computersRead === 'loading' && !stood.current)) return <LookPage>{head}{seek}<ShelfWaiting /></LookPage>;
  if (read.error || !computer || computer.status !== 'running') return <LookPage><PageLead title={t('title')} sign="apps" why={t('why.off')} /><Off read={read} /></LookPage>;

  if (shown.view === 'library' || shown.view === 'github') {
    return <LookPage><GitHub a={a} id={shown.view === 'github' ? shown.id : undefined} library={library} computer={name} />{dialogs}</LookPage>;
  }
  if (shown.view === 'opened') return <><AllOpened {...on} things={things} focus={backAt} onFocused={forgetBack} />{dialogs}</>;
  if (shown.view !== 'shelf') {
    const run = shown.view === 'run' ? a.rows.find((r) => r.key === shown.id) : undefined;
    const thing = shown.view === 'thing' ? things.find((x) => x.key === shown.id) : shown.view === 'found' ? foundThing(shown.id) : run ? thingOf(things, run) : undefined;
    if (thing || run) {
      const id = thing?.agent?.id;
      return <><AppView key={thing?.key ?? run?.key} {...on} things={things} thing={thing} run={run} badge={id ? (badges[id] ?? null) : null} answer={id ? agent.answers[id] : undefined} more={<MoreApps {...on} things={things} but={thing} />} />{dialogs}</>;
    }
    if (catalog.isPending || a.opened.isPending) return <LookPage>{head}{seek}<ShelfWaiting /></LookPage>;
    // Not read is not "gone": the list of apps failed, so whether this one is listed is not known.
    if (catalog.error && shown.view === 'thing') return <LookPage>{head}{seek}<ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />{dialogs}</LookPage>;
    if (shown.view === 'found') return <LookPage>{head}{seek}<Results q={q || shown.id} things={things} library={library.state} computer={name} />{dialogs}</LookPage>;
    return <LookPage>{head}{seek}<Area title={t('view.gone')} sign="hub"><p className={s.quiet}>{t('view.goneWhy')}</p><div><LinkButton href={appHref.shelf}>{t('back')}</LinkButton></div></Area>{dialogs}</LookPage>;
  }

  if (q.trim()) return <LookPage>{head}{seek}<Results q={q} things={things} library={library.state} computer={name} />{dialogs}</LookPage>;
  // On a phone the shelf is long: what is open already stands before it. With nothing open the shelf comes first.
  const openedFirst = phone && a.rows.length > 0;
  const opened = <Opened {...on} things={things} />;
  const gitHub = <FromGitHub library={library} computer={name} cid={on.cid} />;
  return (
    <LookPage>
      {head}
      {seek}
      {openedFirst ? opened : null}
      <Shelf {...on} focus={backAt} onFocused={forgetBack} kind={kind} things={things} failed={catalog.error ? { error: catalog.error, again: () => void catalog.refetch() } : undefined} loading={catalog.isPending} />
      {openedFirst ? gitHub : <Areas split="1-2">{opened}{gitHub}</Areas>}
      {dialogs}
    </LookPage>
  );
}

const foundThing = (name: string): Thing | undefined => {
  const item = keptResult(name);
  return item ? { key: `found:${name}`, name: item.name, kind: 'more', item } : undefined;
};

/** No computer, one that is off, or one that did not answer: why, and the ones that run. */
function Off({ read }: { read: ReturnType<typeof useLaunchComputer> }) {
  const t = useStrings(strings);
  const { computers, computerId, setComputer } = useShellData();
  const c = read.data;
  const shell = computers.find((x) => x.id === computerId);
  const others = computers.filter((x) => x.running && x.id !== computerId);
  const why = read.error ? <ErrorState error={read.error} onRetry={() => void read.refetch()} />
    : c ? <ComputerRequired inline state="stopped" name={c.name} {...(shell?.lifecycle && !shell.running ? { lifecycle: shell.lifecycle } : {})} />
      : <AppPitch before={<ComputerRequired inline state="none" />} />;
  if (!others.length || !setComputer) return why;
  return (
    <>
      {why}
      <Area title={t('off.other')} sign="computer" count={others.length}>
        <Rows>{others.map((x) => <ThingRow key={x.id} colour={x.color ?? null} name={x.name} line={x.location} onPress={() => setComputer(x.id)} />)}</Rows>
      </Area>
    </>
  );
}

/** Empty tiles where the apps will stand, so nothing moves when they arrive. */
function ShelfWaiting() {
  return (
    <CardRows {...TILE} count={14} waiting>
      {Array.from({ length: 14 }, (_, i) => <li key={i} className={s.tile}><i className={s.blank} /></li>)}
    </CardRows>
  );
}

/** The tiles stand on the page itself, no frame around them. */
function Shelf({ things, kind, failed, loading, focus, onFocused, ...on }: Shelving & {
  /** The app whose tile takes the focus as it is drawn (its key): the one the person came back from. `onFocused`: the tiles
   *  were drawn, with that app or without it. */
  focus: string | undefined;
  onFocused: () => void;
  kind: Kind | 'all'; things: readonly Thing[]; failed: { error: unknown; again: () => void } | undefined; loading: boolean;
}) {
  const { a } = on;
  const t = useStrings(strings);
  // What is open now leads the shelf; with nothing open, the first app does.
  const newest = [...a.rows].sort((x, y) => y.startedAt - x.startedAt).find((r) => (r.state === 'ready' || r.state === 'running') && thingOf(things, r));
  const first = newest ? thingOf(things, newest) : things.find((x) => x.item?.ready);
  const all = kind === 'all';
  const rest = all ? things.filter((x) => x !== first) : things.filter((x) => x.kind === kind);
  useEffect(() => { if (!loading) onFocused(); }, [loading, onFocused]);
  const tile = (x: Thing) => <Tile key={x.key} {...on} x={x} focused={x.key === focus} />;
  return (
    <>
      {failed ? <ErrorState title={a.t('error.catalog.title')} error={failed.error} onRetry={failed.again} size="sm" /> : null}
      {loading ? <ShelfWaiting /> : all && first ? (
          <TileList {...TILE} count={rest.length + 1} label={t('shelf')}>
            <Tile key={first.key} {...on} x={first} first focused={first.key === focus} />
            {rest.map(tile)}
          </TileList>
      ) : <TileList {...TILE} count={rest.length} label={t('shelf')}>{rest.map(tile)}</TileList>}
    </>
  );
}

/** The computer the apps open on, and another one in its place: the page stays where it is. */
function OnPick() {
  const t = useStrings(strings);
  const { computers, computerId, setComputer } = useShellData();
  const pick = (id: string) => setComputer?.(id);
  const adding = useNewComputer(pick, !!setComputer, (id) => computers.some((c) => c.id === id && c.running));
  if (!setComputer) return null;
  const rows: PickComputer[] = computers.map((c) => ({
    id: c.id, name: c.name, ...(c.color ? { color: c.color } : {}), ...(c.running !== undefined ? { running: c.running } : {}), ...(c.state ? { shown: c.state } : {}),
    ...(c.location ? { place: c.location } : {}), ...(c.flag ? { flag: c.flag } : {}),
  }));
  return (
    <div className={s.onPick}>
      <span aria-hidden="true">{t('on.pick')}</span>
      <ComputerPick label={t('on.pick')} computers={rows} value={computerId} onChange={pick} add={adding.add} />
      {adding.panel}
    </div>
  );
}

/** Under an app's view: others, its own kind first, so the next one is one press away. */
function MoreApps({ things, but, ...on }: Shelving & { things: readonly Thing[]; but: Thing | undefined }) {
  const t = useStrings(strings);
  const rest = things.filter((x) => x.key !== but?.key);
  const rows = [...rest.filter((x) => x.kind === but?.kind), ...rest.filter((x) => x.kind !== but?.kind)].slice(0, MORE_MAX);
  return rows.length ? <section className={s.more}><h2>{t('more')}</h2><TileList {...TILE} count={rows.length} label={t('more')}>{rows.map((x) => <Tile key={x.key} {...on} x={x} />)}</TileList></section> : null;
}

function Opened({ things, ...on }: Shelving & { things: readonly Thing[] }) {
  const { a, computer } = on;
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const rows = [...a.rows].sort((x, y) => y.startedAt - x.startedAt);
  return (
    <Area title={t('opened', { computer })} signed={tp('opened', { computer: <ComputerLink name={computer} id={on.cid} /> })} sign="pulse" action={rows.length ? <LinkButton size="sm" variant="ghost" href={links.list}>{t('opened.all')}</LinkButton> : undefined}>
      {a.opened.error && !rows.length ? <ErrorState title={t('opened.failed')} error={a.opened.error} onRetry={() => void a.opened.refetch()} size="sm" />
        : a.opened.isPending && !rows.length ? <Skeleton rows={4} />
          : rows.length ? <OpenedRows {...on} things={things} rows={rows.slice(0, OPENED_MAX)} />
            : <div className={s.nothing}><h3>{t('opened.none')}</h3><p>{t('opened.noneWhy')}</p></div>}
    </Area>
  );
}

function FromGitHub({ library, computer, cid }: { library: ReturnType<typeof useLibrary>; computer: string; cid: string | undefined }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const lib = library.state.kind === 'ready' ? library.state.lib : null;
  const popular = (lib?.programs ?? []).filter((p) => p.popular).slice(0, hostEnv().browserPage === true ? GITHUB_MAX : GITHUB_MAX_TERM);
  return (
    <Area title={t('github')} sign="terminal" note={tp('github.note', { computer: <ComputerLink name={computer} id={cid} /> })} action={lib ? <LinkButton size="sm" variant="ghost" href={appHref.library}>{t('github.all', { count: lib.programs.length })}</LinkButton> : undefined}>
      {library.state.kind === 'failed' ? <ErrorState error={library.state.error} onRetry={library.retry} size="sm" /> : !lib ? <Skeleton rows={2} /> : (
        <Boxes label={t('github')} full>
          {popular.map((p) => <Box key={p.id} name={p.name} line={p.tagline} href={`#${appHref.github(p.id)}`}><AppLogo names={[p.id, p.name]} size={32} /></Box>)}
        </Boxes>
      )}
    </Area>
  );
}

/** The whole library, or one program: what it is, and its install from the question to the running program. */
function GitHub({ a, id, library, computer }: { a: Apps; id: string | undefined; library: ReturnType<typeof useLibrary>; computer: string }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const go = useGo();
  const [q, setQ] = useState('');
  const [browse, setBrowse] = useState<Browse>(START);
  const target = useCurrentComputer();
  const program = id && library.state.kind === 'ready' ? library.state.lib.programs.find((p) => p.id === id) : undefined;
  const back = <LinkButton href={appHref.shelf} icon="arrow-left" chip={false}>{t('back')}</LinkButton>;
  if (id) {
    return (
      <>
        <PageLead title={program?.name ?? id} why={program?.tagline ?? t('found.repoLine')} mark={<AppLogo names={program ? [program.id, program.name] : ['github', id]} size={24} />} more={back} />
        <Area title={computer} signed={<ComputerLink name={computer} id={target?.container.id} />}><div className={s.install}><GitHubPane a={a} onPage target={target} ready={id} onReady={(key, o) => go(key ? appHref.github(key) : appHref.library, o)} text="" onText={() => undefined} /></div></Area>
      </>
    );
  }
  return (
    <>
      <PageLead title={t('github.library')} sign="terminal" why={tp('github.libraryWhy', { computer: <ComputerLink name={computer} id={target?.container.id} /> })} more={back}><SearchField label={t('github.search')} placeholder={t('github.search')} value={q} onChange={setQ} /></PageLead>
      <Area title={t('github.programs')} sign="terminal" count={library.state.kind === 'ready' ? library.state.lib.programs.length : null}>
        <LibraryView state={library.state} retry={library.retry} q={q} browse={browse} onBrowse={setBrowse} here={undefined} onPick={(p: LibraryProgram) => go(appHref.github(p.id))} onClearSearch={() => setQ('')} narrow calm />
      </Area>
    </>
  );
}
