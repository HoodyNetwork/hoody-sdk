// The server detail's data: a second core source of the computers page, under its own keys (it never shares a cache
// entry with data.ts). The list answers the rich rows (specs, rental end, capacity); the runtime read is the live
// usage, JWT-only and never realm-scoped. The changes are server commands (send once): the commands read lists
// what may be run; a reading runs through execute-command, and each reboot through its own operation (no body). All three
// share one lock per server, and nothing proves a lost answer (no `proves`: only the person's warned Dismiss frees it).
import { coreSource, defineRoute, serversRoute, type SourceTable } from '@core';
import { commandsOf, identityOf, rebootStartedOf, requestBody, resultOf, type CommandList, type RebootKind, type RebootStarted, type RunResult, type RunVars } from './ServerDetail.commands.logic';
import { oneFacts, pickFacts, runtimeOf, type ServerFacts, type ServerRuntime, type Who } from './ServerDetail.logic';

const routes = {
  rows: serversRoute,
  // One server by its id: the one read that answers a paid subserver (the list has no row for it: it has no rental).
  one: defineRoute({ method: 'GET', path: '/servers/:id', scope: 'realm' }),
  runtime: defineRoute({ method: 'GET', path: '/rentals/:id/runtime', scope: 'base' }),
  commands: defineRoute({ method: 'GET', path: '/servers/:id/available-commands', scope: 'base' }),
  execute: defineRoute({ method: 'POST', path: '/servers/:id/execute-command', scope: 'base', body: ['command_id', 'parameters', 'wait'] }),
  rebootGraceful: defineRoute({ method: 'POST', path: '/servers/:id/reboot/graceful', scope: 'base' }),
  rebootForced: defineRoute({ method: 'POST', path: '/servers/:id/reboot/forced', scope: 'base' }),
} as const;

const LOCK = 'server.command';
const lockKey = (v: RunVars) => ({ server: v.serverId });
/** A reboot: no body; done only on a 200 that says this server started this kind, anything else is held as unknown. */
const reboot = (kind: RebootKind) => ({
  route: kind === 'graceful' ? routes.rebootGraceful : routes.rebootForced,
  input: (v: RunVars) => ({ params: { id: v.serverId } }),
  select: (raw: unknown, v: RunVars) => rebootStartedOf(raw, v.serverId, kind) ?? undefined,
  settles: (raw: unknown, v: RunVars) => rebootStartedOf(raw, v.serverId, kind) !== null,
  reads: ['serverRuntime'],
  lock: LOCK,
  lockKey,
  identity: (v: RunVars) => identityOf(v),
});
export { routes as serverDetailRoutes };

const table: SourceTable = {
  reads: {
    serverFacts: { route: routes.rows, select: (raw, p: Who) => pickFacts(raw, p) },
    serverFact: { route: routes.one, input: (p: { id: string }) => ({ params: { id: p.id } }), select: (raw, p: { id: string }) => oneFacts(raw, p.id) },
    serverRuntime: { route: routes.runtime, input: (p: { id: string }) => ({ params: { id: p.id } }), select: (raw, p: { id: string }) => runtimeOf(raw, p.id) },
    serverCommands: { route: routes.commands, input: (p: { id: string }) => ({ params: { id: p.id } }), select: (raw, p: { id: string }) => commandsOf(raw, p.id) },
  },
  changes: {
    // One command at a time per server: a held run (its outcome unknown) holds every further run on that server, the
    // reboots' included (one lock). The identity keeps the names, never the parameters. `reads` lets Check again refresh
    // the usage shown; with no `proves` no read ever frees the hold.
    runCommand: {
      route: routes.execute,
      input: (v: RunVars) => ({ params: { id: v.serverId }, body: requestBody({ id: v.commandId, readOnly: v.readOnly }, v.params) }),
      select: (raw, v: RunVars) => resultOf(raw, v.readOnly) ?? undefined,
      reads: ['serverRuntime'],
      lock: LOCK,
      lockKey,
      identity: (v: RunVars) => identityOf(v),
    },
    rebootGraceful: reboot('graceful'),
    rebootForced: reboot('forced'),
  },
};

const source = coreSource('computers', table);

/** The rich row of one server; null while the list has no such row (the panel then shows what the Servers view has).
 *  A server the list does not hold, opened without a rental, is read once more by its id: that is how a paid subserver
 *  answers (it has no rental, so no list row). That read refused as not found keeps the list's answer (not listed). */
export function useServerFacts(who: Who, enabled: boolean) {
  const list = source.useQuery<ServerFacts | null, Who>('serverFacts', who, { enabled: enabled && !!who.serverId });
  const byId = list.isSuccess && list.data === null && !who.rentalId;
  const one = source.useQuery<ServerFacts | null, { id: string }>('serverFact', { id: who.serverId }, { enabled: enabled && byId });
  return byId && !(one.isError && one.error.status === 404) ? one : list;
}
/** One server by id (GET /servers/:id), for a link to a server no list row holds: its facts when the answer is about
 *  that id, else null; an error when it is not found or not readable. */
export function useServerById(id: string, enabled: boolean) {
  return source.useQuery<ServerFacts | null, { id: string }>('serverFact', { id }, { enabled: enabled && !!id });
}
/** The server's live usage; fails (shown as "not available") for a shared host or a realm-scoped view. */
export const useServerRuntime = (rentalId: string, enabled: boolean) =>
  source.useQuery<ServerRuntime | null, { id: string }>('serverRuntime', { id: rentalId }, { enabled: enabled && !!rentalId });

/** What may be run on this server (never for a free or shared one: the API lists none there); null while unread. */
export const useServerCommands = (serverId: string, enabled: boolean) =>
  source.useQuery<CommandList | null, { id: string }>('serverCommands', { id: serverId }, { enabled: enabled && !!serverId });
/** The server command change (send once; a lost answer is held, never resent). */
export const useRunServerCommand = () => source.useMutation<RunResult | undefined, RunVars>('runCommand');
/** The two reboots, each its own change of the same lock (send once, as above). */
export const useRebootGraceful = () => source.useMutation<RebootStarted | undefined, RunVars>('rebootGraceful');
export const useRebootForced = () => source.useMutation<RebootStarted | undefined, RunVars>('rebootForced');
