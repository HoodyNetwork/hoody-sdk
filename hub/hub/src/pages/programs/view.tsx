// The programs page: the background programs of the selected computer and an inspector for the selected one. The selection, the filters
// and the search live in the URL, so Back and deep links work.
// Beside this page's list, the addresses of two older tabs: Apps (?tab=apps: the apps opened on
// demand, and Open an app; the apps page's AppsSection, loaded on demand, with its own app-prefixed URL keys; where the
// Apps page has that list it leads there, appsMoved.ts) and
// Ports & aliases (?tab=ports: every open port of the computer and its aliases, parts/PortsTab; in the browser it leads to
// the computer's Programs & addresses, portsMoved.ts).
import {
  AgentHint, artPrograms, askOn, Button, ComputerLink, ComputerRequired, DataTable, Drawing, EmptyState, Link, LinkButton, LinkedComputerPage, ListDetailPage, openOutside, Skeleton, StatusPill, Tag, TextButton, When, createColumnHelper,
  followPageLink, useAskDock, useContainerNarrow, useDataView, useGo, useLinkedComputer, usePageArrangement, usePageLink, useSearchParam, useStringParts, useStrings, useWindow, useWindowTitleDetail, UnreachableState, type RowAction, type Translate,
} from '@kit';
import { reachOf, portAddress, programModel as model, programProof as proves, temporaryStopProves, useAgentScopeFacts, useCan, useChangesVersion, useProgramPorts, type Target } from '@core';
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { LAUNCH_PARAM, links as appLinks, loadLauncher } from '../apps/links';
import { links as computersLinks } from '../computers/links';
import { links as guideLinks } from '../guide/links';
import { logsLinkFor } from '../logs/links';
import { links as scriptsLinks } from '../scripts/links';
import { Keep } from './keep/Keep';
import { KEEP_WIN, NEW_PARAM, links as programLinks } from './links';
import { useProgramsView } from './viewRoute';
import { coreHolds, discardPress, dismissPress, errorKind, heldOf, liveHold, readOverview, completePress, useAliases, useComputer, useOpScope, useOverview, usePress, useReceipt, useRuntime, type CoreHold } from './data';
import {
  type Action, type Row, STATE_FILTERS, duration, portsUp, programAliases, searchText, stateTest, tone,
} from './logic';
import { pageFaq } from './faq';
import { Detail, ProgramFooter, hasProgramFooter, type Confirm } from './parts/Detail';
import { useEditProgram } from './parts/EditProgram';
import { useRemoveProgram } from './parts/RemoveProgram';
import { removeBusy, removeStore } from './parts/remove';
import { Area, StateWord } from '../../kit/look';
import { ThingLink, type ThingLinkProps } from '../../kit/thing';
import { ProgramsTop, type Place } from './look/Look';
import look from './look/Look.module.css';
import { AppsRow } from './run/AppsRow';
import { firstAddress } from './run/address';
import { askPortsAgain } from './run/answer';
import { AddressLine, ProgramCard } from './run/Card';
import { Live } from './run/Live';
import { RunBox } from './run/RunBox';
import { Store } from './run/Store';
import { useAwaited, useSoon } from './run/soon';
import { useWho } from './run/who';
import { WhoPick } from './run/WhoPick';
import type { Way } from './run/ways';
import rs from './run/run.module.css';
import runStrings from './run/strings.en.json';
import { Run } from './runwin/Run';
import { giveCommand } from './runwin/given';
import { KIND_FIELD, NAME_META, NOTE_FIELD, STATE_FIRST_FOCUS, UP_COLUMN, stateMeta } from './parts/listPlan';
import { PortsTab, type ProgramsTab } from './parts/PortsTab';
import { appsGo, appsMoved } from './appsMoved';
import { portsMoved } from './portsMoved';
import { isHeld, opKey, opsStore, useOps, type Op } from './parts/ops';
import { endsShort, endsText, problemText, stateLabel } from './parts/words';
import { usePhases } from './parts/phase';
import strings from './strings.en.json';
import sbStrings from './sandbox/strings.en.json';
import { SandboxChip } from './sandbox/SandboxChip';
import { lifecycleOut, pressBlocked, removalOut, useSandboxBusy } from './sandbox/busy';

const col = createColumnHelper<Row>();
/** A program's sign, from what the computer says of it: Hoody's own, one that ends by itself, one with a port, any other. */
const signOf = (r: Row) => (r.scope === 'system' ? 'hub' : r.scope === 'temporary' ? 'clock' : r.port !== null || r.range ? 'web' : 'terminal');
/** Why a row needs a look, under its name (problemText says the same with the name, for a line that stands alone). */
const whyText = (t: Translate<typeof strings>, r: Row): string | null => {
  if (r.refused !== undefined) return t('why.docker');
  if (r.state === 'failed' || r.state === 'fatal') return t('why.start');
  if (r.state === 'restarting') return t('why.restarting');
  if (r.state === 'ended') return r.exitCode === null ? t('why.endedPlain') : t('why.ended', { n: r.exitCode });
  return r.state === 'unknown' ? t('why.unknown') : null;
};
/** A program of the person's with a port: it has a web address, running or not. */
const isWeb = (r: Row) => r.scope !== 'system' && r.scope !== 'temporary' && (r.port !== null || r.range !== null);
/** The terminal's sections supply the kind that its compact rows omit. */
const groupOf = (r: Row) => (isWeb(r) ? 'web' : r.attention ? 'attention' : r.scope === 'system' ? 'system' : r.scope === 'temporary' ? 'temporary' : 'quiet');
/** So many programs at an address keep their picture; more of them keep to their words. */
const PICTURES = 9;
/** From so many programs on, the state filter stands open in the bar. */
const MANY = 7;
const AppsSection = lazy(() => loadLauncher().then((m) => ({ default: m.AppsSection })));

// Whether core holds this page's send `hold` names on the row.
const ownHeld = (holds: readonly CoreHold[], rowKey: string, hold: string | undefined) => hold !== undefined && holds.some((h) => h.own && h.rowKey === rowKey && h.hold === hold);

// A change core holds, as the row shows it: this page's own with its token (Check again, Dismiss), another page's
// read-only with its sender.
function opOfHold(h: CoreHold): Op {
  const p = h.press;
  const base = { act: p.action, target: p.target, port: p.port, press: p, status: 'unknown' as const, ...(p.boot !== undefined ? { boot: p.boot } : {}) };
  if (!h.own) return { ...base, from: 'other', ...(h.fromPage ? { fromPage: h.fromPage } : {}) };
  return { ...base, ...(h.hold ? { hold: h.hold } : {}), ...(p.action === 'restart' && h.key ? { key: h.key } : {}) };
}

/** A link that names its computer (`?computer=`) shows that one first: Stop, Restart and Remove act on the computer shown. */
export default function ProgramsPage() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <><Programs /><Run /><Keep /></>;
}

function Programs() {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const ts = useStrings(sbStrings);
  const tr = useStrings(runStrings);
  const trp = useStringParts(runStrings);
  const { byId } = pageFaq(t);
  const go = useGo();
  const computer = useComputer();
  // The tab drawn and the tab bar's choice (viewRoute.ts: the route first, then the theme's default tab).
  const { tab: place, choose: chooseTab } = useProgramsView();
  // The opened apps stand on the Apps page where that page is served (appsMoved.ts): a theme that opens this page on them
  // opens the programs.
  const appsLink = usePageLink('apps');
  const appsAway = appsMoved() && appsLink?.kind === 'hub';
  const tab = place === 'apps' && appsAway ? 'running' : place;
  // The theme's arrangement of the Running tab (running/main): a block it leaves out is not drawn. FULL (no theme)
  // draws every one in today's place.
  const runningArr = usePageArrangement('programs').screen('running', 'main');
  // The open program's sandbox-wait line (in its Detail body), which its footer actions point at.
  const waitId = useId();
  // A stopped computer shows the stopped state below and no list: its daemon is not polled meanwhile.
  const overview = useOverview(computer.data?.running !== false);
  const press = usePress();
  const readReceipt = useReceipt();
  const allOps = useOps();
  const scope = useOpScope();
  const part = scope.part;
  // A sandbox save of a program that may have gone through holds its actions (the save can itself restart it).
  const sandboxBusy = useSandboxBusy();
  // The changes core holds on this computer (any realm, this page's and other pages'), read from core on every
  // lock move.
  const changes = useChangesVersion();
  const holds = useMemo(() => {
    void changes;
    return coreHolds(scope.target);
  }, [changes, scope.target]);
  // This computer's ops only, by row key, reconciled with core: this page's "may have gone through" counts only
  // while core still holds that send (by its token): proved, dismissed or sent again in another tab, it never
  // masks what core holds now. A held change of this page with no row here (a realm switch, a reload) shows from
  // core with its token, so Check again and the warned Dismiss stay reachable. A change another page holds shows
  // read-only on its program (and blocks every action of it) unless this page's own press there is still working
  // or unconfirmed.
  const ops = useMemo(() => {
    const out = new Map<string, Op>();
    const pre = `${part}|`;
    for (const [k, v] of allOps) {
      if (!k.startsWith(pre)) continue;
      const rk = k.slice(pre.length);
      if (v.status === 'unknown' && !ownHeld(holds, rk, v.hold)) continue;
      out.set(rk, v);
    }
    for (const h of [...holds].sort((a, b) => Number(b.own) - Number(a.own))) {
      if (isHeld(out.get(h.rowKey))) continue;
      out.set(h.rowKey, opOfHold(h));
    }
    return out;
  }, [allOps, part, holds]);
  // The page's own store follows core, read afresh here: a row whose send core no longer holds goes, a Check under
  // way included (its late answer then shows only what it freed itself), and a held change of this page with no
  // row is recorded with its token, so Check again and Dismiss act on it (and on exactly its send).
  const target = scope.target;
  useEffect(() => {
    const now = coreHolds(target);
    const pre = `${part}|`;
    for (const [k, v] of opsStore.snapshot()) {
      if (k.startsWith(pre) && v.status === 'unknown' && !ownHeld(now, k.slice(pre.length), v.hold)) opsStore.clear(k);
    }
    for (const h of now) if (h.own && !isHeld(opsStore.get(opKey(part, h.rowKey)))) opsStore.set(opKey(part, h.rowKey), opOfHold(h));
  }, [holds, allOps, part, target]);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const said = useMemo(() => (overview.data ? model(overview.data) : null), [overview.data]);
  // The daemon names no port of a program that has a single one: it is read from the program itself (core programPorts).
  const portless = useMemo(() => (said?.rows ?? []).filter((r) => r.scope === 'yours' && r.port === null && r.range === null).map((r) => ({ id: r.id, runs: r.state === 'running' })), [said]);
  const up = computer.data?.running !== false;
  const runtime = useRuntime(up && portless.length > 0);
  const [again, setAgain] = useState(0);
  const { ports } = useProgramPorts(up ? scope.target : null, said && portless, { listeners: runtime.isError ? undefined : runtime.data?.yours, system: runtime.data?.system, waiting: runtime.isPending, refetch: runtime.refetch, again, webOnly: true });
  const listed = useMemo(() => (said && ports.size > 0 ? { ...said, rows: said.rows.map((r) => (r.scope === 'yours' && r.port === null && r.range === null ? { ...r, port: ports.get(r.id) ?? null } : r)) } : said), [said, ports]);
  const m = usePhases(listed, scope.target);
  // Remove (programs the person added only; parts/remove.ts): asked from the row menu or the inspector's, confirmed in
  // the inspector's dialog. No removal is asked or sent while another change of the program is held or out.
  const refetchList = useCallback(() => void overview.refetch(), [overview]);
  // An edit can change a program's port, and Reload asks for everything: the ports are read again too.
  const refetchAll = useCallback(() => { setAgain((n) => n + 1); void overview.refetch(); }, [overview]);
  // Edit (the same programs; parts/edit.ts): its drawer is the inspector's too. An edit and a removal of one program
  // each wait for the other, as both wait for a held start or stop and for a sandbox save. Edit also waits for a start,
  // stop, restart, boot change or a removal of the program out or held in ANY tab (core's lists, sandbox/busy.ts; this
  // tab's stores know only its own sends), as Remove does (parts/RemoveProgram.tsx): the view re-renders on core's
  // change version through useSandboxBusy.
  const edit = useEditProgram({ part, target, rows: m?.rows, refetch: refetchAll, blocked: (r) => isHeld(ops.get(r.key)) || sandboxBusy(r.key, r.id) || removeBusy(removeStore.get(opKey(part, r.key))) || lifecycleOut(target, r.key, r.id) || removalOut(target, r.id) });
  const remove = useRemoveProgram({ part, target, rows: m?.rows, refetch: refetchList, blocked: (r) => isHeld(ops.get(r.key)) || sandboxBusy(r.key, r.id) || edit.busy(r.key) });

  // ── Actions (one request per press, never resent) ──────────────────────────────

  const run = useCallback(
    async (row: Row, action: Action, o: { port: number | null; range: boolean; boot?: boolean }, at: { part: string; target: Target }) => {
      const k = opKey(at.part, row.key);
      // A sandbox save, a removal or an edit of the program out, held or not known yet (this tab's or any tab's)
      // holds every other action of it (sandbox/busy.ts pressBlocked).
      if (pressBlocked(at.part, at.target, row)) return;
      const cur = opsStore.get(k);
      // A row of this page's whose send core no longer holds blocks nothing (core refuses what it still holds).
      if (isHeld(cur) && !(cur?.status === 'unknown' && !liveHold(cur.press, cur.hold))) return;
      const args = { kind: row.scope === 'temporary' ? 'temp' : 'prog', id: row.id, action, port: o.port, range: o.range, target: at.target, ...(o.boot !== undefined ? { boot: o.boot } : {}) } as const;
      // A change Computers holds on this program blocks every action of it, read straight from core: nothing is
      // sent and nothing flashes "Working" (the row already shows it read-only).
      if (coreHolds(at.target).some((f) => !f.own && f.rowKey === row.key)) return;
      opsStore.set(k, { act: action, target: at.target, port: o.port, status: 'working', press: args, ...(o.boot !== undefined ? { boot: o.boot } : {}) });
      const res = await press(args);
      if (res.outcome === 'done' || res.outcome === 'stale') opsStore.clear(k);
      else if (res.outcome === 'pending') opsStore.patch(k, { status: 'unknown', ...(res.key ? { key: res.key } : {}), ...(res.hold ? { hold: res.hold } : {}) });
      else if (res.outcome === 'not_sent' && res.code === 'HELD_BY_OTHER') opsStore.clear(k);
      else if (res.outcome === 'not_sent' && res.code === 'READ_BACK_FIRST') {
        // HELD_BY_OTHER (a core that names it) and a READ_BACK_FIRST for Computers' hold: the row shows that hold
        // read-only from core, never "not sent".
        // An earlier send of this action (this page's or Computers') may have gone through: held, never "not
        // sent". One Computers sent is its own to check or dismiss (core frees it only for its sender): the row
        // shows it read-only from core. This page's own restart's Check reads its receipt by the key core keeps.
        const held = heldOf(args);
        if (held?.by === 'other') opsStore.clear(k);
        else opsStore.patch(k, { status: 'unknown', ...(action === 'restart' && held?.key ? { key: held.key } : {}), ...(held?.hold ? { hold: held.hold } : {}) });
      } else if (res.outcome === 'not_sent') opsStore.patch(k, { status: 'refused', ...(res.code ? { code: res.code } : {}) });
      else opsStore.patch(k, { status: 'failed', ...(res.code ? { code: res.code } : {}) });
      void overview.refetch();
      return res.outcome;
    },
    [press, overview],
  );

  const selectRef = useRef<(key: string) => void>(() => undefined);
  const select = useCallback((key: string) => selectRef.current(key), []);

  const onAct = useCallback(
    (row: Row, action: Action, o: { port: number | null; range: boolean; boot?: boolean }) => {
      const target = scope.target;
      if (!target) return;
      if (row.scope === 'system' && (action === 'stop' || action === 'restart')) {
        select(row.key);
        setConfirm({ part, key: row.key, act: action, port: o.port, range: o.range });
        return;
      }
      // The press's outcome goes back to the caller (the Sandbox note's Restart now closes on a known 'done').
      return run(row, action, o, { part, target });
    },
    [run, select, part, scope.target],
  );

  // A confirmation belongs to the computer it was asked on: a switch closes it.
  useEffect(() => {
    setConfirm((c) => (c && c.part !== part ? null : c));
  }, [part]);

  const onConfirm = useCallback(() => {
    if (!confirm) return;
    setConfirm(null);
    const target = scope.target;
    // Validate the captured target before sending: same partition, and the row read on it.
    if (!target || confirm.part !== part) return;
    const row = m?.rows.find((r) => r.key === confirm.key);
    if (row) void run(row, confirm.act, { port: confirm.port, range: confirm.range }, { part, target });
  }, [confirm, m, run, part, scope.target]);

  // Check again reads only: it never sends the action a second time. It reads the op's own computer.
  const onCheck = useCallback(
    async (row: Row, shown: Op) => {
      const k = opKey(part, row.key);
      const op = opsStore.get(k);
      // One Check at a time, of the send its control showed (its token): a newer send in the store since then is
      // not this Check's. An answer counts only while its op is still the one shown (no dismiss or new press in
      // between), so a stale answer never completes or discards a newer press. Computers' change is checked on
      // Computers.
      if (shown.status !== 'unknown' || shown.from === 'other') return;
      if (!op || op.status !== 'unknown' || op.checking || op.from === 'other' || op.hold !== shown.hold) return;
      opsStore.patch(k, { checking: true });
      const mine = opsStore.get(k);
      const current = () => opsStore.get(k) === mine;
      if (op.act === 'restart') {
        const held = liveHold(op.press, op.hold);
        // Core no longer holds this op's send (proved or dismissed elsewhere, or sent again: a new token): a receipt
        // of its key says nothing about a newer one. The list shows the real state.
        if (!held) {
          opsStore.clear(k);
          void overview.refetch();
          return;
        }
        const key = op.key ?? held.key;
        const receipt = key ? await readReceipt(row.id, key, op.target) : 'unknown';
        if (!current()) return;
        // Core hears what the check proved before the row frees up (the next press must find it completed: a new request).
        if (receipt === 'completed') {
          // Core's answer decides: a send it did not free is still held, so the row stays (stuck) and shows it.
          const freed = await completePress(op.press, op.hold);
          if (current()) {
            if (freed) opsStore.clear(k);
            else opsStore.patch(k, { checking: false, stuck: true });
          }
        } else if (receipt === 'failed') {
          // It stopped and did not start again: the restart is over, so its key goes with its lock. Freeing it
          // drops the row from core at once (the store follows), so the failure shows when this Check freed it.
          const freed = await discardPress(op.press, op.hold);
          if (freed && (current() || !opsStore.get(k))) opsStore.set(k, { act: op.act, target: op.target, port: op.port, press: op.press, status: 'failed', code: 'START_FAILED' });
          // Core's answer decides, as for a proof: a send it did not free is still held, so the Check ends and the row shows it.
          else if (current()) opsStore.patch(k, { checking: false, stuck: true });
        }
        else if (current()) opsStore.patch(k, { checking: false, stuck: true });
        void overview.refetch();
        return;
      }
      let raw: unknown;
      let next: ReturnType<typeof model> = null;
      try {
        raw = await readOverview(op.target);
        next = model(raw);
      } catch {
        next = null;
      }
      if (!current()) return;
      if (!next) {
        opsStore.patch(k, { checking: false, stuck: true });
        return;
      }
      const after = next.rows.find((r) => r.key === row.key) ?? null;
      // A temporary program's stop is proved only as its declared proves judges it: leaving the list counts
      // only in a read that carries the temporary list at all.
      const proof =
        op.press.kind === 'temp'
          ? temporaryStopProves({ id: op.press.id }, [[raw]]) === 'applied'
          : proves(op.act, after, op.port, op.boot === undefined ? undefined : { boot: op.boot });
      if (proof === 'gone') {
        // The program left the computer: its change can no longer apply, so core lets go of it (key kept).
        const freed = await dismissPress(op.press, op.hold);
        if (freed && (current() || !opsStore.get(k))) opsStore.set(k, { act: op.act, target: op.target, port: op.port, press: op.press, status: 'gone' });
        else if (current()) opsStore.patch(k, { checking: false, stuck: true });
      }
      else if (proof) {
        const freed = await completePress(op.press, op.hold);
        if (current()) {
          if (freed) opsStore.clear(k);
          else opsStore.patch(k, { checking: false, stuck: true });
        }
      } else if (current()) opsStore.patch(k, { checking: false, stuck: true });
    },
    [overview, readReceipt, part],
  );

  // Dismiss on "may have gone through" is the person's "forget it": core frees the held change (key kept). It acts
  // on the op its control showed: that op's hold only, never the store's op at the time,
  // which may be a newer send that landed while the warning was open. True when that send was let go.
  const onDismiss = useCallback(
    async (row: Row, shown: Op): Promise<boolean> => {
      const k = opKey(part, row.key);
      // Computers' change: core frees it only for Computers, so the note stays while core holds it.
      if (shown.from === 'other') return false;
      // A held change goes only when core freed it; an outcome already shown (failed, gone) just closes and frees
      // nothing in core.
      if (shown.status === 'unknown' && !(await dismissPress(shown.press, shown.hold))) return false;
      // The store's row goes only while it is still that send: by token for a held change, by identity otherwise.
      const now = opsStore.get(k);
      const same = shown.status === 'unknown' ? now?.status === 'unknown' && now.hold === shown.hold : now === shown;
      if (same) opsStore.clear(k);
      return true;
    },
    [part],
  );

  // Logs through the shell's page link and the Logs page's own logsLinkFor: inside the Hub the
  // program's output on this computer; a hidden page no Logs control (no classic fallback).
  const logsLink = usePageLink('logs');
  // Computers may be hidden in this Hub: then the stopped-computer message shows without the button.
  const computersLink = usePageLink('computers');
  // The Guide's topics through the shell's page link: the exact place inside the Hub, no button when this load hides
  // the Guide (no classic Guide).
  const guideLink = usePageLink('guide');
  const openGuide = useCallback(() => {
    if (!guideLink) return;
    if (guideLink.kind === 'hub') go(guideLinks.section('topics'));
    else followPageLink(guideLink, go);
  }, [guideLink, go]);
  const handle = computer.data?.handle ?? '';
  // ?tab=ports in the browser: this computer's Programs & addresses, where its ports and short addresses stand.
  const portsHref = tab === 'ports' && portsMoved() && computersLink?.kind === 'hub' && handle ? computersLinks.programs(handle) : null;
  useEffect(() => { if (portsHref) go(portsHref, { replace: true }); }, [portsHref, go]);
  // An address of the old Apps tab leads to the Apps page, or loses its tab (appsMoved.ts).
  const [tabParam, setTabParam] = useSearchParam('tab');
  const [appsel] = useSearchParam('appsel');
  const [appf] = useSearchParam('appf');
  const [appsWin] = useSearchParam('win');
  const [appsLaunch] = useSearchParam(LAUNCH_PARAM);
  const [appsNew] = useSearchParam(NEW_PARAM);
  const appsTo = tabParam === 'apps' && appsAway ? appsGo({ appsel, appf, win: appsWin, launch: appsLaunch, new: appsNew }) : null;
  useEffect(() => {
    if (appsTo === 'stay') setTabParam(undefined, { replace: true, keepScroll: true });
    else if (appsTo) go(appsTo, { replace: true });
  }, [appsTo, go, setTabParam]);
  // Where a change another page sent is checked or dismissed: on Computers, this computer's Programs tab.
  const senderPath = useCallback((page: string) => (page === 'computers' && handle ? `${computersLinks.item(handle)}&tab=programs` : undefined), [handle]);
  const logsHref = useCallback((row: Row, port: number | null) =>
    logsLinkFor({ computer: handle, program: row.id, from: programLinks.row(row.key), ...(port === null ? {} : { port }),...(tone(row.state) === 'danger' ? { output: 'errors' as const } : {}) }), [handle]);
  const onLogsCb = useCallback(
    (row: Row, port: number | null) => {
      if (!logsLink) return;
      if (logsLink.kind === 'hub') go(logsHref(row, port));
      else followPageLink(logsLink, go);
    },
    [logsLink, logsHref, go],
  );
  // Create alias: Computers' alias drawer for this computer (links.alias), for one port, or with no port (the Ports &
  // aliases tab's own Create alias), where the person types any port; Computers outside this Hub opens through its page
  // link. Not offered until the computer has a handle, nor on a Hub without Computers, nor in a token session whose
  // token cannot manage aliases (the drawer's create would be refused; the Ports & aliases tab already hides it).
  const canAliases = useCan('resources.proxy_aliases');
  const onAlias = useMemo(
    () =>
      computersLink && handle && canAliases
        ? (port?: number) => {
            if (computersLink.kind === 'hub') go(computersLinks.alias(handle, port));
            else followPageLink(computersLink, go);
          }
        : undefined,
    [computersLink, handle, canAliases, go],
  );
  // That computer's Ports tab on Computers, where an alias is removed (the Ports & aliases tab's Manage on Computers).
  const onManagePorts = useMemo(
    () =>
      computersLink && handle
        ? () => {
            if (computersLink.kind === 'hub') go(computersLinks.ports(handle));
            else followPageLink(computersLink, go);
          }
        : undefined,
    [computersLink, handle, go],
  );
  // What an alias goes to, linked where this Hub has the page: a script on Scripts, a desktop on Computers' Desktop tab;
  // none until the computer has a handle.
  const scriptsLink = usePageLink('scripts');
  const scriptHref = useMemo(
    () => (scriptsLink && handle ? (rootRel: string) => scriptsLinks.script(handle, rootRel) : undefined),
    [scriptsLink, handle],
  );
  const desktopHref = computersLink && handle ? computersLinks.desktop(handle) : undefined;
  // No Logs control until the computer has a handle (its name still loading), nor on a Hub without Logs.
  const onLogs = logsLink && handle ? onLogsCb : undefined;
  // The row's Open computer through the shell's page link: inside the Hub this computer on
  // Computers; none until the computer has a handle, nor when this load hides Computers (the classic
  // branch is unused).
  const openComputerCb = useCallback(() => {
    if (!computersLink) return;
    if (computersLink.kind === 'hub') go(computersLinks.item(handle));
    else followPageLink(computersLink, go);
  }, [computersLink, handle, go]);
  const openComputer = computersLink && handle ? openComputerCb : undefined;

  // A port's address on the computer shown (core builds it as Computers does).
  const addressOf = useCallback((port: number) => (scope.target ? portAddress(scope.target.project, scope.target.container, port) : ''), [scope.target]);

  // ── Table ───────────────────────────────────────────────────────────────────────────

  // Who can open an address: the computer's own rules, read once for the whole page (run/who.ts). A press on another choice
  // opens the Permissions tab, with the port filled in where only that port is to be opened to everyone.
  const who = useWho(scope.target, computer.data?.running === true && tab !== 'apps');
  const onWho = (port?: number) => {
    if (!computersLink) return;
    if (computersLink.kind === 'hub') go(port === undefined ? computersLinks.permissions(handle) : computersLinks.openSites(handle, port));
    else followPageLink(computersLink, go);
  };
  const whoPick = (of: string, port: number): ReactNode => {
    const w = who.of(port);
    if (!computersLink || !handle) return null;
    if (w === null) return <TextButton onPress={() => onWho()}>{tr('who.see')}</TextButton>;
    return <WhoPick who={w} name={of || t('unnamed')} computer={computer.data?.name ?? ''} port={port} onChange={onWho} className={rs.who ?? ''} />;
  };

  // How long it has been up, or when a temporary one ends; null with neither.
  const upCell = useCallback(
    (r: Row): ReactNode => {
      if (r.up !== null) return t('since', { d: duration(r.up) });
      if (r.ends !== null) return <When at={r.ends} text={endsText(t, r.ends)} />;
      return null;
    },
    [t],
  );
  // Active change status shown in the State column (dot + word), so the Ports column stays clean and never
  // squeezes a duplicate Check again button beside the drawer note.
  const rowStatus = useCallback(
    (r: Row): { label: string; tone: 'neutral' | 'warn' | 'danger' | 'ok'; working?: boolean } | null => {
      const ed = edit.attempt(r.key);
      const rm = remove.attempt(r.key);
      if (ed && (edit.busy(r.key) || !rm)) {
        if (ed.status === 'working') return { label: t('ed.working', { name: r.name || t('unnamed') }), tone: 'neutral', working: true };
        if (ed.status === 'unknown') return { label: t('op.pendingRow'), tone: 'warn' };
        return { label: ed.status === 'notSent' ? t('op.refusedShort') : t('ed.refusedShort'), tone: 'danger' };
      }
      if (rm) {
        if (rm.status === 'working') return { label: t('rm.working', { name: r.name || t('unnamed') }), tone: 'neutral', working: true };
        if (rm.status === 'unknown') return { label: t('op.pendingRow'), tone: 'warn' };
        return { label: rm.status === 'notSent' ? t('op.refusedShort') : t('rm.refusedShort'), tone: 'danger' };
      }
      const op = ops.get(r.key);
      if (!op) return null;
      // What was asked for, in the list's own words, until the computer says what came of it.
      if (op.status === 'working') return { label: op.port !== null || op.act === 'boot' ? t('op.working') : t(op.act === 'start' ? 'state.starting' : op.act === 'stop' ? 'state.stopping' : 'op.s.restart'), tone: 'neutral', working: true };
      if (op.status === 'unknown') {
        if (op.from === 'other') return { label: op.fromPage === 'computers' ? t('op.elsewhereRow', { page: t('page.computers') }) : t('op.elsewhereRowAny'), tone: 'warn' };
        return { label: t('op.pendingRow'), tone: 'warn' };
      }
      const label = op.status === 'refused' ? t('op.refusedShort') : op.status === 'gone' ? t('op.goneShort') : t('op.failedShort');
      return { label, tone: 'danger' };
    },
    [ops, remove, edit, t],
  );

  // The State cell's words. Where the list has no Up column (listPlan UP_COLUMN: the terminal), they also say how long
  // the program has been up, or when a temporary one ends, in the short wording ("Running · Ends 09:40 AM").
  const stateWords = useCallback(
    (r: Row): string => {
      const state = stateLabel(t, r.state, r.exitCode, r.downloading);
      if (UP_COLUMN) return state;
      const up = r.up !== null ? duration(r.up) : r.ends !== null ? endsShort(t, r.ends) : '';
      return up ? `${state} · ${up}` : state;
    },
    [t],
  );

  // The state stays visible during changes and includes partial port counts.
  const stateCell = useCallback(
    (r: Row): ReactNode => {
      const activeOp = rowStatus(r);
      if (activeOp) return <StatusPill tone={activeOp.tone} dot fullWidth>{activeOp.label}</StatusPill>;
      // "Running" alone would be half the truth of a program with several ports when only some of them run.
      const some = portsUp(r);
      const words = some ? t('parts', { up: some.up, n: some.n }) : '';
      return (
        <span className={look.state}>
          <StatusPill tone={tone(r.state)} dot fullWidth>{stateWords(r)}</StatusPill>
          {some ? (some.short ? <StateWord tone="wait" label={words} /> : <span className={look.since}>{words}</span>) : null}
        </span>
      );
    },
    [rowStatus, stateWords, t],
  );
  const small = useContainerNarrow(700);
  // A sandbox that is not as it was set needs a look too: each program shown says so once its sandbox is read.
  const [sandboxLooks, setSandboxLooks] = useState<ReadonlySet<string>>(new Set());
  const lookKey = useCallback((r: Row) => `${part}|${r.key}`, [part]);
  const onSandboxLook = useCallback((r: Row, look: boolean) => setSandboxLooks((was) => {
    if (was.has(lookKey(r)) === look) return was;
    const next = new Set(was);
    if (look) next.add(lookKey(r)); else next.delete(lookKey(r));
    return next;
  }), [lookKey]);
  // The computer's short addresses. A token without the alias permission reads none (as the Ports & aliases tab): api()
  // would refuse the read unsent (TOKEN_LACKS), and the refusal would show as a failed read whose Try again can never work.
  const aliasRead = useAliases(canAliases);
  const aliasRows = aliasRead.data;
  // The terminal's second line for a program without an address.
  const plainNote = useCallback((r: Row): ReactNode => {
    const why = whyText(t, r);
    if (why !== null) return r.scope === 'system' ? `${why} ${t('why.system')}` : why;
    const waits = r.waits ? t(`why.waits.${r.waits}`) : '';
    // One that runs still says what its sandbox needs.
    if (waits && r.state !== 'running') return waits;
    const start = waits || (r.lazy ? t('lazy') : r.boot ? t('boot') : r.scope === 'system' ? t('kind.system') : '');
    return <>{start ? <span>{start}</span> : null}{start ? '  ' : null}<SandboxChip row={r} quiet say onLook={onSandboxLook} /></>;
  }, [t, onSandboxLook]);
  // Where no card is drawn (listPlan NOTE_FIELD: the terminal), a row's own line says what a card does: the web address,
  // which opens while something answers there, or the note.
  const name = computer.data?.name ?? '';
  const rowNote = useCallback((r: Row): ReactNode => {
    const at = isWeb(r) ? firstAddress(r, aliasRows, addressOf) : null;
    if (!at) return plainNote(r);
    const where = at.host ?? tr('addr.port', { computer: name, port: at.port });
    // Why it needs a look, or what its start waits for, stands before the address.
    const why = whyText(t, r) ?? (r.waits ? t(`why.waits.${r.waits}`) : null);
    return (
      <>
        {why !== null && <span>{why}{'  '}</span>}
        {at.up ? <TextButton aria-label={tr('addr.open', { name: r.name || t('unnamed') })} onPress={() => openOutside(at.url)}>{where}</TextButton> : <span>{where}</span>}
        {'  '}
        <SandboxChip row={r} quiet say onLook={onSandboxLook} />
      </>
    );
  }, [aliasRows, addressOf, plainNote, name, onSandboxLook, t, tr]);
  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: NAME_META,
        cell: (c) => {
          const r = c.row.original;
          return <bdi className={look.name}>{r.name || t('unnamed')}</bdi>;
        },
      }),
      // List rows only: on a phone row the name keeps line 1 beside the state and truncates first, and the kind
      // leads line 2. A table says the kind once, in its group rows (Temporary programs, System programs).
      // Not in the terminal (listPlan KIND_FIELD): its group rows say the kind, and line 2 keeps the place for Sandbox.
      ...(KIND_FIELD
        ? [
            col.display({
              id: 'kind',
              header: t('col.kind'),
              meta: { list: 'meta', table: false, listWraps: true },
              cell: (c) => {
                const r = c.row.original;
                if (whyText(t, r) !== null) return null; // the reason and the repair keep one line, the same in every row
                if (r.scope === 'system') return <Tag>{t('systemTag')}</Tag>;
                if (r.scope === 'temporary') return <Tag>{t('tempTag')}</Tag>;
                return null;
              },
            }),
          ]
        : []),
      // What needs a look first, then what runs, then what is off: the second way to order the list, beside the name.
      col.accessor((r) => r.bucket, {
        id: 'state',
        sortDescFirst: false,
        header: t('col.state'),
        meta: { ...stateMeta(stateWords), list: 'meta' as const, listWraps: true },
        cell: (c) => stateCell(c.row.original),
      }),
      ...(NOTE_FIELD ? [col.display({ id: 'note', header: tr('addr.title'), meta: { list: 'meta', table: false, listWraps: true }, cell: (c) => rowNote(c.row.original) })] : []),
    ],
    [t, tr, stateWords, stateCell, rowNote],
  );
  const needsLook = useCallback((r: Row) => r.attention || sandboxLooks.has(lookKey(r)), [sandboxLooks, lookKey]);
  // Default order before the table applies a chosen sort and pages the rows.
  const rows = useMemo(() => {
    // A program with a single port has its address a moment later than its row: it stands where it will stand with it, or the rows
    // would move under a press.
    const late = (r: Row) => r.scope === 'yours' && r.range === null;
    const rank = (r: Row) => needsLook(r) ? 0 : NOTE_FIELD || isWeb(r) || late(r) ? 1 : r.scope === 'system' ? 3 : 2;
    return m && [...m.rows].sort((a, b) => rank(a) - rank(b));
  }, [m, needsLook]);

  const many = (m?.rows.length ?? MANY) >= MANY;

  const view = useDataView<Row>({
    rows: rows ?? undefined,
    columns,
    getRowId: (r) => r.key,
    search: (r) => [searchText(r)],
    // With a few programs the table keeps its search and this filter in its menu, until a link or a press asks for them.
    filters: [
      { id: 'state', label: t('filter.state'), ...(many ? { display: 'segmented' as const } : {}), value: (r) => STATE_FILTERS.filter((f) => (f === 'problems' ? needsLook(r) : stateTest(r, f))), options: STATE_FILTERS.map((f) => ({ value: f, label: t(`f.${f}`) })) },
    ],
    pageSize: 50,
    isLoading: overview.isPending,
    error: overview.error,
  });
  selectRef.current = (key) => view.open(key);
  const selected = view.activeId;
  const current = m?.rows.find((r) => r.key === selected);
  // A program that was just added and is not listed yet, or one on its way up or down: the list is read again until it says so.
  const awaited = useAwaited(part, selected, !!current);
  useSoon(awaited === 'adding' || !!listed?.rows.some((r) => r.state === 'starting' || r.state === 'stopping'), refetchList);
  useWindowTitleDetail(current?.name); // the way back names it
  // ?win= asks once for one window of the selected program. Only a question or a form is opened here: never
  // onAct from an address, for a program of one's own it would send at once.
  const [windowName, setWindowName] = useSearchParam('win');
  const request = useRef<{ name: string; part: string; key?: string | undefined } | null>(null);
  const rowWindow = tab === 'running' && windowName &&
    /^(edit|remove|stop|restart|start-port|address-[1-9]\d{0,4}|dismiss-(operation|edit|remove)|sandbox(-remove|-restart|-dismiss)?)$/.test(windowName)
    ? windowName : undefined;
  useEffect(() => {
    if (!rowWindow) {
      request.current = null;
      return;
    }
    if (!request.current && !computer.data && !computer.read) return;
    if (request.current?.name !== rowWindow) request.current = { name: rowWindow, part, key: selected };
    const same = request.current.part === part && request.current.key === selected;
    if (same && selected && !m && overview.isPending && computer.data?.running) return;
    setWindowName(undefined, { replace: true, keepScroll: true });
    if (!same || !current || !target || !computer.data?.running || edit.asked || remove.asked || confirm) return;
    if (isHeld(ops.get(current.key)) || sandboxBusy(current.key, current.id) || remove.busy(current.key) || edit.busy(current.key)) return;
    if ((rowWindow === 'edit' || rowWindow === 'remove') && !remove.offers(current)) return;
    if (rowWindow === 'edit') edit.ask(current);
    if (rowWindow === 'remove') remove.ask(current);
    if ((rowWindow === 'stop' || rowWindow === 'restart') && current.scope === 'system' && current.can[rowWindow]) {
      setConfirm({ part, key: current.key, act: rowWindow, port: null, range: !!current.range });
    }
  }, [rowWindow, selected, part, m, overview.isPending, current, target, computer.data, computer.read, edit, remove, confirm, ops, sandboxBusy, setWindowName]);
  // The Edit drawer and the Remove confirm belong to the program whose inspector asked them: once another program is
  // shown, or none (Back, Close), they close, so opening another program never brings back an earlier one's ask. An
  // ask is made with its program selected in the same press, so a selection that follows it keeps it. Asks are made on
  // the Running tab only: a move to another tab (Back to Ports with the same program selected included), or the computer
  // stopping, closes them too, so coming back never reopens an ask left behind.
  // The tab as drawn (below: 'ports' and 'apps' are their own screens, any other value is Running), so a move
  // between two URLs that both draw Running (no tab, an unknown one) is no tab change.
  const shownTab = tab;
  const stopped = computer.data?.running === false;
  const shownAt = useRef({ tab: shownTab, stopped });
  useEffect(() => {
    const moved = shownAt.current.tab !== shownTab || shownAt.current.stopped !== stopped;
    shownAt.current = { tab: shownTab, stopped };
    if (edit.asked && (moved || edit.asked.key !== selected)) edit.cancel();
    if (remove.asked && (moved || remove.asked.key !== selected)) remove.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on a selection, tab or stopped change only; the asks are read as they are then
  }, [selected, shownTab, stopped]);
  // The open program's aliases by port (a small spinner at each port while the first read is out); a failed read shows its
  // own line with Try again.
  const currentAliases = useMemo(() => (current && aliasRows ? programAliases(current, aliasRows) : undefined), [current, aliasRows]);

  // ── Page ────────────────────────────────────────────────────────────────────────────

  // Reload lives at the right end of the list toolbar; the header's actions are the agent hint and the page's two ways
  // to start something, on both tabs: Run a program (runwin/Run.tsx, ?win=run) and Keep a program running (keep/Keep.tsx,
  // ?win=keep), each the one window of the Hub for it.
  const agentFacts = useAgentScopeFacts();
  const [agentOpen, setAgentOpen] = useWindow('agent');
  const hint = <AgentHint page="programs" facts={agentFacts} {...(agentOpen ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />;
  const openRun = (way: 'app' | 'github') => go(appLinks.run(way));
  const launchApp = () => openRun('app');
  const openGithub = () => openRun('github');
  // The one field above the programs: each way opens the window with the words in it. A command never stands in the
  // address (it can hold a secret): it is handed over in memory.
  const runWay = (w: Way) => {
    if (w.kind === 'github') go(appLinks.github(w.key));
    else if (w.kind === 'find') go(appLinks.find(w.q));
    else if (w.kind === 'image' && w.line !== undefined) {
      giveCommand(w.line);
      go(appLinks.run('image'));
    } else if (w.kind === 'image') go(appLinks.image(w.q));
    else {
      giveCommand(w.command);
      setWindowName(KEEP_WIN);
    }
  };
  // A state's own action takes the first focus where listPlan says so (the terminal), so Enter does what the key line
  // says; the web keeps the browser's own first focus.
  const firstFocus = STATE_FIRST_FOCUS ? ({ autoFocus: true } as const) : {};
  // The lead of every place: what stands here now. The one accent of Programs is the field's Run below it; the opened apps
  // keep Open an app and lead back to what runs.
  const ask = useAskDock();
  const top = (place: Place, line: ReactNode, start: 'link' | 'none' = 'link', quiet = false) => (
    <ProgramsTop
      place={place}
      title={t(place === 'ports' ? 'tab.ports' : place === 'apps' ? 'tab.apps' : 'title')}
      line={line}
      action={start === 'link' ? <Button variant={quiet ? 'secondary' : 'primary'} icon="plus" onPress={launchApp}>{t('runApp')}</Button> : undefined}
      more={
        <>
          {hint}
        </>
      }
    />
  );
  const command = <TextButton onPress={() => setWindowName(KEEP_WIN)}>{tr(small ? 'run.commandShort' : 'run.command')}</TextButton>;

  // No computer shown (All computers): the shared none state, with the pick in place. While the
  // shell's computer list loads or failed, ComputerRequired shows loading or not loaded with Try again, and the header
  // asks for no pick.
  if (computer.data === null) {
    return <ComputerRequired state="none" header={{ title: t('title'), ...(computer.read ? {} : { subtitle: t('subtitle.none') }), actions: hint }} title={t('st.title.noComputer')} body={t('st.pick')} />;
  }
  // The computer is not running: the shared state with this page's words when it is stopped (the shared ones when it is
  // paused, starting, failed, …). What can be done about it is the shared state's own.
  if (!computer.data.running) {
    return (
      <ComputerRequired
        state="stopped"
        lifecycle={computer.data.lifecycle}
        header={{ title: t('title'), subtitle: t('subtitle.none'), actions: hint }}
        name={name}
        title={t('st.title.stopped')}
        body={t('st.stopped', { name })}
      />
    );
  }

  // The tab bar right under the header (the kit view bar, as Ports & aliases draws it), hidden with the list while a
  // program or an app owns a one-pane screen. A switch from these two tabs replaces the history entry, as their URL tab
  // strip did. What each tab holds is said under the title, the same line on both (subtitle.both), and in the first
  // question (faq.whatIsProgram).
  const here = <ComputerLink name={name} handle={handle} underlined />;
  const store = (action?: ReactNode) => (
    <Store computer={name} computerId={scope.target?.container.id} programs={(m?.rows ?? []).filter((r) => r.scope !== 'system').map((r) => r.name)} action={action} />
  );
  // Ports & aliases: every open port of the computer and its aliases (reads only; changes open on Computers).
  if (portsHref || appsTo) return <ListDetailPage mode="side" className={look.page} list={<Skeleton variant="table" rows={6} columns={2} />} detail={null} />;
  if (tab === 'ports') {
    // The program behind a port: only where exactly one of the person's programs has it.
    const programOf = (port: number): ThingLinkProps | null => {
      const has = (rows ?? []).filter((r) => r.scope !== 'system' && (r.port === port || (r.range !== null && port >= r.range.start && port <= r.range.end)));
      const r = has.length === 1 ? has[0] : undefined;
      if (!r?.name) return null;
      const lamp = { ok: 'on', danger: 'failed', warn: 'needs', neutral: 'rest' } as const;
      return { kind: 'program', name: r.name, href: `${programLinks.list}?sel=${encodeURIComponent(r.key)}`, state: { tone: lamp[tone(r.state)], label: stateLabel(t, r.state, r.exitCode, r.downloading) } };
    };
    return <PortsTab top={top('ports', t('lead.ports'), 'none')} name={name} target={scope.target} whoOf={whoPick} programOf={programOf}{...(onAlias ? { onAlias } : {})} {...(onManagePorts ? { onManage: onManagePorts } : {})} {...(scriptHref ? { scriptHref } : {})} {...(desktopHref ? { desktopHref } : {})} />;
  }
  if (tab === 'apps') {
    const appsTop = (quiet: boolean) => top('apps', t('lead.apps'), 'link', quiet);
    // What was opened leads over the full width, the store stands below it; an open app takes the store's place.
    const frame = (list: ReactNode, open: boolean, quiet: boolean) => (
      <div className={look.stack}>
        {appsTop(quiet)}
        <Area sign="apps" title={t('area.opened')}>{list}</Area>
        {open ? null : store()}
      </div>
    );
    // While the launcher's code loads, the same frame AppsSection draws (its lead, the tab bar) with loading lines
    // where its list goes.
    return (
      <Suspense fallback={<ListDetailPage mode="side" className={look.page} list={frame(<Skeleton variant="table" rows={6} columns={2} />, false, false)} detail={null} />}>
        <AppsSection className={look.page} frame={frame} />
      </Suspense>
    );
  }

  if (overview.error && !m) {
    const kind = errorKind(overview.error);
    const unreachable = reachOf(overview.error) === 'unreachable';
    // The list's frame (the header, the tab bar) with the state where the list goes. The list could not
    // be read: neither way to start something here (the state's own action is the one to press), and the computer's name
    // stays the link it is above the list.
    return (
      <ListDetailPage
        mode="side"
        className={look.page}
        banner={top('running', tp('subtitle.on', { name: here }), 'none')}
        detail={null}
        // Any other failed read: the list pane's read-failure state. Old version: retrying cannot help, so the restart that brings
        // the new one stands behind the words, with the Guide's update steps beside it. A refusal by the computer's own access rule keeps the kit's words (its access
        // settings); one the account gets (no right to this computer) says whom to ask.
        state={unreachable ? undefined : {
          kind: 'readFailed',
          failures: [kind === 'old' ? {
            id: handle, context: t('st.title.old'), error: overview.error, reason: 'update' as const,
            restart: { onReady: overview.refetch },
            action: guideLink ? { label: t('st.oldGuide'), onPress: openGuide, autoFocus: STATE_FIRST_FOCUS } : undefined,
          } : {
            id: handle, context: kind === 'private' ? t('st.title.private') : t('st.failed', { name }),
            error: overview.error, at: overview.errorUpdatedAt, busy: overview.isFetching, retry: overview.refetch,
          }],
          words: kind === 'old' ? { update: t('st.old', { name }) } : { access: t('st.private', { name }) },
        }}
        list={
          // The computer did not answer at all (core reachOf): the shared not-reachable state, never "couldn't read".
          unreachable ? (
            <UnreachableState
              computer={name || undefined}
              lastSeen={overview.dataUpdatedAt || undefined}
              onRetry={() => void overview.refetch()}
              retrying={overview.isFetching}
              error={overview.error}
              {...(computersLink ? { secondary: <Button onPress={() => followPageLink(computersLink, go)}>{t('st.openComputers')}</Button> } : {})}
            />
          ) : null
        }
      />
    );
  }

  // One count everywhere: the header, the toolbar count and the rows all count every program
  // the computer lists (temporary ones aside); the filters only narrow the rows.
  const c = m?.counts;
  // The computer's name is a link to it; the loading line below stays plain text. The line is live status with a
  // link: it is the header's context row, never its subtitle, a two-line clamp that cut "4 need a look" off beside the
  // header's three buttons (768 px).
  const lookCount = c && m ? c.attention + m.rows.filter((r) => !r.attention && needsLook(r)).length : 0;
  const looks = c ? tr('head.look', { count: lookCount }) : '';
  const summary =
    c && m ? (
      <>
        {trp(m.rows.length === 0 ? 'head.none' : 'head.running', { running: m.rows.filter((r) => r.state === 'running').length, computer: <ComputerLink name={name} handle={handle} /> })}
        {lookCount > 0 ? <> <TextButton onPress={() => view.setFilter('state', { kind: 'single', value: 'problems' })}>{looks}</TextButton></> : null}
      </>
    ) : (
      t('loadingOn', { name })
    );

  const groups = [
    ...(NOTE_FIELD ? [
      { id: 'web', label: tr('group.web') },
      { id: 'attention', label: t('group.attention') },
      { id: 'quiet', label: tr('group.quiet') },
      { id: 'temporary', label: t('group.temporary') },
    ] : []),
    { id: 'system', label: t('group.system'), defaultCollapsed: true },
  ];

  const empty = (
    <EmptyState
      icon="programs"
      picture={<Drawing art={artPrograms} />}
      title={t('empty.none.title')}
      body={t('empty.none.body', { name })}
      size="sm"
      action={<Button onPress={launchApp} {...firstFocus}>{t('runApp')}</Button>}
      {...(guideLink ? { secondary: <Button onPress={openGuide}>{t('empty.guide')}</Button> } : {})}
    />
  );

  // An action that cannot be used now stays in the menu with its reason.
  const isRowOff = (r: Row) => isHeld(ops.get(r.key)) || sandboxBusy(r.key, r.id) || remove.busy(r.key) || edit.busy(r.key);
  const opMenuActions = (r: Row): RowAction[] => {
    const ed = edit.attempt(r.key);
    const rm = remove.attempt(r.key);
    if (ed && (edit.busy(r.key) || !rm)) {
      if (ed.status === 'unknown') return [{ id: 'check', label: ed.checking ? t('op.checking') : t('op.checkAgain'), icon: 'reload', onAction: () => edit.check(r.key, ed), ...(ed.checking ? { isDisabled: true } : {}) }];
      if (ed.status !== 'working') return [{ id: 'dismiss', label: t('op.dismissName'), onAction: () => void edit.dismiss(r.key, ed) }];
      return [];
    }
    if (rm) {
      if (rm.status === 'unknown') return [{ id: 'check', label: rm.checking ? t('op.checking') : t('op.checkAgain'), icon: 'reload', onAction: () => remove.check(r.key, rm), ...(rm.checking ? { isDisabled: true } : {}) }];
      if (rm.status !== 'working') return [{ id: 'dismiss', label: t('op.dismissName'), onAction: () => void remove.dismiss(r.key, rm) }];
      return [];
    }
    const op = ops.get(r.key);
    if (!op) return [];
    if (op.status === 'unknown' && op.from !== 'other') {
      return [{ id: 'check', label: op.checking ? t('op.checking') : t('op.checkAgain'), icon: 'reload', onAction: () => void onCheck(r, op), ...(op.checking ? { isDisabled: true } : {}) }];
    }
    if (op.status === 'failed' || op.status === 'refused' || op.status === 'gone') {
      return [{ id: 'dismiss', label: t('op.dismissName'), onAction: () => void onDismiss(r, op) }];
    }
    return [];
  };
  const programActions = (r: Row): RowAction[] => {
    const sb = sandboxBusy(r.key, r.id);
    const off = isRowOff(r);
    const offProps = off ? { isDisabled: true, disabledReason: sb ? ts('sb.actionsWait') : t('ports.held') } : {};
    const v = { name: r.name || t('unnamed') };
    const act = (a: 'start' | 'restart' | 'stop', icon: 'play' | 'reload' | 'stop'): RowAction => ({
      id: a,
      label: r.range && a !== 'start' ? t(`action.${a}AllName`, v) : t(`action.${a}Name`, v),
      short: t(`action.${a}`),
      icon,
      onAction: () => onAct(r, a, { port: null, range: !!r.range }),
      ...offProps,
    });
    return [...opMenuActions(r), ...(r.can.start ? [act('start', 'play')] : []), ...(r.can.restart ? [act('restart', 'reload')] : []), ...(r.can.stop ? [act('stop', 'stop')] : [])];
  };

  const problemOf = (r: Row) => (r.attention && !isRowOff(r) && !ops.get(r.key) ? problemText(t, r.name || t('unnamed'), r.state, r.exitCode, r.refused) : null);
  const canRepair = (r: Row) => askOn() && problemOf(r) !== null;
  const repair = (r: Row) => ask.open({ text: t('fix.ask', { problem: problemOf(r) ?? '' }), source: t('title'), ...(target ? { computer: target.container.id } : {}) });
  // One press away on every card: start or restart it and read its log; what needs a look can also be handed to the
  // computer's agent (the words land in the agent's box, the person sends them). While a change of it is out or held its
  // state says so instead.
  const cardActions = (r: Row): ReactNode => {
    if (isRowOff(r) || ops.get(r.key)) return null;
    const v = { name: r.name || t('unnamed') };
    const again = r.can.start ? 'start' : r.can.restart ? 'restart' : null;
    return (
      <>
        {again ? (
          <Button size="sm" wrap chip={false} aria-label={again === 'restart' && r.range ? t('action.restartAllName', v) : t(`action.${again}Name`, v)} onPress={() => void onAct(r, again, { port: null, range: !!r.range })}>{t(`action.${again}`)}</Button>
        ) : r.attention ? <Button size="sm" wrap chip={false} onPress={() => void overview.refetch()}>{t('problem.refresh')}</Button> : null}
        {onLogs ? <Link variant="nav" aria-label={t('action.logsName', v)} href={logsHref(r, null)}>{t('action.logs')}</Link> : null}
        {canRepair(r) ? <Button className={rs.repair} size="sm" wrap variant="ghost" icon="ai" onPress={() => repair(r)}>{t(small ? 'fix.agentShort' : 'fix.agent')}</Button> : null}
      </>
    );
  };
  const webCount = (m?.rows ?? []).filter(isWeb).length;
  const card = (r: Row, menu: ReactNode): ReactNode => {
    const at = isWeb(r) ? firstAddress(r, aliasRows, addressOf) : null;
    const why = whyText(t, r) ?? (r.waits ? t(`why.waits.${r.waits}`) : null);
    const kind = r.scope === 'temporary' ? t('kind.temporary') : r.scope === 'system' ? t('kind.system') : null;
    const start = r.lazy ? t('lazy') : r.boot ? t('boot') : null;
    const line = why ?? (at ? null : kind ?? (!r.enabled ? t('offHint') : start ?? t('byHand')));
    // How it starts stands in the opened row where the row itself says something else.
    const startup = start !== line ? start : null;
    const time = upCell(r);
    const more = at?.more ? tr('addr.more', { count: at.more }) : null;
    return (
      <ProgramCard
        key={lookKey(r)}
        name={r.name || t('unnamed')}
        sign={signOf(r)}
        computer={name}
        target={scope.target ?? null}
        address={at}
        picture={webCount > 0 && webCount <= PICTURES}
        state={stateCell(r)}
        note={<>
          {line ? <span>{line}</span> : null}
          {why && kind ? <span>{r.scope === 'system' ? t('why.system') : kind}</span> : null}
          {!why || (r.waits && r.state === 'running') ? <SandboxChip row={r} quiet say onLook={onSandboxLook} /> : null}
        </>}
        details={time || startup || more ? (
          <>
            {time && <span>{time}</span>}
            {startup && <span>{startup}</span>}
            {more && <span>{more}</span>}
          </>
        ) : null}
        who={at ? whoPick(r.name, at.port) : null}
        actions={cardActions(r)}
        menu={menu}
        {...(onAlias ? { onName: (port: number) => onAlias(port) } : {})}
      />
    );
  };
  // An opened program begins with the same thing: its address, its picture and who can open it.
  const openedAt = current && isWeb(current) ? firstAddress(current, aliasRows, addressOf) : null;
  // What it belongs to, a link with its card: the computer.
  const places = handle ? [
    { label: t('fact.computer'), value: <ThingLink kind="computer" name={name} href={computersLinks.item(handle)} {...(computer.data ? { state: { tone: computer.data.running ? 'on' as const : 'rest' as const, label: t(computer.data.running ? 'state.running' : 'state.stopped') } } : {})} actions={[{ label: t('tab.running'), sign: 'window', href: computersLinks.programs(handle) }]} /> },
  ] : [];
  const hero = current && openedAt ? (facts: ReactNode) => (
    <div className={rs.openTop}>
      <AddressLine
        large
        name={current.name || t('unnamed')}
        computer={name}
        address={openedAt}
        // The one accent of an opened web program; Start a port has it while a port can be started.
        open={openedAt.up ? <Button variant={current.range && current.can.portStart ? 'secondary' : 'primary'} chip={false} onPress={() => openOutside(openedAt.url)}>{tr('addr.go')}</Button> : null}
 {...(onAlias ? { onName: (port: number) => onAlias(port) } : {})} />
      <Live target={scope.target ?? null} url={openedAt.url} up={openedAt.up} name={current.name} />
      <div className={rs.openFacts}>
        <div className={rs.openWho}>
          <span>{tr('who.title')}</span>
          {whoPick(current.name, openedAt.port)}
          {who.of(openedAt.port) ? <p>{tr(`who.${who.of(openedAt.port) ?? 'own'}.is`)}</p> : null}
        </div>
        {facts}
      </div>
    </div>
  ) : undefined;

  // Edit and Remove, last and apart, only for a program the person added: each opens the inspector, whose drawer
  // (Edit) or dialog (Remove) takes it from there.
  const ownActions = (r: Row): ('-' | RowAction)[] => {
    if (!remove.offers(r)) return [];
    const sb = sandboxBusy(r.key, r.id);
    const off = isHeld(ops.get(r.key)) || sb || remove.busy(r.key) || edit.busy(r.key);
    const offProps = off ? { isDisabled: true, disabledReason: sb ? ts('sb.actionsWait') : t('ports.held') } : {};
    const v = { name: r.name || t('unnamed') };
    return [
      '-',
      { id: 'edit', label: t('action.editName', v), icon: 'pen', opens: true, onAction: () => { select(r.key); edit.ask(r); }, ...offProps },
      { id: 'remove', label: t('action.removeName', v), icon: 'trash', tone: 'danger', opens: true, onAction: () => { select(r.key); remove.ask(r); }, ...offProps },
    ];
  };

  return (
    <ListDetailPage
      mode="side"
      detailAt="replace"
      storageKey="programs"
      faq={{ items: pageFaq(t, computersLink?.kind === 'hub' && handle ? computersLinks.permissions(handle) : undefined).items }}
      // The theme's arrangement of the Running tab: a slot whose block it leaves out is not drawn (FULL: every one).
      arrangement={runningArr}
      blocks={{ faq: 'programs.faq', list: 'programs.running-list', detailFooter: 'programs.program-footer' }}
      className={`${look.page} ${look.whole}`}
      // The open program's Start, Restart, Stop: the pane's own footer, a bar under the scrolling detail (none when it
      // offers none of them). Keyed as the Detail is, so focus never carries onto another program's button.
      detailFooter={
        selected !== undefined && current && hasProgramFooter(current) ? (
          <ProgramFooter key={`${part}|${current.key}`} row={current} op={ops.get(current.key)} onAct={onAct} remove={remove} edit={edit} waitId={waitId} />
        ) : undefined
      }
      list={
        // The lead scrolls away with the list, so the rows get the window; an opened program stands beside both.
        <div className={look.stack}>
        {/* With nothing here yet the line says what to do with the field right below it. */}
        {top('running', m && m.rows.length === 0 ? summary : t('subtitle.none'), 'none')}
        <RunBox computer={name} onWay={runWay} onGithub={openGithub} onApps={launchApp} command={command} />
        {/* The line under the title says what the page is for: how many run and what needs a look is said here, and that they are
            being read. An empty list says so itself. */}
        <Area sign="web" title={tr('area.title')} className={rs.at ?? ''} {...(!m || m.rows.length ? { note: summary } : {})}
          // The terminal keeps the tab of all ports and short addresses; nothing else on this page leads there.
          {...(portsMoved() ? {} : { foot: <LinkButton variant="ghost" size="sm" href={programLinks.ports}>{t('tab.ports')}</LinkButton> })}>
        <DataTable
          label={t('title')}
          fill={false}
          className={rs.list}
          // Every program has the same form (run/Card.tsx): its name, its web address where it has one, its state.
          presentation="cards"
          cardRender={(r, { menu }) => card(r, menu)}
          columns={columns}
          view={view}
          search={t('search')}
          onRetry={() => void overview.refetch()}
          onRowAction={(r) => view.open(r.key)}
          empty={empty}
          countLabel={(n) => t('count', { count: n })}
          onRefresh={() => { askPortsAgain(); refetchAll(); }}
          actions={(r) => [
            ...programActions(r),
            ...(onLogs ? [{ id: 'logs', label: t('action.logsName', { name: r.name || t('unnamed') }), short: t('action.logs'), icon: 'logs' as const, onAction: () => onLogs(r, null) }] : []),
            '-' as const,
            { id: 'copyId', label: t('action.copyId'), icon: 'copy' as const, copy: r.id, onAction: () => undefined },
            ...(openComputer ? [{ id: 'computer', label: t('action.openComputer'), icon: 'computer' as const, onAction: openComputer }] : []),
            ...ownActions(r),
          ]}
          noViewMenu
          // A system failure stays visible even with the system section closed.
          groupBy={(r) => NOTE_FIELD
            ? (groupOf(r) === 'quiet' && needsLook(r) ? 'attention' : groupOf(r))
            : r.scope === 'system' && !needsLook(r) ? 'system' : undefined}
          groups={groups}
          attentionGroup="attention"
          // Remembers which groups are open, so System programs opened, then a program's Logs, then Back, is still open;
          // collapsed until the person opens it.
          storageKey="programs-at"
        />
        </Area>
        {/* Apps is a page of its own: everything the store has stands there, so one row leads to it. */}
        {appsAway ? <AppsRow /> : store(<Button size="sm" onPress={() => chooseTab('apps')}>{tr('store.opened')}</Button>)}
        </div>
      }
      detail={
        selected === undefined ? null : current ? (
          // Keyed by the partition (account, realm, computer) and the row: another computer's program under the same
          // row key is another program, so no dialog, draft or late update of the last one's carries over to it.
          <Detail
            key={`${part}|${current.key}`}
            initialWindow={request.current && (request.current.part !== part || request.current.key !== selected) ? undefined : rowWindow}
            row={current}
            // On a phone the name needs the room.
            {...(small ? { phone: true } : { sign: signOf(current) })}
            {...(hero ? { hero } : {})}
            places={places}
            {...(handle ? { addressesHref: computersLinks.aliases(handle) } : {})}
            {...(canRepair(current) ? { onRepair: () => repair(current) } : {})}
            systemFaq={byId.systemPrograms}
            op={ops.get(current.key)}
            confirm={confirm}
            onAct={onAct}
            onConfirm={onConfirm}
            onCancelConfirm={() => setConfirm(null)}
            onCheck={(r, o) => void onCheck(r, o)}
            onDismiss={onDismiss}
            remove={remove}
            edit={edit}
            computer={name}
            waitId={waitId}
            {...(onLogs ? { onLogs } : {})}
            senderPath={senderPath}
            addressOf={addressOf}
            {...(onAlias ? { onAlias } : {})}
            {...(currentAliases ? { aliases: currentAliases } : {})}
            {...(aliasRead.error ? { aliasesFailed: { error: aliasRead.error, retry: aliasRead.retry } } : {})}
            aliasesLoading={aliasRead.loading}
            onRefresh={() => {
              refetchAll();
              aliasRead.retry();
            }}
          />
        ) : m && awaited === 'adding' ? (
          <EmptyState icon="programs" title={t('detail.adding')} body={t('detail.adding.body')} size="sm" waiting />
        ) : m && awaited === 'late' ? (
          <EmptyState icon="programs" title={t('detail.late')} body={t('detail.late.body', { name })} size="sm" action={<Button size="sm" onPress={refetchList}>{t('problem.refresh')}</Button>} />
        ) : m ? (
          <Area sign="program" title={tr('area.title')}>
            <EmptyState icon="not-found" title={t('detail.notFound')} body={t('detail.notFound.body')} size="sm" action={<LinkButton size="sm" href={programLinks.list}>{t('detail.notFound.all')}</LinkButton>} />
          </Area>
        ) : null
      }
    />
  );
}
