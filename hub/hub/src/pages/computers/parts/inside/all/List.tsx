// The computers as a list: the same computers, order, search and filters as the screens, one row each, its VMs indented under it.
// The table has no toolbar of its own; the page's line over it serves both forms.
import { ComputerLetter, DataTable, PixelSign, Tag, TextButton, createColumnHelper, formatMemory, useGo, useStrings, type RowActionEntry, type TableGroup } from '@kit';
import { chooseComputer, type BotActivity, type VersionFact } from '@core';
import { Lamp } from '@kit/chat/Lamp';
import { ComputerHover } from '@kit';
import { useMemo, type ComponentProps, type ReactNode } from 'react';
import { links as vmLinks, type VmOn } from '../../../../vms/links';
import { links } from '../../../links';
import { coresText, selOf, sizeParts, stateGroup } from '../../../logic';
import page from '../../../strings.en.json';
import type { Computer } from '../../../types';
import type { ComputersListProps } from '../../ComputersList';
import { AddressesCell, BotsCell, RunsCell, SnapshotCell, UpCell, UsageCell } from './cells';
import { useVmState } from './runs';
import type { Sort } from './Sorts';
import { Access, Revive, State } from './Tile';
import strings from './strings.en.json';
import s from './list.module.css';

/** One row: a computer, or a VM under it. A VM takes its computer's values in every sort, so it stays right under it. */
interface Line { id: string; c: Computer; vm?: VmOn }
type Columns = ComponentProps<typeof DataTable<Line>>['columns'];
const col = createColumnHelper<Line>();
const STATE_RANK = { problems: 0, running: 1, starting: 2, stopped: 3 } as const;
/** VMs listed under one computer; the rest is one line that leads to all of them. */
const VMS = 5;

export interface ListProps {
  sort: Sort;
  p: ComputersListProps;
  rows: readonly Computer[];
  vms: ReadonlyMap<string, readonly VmOn[]>;
  bots: readonly BotActivity[] | undefined;
  versions: ReadonlyMap<string, VersionFact> | undefined;
  server: (c: Computer) => ReactNode;
  serverName: (c: Computer) => string;
  projectName: (c: Computer) => string;
  isDefault: (c: Computer) => boolean;
  actions: (c: Computer) => readonly RowActionEntry[];
  /** Opens who can open it; absent for a sign-in that may not see the rules. */
  onAccess: ((c: Computer) => void) | undefined;
  showUsage: boolean;
  groups?: readonly TableGroup[] | undefined;
  groupBy?: ((c: Computer) => string | undefined) | undefined;
  /** Set while computers are being picked. */
  picked: ReadonlySet<string> | undefined;
  onPicked: (ids: Set<string>) => void;
}

export function List(q: ListProps) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const go = useGo();
  const vmState = useVmState();
  const { p, sort, picked } = q;
  const lines = useMemo(() => q.rows.flatMap((c): Line[] => [
    { id: selOf(c), c },
    // A VM is no computer to stop or restart with the others: it leaves the list while some are being picked.
    ...(picked ? [] : (q.vms.get(c.id) ?? []).slice(0, VMS).map((vm): Line => ({ id: `${selOf(c)}/${vm.name}`, c, vm }))),
  ]), [q.rows, q.vms, picked]);
  const extra = (c: Computer) => Math.max(0, (q.vms.get(c.id)?.length ?? 0) - VMS);

  const columns = [
    col.accessor((l) => l.c.name, {
      id: 'name', header: tp('col.name'), meta: { pinned: true, minWidth: 288, label: tp('col.name') },
      cell: ({ row: { original: { c, vm } } }) => {
        if (vm) return <span className={s.vm}><PixelSign name="vm" size={16} /><bdi className={s.cut}>{vm.name}</bdi></span>;
        const at = stateGroup(c.status, c.server_expired);
        const onVersion = p.newVersion?.(c.id);
        return (
          <span className={s.name} data-off={at === 'stopped' ? '' : undefined} data-two={[c.id === p.currentId, q.isDefault(c), onVersion].filter(Boolean).length > 1 ? '' : undefined}>
            <ComputerLetter name={c.name} color={c.color} />
            {/* The row opens the computer and has the keys; its focus opens the card too. */}
            <strong className={s.cut}>{picked ? c.name : <ComputerHover within id={c.id} name={c.name}>{c.name}</ComputerHover>}</strong>
            {c.id === p.currentId ? <Tag>{tp('current.chip')}</Tag> : null}
            {q.isDefault(c) ? <Tag>{t('tile.default')}</Tag> : null}
            <span className={s.lock}><Access c={c} onView={q.onAccess ? () => q.onAccess?.(c) : undefined} /></span>
            {onVersion ? <TextButton onPress={onVersion}>{t('tile.version')}</TextButton> : null}
            {extra(c) ? <span className={s.quiet}>{t('list.moreVms', { count: extra(c) })}</span> : null}
          </span>
        );
      },
    }),
    col.accessor((l) => STATE_RANK[stateGroup(l.c.status, l.c.server_expired)], {
      id: 'state', header: tp('col.state'), meta: { width: '116px', priority: 1, label: tp('col.state') },
      cell: ({ row: { original: { c, vm } } }) => {
        if (!vm) return <State c={c} op={p.ops[c.id]} />;
        const at = vmState(vm);
        return <span className={s.state}>{at.lamp ? <Lamp state={at.lamp} /> : <i className={s.offSign} data-sign={/ing$/.test(vm.kind) ? 'soon' : undefined} aria-hidden="true" />}{at.label}</span>;
      },
    }),
    col.display({
      id: 'runs', header: t('list.runs'), meta: { width: '216px', priority: 1, label: t('list.runs') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <RunsCell c={c} off={<Revive c={c} op={p.ops[c.id]} caps={p.caps} onAction={p.onAction} />} />),
    }),
    col.display({
      id: 'bots', header: t('list.bots'), meta: { width: '148px', priority: 2, label: t('list.bots') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <BotsCell c={c} here={q.bots?.find((b) => b.computer === c.id)} />),
    }),
    ...(q.showUsage ? [col.display({
      id: 'usage', header: tp('col.usage'), meta: { width: '232px', priority: 2, label: tp('col.usage') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <UsageCell c={c} all={p.usage} />),
    })] : []),
    ...(sort === 'server' ? [] : [col.accessor((l) => q.serverName(l.c).toLowerCase(), {
      id: 'server', header: tp('col.server'), meta: { width: '156px', priority: 3, label: tp('col.server') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <span className={s.cut}>{q.server(c)}</span>),
    })]),
    ...(sort === 'project' ? [] : [col.accessor((l) => q.projectName(l.c).toLowerCase(), {
      id: 'project', header: tp('fact.project'), meta: { width: '132px', priority: 4, label: tp('fact.project') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <span className={s.cut}>{q.projectName(c) || '–'}</span>),
    })]),
    col.accessor((l) => { const z = sizeParts(l.c); return (z.cores ?? 0) * 1e6 + (z.ramGb ?? 0); }, {
      id: 'size', header: tp('col.size'), meta: { width: '136px', priority: 4, label: tp('col.size') },
      cell: ({ row: { original: { c, vm } } }) => {
        const z = sizeParts(c);
        return vm ? null : <span className={s.facts}>{z.cores !== null ? <span>{coresText(z.cores, z.kind === 'dedicated' ? 'unknown' : z.kind, tp)}</span> : null}{z.ramGb !== null ? <span>{formatMemory(z.ramGb)}</span> : null}</span>;
      },
    }),
    col.accessor((l) => l.c.proxy_domains_count ?? 0, {
      id: 'addresses', header: t('list.addressesHead'), meta: { width: '100px', priority: 4, label: t('list.addressesHead') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <AddressesCell c={c} />),
    }),
    col.display({
      id: 'snapshot', header: t('list.snapshot'), meta: { width: '124px', priority: 3, label: t('list.snapshot') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <SnapshotCell c={c} />),
    }),
    col.accessor((l) => q.versions?.get(l.c.id)?.started ?? '', {
      id: 'up', header: t('list.up'), meta: { width: '76px', priority: 4, label: t('list.up') },
      cell: ({ row: { original: { c, vm } } }) => (vm ? null : <UpCell c={c} version={q.versions?.get(c.id)} />),
    }),
  ] as Columns;

  const { groupBy, groups } = q;
  return (
    <div className={s.list}>
      <DataTable<Line>
        bare
        fill={false}
        label={tp('title')}
        data={lines}
        getRowId={(l) => l.id}
        columns={columns}
        presentation="table"
        {...(groups && groupBy ? { groups, groupBy: (l: Line) => groupBy(l.c) } : {})}
        {...(picked ? { selectable: 'pick' as const, selectedIds: picked, onSelectionChange: q.onPicked } : {
          onRowAction: ({ c, vm }: Line) => {
            // A VM's address names no computer: it is the one in use there.
            if (vm) { chooseComputer(c); go(vmLinks.item(vm.name)); } else go(links.item(selOf(c)));
          },
          actions: (l: Line) => (l.vm ? [] : q.actions(l.c)),
        })}
      />
    </div>
  );
}
