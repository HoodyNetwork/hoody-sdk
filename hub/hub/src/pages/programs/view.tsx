// The programs page: the background programs of the selected computer, each row with its actions in its ⋯ menu (the
// main one revealed on hover), and an inspector for the selected one. The selection, the filters
// and the search live in the URL, so Back and deep links work.
// Three tabs: Background programs (this page's list), Apps (?tab=apps: the apps opened on
// demand, and Open an app; the apps page's AppsSection, loaded on demand, with its own app-prefixed URL keys) and
// Ports & aliases (?tab=ports: every open port of the computer and its aliases, parts/PortsTab).
import {
  AgentHint, artPrograms, Button, ComputerLink, ComputerRequired, DataTable, Drawing, EmptyState, Link, LinkedComputerPage, ListDetailPage, Row as KitRow, StatusPill, Tag, When, createColumnHelper,
  followPageLink, useDataView, useGo, useLinkedComputer, usePageArrangement, usePageLink, useSearchParam, useStringParts, useStrings, UnreachableState, type PageViews, type RowAction,
} from '@kit';
import { reachOf, portAddress, programModel as model, programProof as proves, temporaryStopProves, useAgentScopeFacts, useCan, useChangesVersion, type Target } from '@core';
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { launchSearch, loadLauncher } from '../apps/links';
import { links as computersLinks } from '../computers/links';
import { links as guideLinks } from '../guide/links';
import { logsLinkFor } from '../logs/links';
import { links as scriptsLinks } from '../scripts/links';
import { NEW_PARAM, links as programLinks } from './links';
import { useNewProgramAsk } from './newAsk';
import { useProgramsView } from './viewRoute';
import { coreHolds, discardPress, dismissPress, errorKind, heldOf, liveHold, readOverview, completePress, useAliases, useComputer, useOpScope, useOverview, usePress, useReceipt, type CoreHold } from './data';
import {
  type Action, type Row, STATE_FILTERS, duration, portText, programAliases, rangeSize, rangeText, searchText, stateTest, tone,
} from './logic';
import { pageFaq } from './faq';
import { Detail, ProgramFooter, hasProgramFooter, type Confirm } from './parts/Detail';
import { useEditProgram } from './parts/EditProgram';
import { useRemoveProgram } from './parts/RemoveProgram';
import { removeBusy, removeStore } from './parts/remove';
import { nameCell } from './parts/NameCell';
import { IDLE_PORT_PLAIN, KIND_FIELD, NAME_META, PORTS_META, PORT_LABELLED, STATE_FIRST_FOCUS, UP_COLUMN, stateMeta } from './parts/listPlan';
import { PortsTab, type ProgramsTab } from './parts/PortsTab';
import { isHeld, opKey, opsStore, useOps, type Op } from './parts/ops';
import { OtherWay } from './parts/StartWays';
import { endsShort, endsText, stateLabel } from './parts/words';
import strings from './strings.en.json';
import sbStrings from './sandbox/strings.en.json';
import { sandboxColumns } from './sandbox/SandboxChip';
import { NewProgram, type Aside } from './sandbox/NewProgram';
import { lifecycleOut, pressBlocked, removalOut, useSandboxBusy } from './sandbox/busy';

const col = createColumnHelper<Row>();
const TAB_IDS: readonly ProgramsTab[] = ['running', 'apps', 'ports'];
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
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <Programs />;
}

function Programs() {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const ts = useStrings(sbStrings);
  const { items, byId } = pageFaq(t);
  const go = useGo();
  const computer = useComputer();
  // The tab drawn and the tab bar's choice (viewRoute.ts: the route first, then the theme's default tab).
  const { tab, choose: chooseTab } = useProgramsView();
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
  // links.newProgram (?new=1): a one-time ask bound to the part and tab it landed on (newAsk.ts).
  const [newParam, setNewParam] = useSearchParam(NEW_PARAM);
  const clearNewParam = useCallback(() => setNewParam(undefined, { replace: true }), [setNewParam]);
  const newAsk = useNewProgramAsk({ param: newParam, clearParam: clearNewParam, part, hasTarget: Boolean(scope.target), tab });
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

  const m = useMemo(() => (overview.data ? model(overview.data) : null), [overview.data]);
  // Remove (programs the person added only; parts/remove.ts): asked from the row menu or the inspector's, confirmed in
  // the inspector's dialog. No removal is asked or sent while another change of the program is held or out.
  const refetchList = useCallback(() => void overview.refetch(), [overview]);
  // Edit (the same programs; parts/edit.ts): its drawer is the inspector's too. An edit and a removal of one program
  // each wait for the other, as both wait for a held start or stop and for a sandbox save. Edit also waits for a start,
  // stop, restart, boot change or a removal of the program out or held in ANY tab (core's lists, sandbox/busy.ts; this
  // tab's stores know only its own sends), as Remove does (parts/RemoveProgram.tsx): the view re-renders on core's
  // change version through useSandboxBusy.
  const edit = useEditProgram({ part, target, rows: m?.rows, refetch: refetchList, blocked: (r) => isHeld(ops.get(r.key)) || sandboxBusy(r.key, r.id) || removeBusy(removeStore.get(opKey(part, r.key))) || lifecycleOut(target, r.key, r.id) || removalOut(target, r.id) });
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
  // Where a change another page sent is checked or dismissed: on Computers, this computer's Programs tab.
  const senderPath = useCallback((page: string) => (page === 'computers' && handle ? `${computersLinks.item(handle)}&tab=programs` : undefined), [handle]);
  const onLogsCb = useCallback(
    (row: Row, port: number | null) => {
      if (!logsLink) return;
      if (logsLink.kind === 'hub') go(logsLinkFor({ computer: handle, program: row.id, ...(port === null ? {} : { port }) }));
      else followPageLink(logsLink, go);
    },
    [logsLink, handle, go],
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

  // A row's ports: a range with how many parts run, or its one port. A single port opens its address in a new tab (the
  // kit Link: a program address is secret by shape, so it is a button that shows only the port number and never puts
  // the address in the page); with no address yet, the number.
  // Where listPlan says so (the terminal), a program that is not up shows the number as plain text, since nothing
  // answers at its address, and a list row says what the number is ("Port 3000": line 2 has no column header).
  const portsCell = useCallback(
    (r: Row, list = false) => {
      if (r.range) return r.parts.length > 0 ? t('ports.range', { range: rangeText(r.range), up: r.partsUp, n: rangeSize(r.range) }) : rangeText(r.range);
      if (r.port === null) return '';
      const words = list && PORT_LABELLED ? t('pa.aliases.port', { port: portText(r.port) }) : portText(r.port);
      const url = IDLE_PORT_PLAIN && !stateTest(r, 'running') ? '' : addressOf(r.port);
      return url ? (
        <Link href={url} variant="nav">
          {!PORT_LABELLED && stateTest(r, 'running') ? t('pa.ports.open', { port: words }) : words}
        </Link>
      ) : (
        words
      );
    },
    [t, addressOf],
  );

  // How long it has been up, or when a temporary one ends; null with neither.
  const upCell = useCallback(
    (r: Row): ReactNode => {
      if (r.up !== null) return duration(r.up);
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
      if (op.status === 'working') return { label: t('op.working'), tone: 'neutral', working: true };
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
      const state = stateLabel(t, r.state, r.exitCode);
      if (UP_COLUMN) return state;
      const up = r.up !== null ? duration(r.up) : r.ends !== null ? endsShort(t, r.ends) : '';
      return up ? `${state} · ${up}` : state;
    },
    [t],
  );

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: NAME_META,
        cell: (c) => {
          const r = c.row.original;
          return nameCell({ attention: !!r.attention, attentionLabel: t('summary.attention', { count: 1 }), name: r.name || t('unnamed'), scope: r.scope, startup: r.lazy ? t('lazy') : r.boot ? t('boot') : '' });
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
              meta: { list: 'meta', table: false },
              cell: (c) => {
                const r = c.row.original;
                if (r.scope === 'system') return <Tag>{t('systemTag')}</Tag>;
                if (r.scope === 'temporary') return <Tag>{t('tempTag')}</Tag>;
                return null;
              },
            }),
          ]
        : []),
      col.display({
        id: 'state',
        header: t('col.state'),
        meta: stateMeta(stateWords),
        cell: (c) => {
          const r = c.row.original;
          const activeOp = rowStatus(r);
          if (activeOp) {
            return (
              <StatusPill tone={activeOp.tone} dot fullWidth>
                {activeOp.label}
              </StatusPill>
            );
          }
          return (
            <StatusPill tone={tone(r.state)} dot fullWidth>
              {stateWords(r)}
            </StatusPill>
          );
        },
      }),
      // A table cell with nothing to say shows the dash (t('none')), never a blank; a list row leaves the field out,
      // so Up and Ports each have a table column and a list field.
      // Not in the terminal (listPlan UP_COLUMN): its State cell says it.
      ...(UP_COLUMN
        ? [
            col.display({
              id: 'up',
              header: t('col.up'),
              // 210: "Ends in 40 minutes (05:48 PM)" needs 206 (as measured).
              meta: { align: 'end', width: '210px', priority: 2, list: false },
              cell: (c) => upCell(c.row.original) ?? t('none'),
            }),
            col.display({
              id: 'upList',
              header: t('col.up'),
              meta: { list: 'meta', table: false },
              cell: (c) => upCell(c.row.original),
            }),
          ]
        : []),
      col.display({
        id: 'ports',
        header: t('col.ports'),
        meta: PORTS_META,
        cell: (c) => portsCell(c.row.original) || t('none'),
      }),
      col.display({
        id: 'portsList',
        header: t('col.ports'),
        meta: { list: 'meta', table: false },
        cell: (c) => portsCell(c.row.original, true),
      }),
      ...sandboxColumns(col, t('none')),
      col.display({
        id: 'policy',
        header: t('col.policy'),
        meta: { width: '120px', priority: 4 },
        cell: (c) => {
          const p = c.row.original.policy;
          return p === 'always' ? t('policy.always') : p === 'unexpected' ? t('policy.crash') : p === 'never' ? t('policy.once') : t('none');
        },
      }),
      col.display({
        id: 'boot',
        header: t('col.boot'),
        meta: { width: '96px', priority: 3 },
        cell: (c) => {
          const r = c.row.original;
          return r.can.boot || r.boot ? (r.boot ? t('boot.on') : t('boot.off')) : t('none');
        },
      }),
    ],
    [t, upCell, stateWords, portsCell, rowStatus],
  );

  const view = useDataView<Row>({
    rows: m?.rows,
    columns,
    getRowId: (r) => r.key,
    search: (r) => [searchText(r)],
    filters: [
      { id: 'state', label: t('filter.state'), display: 'segmented', value: (r) => STATE_FILTERS.filter((f) => stateTest(r, f)), options: STATE_FILTERS.map((f) => ({ value: f, label: t(`f.${f}`) })) },
    ],
    pageSize: 50,
    isLoading: overview.isPending,
    error: overview.error,
  });
  selectRef.current = (key) => view.open(key);
  const selected = view.activeId;
  const current = m?.rows.find((r) => r.key === selected);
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
  // own line with Try again. A token without the alias permission reads none (as the Ports & aliases tab): api() would
  // refuse the read unsent (TOKEN_LACKS), and the refusal would show as a failed read whose Try again can never work.
  const aliasRead = useAliases(canAliases);
  const aliasRows = aliasRead.data;
  const currentAliases = useMemo(() => (current && aliasRows ? programAliases(current, aliasRows) : undefined), [current, aliasRows]);

  // ── Page ────────────────────────────────────────────────────────────────────────────

  const name = computer.data?.name ?? '';
  // Reload lives at the right end of the list toolbar; the header's actions are the agent hint and the page's two ways
  // to start something, on both tabs. Open an app is this page's Apps tab with the apps launcher open (launchSearch, the
  // launcher's own URL contract in apps/links), so there is one launcher; Keep a program running is the form on the
  // background tab (links.newProgram).
  const agentFacts = useAgentScopeFacts();
  const hint = <AgentHint page="programs" facts={agentFacts} />;
  const openApps = () => go(`/programs?${new URLSearchParams({ tab: 'apps', ...launchSearch() })}`);
  // The Apps tab with one open app chosen (the same address as links.app in apps/links).
  const showApp = (key: string) => go(`/programs?${new URLSearchParams({ tab: 'apps', appsel: key })}`);
  // Each form leads to the other in one press and keeps what was typed meanwhile: the words of the app search and the
  // program form, in this page's memory only (never the address) and for this computer only. The header's button starts a
  // search anew.
  const words = useRef({ part: '', q: '' });
  const aside = useRef<Aside | null>(null);
  const keepWords = useCallback((q: string) => void (words.current = { part, q }), [part]);
  const launchApp = () => {
    words.current = { part: '', q: '' };
    openApps();
  };
  const keepProgram = () => go(programLinks.newProgram);
  // Its row opens after the list refresh only if the page is still here, on the part the add was made in.
  const addedPart = useRef(part);
  useEffect(() => {
    addedPart.current = part;
    return () => void (addedPart.current = '');
  }, [part]);
  // Another program opened (or the open one closed) while the list is read stays: the toast names the new one.
  const openNow = useRef(selected);
  openNow.current = selected;
  const onAdded = async (key: string) => {
    const at = addedPart.current;
    const was = openNow.current;
    await overview.refetch();
    if (key && addedPart.current === at && openNow.current === was) view.open(key);
  };
  // One accent on screen, and no button twice: while the list is empty its own EmptyState carries Open an app, so the
  // header's goes.
  const noPrograms = m !== null && m.rows.length === 0;
  // A state's own action takes the first focus where listPlan says so (the terminal), so Enter does what the key line
  // says; the web keeps the browser's own first focus.
  const firstFocus = STATE_FIRST_FOCUS ? ({ autoFocus: true } as const) : {};
  // Both ways on both tabs, the tab's own one the primary: Background programs keeps a program running, Apps opens an
  // app. Ports offers Create alias inside the aliases section.
  const header = (subtitle?: ReactNode, add = false, launchPrimary = false) => ({
    title: t('title'),
    ...(subtitle ? { subtitle } : {}),
    actions: add ? (
      <>
        {hint}
        {/* One group: on a phone the two stand on one line, under the agent hint. */}
        <KitRow gap={2} wrap>
        {!noPrograms && <Button icon="apps" onPress={launchApp}>{t('runApp')}</Button>}
        <NewProgram
          target={scope.target}
          onAdded={onAdded}
          startDone={byId.startDone}
          keepOrOnce={byId.keepOrOnce}
          openAsked={newAsk.asked}
          onOpenTaken={newAsk.take}
          primary={!noPrograms && !(current?.range && current.can.portStart)}
          onOpenApp={openApps}
          onAppOpened={showApp}
          aside={aside}
        />
        </KitRow>
      </>
    ) : launchPrimary ? (
      <>
        {hint}
        <Button icon="programs" onPress={keepProgram}>{t('way.keep')}</Button>
      </>
    ) : hint,
    ...(launchPrimary ? { primary: { label: t('runApp'), icon: 'plus' as const, onPress: launchApp } } : {}),
    // Every page this header heads draws the tab bar (Running / Apps / Ports) directly under it.
    tabsFollow: true,
  });

  // No computer shown (All computers): the shared none state, with the pick in place. While the
  // shell's computer list loads or failed, ComputerRequired shows loading or not loaded with Try again, and the header
  // asks for no pick.
  if (computer.data === null) {
    return <ComputerRequired state="none" header={{ title: t('title'), ...(computer.read ? {} : { subtitle: t('subtitle.none') }), actions: hint }} title={t('st.title.noComputer')} body={t('st.pick')} />;
  }
  // The computer is not running: the shared state with this page's words when it is stopped (the shared ones when it is
  // paused, starting, failed, …) and its Open Computers (none, and no default either, while this load has no Computers
  // page).
  if (!computer.data.running) {
    return (
      <ComputerRequired
        state="stopped"
        lifecycle={computer.data.lifecycle}
        header={{ title: t('title'), actions: hint }}
        name={name}
        title={t('st.title.stopped')}
        body={t('st.stopped', { name })}
        action={computersLink ? <Button onPress={() => followPageLink(computersLink, go)}>{t('st.openComputers')}</Button> : null}
      />
    );
  }

  // The tab bar right under the header (the kit view bar, as Ports & aliases draws it), hidden with the list while a
  // program or an app owns a one-pane screen. A switch from these two tabs replaces the history entry, as their URL tab
  // strip did. What each tab holds is said under the title, the same line on both (subtitle.both), and in the first
  // question (faq.whatIsProgram).
  const tabViews = (value: 'running' | 'apps'): PageViews => ({
    label: t('tabs.label'),
    items: TAB_IDS.map((id) => ({ id, label: t(`tab.${id}`) })),
    value,
    onChange: (id: string) => chooseTab(id as ProgramsTab, { replace: true }),
  });
  // The computer's name, a link to it, where no summary line names it.
  const onComputer = tp('subtitle.on', { name: <ComputerLink name={name} handle={handle} underlined /> });
  // Ports & aliases: every open port of the computer and its aliases (reads only; changes open on Computers).
  if (tab === 'ports') {
    const views = {
      label: t('tabs.label'),
      items: TAB_IDS.map((id) => ({ id, label: t(`tab.${id}`) })),
      value: 'ports' as const,
      onChange: (id: ProgramsTab) => chooseTab(id),
    };
    return <PortsTab header={header(t('subtitle.ports', { name }))} views={views} name={name} target={scope.target} {...(onAlias ? { onAlias } : {})} {...(onManagePorts ? { onManage: onManagePorts } : {})} {...(scriptHref ? { scriptHref } : {})} {...(desktopHref ? { desktopHref } : {})} />;
  }
  if (tab === 'apps') {
    const appsHeader = { ...header(t('subtitle.both'), false, true), context: onComputer };
    const appsViews = tabViews('apps');
    // While the launcher's code loads, the same frame AppsSection draws (its header, the tab bar) with loading lines
    // where its list goes.
    return (
      <Suspense fallback={<ListDetailPage mode="side" header={appsHeader} views={appsViews} viewsBelongToList list={null} state={{ kind: 'loading', rows: 4 }} detail={null} />}>
        <AppsSection header={appsHeader} views={appsViews} words={words.current.part === part ? words.current.q : ''} onWords={keepWords} otherWay={<OtherWay to="keep" onPress={keepProgram} />} />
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
        header={{ ...header(t('subtitle.both')), context: onComputer }}
        views={tabViews('running')}
        viewsBelongToList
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
  const summary =
    c && m ? (
      <>
        {tp('summary', { count: m.rows.length, name: <ComputerLink name={name} handle={handle} underlined />, running: m.rows.filter((r) => r.state === 'running').length })}
        {c.attention > 0 && <>{' · '}<StatusPill tone="danger" dot>{t('summary.attention', { count: c.attention })}</StatusPill></>}
      </>
    ) : (
      t('loadingOn', { name })
    );

  const sysProblems = c?.systemAttention ?? 0;
  const groups = [
    { id: 'temporary', label: t('group.temporary') },
    {
      id: 'system',
      label: t('group.system'),
      defaultCollapsed: true,
      ...(sysProblems > 0 ? { extra: <StatusPill tone="danger" dot>{t('group.problems', { count: sysProblems })}</StatusPill> } : {}),
    },
  ];

  const empty = (
    <EmptyState
      icon="programs"
      picture={<Drawing art={artPrograms} />}
      title={t('empty.none.title')}
      body={t('empty.none.body', { name })}
      size="sm"
      action={<Button variant="primary" onPress={launchApp} {...firstFocus}>{t('runApp')}</Button>}
      {...(guideLink ? { secondary: <Button onPress={openGuide}>{t('empty.guide')}</Button> } : {})}
    />
  );

  // Start, Restart and Stop of one row: one frameless ⋯ menu per row, with the main action revealed on hover when
  // usable; an action that cannot be used now stays in the menu, off, with its reason.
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
    const main = !off && !selected ? (r.can.start ? 'start' : r.can.restart ? 'restart' : null) : null;
    const act = (a: 'start' | 'restart' | 'stop', icon: 'play' | 'reload' | 'stop'): RowAction => ({
      id: a,
      label: r.range && a !== 'start' ? t(`action.${a}AllName`, v) : t(`action.${a}Name`, v),
      short: t(`action.${a}`),
      icon,
      ...(a === main ? { hover: true } : {}),
      onAction: () => onAct(r, a, { port: null, range: !!r.range }),
      ...offProps,
    });
    return [...opMenuActions(r), ...(r.can.start ? [act('start', 'play')] : []), ...(r.can.restart ? [act('restart', 'reload')] : []), ...(r.can.stop ? [act('stop', 'stop')] : [])];
  };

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
      storageKey="programs"
      faq={{ items }}
      // The theme's arrangement of the Running tab: a slot whose block it leaves out is not drawn (FULL: every one).
      arrangement={runningArr}
      blocks={{ faq: 'programs.faq', list: 'programs.running-list', detailFooter: 'programs.program-footer' }}
      // One accent per screen: while the open program offers Start a port (its Ports section's own primary), the
      // header's Keep a program running turns quiet.
      header={{ ...header(t('subtitle.both'), true), context: summary, ...(current?.range && current.can.portStart ? { primaryQuiet: true } : {}) }}
      views={tabViews('running')}
      viewsBelongToList
      // The open program's Start, Restart, Stop: the pane's own footer, a bar under the scrolling detail (none when it
      // offers none of them). Keyed as the Detail is, so focus never carries onto another program's button.
      detailFooter={
        selected !== undefined && current && hasProgramFooter(current) ? (
          <ProgramFooter key={`${part}|${current.key}`} row={current} op={ops.get(current.key)} onAct={onAct} remove={remove} edit={edit} waitId={waitId} />
        ) : undefined
      }
      list={
        <DataTable
          label={t('title')}
          columns={columns}
          view={view}
          search={t('search')}
          onRetry={() => void overview.refetch()}
          onRowAction={(r) => view.open(r.key)}
          empty={empty}
          countLabel={(n) => t('count', { count: n })}
          onRefresh={() => void overview.refetch()}
          actions={(r) => [
            ...programActions(r),
            ...(onLogs ? [{ id: 'logs', label: t('action.logsName', { name: r.name || t('unnamed') }), short: t('action.logs'), icon: 'logs' as const, onAction: () => onLogs(r, null) }] : []),
            '-' as const,
            { id: 'copyId', label: t('action.copyId'), icon: 'copy' as const, copy: r.id, onAction: () => undefined },
            ...(openComputer ? [{ id: 'computer', label: t('action.openComputer'), icon: 'computer' as const, onAction: openComputer }] : []),
            ...ownActions(r),
          ]}
          noViewMenu
          // Your programs first with no header, then Temporary, then System collapsed into one group row with its
          // problem count: the system programs are a click away, never a filter.
          groupBy={(r) => (r.scope === 'system' ? 'system' : r.scope === 'temporary' ? 'temporary' : undefined)}
          groups={groups}
          // Remembers which groups are open, so System programs opened, then a program's Logs, then Back, is still open;
          // collapsed until the person opens it.
          storageKey="programs"
        />
      }
      detail={
        selected === undefined ? null : current ? (
          // Keyed by the partition (account, realm, computer) and the row: another computer's program under the same
          // row key is another program, so no dialog, draft or late update of the last one's carries over to it.
          <Detail
            key={`${part}|${current.key}`}
            row={current}
            onLaunch={launchApp}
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
              void overview.refetch();
              aliasRead.retry();
            }}
          />
        ) : m ? (
          <EmptyState icon="not-found" title={t('detail.notFound')} size="sm" />
        ) : null
      }
    />
  );
}
