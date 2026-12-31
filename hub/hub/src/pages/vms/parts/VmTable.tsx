// The VM list of the shown computer, as the page's "VMs" section: every VM with its state, what it runs with, and its
// power. Search, the state filter, sort and paging are the kit table's; a row opens the VM's own screen.
//
// The list read gives each VM's name and state. Memory, CPUs, disk, screen and ports come from each VM's own read,
// made only for the rows of the table page on screen; a cell whose read has not answered shows "—", never zero. A
// running VM whose own read says it stopped answering shows "Not answering" (warn), never a green Running.
// Each row offers the one action its state calls for, and the rest in its menu (power-logic powerPlan); an action that
// cannot be sent now stays visible with its reason. A change that may have gone through, and a refusal, show as the
// section's notices: they name the VM, so they stay readable when its row is on another table page or gone.
// The section draws the list read's states (first read, failed, kept rows after a failure); the table draws its own
// "no VMs yet". The page shows this section only while the VM program answers or is still being asked (parts/gate.ts).
import {
  AnatomySection, Band, Button, artVm, createColumnHelper, DataTable, Drawing, EmptyState, formatBinaryBytes, HeldBand, LinkButton, MarkCell, PixelSign, shownInOrder, StatusPill, useCopyEntry, useDataView, useGo, usePageLink, useStrings,
  type RowActionEntry, type SectionState,
} from '@kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { readsDisagree, shownByBoth, useVmFlow, type VmRef } from '../changes';
import { useVmDetails, useVmList, type Host, type VmListRead, type VmRead } from '../data';
import supportStrings from '@kit/states/RestartComputer.strings.en.json';
import { useLogsEntry } from '../../logs/links';
import { links as supportLinks } from '../../support/links';
import { vmCopies } from '../copies';
import { links } from '../links';
import { rowKind, type RowKind, type VmRow, type VmSpec } from '../logic';
import { blockOf, CONFIRMED_OPS, powerPlan, type VmOp } from '../power-logic';
import strings from '../strings.en.json';
import { kindOf } from './Overview';
import { KIND_TONE } from './tones';
import { VmAsk } from './VmAsk';
import { useVmWords } from './words';

export { KIND_TONE } from './tones';

/** Icons for row power and removal actions. */
const OP_ICON: Record<VmOp, 'play' | 'stop' | 'pause' | 'reload' | 'trash'> = {
  start: 'play',
  stop: 'stop',
  forceStop: 'stop',
  pause: 'pause',
  resume: 'play',
  reset: 'reload',
  delete: 'trash',
};

/** Rows a person should look at first sort first. */
const ORDER: readonly RowKind[] = ['runFailed', 'createFailed', 'orphaned', 'creating', 'starting', 'stopping', 'running', 'paused', 'stopped', 'unknown'];
const col = createColumnHelper<VmRow>();
const MIB = 1024 * 1024;

const NO_ROWS: readonly VmRow[] = [];
/** The rows shown per table page. */
export const VM_PAGE_SIZE = 10;

/** A row's settings and the VM they were read for (its id). */
export interface RowSpec { readonly vmId: string; readonly spec: VmSpec }
const NO_SPECS: ReadonlyMap<string, RowSpec> = new Map();
const NO_STALLED: ReadonlyMap<string, string> = new Map();
/** A fact the row's own read has not given: a dash, never empty and never zero. */
const UNREAD = '—';
/** Row kinds a VM that stopped answering can have and still read as fine (a failed one already says Failed): such a
 *  row says it stopped answering in its State cell. */
const LIVE: readonly RowKind[] = ['running', 'stopping'];
/** The row's own read, answered now and about this very VM: the list and the VM's own read agree on which VM holds the
 *  name. Anything else (not read yet, a failed read, "not there" with an older answer kept, another VM under the name)
 *  proves nothing, and a change sent by that name could reach whatever holds it by then. */
const provenRead = (details: ReadonlyMap<string, VmRead>, r: VmRow): VmRead['vm'] => {
  const d = details.get(r.name);
  return d && d.vm && !d.failed && !d.missing && r.vmId && d.vm.vmId === r.vmId ? d.vm : undefined;
};

/** The settings of the rows shown, by name, each with the VM it was read for: only from a row's own read that answers
 *  now about this very VM (provenRead). */
export function specsOf(rows: readonly VmRow[], details: ReadonlyMap<string, VmRead>): ReadonlyMap<string, RowSpec> {
  const next = new Map<string, RowSpec>();
  for (const r of rows) { const d = provenRead(details, r); if (d?.spec && r.vmId) next.set(r.name, { vmId: r.vmId, spec: d.spec }); }
  return next;
}

/** The settings a row's cells show, judged as the row renders: only those read for the VM this row is now (its id). A VM
 *  replaced under its name shows empty cells from its first render, never the settings the name's last VM had. */
export const specFor = (specs: ReadonlyMap<string, RowSpec>, r: Pick<VmRow, 'name' | 'vmId'>): VmSpec | undefined => {
  const s = specs.get(r.name);
  return s && r.vmId && s.vmId === r.vmId ? s.spec : undefined;
};

/** The rows whose own read, about this very VM, says it stopped answering (provenRead), by name to the VM's id; a row
 *  whose own read gives it another state than the list is left out (the reads disagree: neither is trusted). */
export function stalledOf(rows: readonly VmRow[], details: ReadonlyMap<string, VmRead>): ReadonlyMap<string, string> {
  const next = new Map<string, string>();
  for (const r of rows) {
    const d = provenRead(details, r);
    if (d && r.vmId && LIVE.includes(rowKind(r)) && d.monitorStalled === true && !readsDisagree(kindOf(d), rowKind(r))) next.set(r.name, r.vmId);
  }
  return next;
}

/** Whether this row is drawn "Not answering", judged as the row renders (as specFor): the verdict is about the VM the row
 *  is now (its id), the row is still running or stopping, and the list read stands. A VM replaced under its name, or one
 *  the list now says stopped, is drawn by its own state from its first render. */
export const isStalled = (stalled: ReadonlyMap<string, string>, r: VmRow, listFailed: boolean): boolean =>
  !listFailed && !!r.vmId && LIVE.includes(rowKind(r)) && stalled.get(r.name) === r.vmId;

/** `onNew`: opens New VM, where one can be made; the empty list then carries it beside its words. `notAllowed`: the
 *  bare-metal server does not allow VMs right now, and the empty list says so (with the way to support). */
export function VmTable({ host, list, onNew, notAllowed = false }: { host: Host; list: VmListRead; onNew?: () => void; notAllowed?: boolean }) {
  const t = useStrings(strings);
  const ts = useStrings(supportStrings);
  // A new ticket (only while the support page is served).
  const supportHref = usePageLink('support') ? supportLinks.newTicket : undefined;
  const words = useVmWords();
  const copyEntry = useCopyEntry();
  const go = useGo();
  const logsEntry = useLogsEntry();
  const name = host.name;
  const rows = list.rows ?? NO_ROWS;
  const reads = host.state.kind === 'ready';
  // The person's own change keeps the list read at its fast pace for a minute: this second reader of the same list
  // only sets that pace.
  const [changedAt, setChangedAt] = useState<number | null>(null);
  useVmList(reads, changedAt);
  // The settings read so far, by VM name: the cells read them, so they are kept in state that the columns follow. Only a
  // row's own read that is about this very VM counts (provenRead): a VM replaced under its name shows empty cells until
  // the replacement's own read answers.
  const [specs, setSpecs] = useState(NO_SPECS);
  // The rows whose VM stopped answering, kept in state as the specs are (the State cell follows it).
  const [stalled, setStalled] = useState(NO_STALLED);
  const fact = (r: VmRow, show: (s: VmSpec) => string): string => { const s = specFor(specs, r); const v = s ? show(s) : ''; return v === '' ? UNREAD : v; };
  const specMeta = useCallback(
    (r: VmRow): string | null => {
      const s = specFor(specs, r);
      if (!s) return null;
      const parts = [
        t('list.spec.ram', { size: formatBinaryBytes(s.memoryMib * MIB) }),
        t('list.spec.cores', { count: s.vcpus, n: s.vcpus }),
        ...(s.diskBytes !== null ? [t('list.spec.disk', { size: formatBinaryBytes(s.diskBytes) })] : []),
      ];
      // Joined, a count stands right after a Latin word ("RAM · 8 …"): on a right-to-left page it needs its own order again.
      return shownInOrder(parts.join(', '));
    },
    [specs, t],
  );
  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('list.col.name'), meta: { pinned: true, list: 'primary', listWraps: true }, // wraps: Screen and the menu then stand at the row's end in every row
        cell: (c) => <MarkCell weight="strong" mark={<PixelSign name="vm" />}>{c.getValue()}</MarkCell>,
      }),
      col.accessor((r) => ORDER.indexOf(rowKind(r)), {
        id: 'state',
        header: t('list.col.state'),
        meta: { width: '140px', priority: 1, list: 'meta', listWraps: true }, // under the name: one left edge, whatever the row's buttons are
        cell: (c) => {
          const kind = rowKind(c.row.original);
          if (isStalled(stalled, c.row.original, list.failed)) return <StatusPill fullWidth tone="warn">{t('state.stalled')}</StatusPill>;
          return <StatusPill fullWidth tone={KIND_TONE[kind]} dot live={!list.failed && kind === 'running'}>{t(`state.${kind}`)}</StatusPill>;
        },
      }),
      col.display({
        id: 'memory', header: t('list.col.memory'), meta: { width: '110px', priority: 2, align: 'end', list: false },
        cell: (c) => fact(c.row.original, (s) => formatBinaryBytes(s.memoryMib * MIB)),
      }),
      col.display({
        id: 'cpus', header: t('list.col.cpus'), meta: { width: '80px', priority: 3, align: 'end', list: false },
        cell: (c) => fact(c.row.original, (s) => String(s.vcpus)),
      }),
      col.display({
        id: 'disk', header: t('list.col.disk'), meta: { width: '110px', priority: 3, align: 'end', list: false },
        cell: (c) => fact(c.row.original, (s) => (s.diskBytes === null ? '' : formatBinaryBytes(s.diskBytes))),
      }),
      col.display({
        id: 'specList', header: t('list.col.memory'), meta: { list: 'meta', table: false, listWraps: true },
        cell: (c) => specMeta(c.row.original),
      }),
      col.display({
        id: 'screen', header: t('list.col.screen'), meta: { width: '90px', priority: 4, list: false },
        cell: (c) => fact(c.row.original, (s) => t(s.display !== null ? 'vm.on' : 'vm.off')),
      }),
      col.display({
        id: 'ports', header: t('list.col.ports'), meta: { width: '80px', priority: 4, align: 'end', list: false },
        cell: (c) => fact(c.row.original, (s) => String(s.ports.length)),
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fact reads only specs
    [t, specs, stalled, list.failed, specMeta],
  );
  const view = useDataView<VmRow>({
    rows: list.rows as VmRow[] | undefined,
    columns,
    getRowId: (r) => r.name,
    search: (r) => [r.name, t(`state.${rowKind(r)}`)],
    filters: [{ id: 'state', label: t('list.filter.state'), value: (r) => rowKind(r), optionLabel: (v) => t(`state.${v as RowKind}`) }],
    sort: 'state',
    pageSize: VM_PAGE_SIZE,
    isLoading: !list.rows && !list.failed,
  });
  // Each VM of the table page on screen, read on its own.
  const shownNames = useMemo(() => view.rows.map((r) => r.name), [view.rows]);
  // None while the list read failed: rows kept from before say nothing about now.
  const details = useVmDetails(shownNames, reads && !list.failed);
  // The rows whose settings cells stay empty for a reason the note says: the row's own read failed, or it answered
  // about another VM than the one the list gives the name to (replaced or renamed under its name: specFor draws none
  // of the other VM's settings).
  const unread = view.rows.filter((r) => { const d = details.get(r.name); return !!d && (d.failed || (!!d.vm && !d.missing && !!r.vmId && d.vm.vmId !== r.vmId)); }).length;
  useEffect(() => {
    setSpecs((was) => { const next = specsOf(view.rows, details); return was.size === next.size && [...next].every(([n, sp]) => was.get(n)?.spec === sp.spec && was.get(n)?.vmId === sp.vmId) ? was : next; });
    // None while the list read failed, as the rows' actions: kept rows say nothing about now.
    setStalled((was) => { const next = list.failed ? NO_STALLED : stalledOf(view.rows, details); return was.size === next.size && [...next].every(([n, id]) => was.get(n) === id) ? was : next; });
  }, [view.rows, details, list.failed]);

  const reread = useCallback((vm?: string) => {
    setChangedAt(Date.now());
    list.retry();
    if (vm) details.get(vm)?.retry();
  }, [list, details]);
  // What each name is now, for a question asked about a row: only a row whose own read agrees with the list counts. A row
  // whose VM was replaced under its name, whose own read failed, answers "not there" or has not answered, and every row
  // while the list read failed, is left out: a question about it closes, and its confirm sends nothing.
  // The list and the row's own read must also agree on the VM's state: a Reset asked while both said Running closes once
  // either read says Paused (null: nothing the row can act on), whichever read moved first.
  const present = useMemo(
    () => (list.rows ? new Map(list.failed ? [] : list.rows.flatMap((r) => { const d = provenRead(details, r); return d ? [[r.name, shownByBoth(d, kindOf(d), rowKind(r))] as const] : []; })) : undefined),
    [list.rows, list.failed, details],
  );
  const flow = useVmFlow({ target: host.target, reread, present });

  const actions = (r: VmRow): RowActionEntry[] => {
    const kind = rowKind(r);
    // The VM's own read counts only while it answers now and is about this very VM, and the list read is not failing.
    // It must also give the VM the state the list gives it: while they differ, nothing is sent (the next read settles it).
    const own = list.failed ? undefined : provenRead(details, r);
    const d = own && !readsDisagree(kindOf(own), kind) ? own : undefined;
    // No such read: nothing is sent by this row's name, and every action says it is still reading the VM.
    const unsure = d === undefined;
    const plan = powerPlan(kind, d?.monitorStalled === true);
    const ref: VmRef | null = r.vmId ? { vmId: r.vmId, name: r.name, run: d?.run ?? null, neverCreated: kind === 'createFailed' } : null;
    const sending = ref ? flow.sending(ref.vmId) : false;
    const why = (op: VmOp) =>
      words.why(blockOf(op, {
        framed: flow.framed, sending, held: ref ? flow.held(ref.vmId) !== null : false, vmId: r.vmId, kind, host: host.state,
        memoryMib: d?.spec?.memoryMib ?? null, vcpus: d?.spec?.vcpus ?? null, read: d !== undefined, unsure,
        ...(d ? { run: d.run, stalled: d.monitorStalled === true } : {}),
      }));
    const hasScreen = !!d?.spec && d.spec.display !== null && (kind === 'running' || kind === 'paused');
    const entry = (op: VmOp, primary: boolean): RowActionEntry => {
      const reason = why(op);
      const remove = op === 'delete' && kind === 'createFailed';
      const isDanger = op === 'delete' || op === 'forceStop';
      return {
        id: op,
        label: remove ? t('delete.remove.named', { vm: r.name }) : t(`power.named.${op}`, { vm: r.name }),
        short: remove ? t('delete.remove.go') : t(`power.${op}`),
        icon: OP_ICON[op],
        // Reveal at most one quiet hover action when usable and non-destructive; destructive and unavailable actions stay
        // inside ⋯. A row that shows Screen has none: the room held for it would push Screen out of line with the others.
        ...(primary && !hasScreen && !isDanger && reason === undefined ? { hover: true } : {}),
        tone: isDanger ? 'danger' : 'default',
        opens: CONFIRMED_OPS.includes(op),
        isDisabled: reason !== undefined,
        disabledReason: reason,
        onAction: () => { if (ref && !unsure) flow.press(op, ref); },
      };
    };
    const screen: RowActionEntry[] = hasScreen
      ? [{ id: 'screen', label: t('screen.frame', { vm: r.name }), short: t('tab.screen'), inline: true, onAction: () => go(`${links.item(r.name)}?tab=screen`) }]
      : [];
    // A VM keeps its own logs (its system's console among them), on the Logs part of its page.
    const here = () => go(`${links.item(r.name)}?tab=logs`);
    const more = plan.menu.map((op) => entry(op, false));
    // Copy stands before what ends the VM.
    return [
      ...screen, ...(plan.primary ? [entry(plan.primary, true)] : []), ...logsEntry(d?.spec ? { here } : null), ...more.filter((e) => e === '-' || e.tone !== 'danger'),
      ...copyEntry(vmCopies(r, host.target?.container.id)), ...more.filter((e) => e !== '-' && e.tone === 'danger'),
    ];
  };

  // Let DataTable render its column-matched TableSkeletonBody while loading; section handles failed and stale states.
  const state: SectionState = list.rows
    ? list.failed ? { kind: 'stale', shown: list.rows.length, error: list.error, onRetry: list.retry, busy: list.fetching } : { kind: 'ready' }
    : list.failed
      ? { kind: 'failed', error: list.error, onRetry: list.retry, busy: list.fetching }
      : { kind: 'ready' };
  // One notice at a time: the oldest change that may have gone through, else the last refusal. The next one shows once
  // this one is settled; each VM's own screen shows its own.
  const held = flow.allHeld.find((h) => h.own && h.id) ?? null;
  // Another part's change of a VM (its settings, ports, discs, snapshots): read-only here, named, with where to settle it.
  const other = held ? null : flow.allHeld.find((h) => !h.own) ?? null;
  const otherName = other ? rows.find((r) => r.vmId === other.vmId)?.name ?? null : null;
  const result = flow.results[flow.results.length - 1] ?? null;
  return (
    <>
      <AnatomySection
        id="vms-list"
        title={t('list.title')}
        // The VMs tab already names the list: the title stays the region's name only, as on Mail's and Notifications'
        // tabbed lists, so the toolbar opens the frame like every other list page.
        headless
        // Clear filters replaces the empty card while a search or state filter is active.
        actions={onNew && list.rows?.length === 0 && view.isFiltered ? {
          primary: { id: 'new', label: t('create.open'), icon: 'plus', onPress: onNew, opens: 'dialog' },
        } : undefined}
        state={state}
        flush
        // Only when there is something to say: an empty notices slot still draws its box (web), above the table's frame.
        notices={held || other || result || unread > 0 ? (
          <>
          {held ? (
            <HeldBand
              text={words.held(held)}
              readOnly={false}
              onCheck={() => flow.check(held)}
              attempt={held.hold}
              // No read proves a reset (flow.check): no Check again, the sentence says so.
              dismissOnly={held.id?.op === 'reset'}
              onDismiss={() => flow.dismiss(held)}
              overlayId="vms-list-held"
              note={words.note(held, list.rows, undefined)}
              inFlight={flow.sending(held.vmId)}
            />
          ) : other ? (
            <Band tone="warn" /* noDetails: another part's held send, no answer to show; its own tab shows Check again */>
              {otherName ? t('power.held.other.named', { vm: otherName }) : t('power.held.other')}
            </Band>
          ) : result ? (
            <Band tone={result.outcome === 'failed' ? 'danger' : 'warn'} error={result.error} onDismiss={() => flow.clearResult(result.vmId)}>
              {words.result(result)}
            </Band>
          ) : null}
          {/* The notice precedes the rows whose cells it explains. */}
          {unread > 0 ? <Band tone="neutral" size="table" /* noDetails: a count of rows whose own read failed; each row's screen has its own Details */>{t('list.unread', { count: unread })}</Band> : null}
          </>
        ) : undefined}
      >
        <DataTable
          label={t('list.label', { name })}
          fill={false}
          // Wide: state, memory, CPUs and disk have columns of their own. Narrow: rows, all of it under the name.
          columns={columns}
          view={view}
          search={t('list.search')}
          actions={actions}
          menuAbout={(r) => ({ name: r.name, sign: 'vm' })}
          onRefresh={list.retry}
          noMatch={t('list.noMatch')}
          // While a search or filter hides rows: "0 of 17 VMs", so none matching never reads as none at all.
          countLabel={(n) => (n < rows.length ? t('list.countOf', { shown: n, total: t('list.count', { count: rows.length }) }) : t('list.count', { count: n }))}
          onRowAction={(r) => go(links.item(r.name))}
          storageKey="vms"
          empty={
            <EmptyState
              icon="hoody-kit"
              picture={notAllowed ? undefined : <Drawing art={artVm} />}
              title={t('list.empty.title', { name })}
              body={notAllowed ? t('list.empty.notAllowed') : t('list.empty.body', { name: name || t('computer.this') })}
              action={onNew ? <Button variant="primary" icon="plus" onPress={onNew}>{t('create.open')}</Button> : notAllowed && supportHref ? <LinkButton href={supportHref}>{ts('support')}</LinkButton> : undefined}
            />
          }
        />
      </AnatomySection>
      <VmAsk flow={flow} computer={name} question={(vm, op) => {
        const row = view.rows.find((r) => r.name === vm);
        if (!row) return;
        const action = actions(row).find((item) => item !== '-' && item.id === op);
        if (action && action !== '-' && action.opens && !action.isDisabled) return action.onAction;
      }} />
    </>
  );
}
