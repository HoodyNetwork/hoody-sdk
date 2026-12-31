// The "..." of one computer, one list for every place that shows computers: the left menu, the screens, the List. What may be done
// and why something is off are the page's own rules (parts/menu.ts); here is only what stands first, and what waits behind "More".
import { restartOff, chooseComputer } from '@core';
import { COPY_ENTRY, askOn, openOutside, useAskDock, useCanUpgrade, useGo, usePageLink, useStrings, type MenuEntry } from '@kit';
import { useWakeWord } from '@kit/pick/useWakeWord';
import { links as aiLinks } from '../../ai/links';
import { programViewPath, useBoardAddEntry } from '../../board/links';
import { browsersOn } from '../../browsers/links';
import { links as filesLinks } from '../../files/links';
import { usePlaceServers, useServers } from '../data';
import { links } from '../links';
import { allows, bucket, copyRoom, copyWait, handleOf, selOf, withoutKit, type Caps } from '../logic';
import { useComputerCopies } from '../parts/copies';
import { useDefaultMenu } from '../parts/DefaultSwitch';
import { useIsElsewhere } from '../parts/elsewhere';
import { computerMenu, noStartReason, notRunningReason, type ComputerAction } from '../parts/menu';
import { isOut, type OpState } from '../parts/ops';
import { computerUpgrade, serverOf } from '../parts/upgrade';
import { useOut } from '../parts/useOut';
import { canTakeNow } from '../snapshots/logic';
import page from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { programUrl } from '../urls';
import strings from './strings.en.json';

type Entry = Exclude<MenuEntry, '-'>;
export interface EntriesSource {
  caps: Caps;
  ops: Readonly<Record<string, OpState>>;
  currentId: string | undefined;
  projects: readonly Project[] | undefined;
  /** All realms of the account; without them "Add to realm" stays. */
  realms?: readonly Pick<Realm, 'id'>[] | undefined;
  onAction: (c: Computer, a: ComputerAction) => void;
  /** A snapshot at once, named by its date. */
  onSnapshot: (c: Computer) => void;
  /** Who can open it; absent where this sign-in may not see that. */
  onAccess?: ((c: Computer) => void) | undefined;
}

/** At first sight: where one goes on a computer, the agent first, then what one does with it. One that is off begins with Start. What
 *  it has no use for now is behind "More", off and with its reason; Start, a copy and the realms stay in sight with theirs. */
const FIRST = {
  running: [['agent', 'terminal', 'desktop', 'files'], ['snapshotNow', 'copy', 'copyRoom', 'upgrade', 'realms', COPY_ENTRY, 'restart', 'stop']],
  off: [['start', 'resume', 'restart'], ['agent', 'page', 'snapshotNow', 'copy', 'copyRoom', 'upgrade', 'realms', COPY_ENTRY, 'settings']],
} as const;
const STAYS: ReadonlySet<string> = new Set(['start', 'copy', 'realms']);
const GROUPS = [
  ['agent', 'terminal', 'desktop', 'files', 'browsers', 'page', 'browser', 'board'],
  ['start', 'resume', 'restart', 'stop', 'snapshotNow', 'snapshot', 'logs'],
  ['settings', 'access', 'rename', 'realms', 'ssh', 'copy', 'copyRoom', 'upgrade', 'makeCurrent', COPY_ENTRY, 'makeDefault', 'defaultNote'],
] as const;

/** Splits a computer's entries: the few at first sight, and the others in their groups, Delete alone at the end. `own`: the entries
 *  of the list that asks (Pin), behind "More". None is lost and none stands twice. */
export function arrange(all: readonly Entry[], running: boolean, own: readonly Entry[] = []): { first: MenuEntry[]; rest: MenuEntry[] } {
  const by = new Map(all.map((e) => [e.id, e]));
  const top: Entry[][] = FIRST[running ? 'running' : 'off'].map((ids) => ids.flatMap((id) => { const e = by.get(id); return e && !(e.isDisabled && !running && !STAYS.has(id)) ? [e] : []; }));
  const first = top.filter((g) => g.length).flatMap((g, i): MenuEntry[] => (i ? ['-', ...g] : g));
  const shown = new Set(top.flat().map((e) => e.id));
  const left = (ids: readonly string[]) => ids.flatMap((id) => { const e = by.get(id); return e && !shown.has(id) ? [e] : []; });
  const grouped = new Set<string>(GROUPS.flat());
  const groups: Entry[][] = [left(GROUPS[0]), left(GROUPS[1]), [...left(GROUPS[2]), ...all.filter((e) => !grouped.has(e.id) && e.id !== 'delete'), ...own], left(['delete'])];
  return { first, rest: groups.filter((g) => g.length).flatMap((g, i): MenuEntry[] => (i ? ['-', ...g] : g)) };
}

export function useComputerEntries(src: EntriesSource) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const wake = useWakeWord();
  const go = useGo();
  const out = useOut();
  const defaults = useDefaultMenu(src.projects, src.onAction);
  const isElsewhere = useIsElsewhere();
  const boardAdd = useBoardAddEntry();
  const place = usePlaceServers();
  const copiesOf = useComputerCopies(src.caps, src.onAction);
  const servers = useServers().data;
  const mayUpgrade = useCanUpgrade('plan');
  // The agent's panel beside the page: on this computer, ready to type in, nothing sent.
  const dock = useAskDock();
  const [ai, board, files, browsers] = [usePageLink('ai'), usePageLink('board'), usePageLink('files'), usePageLink('browsers')];

  const entriesOf = (c: Computer): Entry[] => {
    const held = isOut(src.ops[c.id]);
    const elsewhere = isElsewhere(c);
    const known = computerMenu(c, src.caps, c.id === src.currentId, tp, src.onAction, { terminal: false, logs: out.has.logs, ...(held ? { lifecycleOff: tp('menu.lifecycleWait') } : {}), defaults: defaults(c), elsewhere, copies: copiesOf(c) })
      .filter((e): e is Entry => e !== '-');
    const down = restartOff(c.id);
    const url = programUrl(c, 'terminal');
    const why = c.server_expired === true ? t('snapshot.expired') : withoutKit(c) ? tp('menu.noTerminal') : down ? tp(`op.busy.${down}`) : bucket(c.status) !== 'running' ? notRunningReason(c.status, tp) : !url ? tp('menu.noTerminal') : undefined;
    const off = (reason: string | undefined) => (reason === undefined ? {} : { isDisabled: true, disabledReason: reason });
    // A page that works on the current computer: this one is made current first, so what opens is never about another one.
    const there = c.id !== src.currentId && elsewhere ? tp('goto.elsewhere', { name: c.name }) : undefined;
    const onIt = (open: () => void) => () => {
      // It is in use for this page even where the browser did not let it be remembered.
      if (c.id !== src.currentId) chooseComputer(c);
      open();
    };
    const at = links.item(selOf(c));
    const handle = handleOf(c);
    const terminal = board?.kind === 'hub' && !there ? onIt(() => go(programViewPath({ handle, program: 'terminal', session: 1 }))) : () => { if (url) openOutside(url); };
    const snapshots = known.find((e) => e.id === 'snapshot');
    const own = known.filter((e) => e.id !== 'snapshot');
    // Only what is known: servers not read yet, or one that waits for something else, leave the entry on and the window says it.
    const full = place.data !== undefined && !place.isError && !copyRoom(place.data, c).length && !copyWait(place.data, c);
    // The same rule as on the computer's own page (Where): a free server always, a paid one near its limit, a whole machine never.
    const upgrade = mayUpgrade && computerUpgrade(serverOf(c, place.data ?? servers)).available !== 'none';
    // One that is off and cannot be started from here says so: without the entry it would look forgotten.
    const noStart = (c.server_expired === true || ['stopped', 'paused'].includes(bucket(c.status))) && !own.some((e) => e.id === 'start' || e.id === 'resume' || e.id === 'restart');
    const target = { id: c.id, project: c.project_id, server: c.server_name ?? '' };
    return [
      { id: 'terminal', label: t('terminal'), icon: 'terminal', ...off(why), onAction: terminal },
      ...(ai?.kind === 'hub' ? [{ id: 'agent', label: t('agent', { name: c.name }), icon: 'agent' as const, ...off(why ?? there), onAction: onIt(() => { if (askOn()) dock.focus(); else go(aiLinks.newChat); }) }] : []),
      { id: 'desktop', label: t('desktop'), icon: 'display', ...off(why), onAction: () => go(links.desktop(selOf(c))) },
      ...(files?.kind === 'hub' ? [{ id: 'files', label: t('files'), icon: 'files' as const, ...off(why), onAction: () => go(`${filesLinks.at(handle, '/')}&cid=${encodeURIComponent(c.id)}`) }] : []),
      { id: 'page', label: t('page'), icon: 'computer', onAction: () => go(at) },
      ...(browsers?.kind === 'hub' ? [{ id: 'browsers', label: t('browsers'), icon: 'browser' as const, ...off(why ?? there), onAction: onIt(() => go(browsersOn(c.id))) }, { id: 'browser', label: t('browser'), icon: 'browser' as const, ...off(why ?? there), onAction: onIt(() => go(browsersOn(c.id) + '&win=start')) }] : []),
      ...boardAdd(target, { program: 'terminal' }).map((e) => ({ ...e, ...off(why) })),
      ...(snapshots ? [
        { id: 'snapshotNow', label: t('snapshot'), icon: 'camera' as const, ...off(c.server_expired ? t('snapshot.expired') : snapshots.disabledReason), onAction: () => src.onSnapshot(c) },
        // The page with all of them; one with a name of one's own is taken there. Looking is possible in every state.
        { id: 'snapshot', label: t('snapshot.all'), icon: 'history' as const, onAction: () => go(`${at}&tab=backups`) },
      ] : []),
      { id: 'settings', label: t('settings'), icon: 'settings', onAction: () => go(`${at}&tab=settings`) },
      ...(src.onAccess ? [{ id: 'access', label: t('access'), icon: 'lock' as const, onAction: () => src.onAccess?.(c) }] : []),
      ...(noStart ? [{ id: 'start', label: wake(bucket(c.status)), icon: 'play' as const, ...off(noStartReason(c, tp)), onAction: () => undefined }] : []),
      // It leads where "Get more room" does, so only one of the two stands in the menu.
      ...(upgrade ? [{ id: 'upgrade', label: tp('ov.upgrade'), icon: 'arrow-up' as const, onAction: out.plans }] : []),
      ...own.flatMap((e): Entry[] => {
        // Only while there is a realm it is not in; the computer's page has all of them.
        if (e.id === 'realms') return src.realms && !src.realms.some((r) => !c.realm_ids?.includes(r.id)) ? [] : [{ ...e, label: t('realm') }];
        if (e.id !== 'copy') return [e];
        return [{ ...e, ...(full ? off(t('copy.full')) : {}) }, ...(full && out.has.billing && !upgrade ? [{ id: 'copyRoom', label: t('copy.room'), icon: 'arrow-up' as const, onAction: out.plans }] : [])];
      }),
    ];
  };

  /** The menu as it opens, and with everything once "More" was pressed (`all`; the same menu stays open). */
  const menuOf = (c: Computer, o: { all: boolean; onMore: () => void; own?: readonly Entry[] | undefined }): MenuEntry[] => {
    const { first, rest } = arrange(entriesOf(c), bucket(c.status) === 'running', o.own);
    if (!rest.length) return first;
    return o.all ? [...first, '-', ...rest] : [...first, '-', { id: 'more', label: t('more'), icon: 'dots', stays: true, relists: true, onAction: o.onMore }];
  };
  return { entriesOf, menuOf, defaults, canSnapshot: (c: Computer) => allows(src.caps, 'snapshot') && allows(src.caps, 'rename') && canTakeNow(c.status) && !c.server_expired };
}
