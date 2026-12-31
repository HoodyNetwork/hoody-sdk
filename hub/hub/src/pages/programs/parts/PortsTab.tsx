// The Ports & aliases tab (?tab=ports): every port the computer listens on, then its aliases, each with its address. The page is a list with nothing to open (ListDetailPage, no detail), like the Running tab. Reads only: the computer's listeners (core
// computerRuntime, the read Computers' Ports tab uses) and the page's alias read (core aliasList). Between them, while the
// API has them, the computer's free addresses (Domains' own section, with its own changes). No alias is written here:
// Create alias opens Computers' alias drawer for that port, and Manage on Computers opens that computer's Ports
// tab, where an alias is removed, so each change keeps its one sender and lock.
// An alias needs nothing running: the aliases section has its own Create alias, shown whatever listens. It opens the
// same drawer with no port, where the person types one. A port row's Create alias is the shortcut for a port that listens now.
//
// A token session without the alias permission reads no aliases: the section says so, and no port offers an alias.
// Own domain: a CNAME record from a name under the person's domain to the alias's address (its host name) is all it takes;
// the record is followed to the alias, HTTPS is set up on the first visit, and nothing is registered with the API. So
// the alias's address is the one value the person needs: its cell shows the host name whole (it wraps, never cut) and the
// row's Copy copies exactly that. The Hub never reads DNS, so it cannot list or check the domains connected to an alias;
// the page's questions say how to connect one (faq.ts ownDomain).
// Under the two tables the tab lists the page's questions (faq.ts; the last eight are about ports and aliases), as the
// Running tab does: this file is the page's second FAQ root, a tab never shown with the first.
import { aliasAtPort, portAddress, useCan, type AliasRow, type Listener, type Target } from '@core';
import {
  artPorts, Button, CellLines, DataTable, Drawing, EmptyState, ExtLink, InfoTip, Link, ListDetailPage, StateBody, Tag, createColumnHelper, useStrings, webAddress,
  type RowActionEntry, type SectionState,
} from '@kit';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { ComputerAddresses, useComputerAddresses } from '../../domains/links';
import { useAliases, useRuntime } from '../data';
import { pageFaq } from '../faq';
import { aliasHost, aliasNamesAt } from '../logic';
import { Area } from '../../../kit/look';
import { ThingLink, type ThingLinkProps } from '../../../kit/thing';
import look from '../look/Look.module.css';
import runStrings from '../run/strings.en.json';
import { GoesTo } from './GoesTo';
import { PORT_ADDRESS_MIN, PORT_PROGRAM_MIN, PORT_WHO_MIN } from './listPlan';
import strings from '../strings.en.json';

/** The page's tabs (?tab=…; running is the page itself). */
export type ProgramsTab = 'running' | 'apps' | 'ports';

const portCol = createColumnHelper<Listener>();
/** An alias's address only when it is an absolute http(s) URL (kit webAddress); anything else is no address: no link, no copy. */
const aliasUrl = (a: AliasRow): string => webAddress(a.url);
const aliasCol = createColumnHelper<AliasRow>();

export interface PortsTabProps {
  /** The page's lead with its tabs, this one open. */
  top: ReactNode;
  /** The computer shown: its name for the words, its target for the port addresses. */
  name: string;
  target: Target | null;
  /** Who can open a web port, with the way to change it. */
  whoOf: (name: string, port: number) => ReactNode;
  /** The one program of the person's that has this port, as a link to itself; null when none or more than one has it. */
  programOf: (port: number) => ThingLinkProps | null;
  /** Create alias (Computers' alias drawer): for one port, or with no port, where the person types any port; absent: not
   *  offered (no handle yet, Computers hidden). */
  onAlias?: (port?: number) => void;
  /** That computer's Ports tab on Computers (an alias is removed there); absent: not offered. */
  onManage?: () => void;
  /** The Hub path of one of this computer's scripts on the Scripts page (its root-relative path), or null when it cannot
   *  select it; absent: no Scripts page to link to (or no handle yet). */
  scriptHref?: (rootRel: string) => string | null;
  /** The Hub path of this computer's Desktop tab on Computers; absent: not offered. */
  desktopHref?: string;
}

export function PortsTab({ top, name, target, whoOf, programOf, onAlias, onManage, scriptHref, desktopHref }: PortsTabProps) {
  const t = useStrings(strings);
  const runtime = useRuntime(true);
  const canAliases = useCan('resources.proxy_aliases');
  const aliases = useAliases(canAliases);
  const yours = runtime.data?.yours;
  const system = runtime.data?.system.length ?? 0;
  const aliasRows = aliases.data;
  // Free addresses of this computer (Domains owns them), shown only while the API has them.
  const appOf = useCallback((port: number) => { const l = yours?.find((x) => x.port === port); return l && !l.kit ? l.program ?? null : null; }, [yours]);
  const addresses = useComputerAddresses({ computer: target?.container.id ?? null, project: target?.project.id ?? '', name, appOf });

  // A web port's address on the computer shown (core builds it as Computers does); '' for any other port.
  const portUrl = useCallback((l: Listener) => (l.kind === 'web' && target ? portAddress(target.project, target.container, l.port) : ''), [target]);
  const tr = useStrings(runStrings);
  const whoRef = useRef(whoOf); // read as the page's rules are now, without new columns on every render
  whoRef.current = whoOf;
  const programRef = useRef(programOf);
  programRef.current = programOf;
  const portColumns = useMemo(
    () => [
      portCol.accessor('port', { header: t('pa.ports.col.port'), meta: { pinned: true, size: 'fit', fitText: (l) => String(l.port), list: 'primary', label: t('pa.ports.col.port') } }),
      portCol.display({
        id: 'program',
        header: t('pa.ports.col.program'),
        // A Hoody kit program: its name, with the Hoody kit tag as the cell's sub-line (kit CellLines, never a tag run into
        // the name). The column fits its longest name, so a name is not cut while Address has room.
        // Who gets in never drops: with less room Kind goes first, then Program, then the address (the list below has it).
        meta: {
          priority: 3,
          minWidth: PORT_PROGRAM_MIN,
          size: 'fit',
          fitText: (l) => (l.kit ? (l.kit.name ?? '') : (l.program ?? t('pa.ports.noProgram'))),
          list: 'meta',
          label: t('pa.ports.col.program'),
        },
        cell: (x) => {
          const l = x.row.original;
          if (l.kit) return <CellLines>{l.kit.name || null}<Tag>{t('pa.ports.kit')}</Tag></CellLines>;
          const thing = programRef.current(l.port);
          return thing ? <ThingLink {...thing} /> : l.program ?? t('pa.ports.noProgram');
        },
      }),
      portCol.display({
        id: 'kind',
        header: t('pa.ports.col.kind'),
        // fitPad: the Tag's own two cells, so the longest kind ("Local only") is never left without room.
        meta: { priority: 4, size: 'fit', fitText: (l) => t(`pa.ports.kind.${l.kind}`), fitPad: 16, cut: 'never', list: 'status', label: t('pa.ports.col.kind') },
        cell: (x) => <Tag>{t(`pa.ports.kind.${x.row.original.kind}`)}</Tag>,
      }),
      portCol.display({
        id: 'address',
        header: t('pa.ports.col.address'),
        meta: { priority: 2, minWidth: PORT_ADDRESS_MIN, list: 'meta', label: t('pa.ports.col.address') },
        cell: (x) => {
          const l = x.row.original;
          if (l.kind === 'local') return t('pa.ports.localOnly', { name });
          const u = portUrl(l);
          // Its own name first, where it has one; the port's plain address stays under it.
          const names = aliasNamesAt(aliasRows ?? [], l.port);
          const first = (aliasRows ?? []).find((a) => aliasAtPort(a) && a.port === l.port && aliasUrl(a) !== '');
          const open = u ? <Link href={u} variant="nav">{t('pa.ports.open', { port: l.port })}</Link> : t('pa.ports.noAddress');
          if (!first) return open;
          return (
            <CellLines>
              {/* Cut where the row has no room for it: whole on hover, and the row's menu copies it whole. */}
              <ExtLink url={aliasUrl(first)} look="nav" truncate icon={false}>{aliasHost(aliasUrl(first)) ?? aliasUrl(first)}</ExtLink>
              <>{open}{names.length > 1 ? <> <InfoTip text={names.join(', ')} subject={t('pa.ports.col.aliases')}>{t('pa.aliases.more', { first: first.name, n: names.length - 1 })}</InfoTip></> : null}</>
            </CellLines>
          );
        },
      }),
      portCol.display({
        id: 'who',
        header: tr('who.title'),
        // Wide enough for "Only these internet addresses": who gets in is a promise and must not be cut.
        meta: { priority: 1, minWidth: PORT_WHO_MIN, list: 'meta', label: tr('who.title') },
        cell: (x) => {
          const l = x.row.original;
          return portUrl(l) ? whoRef.current(l.kit?.name ?? l.program ?? '', l.port) : '';
        },
      }),
    ],
    [t, tr, name, portUrl, aliasRows],
  );

  const aliasColumns = useMemo(
    () => [
      aliasCol.accessor('name', { header: t('pa.aliases.col.name'), meta: { pinned: true, wraps: true, listWraps: true, list: 'primary', label: t('pa.aliases.col.name') } }),
      aliasCol.display({
        id: 'to',
        header: t('pa.aliases.col.to'),
        meta: { minWidth: 160, wraps: true, listWraps: true, list: 'status', label: t('pa.aliases.col.to') },
        cell: (x) => <GoesTo a={x.row.original} {...(scriptHref ? { scriptHref } : {})} {...(desktopHref ? { desktopHref } : {})} />,
      }),
      // The address: its host name whole, as the link that opens it (the cell wraps it, never cuts it). The row's Copy copies
      // the host name: the value a domain's CNAME record points at, and an address a browser opens too.
      aliasCol.display({
        id: 'address',
        header: t('pa.aliases.col.address'),
        meta: { priority: 1, minWidth: 280, wraps: true, listWraps: true, list: 'meta', label: t('pa.aliases.col.address') },
        cell: (x) => {
          const a = x.row.original;
          const u = aliasUrl(a);
          if (!u) return t('none');
          return <Link href={u} variant="nav">{aliasHost(u) ?? u}</Link>;
        },
      }),
    ],
    [t, scriptHref, desktopHref],
  );

  const portsState: SectionState = runtime.isPending
    ? { kind: 'loading', rows: 3, variant: 'table' }
    : runtime.isError
      ? { kind: 'failed', error: runtime.error, onRetry: () => void runtime.refetch(), busy: runtime.isFetching }
      : { kind: 'ready' };
  // Without the alias permission nothing is read: the section says so in its one line, with no body.
  const aliasState: SectionState = aliases.error
      ? { kind: 'failed', error: aliases.error, onRetry: aliases.retry }
      : !aliasRows
        ? { kind: 'loading', rows: 2, variant: 'table' }
        : { kind: 'ready' };

  // A web port of the person's own program offers an alias; a Hoody kit program's port never does (Computers' drawer
  // refuses one too), nor does any port while this key cannot read aliases. One frameless ⋯ per row holds both actions.
  const portActions = (l: Listener): RowActionEntry[] => {
    const url = portUrl(l);
    // The short address the row shows (it may be cut there): copied whole.
    const short = (aliasRows ?? []).find((a) => aliasAtPort(a) && a.port === l.port && aliasUrl(a) !== '');
    return [
      ...(addresses && l.kind === 'web' && !l.kit ? [addresses.give(l.port)] : []),
      ...(onAlias && canAliases && l.kind === 'web' && !l.kit
        ? [{ id: 'alias', label: t('pa.ports.aliasName', { port: l.port }), short: t('pa.ports.alias'), icon: 'link' as const, opens: true, onAction: () => onAlias(l.port) }]
        : []),
      ...(short ? [{ id: 'copy-short', label: t('pa.aliases.copyName', { name: short.name }), icon: 'copy' as const, copy: aliasUrl(short), onAction: () => undefined }] : []),
      ...(url ? [{ id: 'copy', label: t('pa.ports.copyName', { port: l.port }), short: t('pa.ports.copy'), icon: 'copy' as const, copy: url, onAction: () => undefined }] : []),
    ];
  };
  // Copy: the address's host name (the CNAME target), shown on row hover and in the menu.
  const aliasActions = (a: AliasRow): RowActionEntry[] => {
    const u = aliasUrl(a);
    const host = u ? (aliasHost(u) ?? u) : null;
    return [
      ...(host ? [{ id: 'copy', label: t('pa.aliases.copyName', { name: a.name }), icon: 'copy' as const, hover: true, copy: host, onAction: () => undefined }] : []),
      ...(onManage ? [{ id: 'manage', label: t('pa.aliases.manageName', { name: a.name }), short: t('pa.aliases.manage'), icon: 'computer' as const, onAction: onManage }] : []),
    ];
  };

  return (
    // The lead and its tabs stand where the other tabs draw theirs.
    <ListDetailPage
      className={look.page}
      faq={pageFaq(t)}
      detail={null}
      // Each section says its own read's failure: Create alias needs neither read, so it stays even when both fail.
      list={
        <div className={look.stack}>
          {top}
          <Area
            id="ports"
            sign="plug"
            title={t('pa.ports.title')}
            count={yours?.length}
            note={t('pa.ports.help')}
            foot={system > 0 && portsState.kind === 'ready' ? t('pa.ports.system', { count: system }) : undefined}
          >
          {/* The area has the heading: only the read's state is drawn here. */}
          <StateBody state={portsState} empty={undefined} primary={undefined}>
            {portsState.kind === 'ready' ? (
              <DataTable
                label={t('pa.ports.title')}
                data={yours ?? []}
                columns={portColumns}
                getRowId={(l) => String(l.port)}
                fill={false}
                bare
                noViewMenu
                sortParam={false}
                onRowAction={false}
                empty={<EmptyState icon="port" size="sm" picture={<Drawing art={artPorts} />} title={t('pa.ports.empty')} body={t('pa.ports.emptyBody')} />}
                actions={portActions}
              />
            ) : null}
          </StateBody>
          </Area>
          {addresses ? <ComputerAddresses {...addresses.shown} /> : null}
          {canAliases ? (
          <Area
            id="aliases"
            sign="web"
            title={t('pa.aliases.title')}
            count={aliasRows?.length}
            note={t('pa.aliases.help')}
            // Create alias needs neither read: it opens Computers' drawer, so it stays while the aliases load or fail.
            action={onAlias ? <Button size="sm" icon="link" onPress={() => onAlias()}>{t('pa.ports.alias')}</Button> : undefined}
          >
          <StateBody state={aliasState} empty={undefined} primary={undefined}>
            {aliasState.kind === 'ready' ? (
              <DataTable
                label={t('pa.aliases.title')}
                data={aliasRows ?? []}
                columns={aliasColumns}
                getRowId={(a) => a.id}
                fill={false}
                bare
                noViewMenu
                sortParam={false}
                onRowAction={false}
                empty={<EmptyState icon="link" size="sm" title={t('pa.aliases.empty')} body={t('pa.aliases.emptyBody')} />}
                actions={aliasActions}
              />
            ) : null}
          </StateBody>
          </Area>
          ) : (
            <Area sign="web" title={t('pa.aliases.title')} note={t('pa.aliases.lacks')} />
          )}
        </div>
      }
    />
  );
}
