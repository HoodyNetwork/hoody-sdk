// The shell's live data: realms, computers, account, bell count and sign-out, read from core for the
// shown session (fixture core in hub:dev and tests, the real session in a live Hub). AppShell mounts
// <LiveShellData> around itself, so every shell part and every page using useShellData() sees it.
// - Realms: core's realm list (names are aliases or short ids, never a full id); picking one runs
//   core's realm switch (through switchOp.ts, so the switch line can cancel it), which tears down and re-reads
//   everything under the new realm. switchingTo is the switch in progress, shown once it has run 300 ms.
// - Computers: GET /computers under the current realm (core's realm scope), only the selected realm's rows
//   kept (the browser filter when realm hosts are off). Picking one is core's
//   chooseComputer (shown everywhere and remembered per account). The shell's own picks below pass { auto: true }:
//   they are not the person's choice, so core's computerChoiceRev does not move. With no current computer, the
//   remembered or first running one is chosen. A current computer the selected realm's list
//   does not hold (chosen in another realm, or its realms changed) is chosen again from that list, or dropped
//   (core's dropComputer keeps the remembered id) when nothing there can be picked. Every answer that has not failed is
//   handed to core's noteComputerRows: the routing evidence of its computers, and the target's own server_name follows its row.
//   A remembered computer found on a later page (core's page walk) is shown again and stays in the shell's list while
//   it is shown, so the picker names it; so does one a link chose that the first page lacks.
// - Sign-out: core's logout, the only path that clears the session (and purges registered keys), asked first
//   through requestSignOut while the account has changes that may have gone through.
// - Bots waiting: core's count for the Bots badge (sidebar, phone bar); unset while core does not know. What starts to
//   wait alerts once, also while the tab is hidden (notify/botAlert, mounted here on the web).
// - AI chats nobody is looking at: core's chat-attention observer (GET /gates page 1 every 30 s while visible, and the
//   chats left running), mounted here once so the AI dot (ask useAskWaiting) lights on every page. It alerts nothing.
// - A computer that is starting: the list is read again until it runs, so the page waiting for it opens by itself
//   (startingWatch.ts, the one timer for it).
// - A computer stopped or started from somewhere else: the list is read again once the computer's own answers disagree with
//   it (standingWatch.ts), and when the person comes back to the tab, for a page that calls no computer (returnWatch.ts).
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { chatTitle } from '@kit/ask.pure';
import { askVersionAgain, computerState, routingNode, targetOfRow, useCan } from '@core';
import { computerHandle, computerPlaces, computerServerFacts, computerServers, watchServerNames, chooseComputer, chooseNoComputer, computerBeingMade, computerChoiceRev, computerColor, computerRealmsKnown, computerShownState, computerStanding, computersPageOf, defineQuery, dropComputer, isComputerRow, noteComputerRows, pickComputer, queryClient, rememberedComputerId, useComputersAll, useCore, useLongMaking, useRealms } from '@core';
import { computerOutsideRealm, containersRoute, notificationSummary, onNotificationSummary, snapshot, switchRevision, useBotsNeedingYou, useBotsWaitingRead, useChatAttention, useUnseenReports } from '@core/shell';
import { countryFlag } from '@kit/format';
import { placeLine } from '@kit/purchase/placeWords';
import { useStrings } from '@kit/strings';
import { hostEnv } from '@core/host-env';
import { BotAlertRunner } from './notify/botAlert';
import { refreshRealms } from './realmsRefresh';
import { sameRows } from './sameRows';
import { requestSignOut } from './signOut';
import { ShellDataProvider, type ShellComputer, type ShellData, type ShellRealm } from './context';
import type { RoomRow } from '@core';
import { RoomWatch } from './room/RoomWatch';
import { StartedSay } from './StartedSay';
import { useStartingWatch } from './startingWatch';
import { useReturnWatch } from './returnWatch';
import { useStandingWatch } from './standingWatch';
import { NeedReaders, type DueRead } from './needNotices';
import { besideUnread, isTold } from './needNotices.logic';
import { useRealmChats } from './waitingChats';
import { botSays, useBotRows, useSilentComputers } from './menuWork';
import { useOpenGates } from '../ask';
import { startSwitch } from './switchOp';
import strings from './strings.en.json';

const NO_HOSTS: NonNullable<ShellData['botHosts']> = [];
const NO_NOTICES: NonNullable<ShellData['needNotices']> = [];

/** A realm switch shows only once it has run this long, so a fast one never flashes. */
export const SWITCH_SHOW_MS = 300;

/**
 * Core's switch target as the shell shows it, only once a switch has run SWITCH_SHOW_MS (so a fast one never
 * flashes). A run is one stretch of core showing a switch pending:
 * - A newer pick inside it (core's switchRevision moves) follows at once when the run already shows, and otherwise
 *   keeps the run's delay. It belongs to the generation it started in.
 * - It hides once the generation moved with no switch started since. Such a probe is dead (a suspension), and core
 *   clears its `switching` only when that probe ends (realm.ts stale()).
 * - A switch that commits, fails or is cancelled clears core's `switching`. So a retry after any of them, even to the
 *   same realm, is a new run with its own delay.
 */
function useShownSwitch(target: string | null, gen: number): string | undefined {
  const rev = target === null ? null : switchRevision();
  const [run, setRun] = useState<{ first: number; rev: number; target: string; gen: number; shown: boolean } | null>(null);
  // Derived from core while rendering, so the run always matches what core shows.
  if (target === null || rev === null) {
    if (run !== null) setRun(null);
  } else if (run === null) setRun({ first: rev, rev, target, gen, shown: false });
  else if (run.rev !== rev) setRun({ ...run, rev, target, gen });
  else if (run.target !== target) setRun({ ...run, target });
  const waiting = run !== null && !run.shown ? run.first : null;
  useEffect(() => {
    if (waiting === null) return;
    // A run that ends or restarts changes `waiting`, so the cleanup drops its timer.
    const id = setTimeout(() => setRun((r) => (r ? { ...r, shown: true } : r)), SWITCH_SHOW_MS);
    return () => clearTimeout(id);
  }, [waiting]);
  return target !== null && run !== null && run.shown && run.rev === rev && run.target === target && run.gen === gen ? target : undefined;
}

interface ContainerWire {
  id: string;
  name?: string;
  status?: unknown;
  server_expired?: unknown;
  project_id?: string;
  project_alias?: unknown;
  ssh_hostname?: unknown;
  server_name?: string;
  realm_ids?: string[];
  color?: string;
  created_at?: string;
  owned_since?: string | null;
  server?: { city?: string; region?: string; country?: string; country_name?: string; name?: string };
}

const containersQuery = defineQuery(containersRoute, {
  input: () => ({ query: { page: 1, limit: 100 } }),
  // `whole`: this one page is the realm's whole list (no later page), so a computer it lacks is not in the realm.
  select: (r): { list: ContainerWire[]; whole: boolean } => {
    // Core's page reading (computersPageOf): a body with no list is a read error (the query's error state, BAD_LIST),
    // never a whole list of zero; no usable pagination makes a full page not known to be the whole list.
    const page = computersPageOf(r);
    const raw: readonly unknown[] = page.rows;
    // A row that is not a computer (core isComputerRow: null, {}, {id: 123}) is dropped here, once, so no reader of this
    // list (the picker, pickComputer, core's bots) can throw on it and blank the Hub. A page that held one is not known
    // to be whole: the dropped row may be the shown computer, so its absence proves nothing (core's paged reader
    // refuses such a page outright).
    const list = raw.filter((c): c is ContainerWire => isComputerRow(c));
    return { list, whole: page.complete && list.length === raw.length };
  },
  staleTime: 30_000,
});

/** Reads the list again when nobody asked for it (returnWatch.ts), unless a read of it is out. A failure (a refusal, a lost answer, a
 *  body with no list) is put back as if the read had not been sent: Home reads the same entry and would show its band for old data.
 *  (The error reaches no screen: TanStack tells its readers a moment later.) */
async function readQuietly(read: () => Promise<{ isError: boolean }>): Promise<void> {
  const shown = () => queryClient.getQueryCache().find({ queryKey: containersQuery.key(undefined), exact: true });
  const entry = shown(), before = entry?.state;
  if (!entry || !before || before.fetchStatus !== 'idle') return;
  const { isError } = await read();
  // (Marked out of date, so a page that opens next reads the list for itself, as after any failed read.)
  if (isError && shown() === entry) entry.setState({ ...before, isInvalidated: true });
}

/** A row's text field as text: the shell draws these as React children and labels, so anything else (an object, a
 *  number from a malformed row) reads as none. */
const textOf = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The realms a computer is in, as its row says; null: not told. */
function realmsIn(row: object): readonly string[] | null {
  const ids = (row as { realm_ids?: unknown }).realm_ids;
  return Array.isArray(ids) && ids.every((x): x is string => typeof x === 'string') ? ids : null;
}

function cappedOf(): boolean {
  return notificationSummary()?.is_capped === true;
}

function unreadOf(): number | undefined {
  const s = notificationSummary();
  return s ? s.unread_count : undefined;
}

/** Projects live account and realm data into the shell context. */
export function LiveShellData({ children }: { children: ReactNode }) {
  const t = useStrings(strings);
  const core = useCore();
  useEffect(() => watchServerNames(core.account), [core.account]);
  const realmsView = useRealms();
  const rows = containersQuery.use(undefined, { enabled: core.account !== null && !core.loggingOut });
  const unreadCapped = useSyncExternalStore(
    (l) => onNotificationSummary(() => l()),
    cappedOf,
    cappedOf,
  );
  const unread = useSyncExternalStore(
    (l) => onNotificationSummary(() => l()),
    unreadOf,
    unreadOf,
  );

  const savedChats = useChatAttention();
  const mayReadComputers = useCan('computers.read');
  const botsRead = useBotsWaitingRead();
  const botsNeedingYou = useBotsNeedingYou();
  const reports = useUnseenReports();
  const switchingTo = useShownSwitch(core.switching, core.gen);
  // The selected realm's computers. The query is keyed by the realm (undefined until that realm answers), but the
  // answer is the realm's only behind a realm host: with realm host scoping off it is the whole account's and the
  // Hub filters in the browser (core/realm filterRows). pickComputer holds that one filter: asked for a row by its
  // own id it answers the row only when the selected realm holds it (stopped too). The picker, setComputer and the
  // effect below all read this list, so they agree on what the realm holds.
  const realmRows = rows.data?.list;
  const realm = core.realm;
  const containers = useMemo(() => realmRows?.filter((c) => pickComputer([c], { realm, remembered: c.id }) === c), [realmRows, realm]);
  // Whole means whole as of a read that has not failed since: TanStack keeps the old answer beside a failed refetch's error, and
  // absence from those rows must not drop or re-pick the person's computer.
  const whole = rows.data?.whole === true && !rows.error;
  // Whether this answer proves computer `id` is not in the shown realm's list: a whole answer, and no row of that id whose
  // membership cannot be read (only the row's own membership matters, never another computer's).
  const provesAbsent = useCallback((id: string): boolean => whole && (realm === 'all' || !(realmRows ?? []).some((c) => c.id === id && !computerRealmsKnown(c))), [whole, realm, realmRows]);
  // Keep the page holding a restored selection active for label refreshes, only while page one lacks it.
  const account = core.account;
  const [restored, setRestored] = useState<{ account: string | null; realm: string; row: ContainerWire } | null>(null);
  const shownId = core.target?.container.id;
  const extra = restored && restored.account === account && restored.realm === realm && restored.row.id === shownId && !!containers && !containers.some((c) => c.id === shownId) ? restored.row : null;
  const want = rememberedComputerId();
  // One whose own row names other realms is not looked for on the later pages of this one: the first of the list stands in, as in a short list.
  const seeking = !!containers && !core.target && !!want && !provesAbsent(want) && !computerOutsideRealm(want, realm) && !containers.some((c) => c.id === want);
  // A computer shown (a link that names it chose it) that the first page of a longer list lacks is read from the later pages too,
  // so the top bar names it: a page that acts on it never stands under "Computer not listed".
  const more = !!containers && !rows.error && rows.data?.whole === false;
  const unlisted = !!shownId && more && !!containers && !containers.some((c) => c.id === shownId);
  // One asked for by its id (setComputer) that a longer list's first page lacks. In a ref, so the render that drops the one before it
  // knows of it already; it holds until a computer is shown or the person chooses.
  const asked = useRef<{ account: string | null; realm: string; id: string; rev: number } | null>(null);
  const [, askedNow] = useState(0);
  const a = asked.current;
  const sought = a && !shownId && a.account === account && a.realm === realm && a.rev === computerChoiceRev() ? a.id : null;
  const follow = sought ?? extra?.id ?? (seeking ? want : unlisted ? shownId : null);
  const later = useComputersAll({ enabled: !!follow && account !== null && !core.loggingOut, throughId: follow ?? undefined });
  const found = useMemo(() => {
    if (!follow || !later.rows) return null;
    const row = later.rows.find((c) => c.id === follow) as ContainerWire | undefined;
    return row && isComputerRow(row) && pickComputer([row], { realm, remembered: row.id }) === row ? row : null;
  }, [follow, later.rows, realm]);
  // Each answer that has not failed since is the latest accepted row of every computer it holds (core noteComputerRows): a row
  // that withholds its server_name suspends new requests to the computer, and the current target follows its row's routing node.
  // A failed refetch (TanStack keeps the old answer beside its error) or a list without the computer changes nothing.
  const answered = rows.error ? undefined : rows.data?.list;
  useEffect(() => { if (answered) noteComputerRows(account, answered); }, [answered, account]);
  // No computer shown yet: choose the remembered one, else the first running one. Not when the person chose none
  // (All computers): core remembers that choice and pickComputer returns null for it. A computer shown that the
  // realm's list does not hold is chosen again from it, or dropped when nothing there can be picked; with more
  // pages the list cannot tell, so it stays. Held means in the list the picker shows, so a computer the person
  // picks is never taken back.
  useEffect(() => {
    if (!containers) return;
    const shown = core.target?.container.id;
    // Chosen since this was drawn: a page's link gate (LinkedComputer) reads the same list, and its effect runs before this one in the
    // same pass. That choice stands; this effect runs again with it.
    if (snapshot().target?.container.id !== shown) return;
    if (shown) {
      asked.current = null;
      if (found && found !== extra) setRestored({ account, realm, row: found });
      if (!provesAbsent(shown) || containers.some((c) => c.id === shown)) return;
      const pick = pickComputer(containers);
      if (pick) chooseComputer(pick, { auto: true });
      else dropComputer();
      return;
    }
    // The remembered computer found on a later page is shown again. Not found (yet, or ever: a walk over several pages
    // never proves a computer gone, core useComputersAll): its absence is unproven, so no other computer replaces it
    // (chooseComputer would remember that one instead).
    // Its row is routing evidence first (core noteComputerRows), as page one's are: an older server_name recorded for it
    // would otherwise refuse every agent and kit call to the target just chosen from this row.
    if (found) { noteComputerRows(account, [found]); setRestored({ account, realm, row: found }); chooseComputer(found, { auto: true }); return; }
    // Nor does another stand in for one that was asked for: the page asks for a pick then. Read from the ref: a part of the page may
    // have asked in this same pass, its effect before this one.
    const by = asked.current;
    if (seeking || (by && by.account === account && by.realm === realm && by.rev === computerChoiceRev())) return;
    if (containers.length === 0) return;
    const pick = pickComputer(containers);
    if (pick) chooseComputer(pick, { auto: true });
  }, [core.target, containers, found, extra, seeking, sought, provesAbsent, account, realm]);
  // The computer shown again from a later page stays in the list the shell shows while it is the one shown and the
  // read page does not hold it: the picker and the sidebar name it (never "Computer not listed" for the computer just
  // found) and mark it selected. It is the row as the walk read it; only this account's, in the realm it was found in.
  // What a list proves absent is still judged on the read page alone (the effect above).
  const listed = useMemo(() => (containers && extra ? [...containers, extra] : containers), [containers, extra]);
  // Whether the realm's list is known (an unknown list never reads as none). Known once rows came, or a whole
  // list answered zero and no read since failed (TanStack keeps the old answer beside a failed refetch's error).
  // Otherwise loading while a read runs (or none has answered yet; fetching wins over a held error), else unknown:
  // the read failed, or an empty first page of a longer list may hide the realm's computers on a later page.
  const listKnown = !!containers && (containers.length > 0 || (whole && !rows.error));
  const computersRead: ShellData['computersRead'] = listKnown ? undefined : rows.isFetching || (!rows.data && !rows.error) ? 'loading' : 'unknown';
  const refetchComputers = rows.refetch;
  const long = useLongMaking(listed);
  // Only the computers of the read page: one kept from a later page is not followed (this read says nothing about it, not
  // even that it is gone), and its page says to come back instead.
  const { watched, started } = useStartingWatch({
    scope: JSON.stringify([account, realm, core.gen]),
    account: core.loggingOut ? null : account,
    rows: containers,
    answeredAt: rows.dataUpdatedAt,
    // From the read itself, never rows.errorUpdatedAt: of an answer without a list that one is the time of each draw, and reading
    // it would draw the whole Hub without end. Such an answer failed when it came.
    failedAt: Math.max(queryClient.getQueryState(containersQuery.key(undefined))?.errorUpdatedAt ?? 0, rows.error ? rows.dataUpdatedAt : 0),
    error: rows.error,
    // Joins a read that is already out (Home's, the Bots badge's): never a second one beside it.
    read: () => refetchComputers({ cancelRefetch: false }),
  });
  useStandingWatch({ scope: JSON.stringify([account, realm, core.gen]), rows: containers, answeredAt: rows.dataUpdatedAt, read: () => refetchComputers({ cancelRefetch: false }) });
  useReturnWatch({
    // While a computer is starting, the watch on it reads the list by itself, back in the tab too, at a pace it keeps count of.
    listed: account !== null && !core.loggingOut && rows.data !== undefined && watched.size === 0,
    answeredAt: rows.dataUpdatedAt,
    read: () => readQuietly(() => refetchComputers({ cancelRefetch: false })),
  });

  // The chats of every running computer, read once for all pages: which of them wait, and whether all have answered (waitingChats.ts).
  const chatHosts = useMemo(() => (mayReadComputers ? containers ?? [] : []).flatMap((c) => c.id && c.project_id && computerState(c.status) === 'running'
    ? [{ id: c.id, project: c.project_id, name: textOf(c.name), node: routingNode(c), realms: realmsIn(c) }] : []), [mayReadComputers, containers]);
  const shownRow = listed?.find((c) => c.id === shownId);
  const openGates = useOpenGates();
  // Computers of other realms, where the list read holds them (see realmRows): only for what waits there.
  const farHosts = useMemo(() => (mayReadComputers && containers ? realmRows ?? [] : []).flatMap((c) => c.id && c.project_id && computerState(c.status) === 'running' && !containers?.includes(c)
    ? [{ id: c.id, project: c.project_id, name: textOf(c.name), node: routingNode(c) }] : []), [mayReadComputers, realmRows, containers]);
  const { chats: realmChats, unheard } = useRealmChats(computersRead === 'loading' ? undefined : chatHosts, farHosts, shownRow ? savedChats.map((r) => ({
    computer: computerHandle({ id: shownRow.id, name: textOf(shownRow.name) || t('top.computerUnnamed') }), id: shownRow.id, realm: r.realm, sid: r.id, title: chatTitle(r.name, r.firstMessage),
  })) : [], openGates);
  // The Bots' number holds those that wait in another realm too, once the first number may be said at all.
  const farBots = realmChats.known ? realmChats.bots.length : 0;
  const botsWaiting = farBots ? (botsRead?.count ?? 0) + farBots : botsRead?.count;
  const botsWaitingAtLeast = botsRead?.atLeast ?? farBots > 0;

  // The Bots, read once for all: the menu, the phone's list and the pages show these same rows.
  const botHosts = useMemo(() => (mayReadComputers ? realmRows?.flatMap((c) => c.id && c.project_id && computerState(c.status) === 'running'
    ? [{ id: c.id, project: c.project_id, addressed: !!routingNode(c), name: textOf(c.name) }] : []) : []), [mayReadComputers, realmRows]);
  const botRows = useBotRows(botHosts ?? NO_HOSTS);
  const botRowsKey = JSON.stringify(botRows);
  const menuBots = useMemo(() => botRows, [botRowsKey]); // eslint-disable-line react-hooks/exhaustive-deps -- the key is all of it: the same rows keep the same list
  const silentKey = useSilentComputers(botHosts ?? NO_HOSTS).join(' ');
  const silent = useMemo(() => (silentKey ? silentKey.split(' ') : []), [silentKey]);
  const wasSilent = useRef(silent);
  useEffect(() => {
    askVersionAgain(wasSilent.current.filter((id) => !silent.includes(id)));
    wasSilent.current = silent;
  }, [silent]);

  // What the notices and Billing say of "Needs you" (needNotices.tsx), each kept for the account it was read for.
  const [noticesRead, setNoticesRead] = useState<{ account: string | null; rows: NonNullable<ShellData['needNotices']> | null }>();
  const [dueRead, setDueRead] = useState<DueRead & { account: string | null }>();
  const onNotices = useCallback((read: NonNullable<ShellData['needNotices']> | null) => setNoticesRead({ account, rows: read }), [account]);
  const onDue = useCallback((read: DueRead) => setDueRead({ account, ...read }), [account]);
  const noticesFailed = noticesRead?.account === account && noticesRead.rows === null;
  // Those that could not be read have no rows, and the bell does not wait for them.
  const needNotices = noticesRead?.account === account ? noticesRead.rows ?? NO_NOTICES : undefined;
  const due = dueRead?.account === account ? dueRead.due : undefined;
  const dueUnknown = dueRead?.account === account && !dueRead.known;

  const [keep] = useState(() => sameRows<ShellComputer>());
  const value = useMemo<ShellData>(() => {
    const realms: ShellRealm[] = (realmsView.rows ?? []).map((r) => ({
      id: r.id,
      name: r.name.kind === 'alias' || r.name.kind === 'short' ? r.name.text : t('top.realmAll'),
      color: r.tint || undefined,
      computers: r.computers,
    }));
    /** 'global' is what was started in All realms. */
    const realmName = (id: string) => realms.find((r) => r.id === id)?.name ?? t('top.realmAll');
    const places = computerPlaces(listed ?? []);
    const servers = computerServers(listed ?? []);
    const computers = keep((listed ?? []).map((c, i): ShellComputer => ({
      id: c.id,
      project: c.project_id || undefined,
      projectName: textOf(c.project_alias) || undefined,
      ssh: textOf(c.ssh_hostname) || undefined,
      target: targetOfRow(c) ?? undefined,
      name: textOf(c.name) || t('top.computerUnnamed'),
      location: places[i],
      server: servers[i] ?? undefined,
      serverFacts: computerServerFacts(c),
      flag: countryFlag(c.server?.country) || undefined,
      place: placeLine(c.server ?? {}) || undefined,
      running: String(c.status ?? '').toLowerCase() === 'running',
      state: computerShownState(c),
      lifecycle: computerStanding(c),
      ...(computerBeingMade(c.status) ? { making: long.has(c.id) ? 'long' as const : 'now' as const } : {}),
      // Only a normalised hex reaches the shell; anything else is no colour, so no mark.
      color: computerColor(c) ?? undefined,
    })));
    const selected = computers.find((c) => c.id === core.target?.container.id);
    const failed = computers.filter((c) => c.state === 'failed' || c.state === 'expired').map((c) => c.name);
    const id = core.identity;
    // The account's display name first (alias), else its username, else its email.
    const name = id?.alias || id?.username || id?.email;
    return {
      realms,
      realmId: realmsView.selected,
      setRealm: realmsView.pinned === null ? (r: string) => void startSwitch(r).done : undefined,
      refreshRealms: realmsView.pinned === null ? () => refreshRealms(core.gen) : undefined,
      switchingTo,
      computers,
      computersRead,
      retryComputers: () => refetchComputers(),
      startsWatched: watched,
      computerId: core.target?.container.id,
      setComputer: (cid: string) => {
        const c = listed?.find((x) => x.id === cid);
        if (c) { chooseComputer(c); return; }
        if (!more || cid === core.target?.container.id) return;
        // It may stand on a later page: until it is read, nothing acts on the one shown before.
        asked.current = { account, realm, id: cid, rev: computerChoiceRev() };
        dropComputer();
        askedNow((n) => n + 1);
      },
      computersMore: more,
      // Core remembers the choice, so no list answer picks a computer again until the person does.
      clearComputer: () => void chooseNoComputer(),
      account: name ? { name, detail: id?.email && id.email !== name ? id.email : undefined } : undefined,
      signOut: () => requestSignOut(),
      unread,
      unreadCapped,
      botsWaiting,
      botHosts,
      menuBots,
      openGates,
      botsNeedingYou: [
        ...botsNeedingYou,
        ...(realmChats.known ? realmChats.bots : []).map(({ row, ...b }) => {
          const { ask, why } = botSays(row);
          return { ...b, elsewhere: { realm: realmName(b.realm), ask, why: why || 'answer' as const } };
        }),
      ].flatMap((b) => {
        const host = realmRows?.find((c) => c.id === b.computerId);
        return host ? [{ ...b, computerName: textOf(host.name) || t('top.computerUnnamed') }] : [];
      }),
      botsWaitingAtLeast,
      reports,
      waitingChats: selected || chatHosts.length ? realmChats.waiting.map((c) => (realmsView.selected === 'all' || c.realm === realmsView.selected ? c
        : { ...c, elsewhere: realmName(c.realm) })) : undefined,
      counting: account !== null && !realmChats.known,
      chatsAtLeast: realmChats.atLeast,
      needNotices: needNotices?.filter((n) => !isTold(n, failed, due)),
      due: due ?? undefined,
      // Billing that has not answered in time is as unknown as one that failed.
      dueUnknown: dueUnknown || (account !== null && realmChats.late && due === undefined),
      noticesUnread: noticesFailed || (account !== null && realmChats.late && needNotices === undefined),
      needsBeside: besideUnread(needNotices ?? [], failed, due),
      bellCounting: account !== null && !realmChats.late && (needNotices === undefined || due === undefined),
      chatHosts,
    };
  }, [realmsView, realmRows, containers, whole, more, realm, listed, long, computersRead, refetchComputers, watched, core.identity, core.target, core.gen, switchingTo, unread, unreadCapped, mayReadComputers, botsWaiting, botsNeedingYou, botsWaitingAtLeast, reports, realmChats, chatHosts, botHosts, menuBots, openGates, account, needNotices, noticesFailed, due, dueUnknown, keep, t]);

  return (
    <ShellDataProvider value={value} silent={silent} unheard={unheard}>
      {children}
      <StartedSay started={started} />
      <RoomWatch rows={containers as readonly RoomRow[] | undefined} account={core.loggingOut ? null : account} scope={JSON.stringify([realm, core.gen])} whole={whole} />
      {account !== null && !core.loggingOut && <NeedReaders key={account} notices={unread === undefined ? undefined : unread > 0} onNotices={onNotices} onDue={onDue} />}
      {hostEnv().browserPage === true && <BotAlertRunner />}
    </ShellDataProvider>
  );
}
