// "Launch an app" in a narrow panel (the Board's Add a program step): Find, Options and one Open on a given
// computer, then the launch handed to the host as a place to show it (a Placement), never sent twice.
//
// Contract, in plain words:
//   - Open goes through useApps, so the unknown-outcome hold is the one Programs uses: an app still starting or unknown on that
//     computer holds a second Open, from here or from Programs.
//   - Once the Open is answered (placement.ts): a terminal or screen app is placed as its terminal or display, a
//     web app as its web port once a read gives it. An unknown outcome with a handle is placed too:
//     the tile shows "may still be starting" with Check (LaunchHold) and turns live only on proof.
//   - A web app still starting without a port, or an unknown outcome without a handle, stays in the panel with
//     Check; a web app's terminal can be placed instead (or opened in a new tab, below).
//   - An Open held by an earlier launch of the same app places nothing by itself: the panel says so, with Check,
//     and "Add it as a tile" when that launch has a terminal.
//   - A launch that definitely didn't start places nothing: the panel says why, with Try again.
//   - An access code is shown here and the tile waits for "Add the tile", so the code is not lost by the panel
//     closing on its own.
//   - Leaving mid-launch places nothing; the launch stays listed (Programs, Apps tab) and keeps holding re-Opens.
//   - A place the Board refuses to give an address (board links tileHostFits: a host label still too long after
//     core's short form) is never placed or offered as a tile: the panel says so (a held launch and a web app's
//     waiting terminal too) and offers the launch in a new tab at its own address, when that address is known.
//   - With `cwd` (Launch an app here): every Open from this panel is an `apphere` plan built by
//     planFor/toLaunch, so the app runs in that folder and its row restarts only through that plan. A folder
//     the plan refuses opens nothing: the row says it didn't start.
//   - With `q` (the Board's Add a program step, where this panel sits under the computer's own programs): the host
//     draws the one search field and gives its words; Find draws none. `onDetail` tells the host when the panel shows
//     something other than Find (an app's Options, or a launch being followed), so the host shows the panel alone.
//   - With `only` (an app pressed on the Apps page or in the line of an empty Board) the panel is the tile itself: that one app
//     is asked for once and followed there, with no list around it that a second press could land on.
import type { Target } from '@core';
import type { IconName } from '@kit';
import type { ReactNode } from 'react';
import { Button, LinkButton, OutcomeBanner, Notice, SecretField, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { agentById } from '../agents';
import { useCatalog } from '../data';
import { findView, heldOpen, type Item } from '../logic';
import { tileFits } from '../parts/board';
import { LaunchProgress } from '../parts/LaunchProgress';
import { useArrival } from '../parts/arrival';
import { isOpening, recoverHere, type OpenOpts, type RecoverFor, type Recovery } from '../parts/live';
import { ops } from '../parts/ops';
import { launchOf } from '../parts/words';
import strings from '../strings.en.json';
import { OptionsPanel } from '../parts/OptionsDrawer';
import { AppLogo } from '../shelf/AppLogo';
import { shelfOf } from '../shelf/things';
import { AgentGuide } from './AgentsPane';
import { BoardAppsCards } from './BoardApps';
import { AppsDialogs, openWithOptions } from './Dialogs';
import { FindPane, type FindView } from './FindPane';
import type { FindOutcome } from './findOutcome';
import l from './launch.module.css';
import { planFor, toLaunch } from './openWith/plan';
import { placesOf } from './placed';
import type { Placement } from './placement';
import { useApps, type Apps } from './useApps';

/** The host shows the launcher's parts as section cards of tiles (the Board's Add a program): which part, the host's
 *  mark for an icon, and the counts the host's tabs show. */
export interface LauncherCards {
  show: 'apps' | 'recent' | 'all' | 'github';
  mark: (icon: IconName) => ReactNode;
  /** The host's mark for a thing with no icon: its name's first letter. */
  letter: (name: string) => ReactNode;
  /** The host's class for a grid of tiles (its column width). */
  grid: string;
  /** With nothing typed: the host's own small card for an app, a mark beside its name and one short line (how it stands, or
   *  what it is). Left out: the cards of the finds. */
  card?: ((c: { title: string; mark: ReactNode; words: ReactNode }) => ReactNode) | undefined;
  /** How many apps stand on the shelf, once they are listed. */
  onShelf?: ((count: number) => void) | undefined;
  /** `ready`: how many programs the catalogue installs in one press, with nothing typed (null: not known now). */
  /** `outcome`: how far the search of the words now in the field got (findOutcome), so the host claims "nothing
   *  found" only once every place answered for them; `q`: the words that outcome was judged for (a host whose field
   *  holds other words reads it as still looking). */
  onCounts: (c: { apps: number; recent: number; ready: number | null; outcome: FindOutcome; q: string }) => void;
  /** From GitHub ('github'): the Ready step's key the host keeps, and its change. */
  gh?: string | undefined;
  onGh?: ((key: string | undefined) => void) | undefined;
  /** The press on Install from GitHub: the host shows From GitHub. */
  toGitHub?: (() => void) | undefined;
  /** From GitHub's one box, drawn by the host: what it holds, its clearing by the library, and the library's size
   *  once read (the host's hint). */
  ghText?: string | undefined;
  onGhText?: ((text: string) => void) | undefined;
  onLibraryCount?: ((count: number) => void) | undefined;
  /** The app to open right away (its key on the shelf), asked for before the launcher was there. It is emptied once it was
   *  pressed, so a way back never opens it again: the host keeps it for as long as its window is open. */
  asked?: { current: string | undefined } | undefined;
  /** An Install was given to the computer's agent: the host closes its window, so the chat that opens is seen. */
  onInstall?: (() => void) | undefined;
}

/** One app, opened in the Board's tile that was made for it: no list and no search, only this app and how far it is. */
export interface OnlyApp {
  /** Its key on the shelf, or `run:<key>` for one opened app. */
  app: string;
  /** Its name, '' when it is not known yet. */
  name: string;
  /** The computer's name. */
  computer: string;
  /** When it was pressed. */
  since: number;
  /** It was pressed in this Hub (or runs already). Without that, a link alone, the tile offers Open. */
  opens: boolean;
  /** It is listed as a launch now: the host asks for that one from here on, never for another copy. */
  onListed: (key: string) => void;
  /** Its name, once it is known here and `name` was ''. */
  onName: (name: string) => void;
  /** The person wants the list of apps: the host shows its own. */
  onAll: () => void;
  /** Nothing is on its way any more (a question was closed, or the app is not here): the tile is free again. */
  onEnd: () => void;
}
/** So long nothing is on its way before the tile is given up: an answer and what follows it are not one draw. */
const ENDS_MS = 300;

export interface AppLauncherProps {
  cards?: LauncherCards | undefined;
  /** Only this app, in a tile of its own. */
  only?: OnlyApp | undefined;
  /** The computer the app runs on (a Board tile's computer). */
  target: Target;
  /** The launch has a place to show (a terminal, a display or a web port). Called at most once per launch, with the
   *  key of the launch this panel follows (Open with's Launch an app here takes that launch, never one at the place). */
  onPlaced: (p: Placement, key: string, name?: string) => void;
  /** Launch an app here: the folder every Open from this panel runs in (absolute, from Files). */
  cwd?: string;
  /** The words of the host's own search field: Find searches them and draws no field of its own. */
  q?: string;
  /** The panel left Find (true: an app's Options or a launch is shown) or is back on it (false). Also called once on mount. */
  onDetail?: (open: boolean) => void;
}

/** The panel's actions with every Open made an `apphere` plan in `cwd` (none: unchanged). Restart and Open again of
 *  such a row run through the place pressing them, only on `target` (the computer the folder was chosen on). */
export function useHere(a: Apps, cwd: string | undefined, target: Target): Apps {
  const raw = useRef(a.latest.current);
  raw.current = a.latest.current;
  const latest = useRef(a.latest.current);
  if (!cwd) return a;
  const on: RecoverFor = { project: target.project.id, computer: target.container.id };
  const here = (item: Item, o: OpenOpts = {}): Item => {
    const pl = planFor({ p: 'apphere', item, o, cwd });
    // Its plan again for Restart and Open again: nothing to claim, so nothing to drop unsent.
    const recovery: Recovery = {
      prepare: async (at) => (recoverHere(at, on) ? { ok: true, go: () => at.launch(here(item, o), o), unsent: async () => 'none' as const } : { ok: false }),
    };
    // A folder the plan refuses: an unsealed marked item, which live.ts refuses unsent (the row says why).
    return (pl.ok ? toLaunch(pl.plan, { label: item.name, recovery })?.item : undefined) ?? { ...item, p: 'apphere' };
  };
  const open = (item: Item, o: OpenOpts = {}) => raw.current.open(here(item, o), o);
  const launch = (item: Item, o: OpenOpts = {}, reopen = false) => raw.current.launch(here(item, o), o, reopen);
  latest.current = { ...a.latest.current, open, launch };
  return { ...a, open, launch, latest };
}

export function AppLauncher({ target, onPlaced, cwd, q: hostQ, onDetail, cards, only }: AppLauncherProps) {
  const t = useStrings(strings);
  // The launch this panel follows: listed by this panel's Open, or the earlier one that held it.
  const [following, setFollowing] = useState<{ key: string; held: boolean } | null>(null);
  // The words typed in Find, kept across Options and Back to the list.
  const [q, setQ] = useState('');
  // Ready apps or coding agents, kept across a launch and Back to the list.
  const [view, setView] = useState<FindView>('find');
  // The tiles' "Choose options before opening": kept here, so it holds across an app's Options and back (the list,
  // and the part that drew the switch, are not shown meanwhile).
  const [optionsFirst, setOptionsFirst] = useState(false);
  const placed = useRef(new Set<string>());
  const a = useHere(useApps({
    target,
    nav: {
      selected: following?.key,
      select: () => undefined,
      onListed: (key) => { setFollowing({ key, held: false }); only?.onListed(key); },
      onHeld: (key) => setFollowing({ key, held: true }),
      follow: (key) => setFollowing({ key, held: true }),
    },
  }), cwd, target);
  const row = following ? a.rows.find((r) => r.key === following.key) : undefined;
  const run = row ? a.snap.runs.get(row.key) : undefined;
  const code = row ? a.snap.patches.get(row.key)?.accessCode : undefined;
  const arrival = useArrival(row?.key);
  const p = row ? placesOf(a, row) : {};
  const detail = !!a.options || !!(following && row);
  useEffect(() => {
    onDetail?.(detail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per change of what the panel shows
  }, [detail]);
  // `only` from a link alone comes without a name: it is looked up, and the host is told, so the tile's head says it too.
  const catalog = useCatalog('', target);
  const onlyName = !only ? '' : only.name || a.rows.find((r) => `run:${r.key}` === only.app)?.name
    || shelfOf(findView('', catalog.data ?? [], {}).list).find((x) => x.key === only.app)?.name || '';
  useEffect(() => {
    if (only && !only.name && onlyName) only.onName(onlyName);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per name
  }, [onlyName]);
  // `only`: the one app is asked for once (BoardAppsCards empties `asked` as it presses it), after a press here or before.
  const [since, setSince] = useState(only?.opens ? only.since : 0);
  const [begun, setBegun] = useState(false);
  const [heldUp, setHeldUp] = useState<'looking' | 'said' | null>(null);
  const [asked] = useState(() => {
    let key = only?.app;
    return { get current() { return key; }, set current(x: string | undefined) { key = x; if (x === undefined) setBegun(true); } };
  });
  const ended = !!only && begun && !row && !a.options && !a.share && heldUp === null && !a.pressed({ id: only.app });
  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => only?.onEnd(), ENDS_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per end
  }, [ended]);
  // The Board's own host check (parts/board.ts tileFits, shared with the Apps list's Put on Board).
  const fits = (to: Placement | undefined): boolean => !!to && tileFits(target, to);
  const place = (to: Placement, key: string) => {
    if (placed.current.has(key)) return;
    placed.current.add(key);
    onPlaced(to, key, a.rows.find((r) => r.key === key)?.name);
  };
  // This panel's own launch, answered, with a place and no code to copy first: placed at once. A launch that asks
  // for a code (even once the code is wiped) or one followed through an earlier held Open waits for Add.
  // In a tile of its own (`only`) one that was opened a moment ago needs no Add either: the tile was made for it.
  const auto = !a.options && row && following && (only || !following.held) && fits(p.now) && !row.asksCode ? p.now : null;
  const autoKey = auto && row ? `${row.key}|${JSON.stringify(auto)}` : '';
  useEffect(() => {
    if (auto && row) place(auto, row.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per launch and place
  }, [autoKey]);

  if (only && (a.options || !following || !row)) {
    const name = onlyName;
    return (
      <OneApp app={only.app} name={name}>
        {a.options ? <OptionsPanel item={a.options.item} onClose={() => a.setOptions(null)} onOpen={openWithOptions(a)} /> : since === 0 ? (
          <div className={l.oneActs}><Button variant="primary" onPress={() => setSince(Date.now())}>{t('act.open')}</Button></div>
        ) : (
          <>
            {heldUp === 'said' ? null : <LaunchProgress row={{ name, state: 'starting', startedAt: since, urls: {} }} status={name ? t('launcher.opening', { name }) : t('hold.loading')} />}
            <BoardAppsCards hidden a={a} target={target} computer={only.computer} grid="" asked={asked} onPlaced={place} onHeldUp={setHeldUp} />
            {heldUp === 'said' ? <div className={l.oneActs}><Button variant="ghost" size="sm" onPress={only.onAll}>{t('launcher.back')}</Button></div> : null}
          </>
        )}
        <AppsDialogs a={a} options="inline" />
      </OneApp>
    );
  }
  if (a.options || !following || !row) {
    // Options inline: this panel sits in the Board's dialog, which opens no drawer.
    return (
      <div className={cards && !a.options ? l.bare : l.panel}>
        {a.options ? (
          <OptionsPanel item={a.options.item} onClose={() => a.setOptions(null)} onOpen={openWithOptions(a)} />
        ) : (
          <FindPane a={a} target={target} variant="list" initialQ={hostQ ?? q} onQuery={setQ} view={cards?.show === 'github' ? 'github' : view} onView={setView} cwd={cwd} search={hostQ === undefined} cards={cards} onPlaced={place} optionsFirst={optionsFirst} onOptionsFirst={setOptionsFirst} {...(cards?.onGh ? { gh: cards.gh, onGh: cards.onGh } : {})} />
        )}
        <AppsDialogs a={a} options="inline" />
      </div>
    );
  }

  const busy = a.snap.patches.get(row.key)?.busy;
  const back = (
    <Button variant="ghost" size="sm" onPress={() => (only ? only.onAll() : setFollowing(null))}>
      {t('launcher.back')}
    </Button>
  );
  const check = (
    <Button size="sm" busy={busy === 'check'} onPress={() => void a.check(row)}>
      {t('act.check')}
    </Button>
  );
  const addTerminal = (label: 'launcher.addHeld' | 'launcher.addTerminal', primary = false) =>
    fits(p.terminal) ? (
      <Button size="sm" {...(primary ? { variant: 'primary' as const } : {})} onPress={() => place(p.terminal as Placement, row.key)}>
        {t(label)}
      </Button>
    ) : null;
  // A place the Board can't show: the launch's own address, in a new tab (none for a place that fits).
  const tabHref = (to: Placement | undefined) => (!to || fits(to) ? undefined : to.kind === 'display' ? row.urls.screen : row.urls.terminal);
  const openTab = (to: Placement | undefined, primary = false) => {
    const href = tabHref(to);
    return href ? (
      <LinkButton size="sm" {...(primary ? { variant: 'primary' as const } : {})} href={href} iconEnd="external">
        {t('launcher.openTab')}
      </LinkButton>
    ) : null;
  };
  // Why no tile was added, beside that link: a web app's waiting terminal is named as its terminal.
  const noTile = (to: Placement | undefined) =>
    to && !fits(to) ? (
      <p className={l.line} role="status" /* reason: a one-line note why no tile is added; the new-tab link is beside it */>
        {t(to.kind === 'terminal' && row.opensIn !== 'terminal' ? 'launcher.noTileTerminal' : 'launcher.noTile', { name: row.name })}
      </p>
    ) : null;

  // No handle came with an unknown outcome: nothing can be read back, so no Check; Stop tracking (warned) is offered.
  const unread = row.code === 'start_unread';
  const untrack = (
    <Button size="sm" variant="ghost" onPress={() => a.askForget(row)}>
      {t('act.dismiss')}
    </Button>
  );
  let body;
  if (following.held && heldOpen(row)) {
    body = (
      <>
        <OutcomeBanner kind="pending" title={t('launcher.held', { name: row.name })} body={t(unread ? 'outcome.unread.body' : 'launcher.unknownBody')} {...(unread ? {} : { onCheck: () => void a.check(row), checking: busy === 'check' })} />
        {noTile(p.terminal)}
        <div className={l.actions}>
          {back}
          {addTerminal('launcher.addHeld', true)}
          {openTab(p.terminal)}
          {unread ? untrack : null}
        </div>
      </>
    );
  } else if (row.state === 'not_started' && row.code === 'source_warming') {
    // A source still getting ready: the same Open runs again by itself (live.ts), nothing to press.
    body = <LaunchProgress row={row} since={arrival} status={t('launcher.opening', { name: row.name })} />;
  } else if (row.state === 'not_started') {
    const v = launchOf(row, a.rows);
    const agent = v.key === 'agents.notInstalled' ? agentById(row.agent) : undefined;
    body = (
      <>
        <OutcomeBanner kind="failed" title={t('launcher.failed', { name: row.name })} body={t(v.key as 'st.notStarted', { name: row.name })} />
        {agent ? <AgentGuide a={a} x={agent} /> : null}
        <div className={l.actions}>
          {back}
          {v.primary === 'retry' || v.primary === 'openAgain' || v.primary === 'options' || v.primary === 'files' ? (
            <Button size="sm" variant="primary" onPress={() => v.primary && a.act(row, v.primary)}>
              {t(v.primary === 'openAgain' ? 'act.retry' : v.primary === 'files' ? 'act.files' : v.primary === 'options' ? 'act.options' : 'act.retry')}
            </Button>
          ) : null}
        </div>
      </>
    );
  } else if (p.now && !fits(p.now)) {
    body = (
      <>
        {code ? <SecretField label={t('insp.code')} value={code} description={t('launcher.codeNote')} onWipe={() => ops.unset(row.key, 'accessCode')} /> : null}
        {noTile(p.now)}
        <div className={l.actions}>
          {back}
          {row.state === 'unknown' ? check : null}
          {openTab(p.now, true)}
        </div>
      </>
    );
  } else if (p.now && (row.asksCode || following.held)) {
    body = (
      <>
        {code ? (
          <SecretField label={t('insp.code')} value={code} description={t('launcher.codeNote')} onWipe={() => ops.unset(row.key, 'accessCode')} />
        ) : row.asksCode ? (
          <p className={l.line} role="status" /* reason: a one-line note that the code was wiped; Add is beside it */>
            {t('launcher.codeGone')}
          </p>
        ) : null}
        <div className={l.actions}>
          {back}
          <Button size="sm" variant="primary" onPress={() => place(p.now as Placement, row.key)}>
            {t('launcher.addTile')}
          </Button>
        </div>
      </>
    );
  } else if (p.now) {
    // Placed by the effect above; the host closes the panel.
    body = <LaunchProgress row={row} since={arrival} status={t('launcher.opening', { name: row.name })} />;
  } else if (row.state === 'unknown') {
    body = (
      <>
        <OutcomeBanner kind="pending" title={t('launcher.unknown', { name: row.name })} body={t(unread ? 'outcome.unread.body' : 'launcher.unknownBody')} {...(unread ? {} : { onCheck: () => void a.check(row), checking: busy === 'check' })} />
        <div className={l.actions}>
          {back}
          {unread ? untrack : null}
        </div>
      </>
    );
  } else if (!run || isOpening(row.key)) {
    body = <LaunchProgress row={row} since={arrival} status={t('launcher.opening', { name: row.name })} />;
  } else if (row.state === 'stopped' || row.state === 'exited') {
    const v = launchOf(row, a.rows);
    body = (
      <>
        <OutcomeBanner kind={v.tone === 'bad' ? 'failed' : 'done'} title={t(v.key as 'st.done', { name: row.name })}
          body={v.tone === 'bad' && row.exitCode !== undefined ? t('launch.exit', { code: row.exitCode }) : undefined}
          /* noDetails: the final state and exit code came from the command status */ />
        <div className={l.actions}>
          {back}
          {v.tone === 'bad' && v.more.includes('openAgain') ? <Button size="sm" onPress={() => a.act(row, 'openAgain')}>{t('act.retry')}</Button> : null}
        </div>
      </>
    );
  } else {
    // Admitted, a web app whose page is not ready yet: its port comes with a read (the watch, or Check).
    body = (
      <>
        <LaunchProgress row={row} since={arrival} status={t('launcher.waitWeb', { name: row.name })} />
        {row.state === 'running' || row.state === 'started' ? (
          <Button size="sm" onPress={() => a.act(row, 'stop')}>{t('act.stop')}</Button>
        ) : null}
        {noTile(p.terminal)}
        <div className={l.actions}>
          {back}
          {check}
          {addTerminal('launcher.addTerminal')}
          {openTab(p.terminal)}
        </div>
      </>
    );
  }
  const inside = (
    <>
      {body}
      {a.noteOf(row) === 'stopFailed' ? <Notice>{t('note.stopFailed')}</Notice> : null}
      <AppsDialogs a={a} options="inline" />
    </>
  );
  return only ? <OneApp app={row.catalogId ?? row.agent ?? only.app} name={row.name}>{inside}</OneApp> : <div className={l.panel}>{inside}</div>;
}

/** The tile of one app that is opening: its logo, and under it how far it is. */
function OneApp({ app, name, children }: { app: string; name: string; children: ReactNode }) {
  return (
    <div className={l.hold} role="group" aria-label={name || undefined}>
      <div className={l.one}>
        <AppLogo names={[app.replace(/^agent:/, ''), name]} size={64} />
        <p className={l.title}>{name}</p>
        {children}
      </div>
    </div>
  );
}

