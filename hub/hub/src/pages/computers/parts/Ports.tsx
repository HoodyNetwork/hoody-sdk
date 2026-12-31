// Ports & addresses tab: the summary plate first (who can open the web addresses, said once, with the two figures:
// ports and aliases), then the open ports, then the aliases, each as a list of rows (a mark, the name, one quiet state,
// a quiet line with the address, the row's one button and its menu). Between them, where the API has them, the
// computer's free addresses: Domains' own section with its own changes, as on Programs' Ports & aliases.
//
// Who can open a web address is the computer's own access rule (the proxy decides per computer and project, not per
// port), so it is said once, in the glance, with View access rules opening the read-only access drawer. The word says
// only whether rules exist, never who they let in. Ports that are not web (local only, or another protocol) have no web
// address and no access word: the proxy never serves them, which does not mean nothing else can reach them.
//
// The computer's settings (realms, SSH key, rename, make a copy, delete) are in the header's ⋯ menu and the list row's
// menu, the same five items; this tab does not repeat them. The SSH key's state shows on the Connect tab and in its
// drawer, and the realms on Overview.
//
// A row: line 1 is the port with its program and, opposite, its kind; line 2 the address with its controls, the port's
// aliases and Create alias. The same rows at every width (the kit's rail rows), so nothing drops when the pane narrows.
import { useWindowRequest } from './DetailView.windows';
import { aliasAtPort as toPort, useCan } from '@core';
import { AddressField, AnatomySection, artPorts, Band, Button, DataTable, Drawing, EmptyState, FeaturePlate, IconMark, PropagatingNote, Row, RowNote, StatusPill, Tag, createColumnHelper, useFresh, useGo, usePageLink, useStrings, type IconName, type PlateStat, type RowActionEntry, type SectionState, type Tone } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { ComputerAddresses, useComputerAddresses } from '../../domains/links';
import { useAccessLock, useAliases, useCurrentComputerId, useRuntime } from '../data';
import { featureValue } from '../features-logic';
import { useFirewall } from '../firewall.data';
import { links } from '../links';
import { access as accessOf, aliasHost, bucket, selOf } from '../logic';
import strings from '../strings.en.json';
import type { Alias, Computer, Listener } from '../types';
import { portUrl } from '../urls';
import { AccessDrawer } from './AccessDrawer';
import accessStrings from './AccessDrawer.strings.en.json';
import { useAccessLine } from './AccessSites';
import aliasEditStrings from './AliasEdit.strings.en.json';
import { portBlocked } from './Firewall.logic';
import { useLanding } from './landing';
import networkStrings from './Network.strings.en.json';
import { useOpenUses } from './openUses';
import { TabColumn } from './TabA';

export type PortsOverlay = 'realms' | 'ssh' | 'rename' | 'colour' | 'copy' | 'delete' | 'alias' | 'editAlias' | 'removeAlias' | 'domain';

const listenerCol = createColumnHelper<Listener>();
const KIND_ICON: Record<Listener['kind'], IconName> = { web: 'globe', local: 'lock', other: 'port' };
const KIND_TONE: Record<Listener['kind'], Tone> = { web: 'ok', local: 'neutral', other: 'neutral' };

/** In the Aliases notices, while an alias is under a minute old: its name and the shared DNS note. A notice,
 *  not a row line: a narrow list row clips its lines to one, which would hide the note. */
function FreshAlias({ a }: { a: Alias }) {
  if (!useFresh(a.createdAt)) return null;
  return (
    <Band size="table">
      <strong>{a.name}</strong> <PropagatingNote createdAt={a.createdAt} />
    </Band>
  );
}
const aliasCol = createColumnHelper<Alias>();

/** List listeners and aliases under their common access policy. */
export function Ports({ c, onOverlay }: { c: Computer; onOverlay: (o: PortsOverlay, extra?: { port?: number; alias?: string }) => void }) {
  const t = useStrings(strings);
  const running = bucket(c.status) === 'running';
  const runtime = useRuntime(c.id, running);
  const aliases = useAliases(c.id);
  // links.aliases: a link leads straight to the section.
  useLanding('aliases', 'aliases', !aliases.isPending && (!running || !runtime.isPending));
  const canAccess = useCan('resources.proxy_aliases');
  const te = useStrings(aliasEditStrings);
  const tn = useStrings(networkStrings);
  const go = useGo();
  const [accessOpen, setAccessOpen] = useState(false);
  useWindowRequest('alias-', aliases.isPending, (request) => {
    if (!canAccess || aliases.isError) return;
    const [row, ...others] = (aliases.data ?? []).filter((a) => request === `edit.${a.id}` || request === `remove.${a.id}` || request === `domain.${a.id}`);
    if (!row || others.length) return;
    if (request.startsWith('edit.')) onOverlay('editAlias', { alias: row.id });
    else if (request.startsWith('remove.')) onOverlay('removeAlias', { alias: row.id });
    else if (aliasHost(row.url)) onOverlay('domain', { alias: row.id });
  });
  const lock = useAccessLock(c);
  const ta = useStrings(accessStrings);
  const line = useAccessLine(c);
  const who = lock.way ? ta('acc.way.short') : line ?? t(`access.word.${accessOf(lock.computer).state}`);
  const yours = runtime.data?.yours;
  const system = runtime.data?.system.length ?? 0;
  const appOf = useCallback((port: number) => { const l = yours?.find((x) => x.port === port); return l && !l.kit ? l.program ?? null : null; }, [yours]);
  const addresses = useComputerAddresses({ computer: c.id, project: c.project_id, name: c.name, appOf });
  // A port the firewall keeps everyone out of opens for nobody, however "Live" its address is: said beside the port, its
  // aliases and its free addresses. Rules that can't be read (no right, a failed read) say nothing.
  const firewall = useFirewall(c.id, true);
  const rules = firewall.isError || firewall.data?.computer !== c.id ? undefined : firewall.data;
  const blockedAt = useCallback((port: number) => (rules && portBlocked(rules, port) ? t('ports.blocked') : null), [rules, t]);
  const blockedPorts = [...new Set([...(yours ?? []).filter((l) => l.kind === 'web').map((l) => l.port), ...(aliases.data ?? []).filter(toPort).map((a) => a.port)])]
    .filter((p) => blockedAt(p) !== null).sort((a, b) => a - b);
  // The agent comes with the Hoody Kit and is reached on the AI page: named only where both are there.
  const agent = usePageLink('ai') !== null && featureValue(c, 'hoody_kit') === true;
  // The conversation the empty list names: the same press as Open on this computer's Agent, off with the same reason.
  const chat = useOpenUses({ c, current: useCurrentComputerId() === c.id, canStart: false, onStart: () => undefined }).find((u) => u.id === 'agent');

  const aliasesByPort = useMemo(() => {
    const names = new Map<number, string[]>();
    for (const alias of aliases.data ?? []) {
      if (!toPort(alias)) continue;
      const group = names.get(alias.port);
      if (group) group.push(alias.name);
      else names.set(alias.port, [alias.name]);
    }
    return names;
  }, [aliases.data]);

  const listenerColumns = useMemo(
    () => [
      // The row's mark says the kind at a glance (the kind's word is opposite the name): a web port has an address, a
      // local one is reachable only inside the computer, another speaks a protocol the proxy does not serve.
      listenerCol.display({
        id: 'lead',
        header: t('ports.col.kind'),
        meta: { list: 'lead', table: false, card: false },
        cell: (x) => <IconMark icon={KIND_ICON[x.row.original.kind]} tone={x.row.original.kind === 'web' ? 'ok' : 'neutral'} />,
      }),
      // The port is the row's name, its program quiet beside it. A Hoody kit program (kitProgram) is said so, with its
      // plugin's name when the row gives one; its comm alone reads "/hoody/plugins/".
      listenerCol.accessor('port', {
        header: t('ports.col.port'),
        meta: { pinned: true, size: 'fit', fitText: (l) => String(l.port), list: 'primary', listWraps: true, label: t('ports.col.port') },
        cell: (x) => {
          const l = x.row.original;
          return (
            <Row gap={2} wrap>
              <strong>{l.port}</strong>
              {l.kit ? <Tag>{t('ports.kit')}</Tag> : null}
              <RowNote>{l.kit ? l.kit.name && ` ${l.kit.name}` : (l.program ?? t('ports.noProgram'))}</RowNote>
              {l.kind === 'web' && blockedAt(l.port) ? <StatusPill tone="warn" dot plain>{t('ports.blocked')}</StatusPill> : null}
            </Row>
          );
        },
      }),
      listenerCol.display({
        id: 'kind',
        header: t('ports.col.kind'),
        meta: { size: 'fit', fitText: (l) => t(`ports.kind.${l.kind}`), list: 'status', label: t('ports.col.kind') },
        cell: (x) => <StatusPill tone={KIND_TONE[x.row.original.kind]} dot plain>{t(`ports.kind.${x.row.original.kind}`)}</StatusPill>,
      }),
      listenerCol.display({
        id: 'url',
        header: t('ports.col.address'),
        meta: { priority: 1, minWidth: 280, list: 'meta', label: t('ports.col.address') },
        cell: (x) => {
          const l = x.row.original;
          if (l.kind === 'local') return <RowNote>{t('ports.localOnly', { name: c.name })}</RowNote>;
          const u = l.kind === 'web' ? portUrl(c, l.port) : '';
          return u ? <AddressField url={u} label={t('ports.col.address')} resetKey={c.id} reach="port" /> : <RowNote>{t('ports.noAddress')}</RowNote>;
        },
      }),
      // The aliases that point at the port, named on the row's quiet line (nothing when it has none).
      listenerCol.display({
        id: 'aliases',
        header: t('ports.col.aliases'),
        meta: { priority: 3, list: 'meta', listLabel: true, listWraps: true, label: t('ports.col.aliases') },
        cell: (x) => {
          const names = aliasesByPort.get(x.row.original.port);
          return names ? <Tag sign={{ icon: 'link' }}>{names.join(', ')}</Tag> : null;
        },
      }),
    ],
    [t, c, aliasesByPort, blockedAt],
  );
  const aliasColumns = useMemo(
    () => [
      aliasCol.display({ id: 'lead', header: t('alias.col.name'), meta: { list: 'lead', table: false, card: false }, cell: () => <IconMark icon="link" /> }),
      aliasCol.accessor('name', { header: t('alias.col.name'), meta: { pinned: true, list: 'primary', listWraps: true, label: t('alias.col.name') },
        cell: (x) => {
          const a = x.row.original;
          return toPort(a) && blockedAt(a.port) ? <>{a.name} <StatusPill tone="warn" dot plain>{t('ports.blocked')}</StatusPill></> : a.name;
        } }),
      // Where it goes, opposite the name: its port, or the Hoody program it opens.
      aliasCol.display({
        id: 'port',
        header: t('alias.col.to'),
        meta: { size: 'fit', fitText: (a) => (toPort(a) ? t('ports.alias.toPort', { port: a.port }) : String(a.program)), list: 'status', label: t('alias.col.to') },
        cell: (x) => <Tag>{toPort(x.row.original) ? t('ports.alias.toPort', { port: x.row.original.port }) : x.row.original.program}</Tag>,
      }),
      aliasCol.display({ id: 'url', header: t('ports.col.address'), meta: { priority: 1, minWidth: 280, list: 'meta', label: t('ports.col.address') }, cell: (x) => <AddressField url={x.row.original.url} label={t('ports.col.address')} resetKey={c.id} reach="alias" /> }),
    ],
    [t, c.id, blockedAt],
  );

  // At a glance: "Reading…" until the first read answers, "Can't tell" when the last read failed (even over an earlier
  // answer still cached), never a guess. A background re-read in flight keeps the last answer shown (no flicker on each
  // poll); a failed one shows Can't tell here and the section's failed state with Try again.
  // useAliases maps a missing answer to [] (data.ts), so an alias read counts only once it has succeeded.
  const aliasesRead = aliases.dataUpdatedAt > 0;
  const portsWord = !running
    ? t('ports.glance.stopped')
    : runtime.isPending
      ? t('ports.glance.reading')
      : runtime.isError || !yours
        ? t('ports.glance.cantTell')
        : yours.length === 0
          ? t('ports.glance.none')
          : t('ports.glance.kinds', { web: yours.filter((l) => l.kind === 'web').length, other: yours.filter((l) => l.kind !== 'web').length });
  const aliasWord = aliases.isError ? t('ports.glance.cantTell') : !aliasesRead || !aliases.data ? t('ports.glance.reading') : String(aliases.data.length);
  const access = lock.way ? null : accessOf(lock.computer).state;

  // A stopped computer: the body says so (an EmptyState the anatomy rule reads), not a state object.
  const portsState: SectionState = !running
    ? { kind: 'ready' }
    : runtime.isPending
      ? { kind: 'loading', rows: 3, variant: 'table' }
      : runtime.isError
        ? { kind: 'failed', error: runtime.error, onRetry: () => void runtime.refetch(), busy: runtime.isFetching }
        : { kind: 'ready' };
  const aliasState: SectionState = aliases.isError
    ? { kind: 'failed', error: aliases.error, onRetry: () => void aliases.refetch(), busy: aliases.isFetching }
    : !aliasesRead
      ? { kind: 'loading', rows: 2, variant: 'table' }
      : { kind: 'ready' };

  return (
    <TabColumn>
      <FeaturePlate
        id="ports-glance"
        title={t('ports.glance.title')}
        label={t('ports.glance.title')}
        tools={
          canAccess ? (
            <Button variant="secondary" iconEnd="chevron-right" aria-haspopup="dialog" onPress={() => setAccessOpen(true)}>
              {t('ports.whoChange')}
            </Button>
          ) : undefined
        }
        items={[
          {
            id: 'who',
            label: t('ports.glance.who'),
            value: who,
            ...(access === 'set' ? { dot: 'ok' as const } : access === 'open' ? { dot: 'warn' as const } : {}),
          },
          {
            id: 'ports',
            label: t('ports.glance.ports'),
            value: portsWord,
            ...(system && running && yours ? { detail: t('ports.system', { count: system }) } : {}),
          },
          { id: 'aliases', label: t('ports.glance.aliases'), value: aliasWord },
        ] satisfies PlateStat[]}
        footer={<RowNote>{t('ports.glance.who.tip', { name: c.name })}</RowNote>}
      />

      <AnatomySection headingStyle="group" id="ports" title={t('ports.title')} description={t('ports.help')} state={portsState} flush
        notices={blockedPorts.length ? (
          <Band size="table" tone="warn" /* noDetails: the computer's own rules as read; nothing was refused */
            actions={<Button size="sm" onPress={() => go(links.network(selOf(c)))}>{tn('network.tab')}</Button>}>
            {t('ports.blockedLine', { ports: blockedPorts.join(', ') })}
          </Band>
        ) : null}
      >
        {!running ? (
          <EmptyState icon="stop" size="sm" title={t('ports.notRunning', { name: c.name })} body={t('ports.notRunningBody')} />
        ) : portsState.kind === 'ready' ? (
          <DataTable
            label={t('ports.title')}
            data={yours ?? []}
            columns={listenerColumns}
            getRowId={(l) => String(l.port)}
            fill={false}
            bare
            noViewMenu
            sortParam={false}
            onRowAction={false}
            presentation="list"
            railLayout={{ standalone: true }}
            railTextWord
            countLabel={(n) => (system ? t('count.portsSystem', { ports: t('count.ports', { count: n }), system: t('ports.system', { count: system }) }) : t('count.ports', { count: n }))}
            empty={<EmptyState icon="port" size="sm" picture={<Drawing art={artPorts} />} title={t('ports.empty')} body={t(agent ? 'ports.emptyBodyAgent' : 'ports.emptyBody', { name: c.name || t('computer.this') })} action={agent && chat ? <Button variant="secondary" size="sm" isDisabled={chat.isDisabled} {...(chat.why ? { disabledReason: chat.why } : {})} onPress={chat.onPress}>{chat.word}</Button> : undefined} />}
            // A Hoody kit program's port gets no alias (AliasDrawer refuses one too), and a token without the alias
            // right is offered none here, as the section's own button.
            actions={(l): RowActionEntry[] => l.kind !== 'web' || l.kit ? [] : [
              ...(canAccess ? [{ id: 'alias', label: t('alias.make'), inline: true, opens: true, onAction: () => onOverlay('alias', { port: l.port }) }] : []),
              ...(addresses ? [addresses.give(l.port)] : []),
            ]}
          />
        ) : null}
      </AnatomySection>

      {addresses ? <ComputerAddresses {...addresses.shown} blockedAt={blockedAt} headingStyle="group" /> : null}

      <AnatomySection
        headingStyle="group"
        id="aliases"
        title={t('alias.title')}
        description={t('alias.help')}
        // An alias needs nothing running: this button is here whatever listens, and while the computer is stopped. The
        // drawer opens with no port and the person types one.
        actions={canAccess ? { primary: { id: 'makeAlias', label: t('alias.make'), opens: 'dialog', onPress: () => onOverlay('alias') } } : undefined}
        state={aliasState}
        notices={
          aliases.data?.length ? (
            <>
              {aliases.data.map((a) => (
                <FreshAlias key={a.id} a={a} />
              ))}
            </>
          ) : null
        }
        flush
      >
        {aliasState.kind === 'ready' ? (
          <DataTable
            label={t('alias.title')}
            data={aliases.data ?? []}
            columns={aliasColumns}
            getRowId={(a) => a.id}
            fill={false}
            bare
            noViewMenu
            sortParam={false}
            onRowAction={false}
            presentation="list"
            railLayout={{ standalone: true }}
            railTextWord
            countLabel={(n) => t('count.aliases', { count: n })}
            empty={<EmptyState icon="link" size="sm" title={t('alias.empty')} body={t('alias.emptyBody')} />}
            actions={(a): RowActionEntry[] => [
              // Your own domain is the row's one button when the alias has a host; Edit and Remove are only in the menu, Remove last.
              ...(aliasHost(a.url) ? [{ id: 'domain', label: t('alias.domain'), inline: true, opens: true, onAction: () => onOverlay('domain', { alias: a.id }) }, '-' as const] : []),
              { id: 'editAlias', label: te('edit.menu'), opens: true, onAction: () => onOverlay('editAlias', { alias: a.id }) },
              { id: 'removeAlias', label: t('alias.remove'), tone: 'danger', opens: true, onAction: () => onOverlay('removeAlias', { alias: a.id }) },
            ]}
          />
        ) : null}
      </AnatomySection>
      {canAccess ? <AccessDrawer c={c} isOpen={accessOpen} onClose={() => setAccessOpen(false)} /> : null}
    </TabColumn>
  );
}
