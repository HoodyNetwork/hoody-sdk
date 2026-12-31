// The apps of one computer where a Board offers them: a line of buttons on an empty Board (BoardAppsLine), and the first
// tiles of "Add a tile" (BoardAppsCards). The list, the marks and the words are the Apps page's own (shelf/), and every
// open goes through the launcher (useApps).
//   - What runs stands first, then what opens in one press, last what is not on the computer. "Add a tile" says Install on
//     that; the line of an empty Board only leads there.
//   - A press on an app that runs puts it on the Board. One that does not run is opened by the launcher: from the line in a tile
//     of its own (AppLauncher `only`), from "Add a tile" in that window. Both say how far it is, and the program takes the tile
//     once it has a place.
//   - Install gives the coding agent to the computer's own agent, as on the Apps page; where that can't be asked, the
//     launcher shows the maker's way.
import type { Target } from '@core';
import { AnatomySection, Button, CardGrid, ComputerLink, ErrorState, Notice, PickCard, Skeleton, askOn, showToast, useStringParts, useStrings } from '@kit';
import { StateWord } from '@kit/look';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AGENTS, agentBadge } from '../agents';
import { LIVE, useAgentSearch, useCatalog } from '../data';
import { findView, heldOpen, type OpenApp } from '../logic';
import { useAgentOpen } from '../shelf/agentOpen';
import { AppLogo } from '../shelf/AppLogo';
import { copiesOf, wordsOf } from '../shelf/copies';
import { installByAgent, useInstalling, useJustMissing } from '../shelf/installs';
import strings from '../shelf/strings.en.json';
import { shelfOf, type Thing } from '../shelf/things';
import { installText } from '../shelf/Tile';
import { AgentGuide } from './AgentsPane';
import type { LauncherCards } from './AppLauncher';
import { tilePlace } from './placed';
import type { Placement } from './placement';
import { useApps, type Apps } from './useApps';
import l from './launch.module.css';

/** How an app stands on the computer, in the order the Board shows them. */
const ORDER = ['runs', 'opening', 'ready', 'installing', 'missing'] as const;
type Standing = (typeof ORDER)[number];
interface Shown { x: Thing; at: Standing; row?: OpenApp | undefined }

/** Buttons in the line of an empty Board: with "All apps" they stay on one line. */
const LINE_MAX = 6;
/** How long the list waits for the coding agents' answers. */
const AGENTS_WAIT_MS = 1500;
/** How long an opened app a link names may take to be listed and read. */
const RUN_WAIT_MS = 5000;

function useBoardApps(a: Apps, target: Target) {
  const catalog = useCatalog('', target);
  const asks = useAgentSearch(AGENTS.map((x) => x.exe), target, { enabled: true });
  const agent = useAgentOpen(a, asks);
  const installing = useInstalling();
  const things = useMemo(() => shelfOf(findView('', catalog.data ?? [], {}).list), [catalog.data]);
  const shown = things.flatMap((x): Shown[] => {
    const copies = copiesOf(a.rows, x);
    const live = copies.find((r) => r.state === 'ready' || r.state === 'running');
    if (live) return [{ x, at: 'runs', row: live }];
    const held = copies.find(heldOpen);
    if (held) return [{ x, at: 'opening', row: held }];
    if (!x.agent) return x.item.ready ? [{ x, at: 'ready' }] : [];
    const i = AGENTS.indexOf(x.agent);
    const listed = agentBadge(x.agent, asks[i]);
    const gone = listed === 'missing' || (listed !== 'installed' && agent.answers[x.agent.id] === 'missing');
    if (agent.answers[x.agent.id] === 'checking') return [{ x, at: 'opening' }];
    return [{ x, at: !gone ? 'ready' : installing(a.cid, x.agent.id) ? 'installing' : 'missing' }];
  }).sort((p, q) => ORDER.indexOf(p.at) - ORDER.indexOf(q.at));
  // Nothing moves under the finger: the list is drawn once the coding agents have answered too (or did not in time), and keeps
  // that order; later only the words on it change, and what is new stands last.
  const answered = asks.every((r) => !r.isFetching || !!r.dataUpdatedAt || !!r.errorUpdatedAt);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    const timer = setTimeout(() => setLate(true), AGENTS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [a.cid]);
  const wait = catalog.isPending || !(answered || late);
  const kept = useRef<{ cid: string | undefined; keys: string[] }>({ cid: undefined, keys: [] });
  if (kept.current.cid !== a.cid) kept.current = { cid: a.cid, keys: [] };
  const { keys } = kept.current;
  if (!wait) for (const v of shown) if (!keys.includes(v.x.key)) keys.push(v.x.key);
  if (!wait) shown.sort((p, q) => keys.indexOf(p.x.key) - keys.indexOf(q.x.key));
  return { catalog, wait, things, shown, agent };
}

/** What a button or tile is called: what a press on it does. */
function useNameOf() {
  const t = useStrings(strings);
  return ({ x, at }: Shown) => t(at === 'missing' ? 'installName' : at === 'runs' ? 'showName' : 'openName', { name: x.name });
}

function StateOf({ at }: { at: Standing }): ReactNode {
  const t = useStrings(strings);
  if (at === 'runs') return <StateWord tone="on" label={t('board.runs')} />;
  if (at === 'opening') return <StateWord tone="soon" label={t('opening')} />;
  if (at === 'installing') return <StateWord tone="soon" label={t('installing')} />;
  return at === 'missing' ? t('install') : null;
}

const logoOf = (x: Thing) => (x.agent ? [x.agent.id] : [x.item.id, x.name]);

export interface BoardAppsLineProps {
  target: Target;
  /** The computer's name. */
  computer: string;
  onPlaced: (at: Placement, name: string) => void;
  /** The app has to be opened first (its key on the shelf, its name): its own tile does that. */
  onOpen: (app: string, name: string) => void;
  /** Every app: "Add a tile" on its apps. */
  onAll: () => void;
}

/** The apps on an empty Board, one press each. A coding agent that is not there reads like any other: "Add a tile" says it is
 *  missing and offers Install, so a late answer changes no word here and no press on the Board installs anything. */
export function BoardAppsLine({ target, onPlaced, onOpen, onAll }: BoardAppsLineProps) {
  const t = useStrings(strings);
  const a = useApps({ target, keepCodes: true, nav: { select: () => undefined } });
  const { wait, shown } = useBoardApps(a, target);
  const press = ({ x, at, row }: Shown) => {
    // One that asks for a code goes by the launcher, which shows the code first.
    const place = at === 'runs' && row && !row.asksCode ? tilePlace(a, target, row) : undefined;
    if (place) onPlaced(place, x.name);
    else onOpen(x.key, x.name);
  };
  // Nothing moves under the finger once the list is there: until then the line only says that it is read.
  if (wait) return <span className={l.boardWait}><Skeleton rows={1} /></span>;
  return (
    <>
      {shown.slice(0, LINE_MAX).map((v) => (
        <Button key={v.x.key} chip={false} aria-label={t(v.at === 'runs' ? 'showName' : 'openName', { name: v.x.name })} onPress={() => press(v)}>
          <span className={l.boardApp}><AppLogo names={logoOf(v.x)} size={18} /><span>{v.x.name}</span>{v.at === 'ready' || v.at === 'missing' ? null : <span className={l.boardState}><StateOf at={v.at} /></span>}</span>
        </Button>
      ))}
      <Button variant="ghost" onPress={onAll}>{t('shelf')}</Button>
    </>
  );
}

export interface BoardAppsCardsProps {
  a: Apps;
  target: Target;
  computer: string;
  /** The class of a grid of tiles. */
  grid: string;
  onPlaced: (at: Placement, key: string) => void;
  /** An Install was given to the computer's agent: its chat opens, and the window leaves the view to it. */
  onInstall?: (() => void) | undefined;
  /** The app the Board's line or a link asked for: its key on the shelf, opened once, as soon as it is listed, or `run:<key>`, one
   *  opened app, only shown. One that is not here is said. */
  asked?: { current: string | undefined } | undefined;
  /** What stands under the apps, given the opened apps they show already (their keys). */
  after?: (shown: ReadonlySet<string>) => ReactNode;
  /** Words are looked for instead: no tiles, but an app on its way is still opened, and why one is not stays said. */
  hidden?: boolean;
  /** Only one app is opened here, in its own tile (AppLauncher `only`; with `hidden`): a list that can't be read is said too, and
   *  whether something keeps the app from opening yet: its program is being looked for, or something was said about it. */
  onHeldUp?: ((why: 'looking' | 'said' | null) => void) | undefined;
  /** The host's small card (LauncherCards.card), and how many apps there are once they are listed. */
  card?: LauncherCards['card'];
  onShelf?: LauncherCards['onShelf'];
}

/** The apps as tiles of "Add a tile". */
export function BoardAppsCards({ a, target, computer, grid, onPlaced, onInstall, asked, after, hidden = false, onHeldUp, card, onShelf }: BoardAppsCardsProps) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const nameOf = useNameOf();
  const { catalog, wait, things, shown, agent } = useBoardApps(a, target);
  const listed = wait || catalog.error ? undefined : shown.length;
  useEffect(() => { if (listed !== undefined) onShelf?.(listed); }, [listed, onShelf]);
  const unlisted = !!onHeldUp && !!catalog.error;
  const answers = Object.values(agent.answers).filter(Boolean);
  const heldUp = unlisted || answers.some((x) => x !== 'checking') ? 'said' : answers.length > 0 ? 'looking' : null;
  useEffect(() => { onHeldUp?.(heldUp); }, [heldUp, onHeldUp]);
  // A tile that said Open until this very moment is not an Install yet: such a press asks, and the window says it is missing.
  const { turned, just } = useJustMissing();
  if (!wait) for (const v of shown) turned(v.x.key, v.at === 'missing');
  const press = ({ x, at, row }: Shown) => {
    // One that asks for a code goes by the launcher, which shows the code first.
    const place = at === 'runs' && row && !row.asksCode ? tilePlace(a, target, row) : undefined;
    if (place && row) onPlaced(place, row.key);
    // It runs or is on its way, and has no place a tile can show yet: the launcher follows it and says why.
    else if (row) a.latest.current.act(row, 'apps');
    else if (at === 'missing' && x.agent && askOn() && !just(x.key)) {
      if (installByAgent({ cid: a.cid, agent: x.agent.id, text: installText(t, x), source: t('title'), target })) onInstall?.();
    } else if (x.agent) agent.open(x.agent.id);
    else a.latest.current.open(x.item);
  };
  const pressNow = useMemo(() => ({ current: press }), []); // eslint-disable-line react-hooks/exhaustive-deps -- the newest press, written below
  pressNow.current = press;
  const agentNow = useRef(agent);
  agentNow.current = agent;
  // The machine that sends an Open is made in an effect after the first drawing (useApps): an app asked for before that waits
  // for it, or its Open would be refused unsent.
  const canSend = !LIVE || a.live.m !== null;
  // What is open already is known first: an app that runs is shown, never opened a second time.
  const rowsRead = !a.opened.isPending;
  const [runLate, setRunLate] = useState(false);
  useEffect(() => {
    if (!asked?.current?.startsWith('run:')) return;
    const timer = setTimeout(() => setRunLate(true), RUN_WAIT_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked for before this was drawn, once
  }, []);
  useEffect(() => {
    const key = asked?.current;
    if (!canSend || !rowsRead || !asked || !key) return;
    if (key.startsWith('run:')) {
      // One opened app, this one and no other copy of it. After a reload it is listed a moment later, and how it stands is read then.
      const row = a.rows.find((r) => r.key === key.slice(4));
      const runs = row?.state === 'ready' || row?.state === 'running';
      if (!runs && !runLate && (!row || heldOpen(row))) return;
      asked.current = undefined;
      const place = row && runs && !row.asksCode ? tilePlace(a, target, row) : undefined;
      if (row && place) onPlaced(place, row.key);
      else if (row && (runs || heldOpen(row))) a.latest.current.act(row, 'apps');
      else showToast({ title: t('board.notHere', { computer }), tone: 'info' });
      return;
    }
    const v = shown.find((s) => s.x.key === key);
    if (!v) {
      if (wait || catalog.error) return;
      asked.current = undefined;
      showToast({ title: t('board.notHere', { computer }), tone: 'info' });
      return;
    }
    asked.current = undefined;
    // Asked for as an Open: an agent that is not there is said to be missing, never installed unasked.
    if (v.at === 'missing' && v.x.agent) agentNow.current.open(v.x.agent.id);
    else pressNow.current(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the app is listed
  }, [things, canSend, rowsRead, wait, a.rows, runLate]);
  const title = t('board.apps', { computer });
  return (
    <>
      {hidden ? null : <AnatomySection id="launch-shelf" title={title} signed={tp('board.apps', { computer: <ComputerLink plain name={computer} id={target.container.id} /> })}>
        {catalog.error ? <ErrorState title={a.t('error.catalog.title')} error={catalog.error} onRetry={() => void catalog.refetch()} size="sm" /> : null}
        {wait ? <Skeleton rows={3} /> : (
          <CardGrid
            className={grid}
            label={title}
            items={shown}
            keyOf={(v) => v.x.key}
            textOf={(v) => (v.at === 'missing' && askOn() ? nameOf(v) : v.x.name)}
            onPick={(k) => { const v = shown.find((s) => s.x.key === k); if (v) press(v); }}
            renderCard={(v) => card ? card({ title: v.x.name, mark: <AppLogo names={logoOf(v.x)} size={24} />, words: v.at === 'ready' ? wordsOf(t, v.x) : <StateOf at={v.at} /> }) : (
              <PickCard
                title={v.x.name}
                mark={<AppLogo names={logoOf(v.x)} size={24} />}
                end={v.at === 'ready' ? undefined : <StateOf at={v.at} />}
                note={v.at === 'missing' ? t('missing', { what: wordsOf(t, v.x) }) : wordsOf(t, v.x)}
              />
            )}
          />
        )}
      </AnatomySection>}
      {unlisted ? <ErrorState title={a.t('error.catalog.title')} error={catalog.error} onRetry={() => void catalog.refetch()} size="sm" /> : null}
      {Object.entries(agent.answers).map(([id, said]) => {
        const x = things.find((v) => v.agent?.id === id);
        if (!x?.agent) return null;
        if (said === 'unchecked') return <ErrorState key={id} size="sm" /* noDetails: the check keeps only that it did not answer */ title={t('view.unsure', { name: x.name, computer })} onRetry={() => agent.open(id)} />;
        return said === 'missing' ? <Notice key={id}>{t('view.missing', { name: x.name, computer })}. {t('view.missingWhy')} <AgentGuide a={a} x={x.agent} /></Notice> : null;
      })}
      {hidden ? null : after?.(new Set(shown.flatMap((v) => (v.row ? [v.row.key] : []))))}
    </>
  );
}
