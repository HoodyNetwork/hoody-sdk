// The computers page's data: its queries and mutations, declared in one place.
// Every read and change goes through core (coreSource over the routes in routes.ts); in fixture mode core's rules
// answer (fixtures.ts, in core's format). The pure rules are in logic.ts.
import { exactStart, api, useComputerBots, useKnownVersion, useSharedPlacement, paidPlaceable, paidSettingUp, aliasList, aliasLock, commerceRules, aliasRowsOf, customDomainRowsOf, type CustomDomainRow, realmSetOf, realmSetProves, sshKeyIdentity, sshKeyProves, computerLifecycle, queryClient, computersPage, computersPageOf, coreSource, readLanes, realmDomain, subjectOf, targetOf, defineQuery, defineRoute, defineWholeList, heldChanges, hostEnv, nobodysHeld, noteDecisionsUsed, onAuthPurge, programLock, programModel, programOp, programProves, sendingChanges, setupLocks, useCan, useChangesVersion, useCurrentComputer, useRealms as useCoreRealms, useSetupState, stringOrEmpty as str, type HubError, type SetupRoom, type Subject, type HeldChange, type HeldRow, type ProgramAct, type ProgramStateKey, type SourceTable } from '@core';
import { bytesToMemoryGb, ipDetailsFrom, serverStep, useNow, type IpDetails } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fromAnswer, requestBody } from './cmd-logic';
import { createdWith } from './create-logic';
import { DESKTOP_ENV_PROGRAMS, desktopDisplay, desktopEnvsOf, desktopSessionsOf, desktopShellOf, desktopsOf, desktopsTaken, ENV_SESSION_FILTER, envSessionsOf, processDisplayOf, type DesktopEnv, type DesktopShell } from './desktop';
import { bucket, classifyRuntime, paidPlaceIds, placeServers, serverFull, type Caps, type PlaceFacts } from './logic';
import { accessReads, ON_WAY_LATE_POLL_MS, ON_WAY_POLL_MS, onWayPollMs, useAccessRules, useAccessScope } from './access.data';
import { clearVerdict, modeOf, onWayAfter, ownRulesFrom, ownStateOf, plainOpen, rulesFrom, wantIdentity, writeVerdict, type AccessMode, type AccessRules, type AccessWrite, type ClearWrite, type OnWay, type OwnState, type ProjectRules } from './parts/access.logic';
import { effectiveFrom, type Effective } from './parts/access.effective';
import { holdsIn, LIST_AGAIN_MS, lockSays, rulesSay, scopeBy, seenAt, type LockFacts, type LockSays, type LockScope, type RulesChange, type RulesRead } from './parts/access.lock';
import { KEY_PARAM, personName, stepVerdict, type StepWrite } from './parts/access.picked';
import { copyRulesBody, type CopyRulesPicked } from './parts/CopyRules.pure';
import { serverDetailRoutes } from './parts/ServerDetail.data';
import { candidatesOf, makeDefaultProves, type Candidates } from './parts/defaultSwitch.logic';
import { factsOf, oneFacts } from './parts/ServerDetail.logic';
import { CPU_REREAD_MS, CPU_UPGRADE_READS, cpuHighReads, type CpuHigh } from './parts/upgrade';
import { computerKey, forgetComputer } from './parts/desktopSlots';
import { membersFrom, myLevel, projectComputersOf, projectWriteVerdict, sharedWithMe, type AddTarget, type Level, type Member, type Mine, type ProjectComputer, type ProjectWant, type Roster } from './parts/projectPerms.logic';
import { routes } from './routes';
import type { Alias, CommandResult, Computer, Program, ProgramState, Project, Realm, RuntimeInfo, Server, ServerAi, ServersAi, Subscription, Usage } from './types';

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** A projects list answer (realm or base host) as rows: alias, colour, realms, the default flag and the owner. */
const projectRow = (p: unknown): Project => {
  const x = obj(p);
  const realms = arr(x?.realm_ids).filter((r): r is string => typeof r === 'string');
  const owner = str(x?.user_id);
  return { id: str(x?.id), name: str(x?.alias), color: str(x?.color) || undefined, realm_ids: realms, is_default: x?.is_default === true, ...(owner ? { owner } : {}) };
};
const projectRows = (raw: unknown): Project[] => arr(obj(obj(raw)?.data)?.projects).map(projectRow);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Environment values are secrets: whatever the create answer echoes is wiped before anything sees it. */
function scrubEnv(answer: unknown): void {
  const c = obj(obj(obj(answer)?.data)?.computer ?? obj(answer)?.data);
  if (c && 'environment_vars' in c) delete c.environment_vars;
}

// Real API shapes (openapi.json). Changes are never resent: a lost answer is read back through `reads`.
// Not wired (no route): botsHere, usageAll (one stats read per computer is too many for the list). They fail
// 'not_wired' on a live page and read as "nothing to show", never fixtures.
// Bytes as GB for a usage reading. A computer's memory and its own disk are both sized in 1024s (a plan's "60 GB"
// disk is 60 × 1024³ bytes), so both read on the kit's memory step (kit/format.ts) and the disk total matches the
// size the plan names; used and total of one reading are always on the same step. Unrounded: the page rounds at
// display time (logic.ts usageOfText and pctText), so percentages use the exact ratio.
const usageGb = (v: unknown): number | null => { const n = num(v); return n === null ? null : bytesToMemoryGb(n); };
// The daemon's overview, only what the Programs tab shows (the full rules live on the Programs page). Each row's state
// and actions are the shared program model's (core/program-model.ts), as on the Programs page: a turned-off program
// offers no Start, Restart needs the daemon's advertised restart, a final non-zero exit is Ended. The tab keeps its
// own words for the state (COMPACT) and the program's ports, uptime and boot setting as the wire says them.
const COMPACT: Record<ProgramStateKey, ProgramState> = {
  running: 'running', starting: 'starting', stopping: 'stopping', restarting: 'restarting', stopped: 'stopped', idle: 'idle',
  finished: 'stopped', fatal: 'failed', failed: 'failed', ended: 'ended', off: 'off', unknown: 'unknown',
};
/** By computer id, the reads in a row that found its CPU at the upgrade limit. Counted here, where an answer arrives, so
 *  each answer counts once however many views draw it (the source runs `select` once per answer). */
const highReads = new Map<string, CpuHigh>();
/** A computer seen not running starts its count again (beside forgetComputer). */
export const forgetCpuReads = (id: string): void => { highReads.delete(id); };
/** The wire answer behind each selected programs value: the shared proves judges the wire, not the page shape. */
const programsWire = new WeakMap<object, unknown>();
const PART_TROUBLE: ReadonlySet<string> = new Set(['fatal', 'restarting', 'ended', 'failed', 'unknown']);
function programsOf(raw: unknown): Program[] {
  const model = programModel(raw);
  if (!model) return [];
  const rows = new Map(model.rows.filter((r) => r.scope !== 'temporary').map((r) => [r.id, r]));
  return arr(obj(raw)?.programs).flatMap((p) => {
    const x = obj(p);
    const id = num(x?.id);
    const row = id === null ? undefined : rows.get(String(id));
    if (!x || !row) return [];
    rows.delete(row.id);
    const inst = arr(x.instances).map(obj);
    const ports = inst.map((i) => num(i?.port)).filter((n): n is number => n !== null);
    // Some of its ports run and some do not (the Programs page's portsUp): short when one is in trouble, or when the
    // program starts with the computer and does not wait for its first request.
    const n = row.range ? row.range.end - row.range.start + 1 : 0;
    const some = row.partsUp > 0 && row.partsUp < n
      ? { up: row.partsUp, n, short: row.parts.some((q) => PART_TROUBLE.has(q.state)) || (row.boot && !row.lazy) } : undefined;
    const broke = row.range ? row.parts.find((q) => q.port !== null && PART_TROUBLE.has(q.state) && q.state !== 'unknown')?.port ?? undefined : undefined;
    return [{
      id: row.id, name: row.name, system: row.scope === 'system', state: COMPACT[row.state],
      ports, uptimeSeconds: num(x.uptime_s) ?? num(inst[0]?.uptime_s), boot: typeof x.boot === 'boolean' ? x.boot : null,
      ...(row.exitCode === null ? {} : { exitCode: row.exitCode }),
      ...(row.range ? { range: true } : {}),
      ...(some ? { some } : {}),
      ...(broke === undefined ? {} : { broke }),
      can: { start: row.can.start, stop: row.can.stop, restart: row.can.restart },
    }];
  });
}
// The computer a change or kit read is for (Subject, subjectOf) and the core target it is sent to (targetOf, which
// refuses when the server is unknown): core's one copy (core/storage/subject.ts).
export { subjectOf, targetOf, type Subject };
/** A program change. `range`: a port-range program; programOp makes a whole stop or restart cover every part (`all`). */
type PV = Subject & { program: string; port?: number; range?: boolean; boot?: boolean };
// Program changes come from core's programOp, the one builder the Programs page sends with too:
// the same press is the same body under the same shared lock on both pages.
const progOp = (act: ProgramAct) => (v: PV) => programOp({ id: v.program, act, port: v.port ?? null, range: !!v.range, ...(v.boot !== undefined ? { boot: v.boot } : {}) });
const progChange = (act: ProgramAct) => {
  const op = progOp(act);
  return { input: (v: PV) => ({ target: targetOf(v), params: { id: v.program }, body: op(v).body }), lock: programLock[act], lockKey: (v: PV) => op(v).identity };
};
// The computer's egress program (kit 'egress', port 1: its proxy, shown in the Network tab): its upstream proxy, read,
// set and cleared by parts/ExitIp.tsx. The set body is the proxy URL as plain text, login included, so core treats it
// as secret; none of the three takes an idempotency key (a lost answer is read back, never resent).
const egressKit = { scope: 'kit', kit: 'egress', index: 1 } as const;
export const egressRoutes = {
  upstream: defineRoute({ method: 'GET', path: '/api/v1/egress/upstream', ...egressKit }),
  set: defineRoute({ method: 'PUT', path: '/api/v1/egress/upstream', ...egressKit, bodyText: true }),
  clear: defineRoute({ method: 'DELETE', path: '/api/v1/egress/upstream', ...egressKit }),
} as const;
// A people-or-keys step change: its If-Match is the version the previous answer (or a fresh read) gave, its answer
// read through rulesFrom (no credential), its lock and identity the computer and the step's names.
const stepChange = (input: (v: StepWrite) => { params?: Record<string, string>; body?: Record<string, unknown> }) => ({
  input: (v: StepWrite) => ({ params: { id: v.id }, ...input(v), ifMatch: `file:v${v.from}` }),
  reads: ['accessRules', 'accessScope'], coreReads: LIST_AGAIN,
  select: (raw: unknown) => rulesFrom(raw),
  lock: 'computer.access', lockKey: (v: StepWrite) => ({ computer: v.id }),
  identity: (v: StepWrite) => ({ computer: v.id, from: v.from, ...v.step }),
  proves: stepVerdict,
});
// The computer's access rules document, replaced whole (parts/AccessDrawer.tsx): the API requires If-Match, the
// version the drawer read (428 without it, 412 when stale), and echoes the stored document, so the answer is secret.
// The one refusal these secret routes may name: the computer's server ended or was reinstalled (the kit has its words).
const ACCESS_CODES = ['COMPUTER_EXPIRED'] as const;
export const accessRoutes = {
  set: defineRoute({ method: 'PUT', path: '/computers/:id/proxy/permissions', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true, body: ['project', 'computer', 'groups', 'permissions', 'default', 'enable_proxy', 'hooks'] }),
  // "Only people or keys I pick" (parts/access.picked.ts): one step per write, each with If-Match, each answering the
  // whole stored document (secret: it holds every group's credential).
  person: defineRoute({ method: 'PUT', path: '/computers/:id/proxy/permissions/groups/:groupName/password', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true, body: ['username', 'password', 'salt'] }),
  key: defineRoute({ method: 'PUT', path: '/computers/:id/proxy/permissions/groups/:groupName/token', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true, body: ['param', 'value'] }),
  grant: defineRoute({ method: 'PUT', path: '/computers/:id/proxy/permissions/permissions/:groupName', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true, body: ['program', 'access'] }),
  deny: defineRoute({ method: 'PATCH', path: '/computers/:id/proxy/permissions/default', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true, body: ['default'] }),
  drop: defineRoute({ method: 'DELETE', path: '/computers/:id/proxy/permissions/groups/:groupName', scope: 'realm', secret: true, codes: ACCESS_CODES, ifMatch: true }),
  // "Use only the project's rules": removes the computer's own document, If-Match the version the drawer read.
  clear: defineRoute({ method: 'DELETE', path: '/computers/:id/proxy/permissions', scope: 'realm', ifMatch: true }),
} as const;
/** The live table (exported so a test can check what each call sends and to whom). */
const rowsOf = (answers: readonly (readonly unknown[])[]): Computer[] => (answers[0] ?? []).flatMap((a) => (Array.isArray(a) ? (a as Computer[]) : [a as Computer]));
const projectsOf = (answers: readonly (readonly unknown[])[]): Project[] => (answers[0] ?? []).flatMap((a) => (Array.isArray(a) ? (a as Project[]) : [a as Project]));
/** The API keeps colours upper case with '#': compare them that way. */
const hex = (v: unknown): string => (typeof v === 'string' ? v.replace(/^#?/, '#').toUpperCase() : '');
const aliasesOf = (answers: readonly (readonly unknown[])[]): Alias[] => (answers[0] ?? []).flatMap((a) => Object.values((a ?? {}) as Record<string, Alias[]>).flat());
/** 'applied' when a fresh computers list holds a row with these fields; anything else proves nothing (the change stays held). */
function listHas(identity: unknown, answers: readonly (readonly unknown[])[], want: (i: Record<string, string>) => Record<string, string>): 'applied' | undefined {
  const w = want((identity ?? {}) as Record<string, string>);
  return rowsOf(answers).some((r) => Object.entries(w).every(([k, v]) => v !== '' && (r as unknown as Record<string, unknown>)[k] === v)) ? 'applied' : undefined;
}
/** The proof of a create and a copy (a computer made from a snapshot declares none: snapshots/data.ts): a
 *  fresh list holds a computer of the sent name in the sent project that the page's list did not show at the press
 *  (`before`, every id that list showed). The API refuses a name its project already holds (409,
 *  project-wide: the API's own name check, for a create and a copy alike), so a row
 *  that was there before proves nothing, and neither does one the list showed under another name that was renamed into
 *  the sent name after the press (another tab, another client). `realm` is the realm the change was sent under
 *  ('all' for the base host). `before` holds only what that realm's list showed, while the name check is project-wide
 *  and an All-realms read also judges a realm's hold: so a realm's change counts only a row in that realm (the API puts
 *  the request realm on the new computer, a create's and a copy's); 'all' counts any. `server` is the server it was
 *  sent to (a create's body `server_id`, a copy's `target_server_id`), where the API puts the new computer: a row on
 *  another server proves nothing. The list leaves out computers the name check still sees: one on a server the
 *  person cannot use yet, which a later read shows once they can. While the server is not available to them, the
 *  person cannot send the change to that server, so such a row does not prove it. Limits, which hold only when
 *  the earlier answer was lost: (1) the server becomes available after the list read, and the servers read
 *  offers the server before the computers list is read again. A press then takes `before` from the earlier list,
 *  which lacked the hidden row, so that row proves a change the API refused. (2) A computer of the same name, project,
 *  realm and server made by ANOTHER held change proves this one too (a create and a copy of another computer hold
 *  separate locks). No `before` (no list at the press, or one that may not be the
 *  whole list: pressBefore), no `realm` or no `server` (a hold recorded before it was kept) proves nothing: held
 *  until the person's warned Dismiss, never "any server". A row with no id proves nothing. */
export function listMadeNew(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  return madeNewWhere(identity, answers, () => true);
}

/** The page's copy of a live computer: listMadeNew's row that also names that source (source_computer_id), names no
 *  snapshot (source_snapshot null: a copy from a snapshot of the same computer is not this one; absent, as for a
 *  session without the snapshots right, proves nothing), was handed to the host (copy_dispatched_at: before that the
 *  API may still refuse it and remove the row) and has not failed. */
export function copyMadeNew(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const source = (identity as { computer?: unknown } | null)?.computer;
  return typeof source === 'string' && source !== ''
    ? madeNewWhere(identity, answers, (r) => r.source_computer_id === source && r.source_snapshot === null
      && typeof r.copy_dispatched_at === 'string' && r.copy_dispatched_at !== '' && r.status !== 'failed')
    : undefined;
}

/** A held live copy (its identity) and a list row that may be it (its name and project, not among the rows the list
 *  showed at the press) but that does not say where it came from (no source_snapshot field: a collaborator's view, a
 *  session without the snapshots right). copyMadeNew can never prove the copy from such a row. A hold with no `before`
 *  (no whole list at the press) cannot tell a new row from an old one, so it is never this case. */
export function copyOriginUnsaid(identity: Record<string, unknown> | null, rows: readonly Computer[] | undefined): boolean {
  if (!identity || !rows) return false;
  const before = keptBefore(identity.before);
  if (!before) return false;
  return rows.some((r) => r.name === identity.name && r.project_id === identity.project && !before.includes(r.id) && !Object.hasOwn(r, 'source_snapshot'));
}

function madeNewWhere(identity: unknown, answers: readonly (readonly unknown[])[], also: (r: Computer) => boolean): 'applied' | undefined {
  const i = (identity ?? {}) as { project?: unknown; name?: unknown; before?: unknown; realm?: unknown; server?: unknown };
  const before = Array.isArray(i.before) ? (i.before as unknown[]) : null;
  const realm = typeof i.realm === 'string' && i.realm !== '' ? i.realm : null;
  const server = typeof i.server === 'string' && i.server !== '' ? i.server : null;
  // Membership by core's strict reader (realmSetOf): a realm_ids list holding anything but realm ids proves none.
  const inRealm = (r: Computer) => realm === 'all' || !!realmSetOf(r.realm_ids)?.includes(realm ?? '');
  const made = (r: Computer) =>
    typeof r.id === 'string' && r.id !== '' && r.name === i.name && r.project_id === i.project && r.server_id === server && !before?.includes(r.id) && inRealm(r) && also(r);
  return before && realm && server && i.name && i.project && rowsOf(answers).some(made) ? 'applied' : undefined;
}

/** The `server` a create's, a copy's and a snapshot copy's identity keeps for listMadeNew: the server id sent, when
 *  it is one. */
export const sentServer = (id: unknown): { server?: string } => (typeof id === 'string' && id !== '' ? { server: id } : {});

/** The rows the page's list read asks for (its `limit`, the API's most for GET /computers): one page. pressBefore
 *  judges "the whole list" by it, so the request and that check cannot drift apart. */
const LIST_ROWS = 100;

/** listMadeNew's `before`, taken at the press from the page's list (`listed`, the 'computers' read): every id it
 *  shows, whatever the name or project (at most LIST_ROWS - 1). Not only the rows under the sent name: a computer the
 *  list showed under another name may be renamed into it after the press, and must not prove the change. Only a list
 *  known to be whole gives one. The read is one page of at most LIST_ROWS rows (its limit, the API's most), so a full
 *  page may leave a computer of that name beyond it, which a later read can show (a computer gone moves it up) and
 *  which would then prove a change the API refused. So no list, or a full page: no `before`, and nothing proves the
 *  change (held until the warned Dismiss). Fewer rows than the limit is the whole list as read (the API's LIMIT left
 *  nothing for a later page) and the same answer's pagination says no later page (listWholeOf): a short page whose
 *  pagination names a later page, or a list whose answer is not known (not this read's rows), gives none. A row with no
 *  id adds nothing. */
export function pressBefore(listed: readonly Computer[] | undefined): string[] | undefined {
  if (!listed || listWholeOf(listed) !== true || listed.length >= LIST_ROWS) return undefined;
  return listed.flatMap((c) => (typeof c.id === 'string' && c.id !== '' ? [c.id] : []));
}
/** A project or alias create's `before`: every id the list showed at the press (the projects list: one page of at most
 *  LIST_ROWS; a computer's alias list: whole, or a read error). No list, or a full page, gives none, and then nothing
 *  proves the create (held until the warned Dismiss): a row of that name could be one another client made. */
export function idsBefore(listed: readonly { id?: unknown }[] | undefined): string[] | undefined {
  if (!listed || listed.length >= LIST_ROWS) return undefined;
  return listed.flatMap((r) => (typeof r.id === 'string' && r.id !== '' ? [r.id] : []));
}
/** The `before` a held create's identity kept (string ids only), for a retry built from it. */
export const keptBefore = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
/** An alias create's `before` from the computer's alias read (useAliases): its ids only once that read has answered.
 *  Unread or failed, the hook's rows are an empty list that says nothing of the aliases there: no `before`, no proof. */
export const aliasesBefore = (read: { isSuccess: boolean; data: readonly { id?: unknown }[] | undefined }): string[] | undefined =>
  (read.isSuccess ? idsBefore(read.data) : undefined);
/** A row this create made: one with an id that was not in `before` (a list at the press is required). */
const madeSince = (before: unknown, r: { id?: unknown }): boolean =>
  Array.isArray(before) && typeof r.id === 'string' && r.id !== '' && !before.includes(r.id);
/** Whether the answer the page's own list read (`computers`) selected these rows from said it is the whole list (core
 *  computersPageOf `complete`: its pagination names no later page), recorded per answer by the read's select. The
 *  read keeps no structural sharing, so each answer is its own array and its own entry, and a Refresh's answer is
 *  judged by its own pagination. */
const listComplete = new WeakMap<object, boolean>();
/** true or false from the answer these rows came from; undefined for rows the page's list read did not produce (a
 *  list joined with later pages, or none): not known to be whole. */
export const listWholeOf = (rows: readonly Computer[] | undefined): boolean | undefined => (rows ? listComplete.get(rows) : undefined);
/** The top bar's computer list (core computersPage, one cache entry with the shell's read): a change that adds,
 *  removes or renames a computer, or moves its colour or realms, reads it again once proved. */
const TOP_BAR = [computersPage] as const;
/** Every page of the computers list, read again once a change of access rules is proved: its rows say whether rules are set.
 *  Not one of the change's `reads`: those are what proves it, and a list that can't be read must not keep a saved change open.
 *  A person or key is added in several changes, one right after the other: the list is read once, after the last. */
let listAgain: ReturnType<typeof setTimeout> | undefined;
const LIST_AGAIN: readonly { invalidate(): Promise<void> }[] = [{
  invalidate: () => {
    clearTimeout(listAgain);
    listAgain = setTimeout(() => { void Promise.allSettled([source.invalidate(['computers']), computersPage.invalidate()]); }, LIST_AGAIN_MS);
    return Promise.resolve();
  },
}];
/** One page of the every-realm list. A body without a list throws. */
function everyPageOf(raw: unknown, page: number): { rows: Computer[]; last: boolean } {
  const rows = computersPageOf(raw).rows as unknown as Computer[];
  const pages = obj(obj(obj(raw)?.data)?.pagination)?.totalPages;
  const last = pages === undefined || pages === null
    ? rows.length < LIST_ROWS
    : typeof pages === 'number' && Number.isInteger(pages) && pages >= 0 && page >= pages && !(pages === 0 && rows.length > 0);
  return { rows, last };
}
// core's alias list (Programs shows each port's aliases from it): read again once an alias create or remove is proved.
const ALIAS_READS = [aliasList] as const;

export const computersTable: SourceTable = {
    reads: {
      // The list as core reads it (pageAt): a body without data.computers is a read error, never an empty list, so it
      // cannot prove a held create or copy (listMadeNew).
      // The answer's own pagination is kept for its rows (listWholeOf): pressBefore and the page's one-page test read it.
      computers: {
        route: routes.list, input: () => ({ query: { limit: LIST_ROWS } }), structuralSharing: false,
        // As the servers: what a press on the link read (ahead.tsx) is not read again by the page that opens on it.
        staleTime: 5_000,
        select: (raw) => {
          const page = computersPageOf(raw);
          listComplete.set(page.rows, page.complete);
          return page.rows;
        },
      },
      // Every realm's computers (one page): rows plus whether that page is the whole list (core's reading; a body
      // without a list is a read error, never "none").
      accountComputers: { route: routes.accountList, input: () => ({ query: { page: 1, limit: 100 } }), select: computersPageOf },
      // The Import drawer's own copy of the every-realm list. The page keeps that drawer mounted while closed (a query
      // switched off): on the accountComputers key it would stop a realm change's Check again from reading the
      // every-realm list itself (core reads a key no page holds once, off-page), and a computer moved out of the realm
      // in view could never be proved. Same route and answer; read only while the drawer is open.
      importComputers: { route: routes.accountList, input: () => ({ query: { page: 1, limit: 100 } }), select: computersPageOf },
      // One page of the every-realm list, for a whole count (useEveryComputer). `last`: its answer names no later page, by
      // core's rule for any page: a page count that is no whole number never ends the list.
      everyComputer: {
        route: routes.accountList, input: (p: { page: number }) => ({ query: { page: p.page, limit: LIST_ROWS } }),
        select: (raw, p: { page: number }) => everyPageOf(raw, p.page),
      },
      projects: { route: routes.projects, input: () => ({ query: { limit: 100 } }), staleTime: 5_000, select: projectRows },
      // The account's default computer and which of its own computers may take its place (parts/defaultSwitch.logic.ts):
      // read only in a sign-in session under All realms (the API refuses it elsewhere). An answer the parser can't read
      // whole is a read error, never "no computer may be the default".
      defaultCandidates: {
        route: routes.defaultCandidates,
        select: (raw) => {
          const c = candidatesOf(raw);
          if (!c) throw new Error('defaultCandidates: not a candidates answer');
          return c;
        },
      },
      // One project read on the base host, by id: the name (and realms) of a listed computer's project that the realm's
      // list lacks. By id, so a project past any page of a list is still found.
      projectOne: { route: routes.project, input: (p: { id: string }) => ({ params: { pid: p.id } }), select: (raw) => projectRow(obj(raw)?.data) },
      // A project's people, base host, the first 100 rows (the API's page maximum): more shows as "at least".
      // The owner (when known) marks an owner's own row. A body without rows is a read error, never "nobody".
      members: {
        route: routes.members,
        input: (p: { id: string; owner?: string }) => ({ params: { pid: p.id }, query: { page: 1, limit: 100 } }),
        select: (raw, p: { id: string; owner?: string }) => {
          const r = membersFrom(raw, p.owner);
          if (!r) throw new Error('members: no rows list');
          return r;
        },
      },
      // A project's access rules, as rulesFrom keeps them (no credential). An answer that is not a document is
      // a read error, never "no rules". Keyed by the project (useProjectRules unwraps it): a change's read-back judges
      // every project's answer it re-reads (projectWriteVerdict), so each names its own.
      projectRules: {
        route: routes.projectRules,
        input: (p: { id: string }) => ({ params: { pid: p.id } }),
        select: (raw, p: { id: string }) => {
          const r = ownRulesFrom(raw);
          if (!r) throw new Error('projectRules: not a document');
          return { [p.id]: r };
        },
      },
      // A project's computers for its Computers tab (a member gets the API's member view), base host, the
      // first 100 (the API's page maximum; past it the tab says so), expired and deleting ones too. A body that is not
      // whole (projectComputersOf) is a read error, never "no computers" or a partial list.
      projectComputerList: {
        route: routes.projectComputers,
        input: (p: { id: string }) => ({ params: { pid: p.id }, query: { page: 1, limit: 100, include_expired: 'true', include_deleting: 'true' } }),
        select: (raw) => {
          const r = projectComputersOf(raw);
          if (!r) throw new Error('projectComputerList: no list');
          return r;
        },
      },
      servers: {
        route: routes.servers,
        staleTime: 5_000,
        select: (raw) =>
          arr(obj(raw)?.data).map((r) => {
            const x = obj(r);
            const v = obj(x?.server);
            // GET /servers (rentals): specs.cpu.cores, specs.ram.capacity_gb, specs.disks.total_gb (the flat
            // cpu_cores/ram_gb/disk_gb of a slice too) and server.computer_capacity, read by ServerDetail's factsOf.
            const f = factsOf(r);
            return {
              id: str(v?.id) || str(x?.server_id),
              name: str(v?.name),
              displayName: f?.displayName ?? '',
              place: f?.city ?? '',
              cc: str(v?.country) || undefined,
              cpu: f?.cores ?? null,
              ram: f?.ramGb ?? null,
              disk: f?.diskGb ?? null,
              free: x?.is_free_tier === true,
              // server.is_vm: true = a slice of a shared host, false = a dedicated machine; absent = not known.
              kind: x?.is_free_tier === true ? 'free' : v?.is_vm === true ? 'subserver' : v?.is_vm === false ? 'metal' : null,
              days: num(x?.remaining_days),
              status: str(x?.status),
              cap: f?.cap ?? null,
              ...(str(x?.id) ? { rentalId: str(x?.id) } : {}),
            };
          }),
      },
      // One paid server by its id (GET /servers/:id, the server panel's read): its size and room for the new-computer
      // and copy pickers (usePlaceServers). The servers list has no row for it; only an answer about that id counts.
      placeFacts: {
        route: serverDetailRoutes.one,
        input: (p: { id: string }) => ({ params: { id: p.id }, timeoutMs: PLACE_READ_MS }),
        select: (raw, p: { id: string }): PlaceFacts | null => {
          const f = oneFacts(raw, p.id);
          return f ? { displayName: f.displayName ?? '', place: f.city, cpu: f.cores, ram: f.ramGb, disk: f.diskGb, cap: f.cap } : null;
        },
      },
      // The Servers cards' AI footer; each server's lanes by core's lane rule (the one Billing uses).
      aiUsage: {
        route: routes.aiUsage,
        select: (raw) => {
          // The live status asks nothing while less than half of the decisions may be left: it learns that from reads like this one.
          noteDecisionsUsed(raw);
          const d = obj(obj(raw)?.data);
          const byId: Record<string, ServerAi> = {};
          for (const r of arr(d?.servers)) {
            const x = obj(r);
            const id = str(obj(x?.server)?.id);
            if (!id || id in byId) continue;
            byId[id] = { ok: x?.status === 'ok', lanes: x?.status === 'ok' ? readLanes(obj(x?.lanes) as Parameters<typeof readLanes>[0]) : [] };
          }
          return { byId, truncated: d?.truncated === true };
        },
      },
      // One page of the subscriptions, from `offset` (useSubscriptions reads every page the API's total names). An answer
      // without a list is a failed read, not none.
      subscriptions: {
        route: routes.subscriptions,
        staleTime: 5_000,
        // Bounded: placement waits for this read (usePlaceServers), so a stalled one must fail and fall back.
        input: (p?: { offset: number }) => ({ query: { limit: SUBS_PAGE, offset: p?.offset ?? 0 }, timeoutMs: PLACE_READ_MS }),
        select: (raw): SubsPage => {
          const items: unknown = obj(raw)?.data;
          if (!Array.isArray(items)) throw new Error('subscriptions answer without a list');
          const total = num(obj(raw)?.total);
          // Each row's billing term and next renewal, parsed at the boundary (core's parser); the raw fields stay behind.
          const rows = items.map((x: unknown) => {
            if (!x || typeof x !== 'object') return x;
            const { billing_term_months: _t, next_billing_term_months: _n, renewal: _r, ...rest } = x as Record<string, unknown>;
            return { ...rest, terms: commerceRules.parseSubTerms(x) };
          });
          const limit = num(obj(raw)?.limit);
          return { items: rows as Subscription[], total, limit };
        },
      },
      runtime: {
        route: routes.runtime,
        input: (p: { id: string }) => ({ params: { id: p.id }, query: { runtime: true } }),
        select: (raw, p: { id: string }) => ({ [p.id]: obj(obj(obj(raw)?.data)?.runtime_info) ?? {} }),
      },
      usage: {
        route: routes.stats,
        input: (p: { id: string }) => ({ params: { id: p.id } }),
        select: (raw, p: { id: string }) => {
          const x = obj(obj(raw)?.data);
          if (!x) return { [p.id]: null };
          const mem = obj(x.memory);
          const root = obj(obj(x.disk)?.root);
          const diskUsed = num(root?.usage);
          const diskTotal = num(root?.total);
          // The use at this moment. `usage_percent` is the average since start: never shown in its place.
          const cpu = num(obj(x.cpu)?.current_usage_percent);
          const high = cpuHighReads(highReads.get(p.id), cpu, num(obj(x.cpu)?.usage_percent), Date.now());
          highReads.set(p.id, high);
          return {
            [p.id]: {
              cpu,
              cpuHighReads: high.n,
              mem: num(mem?.usage) !== null && num(mem?.total) !== null ? { used: usageGb(mem?.usage), total: usageGb(mem?.total) } : null,
              disk: num(root?.usage) !== null && num(root?.total) !== null ? { used: usageGb(root?.usage), total: usageGb(root?.total) } : null,
              diskBytes: diskUsed !== null && diskTotal !== null ? { used: diskUsed, total: diskTotal } : null,
              at: new Date().toISOString(),
              started: exactStart(x),
              processes: num(x.processes),
            },
          };
        },
      },
      programs: {
        route: routes.programsOverview,
        // A computer whose server is not known has no target (targetOf throws): no read, as for desktops.
        input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
        select: (raw, p: { id: string }) => {
          const out = { [p.id]: programsOf(raw) };
          programsWire.set(out, raw);
          return out;
        },
      },
      // The Desktop tab's switcher: only the desktop numbers (desktopsOf), never a session's commands or history.
      desktops: {
        route: routes.desktopSessions,
        // A computer whose server is not known has no target (targetOf throws): its input is empty and the read off.
        input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
        select: (raw, p: { id: string }) => ({ [p.id]: desktopsRead(raw) }),
      },
      // The Desktop tab's environment picker: the environments the terminal program lists (desktopEnvsOf), or null.
      desktopEnvs: {
        route: routes.desktopEnvs,
        input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
        select: (raw, p: { id: string }) => ({ [p.id]: desktopEnvsOf(raw) }),
      },
      // Which environment runs on which display. Of a process only its display's number is kept, never its environment.
      envSessions: {
        route: routes.envSessions,
        input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p), query: { filter: ENV_SESSION_FILTER } } : {}),
        select: (raw) => envSessionsOf(raw),
      },
      envDisplay: {
        route: routes.envProcess,
        input: (p: Subject & { pid: number }) => ({ ...(p.id && p.project && p.server ? { target: targetOf(p) } : {}), params: { pid: p.pid } }),
        select: (raw) => ({ display: processDisplayOf(raw) }),
      },
      envProgram: {
        route: routes.envProgram,
        // Built even while the read is off, so a computer whose server is not known must not make targetOf throw here.
        input: (p: Subject & { program: string }) => ({ ...(p.id && p.project && p.server ? { target: targetOf(p) } : {}), params: { program: p.program }, query: { stat: '' } }),
        select: () => true,
      },
      // The access rules and whether the project has some too (access.data.ts).
      ...accessReads,
      // Both documents as one. An answer that can't be read whole is null: the page then says what it can't tell.
      accessEffective: {
        route: routes.accessEffective,
        input: (p: { id: string }) => ({ params: { id: p.id } }),
        select: (raw, p: { id: string }) => ({ [p.id]: effectiveFrom(raw) }),
      },
      // Whether the computer has any schedule of its own: only that, never what one runs.
      cronEntries: {
        route: routes.cronEntries,
        input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p), query: { page: 1, limit: 1 } } : {}),
        select: (raw, p: { id: string }) => {
          const x = obj(raw);
          return { [p.id]: arr(x?.entries ?? obj(x?.data)?.entries).length > 0 };
        },
      },
      myIp: { route: routes.myIp, select: (raw) => ipDetailsFrom(raw) },
      // Whether the computer keeps a document of its own (proxy_permissions_computer_state): read on its own
      // key so the shapes accessScope's readers take stay as they are. An answer without the field is undefined.
      accessOwn: {
        route: routes.runtime,
        input: (p: { id: string }) => ({ params: { id: p.id } }),
        select: (raw, p: { id: string }) => ({ [p.id]: ownStateOf(obj(obj(raw)?.data)?.proxy_permissions_computer_state) }),
      },
      aliases: {
        route: routes.aliases,
        input: (p: { id: string }) => ({ query: { computer_id: p.id } }),
        // core's alias parse, the one every page reads aliases through. An answer without the list, or with a row
        // whose id cannot be read, is a read error there (it throws), never "no aliases" or a shorter list: either could
        // otherwise prove a held removal (the unread row may be the alias).
        select: (raw, p: { id: string }) => ({ [p.id]: aliasRowsOf(raw, p.id) }),
      },
      // Use your own domain: the HTTPS state of each custom domain pointed at one alias (core's parse: a list that
      // does not read is a read error; a row that does not read is an unknown row). An API without the route answers 404.
      customDomains: {
        route: routes.customDomains,
        input: (p: { alias: string }) => ({ params: { id: p.alias } }),
        select: (raw) => customDomainRowsOf(raw),
      },
    },
    // Create, copy, rename, colour, realms and remove also read the top bar's computer list again once proved
    // (TOP_BAR): a new computer shows there without a visit to Home.
    // Rename, copy, remove and create file their locks under the realm they were sent in: a cross-realm
    // filing waits for core to read realm-filed holds across realms, since a stored realm-filed hold would be
    // invisible to it. The SSH key and alias locks are shared with Keys and Scripts and keep their scope;
    // setRealms is a base route (never realm-filed).
    changes: {
      rename: { route: routes.rename, input: (v: { id: string; name: string }) => ({ params: { id: v.id }, body: { name: v.name } }), reads: ['computers'], coreReads: TOP_BAR,
        // The identity names the sent name: only a list showing it proves the rename.
        lock: 'computer.rename', lockKey: (v: { id: string; name: string }) => ({ computer: v.id, name: v.name }),
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => listHas(identity, answers, (i) => ({ id: i.computer ?? '', name: i.name ?? '' })) },
      setColour: { route: routes.setColour, input: (v: { id: string; color: string }) => ({ params: { id: v.id }, body: { color: v.color } }), reads: ['computers'], coreReads: TOP_BAR,
        // The identity names the sent colour, sent as the API keeps it (#RRGGBB): only a list showing it proves the change.
        lock: 'computer.colour', lockKey: (v: { id: string; color: string }) => ({ computer: v.id, color: v.color }),
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => listHas(identity, answers, (i) => ({ id: i.computer ?? '', color: i.color ?? '' })) },
      setRealms: { route: routes.setRealms, input: (v: { id: string; realmIds: string[]; expected?: string[] }) => ({ params: { id: v.id }, body: { realm_ids: v.realmIds, ...(v.expected ? { expected_realm_ids: v.expected } : {}) } }), reads: ['computers', 'accountComputers', 'importComputers'], coreReads: TOP_BAR,
        // The identity names the sent realm set (ids sorted): only a list showing exactly that set proves it. The
        // every-realm list is read too: a computer moved out of the realm in view drops from that realm's list, so
        // only the every-realm list can still show it. The Import drawer's copy (importComputers) is listed last so a
        // done move marks it stale too (a reopened drawer must not offer the old realms); proves reads answers[1] only.
        lock: 'computer.realms', lockKey: (v: { id: string; realmIds: string[] }) => ({ computer: v.id, realms: [...v.realmIds].sort() }),
        // Strict (core realmSetProves): a row without a readable realm set proves nothing, an empty set included.
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const everyRealm = (answers[1] ?? []).flatMap((a) => (a as { rows?: Computer[] } | null)?.rows ?? []);
          const id = (identity as { computer?: unknown } | null)?.computer;
          // Any row of the computer whose set is the sent one proves it (the realm in view may still show an older row).
          return [...rowsOf(answers), ...everyRealm].some((r) => r.id === id && realmSetProves(identity, [r]) === 'applied') ? 'applied' : undefined;
        } },
      sshKey: { route: routes.setSshKey, input: (v: { id: string; key: string | null }) => ({ params: { id: v.id }, body: { ssh_public_key: v.key } }), reads: ['computers'],
        // A removal sends null: the API clears the key only on null and refuses an empty string with a 400.
        // The identity is a short fingerprint of the sent key (never the key): only a list showing that key, or none after a removal, proves it.
        lock: 'computer.ssh_key', lockKey: (v: { id: string }) => ({ computer: v.id }),
        // The same identity and proof as the Keys page (core sshKeyIdentity / sshKeyProves): a row without the field
        // proves nothing, a removal included; the same key without its comment still matches.
        identity: (v: { id: string; key: string | null }) => sshKeyIdentity(v.id, v.key),
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => sshKeyProves(identity, rowsOf(answers)) },
      // Who can open the computer (parts/AccessDrawer.tsx): one held write per computer, made against the version the
      // drawer read (If-Match: it applies at most once). The echoed document never reaches the page (select). Only a
      // fresh read of the rules proves it (access.logic.ts writeVerdict).
      access: { route: accessRoutes.set, input: (v: AccessWrite) => ({ params: { id: v.id }, body: v.body, ifMatch: `file:v${v.from}` }), reads: ['accessRules', 'accessScope'], coreReads: LIST_AGAIN,
        select: () => null,
        lock: 'computer.access', lockKey: (v: AccessWrite) => ({ computer: v.id }),
        identity: (v: AccessWrite) => ({ computer: v.id, ...wantIdentity(v.want), from: v.from }),
        proves: writeVerdict },
      // One step of a people-or-keys change (access.picked.ts runSteps), under the same lock as a whole write: a
      // lost answer holds every access change of the computer until a fresh read proves it (stepVerdict). The
      // identity is the step's names only; a password or key rides only in the variables, which core never keeps.
      // "Use only the project's rules": a lost answer holds every access change of the computer until a fresh
      // read proves it; only "no document of its own" proves it (access.logic.ts clearVerdict, order-free).
      accessClear: { route: accessRoutes.clear, input: (v: ClearWrite) => ({ params: { id: v.id }, ifMatch: `file:v${v.from}` }), reads: ['accessRules', 'accessOwn', 'accessScope'], coreReads: LIST_AGAIN,
        select: () => null,
        lock: 'computer.access', lockKey: (v: ClearWrite) => ({ computer: v.id }),
        identity: (v: ClearWrite) => ({ computer: v.id, from: v.from, clear: true }),
        proves: clearVerdict },
      accessPerson: { route: accessRoutes.person, ...stepChange((v) => ({ params: { id: v.id, groupName: v.step.op === 'group' ? v.step.group : '' }, body: { username: v.step.op === 'group' ? personName(v.step.group) : '', password: v.secret ?? '', salt: v.salt ?? '' } })) },
      accessKey: { route: accessRoutes.key, ...stepChange((v) => ({ params: { id: v.id, groupName: v.step.op === 'group' ? v.step.group : '' }, body: { param: KEY_PARAM, value: v.secret ?? '' } })) },
      accessGrant: { route: accessRoutes.grant, ...stepChange((v) => ({ params: { id: v.id, groupName: v.step.op === 'grant' ? v.step.group : '' }, body: { program: v.step.op === 'grant' ? v.step.program : '', access: true } })) },
      accessDeny: { route: accessRoutes.deny, ...stepChange(() => ({ body: { default: 'deny' } })) },
      accessDrop: { route: accessRoutes.drop, ...stepChange((v) => ({ params: { id: v.id, groupName: v.step.op === 'drop' ? v.step.group : '' } })) },
      copy: {
        route: routes.copy,
        input: (v: CopyVars) => ({
          params: { id: v.id }, body: { name: v.name, target_project_id: v.project, target_server_id: v.server, ...copyRulesBody(v.rules) },
        }),
        reads: ['computers'],
        coreReads: TOP_BAR,
        // The lock names the sent copy (source, name, project). The identity adds `before` and `realm` (CopyVars,
        // never sent) and `server` (the target server sent): the list proves it only by a new computer of that name
        // in that project, on that server (listMadeNew, copyMadeNew), never by a plain read, and never by the row a copy to a
        // taken name found there (the API answers that copy 409, so a lost 409 would otherwise read as made). A copy
        // sent in a realm is put in that realm only; from the base host it takes the source's realms (the API's
        // copy rule), so 'all' counts a row of any realm. The API puts the copy on
        // `target_server_id`. A row the API made for the copy shows before the copy is handed to the host and may yet
        // be removed (a refusal at the send): only a dispatched copy of this source proves it (copyMadeNew).
        lock: 'computer.copy', lockKey: (v: CopyVars) => ({ computer: v.id, name: v.name, project: v.project }),
        identity: (v: CopyVars) => ({
          computer: v.id, name: v.name, project: v.project,
          ...(v.before ? { before: [...v.before] } : {}), ...(v.realm ? { realm: v.realm } : {}), ...sentServer(v.server),
        }),
        proves: copyMadeNew,
      },
      // No list proves a delete: the computers list is the realm's view, so a computer missing from it may only have
      // moved out of the realm (another tab, another client). The page proves it itself (computerGone: the computer's
      // own 404 on the base host), as for an expired computer.
      remove: { route: routes.remove, input: (v: { id: string }) => ({ params: { id: v.id } }), reads: ['computers'], coreReads: TOP_BAR, lock: 'computer.remove', lockKey: (v: { id: string }) => ({ computer: v.id }) },
      // An expired computer deleted from its project's Computers tab (its server ended or was reinstalled): on the base host,
      // where that tab reads it. The same lock and identity as remove, so one computer's two deletes are one change. No
      // list proves it (the realm's list never shows an expired computer): the page proves it with computerGone.
      removeExpired: { route: routes.removeBase, input: (v: { id: string }) => ({ params: { id: v.id } }), reads: ['projectComputerList', 'computers'],
        lock: 'computer.remove', lockKey: (v: { id: string }) => ({ computer: v.id }) },
      // Make a computer the account's default. One default change at a time for the account (one lock identity, in every
      // realm view: the default is the account's, not a realm's); what it shows and proves names the computer sent. Only
      // a fresh candidates answer naming that computer the default proves a lost answer (makeDefaultProves). The list
      // is read again too, so the Default badge moves.
      makeDefault: {
        route: routes.makeDefault, input: (v: { id: string; name: string }) => ({ params: { id: v.id } }), reads: ['defaultCandidates', 'computers'], coreReads: TOP_BAR,
        select: () => null, lock: 'computer.default', lockKey: () => ({ default: 'account' }), identity: (v: { id: string; name: string }) => ({ computer: v.id, name: v.name }),
        proves: makeDefaultProves, acrossRealms: true,
      },
      create: {
        route: routes.create,
        input: (v: { project: string; body: Record<string, unknown> }) => ({ params: { pid: v.project }, body: v.body, scrub: scrubEnv }),
        // Only what the drawer says about a computer made without something that was asked for: whether the answer names
        // an SSH key, and whether virtual machines are on (create-logic.ts Created). Nothing else of the answer is kept.
        select: (raw: unknown) => createdWith(raw),
        reads: ['computers'],
        coreReads: TOP_BAR,
        // The identity names the sent computer (never the environment), `before` (every id the page's list showed at
        // the press: pressBefore), `realm` (the realm it was sent under, 'all' for the base host) and
        // `server` (the body's server_id). The list proves it only by a new computer of that name in that project, in
        // that realm, on that server (listMadeNew).
        lock: 'computer.create', lockKey: (v: { project: string; body: Record<string, unknown> }) => ({ project: v.project, name: String(v.body.name ?? '') }),
        identity: (v: CreateVars) => ({
          project: v.project, name: String(v.body.name ?? ''),
          ...(v.before ? { before: [...v.before] } : {}), ...(v.realm ? { realm: v.realm } : {}), ...sentServer(v.body.server_id),
        }),
        proves: listMadeNew,
      },
      run: {
        route: routes.execute,
        // The folder is part of what is sent, never of the lock: one run per computer.
        input: (v: RunVars) => ({ target: targetOf(v), query: { ephemeral: true }, body: requestBody(v.command, v.cwd) }),
        select: (raw) => fromAnswer(raw) ?? undefined,
        reads: [],
        lock: 'computer.run', lockKey: (v: RunVars) => ({ computer: v.id }),
      },
      // Stop desktop (parts/Desktop.tsx): the display's stop, then its session's end. Neither is resent by itself; no
      // read proves either (a stopped display and an ended session look alike in the session list), so a lost answer
      // stays held until the person presses Stop again, which says it may have gone through first.
      displayStop: {
        route: routes.displayStop,
        input: (v: Subject & { n: number }) => ({ target: targetOf(v), params: { display: desktopDisplay(v.n) } }),
        reads: [],
        lock: 'computer.desktopStop', lockKey: (v: Subject & { n: number }) => ({ computer: v.id, desktop: v.n }),
      },
      desktopEnd: {
        route: routes.desktopEnd,
        input: (v: Subject & { n: number; incarnation: string }) => ({ target: targetOf(v), index: desktopDisplay(v.n), params: { n: desktopDisplay(v.n) }, query: { incarnation: v.incarnation } }),
        reads: ['desktops'],
        lock: 'computer.desktopEnd', lockKey: (v: Subject & { n: number }) => ({ computer: v.id, desktop: v.n }),
      },
      // Program actions share their locks with the Programs page (both build them with core's programOp).
      // A restart declares no reads: only its receipt proves it (parts/programOps.ts).
      programStart: { route: routes.programStart, ...progChange('start'), reads: ['programs'], proves: programProves('start', (a) => programsWire.get(a as object)) },
      programStop: { route: routes.programStop, ...progChange('stop'), reads: ['programs'], proves: programProves('stop', (a) => programsWire.get(a as object)) },
      programRestart: { route: routes.programRestart, ...progChange('restart') },
      programBoot: { route: routes.programBoot, ...progChange('boot'), reads: ['programs'], proves: programProves('boot', (a) => programsWire.get(a as object)) },
      aliasCreate: {
        route: routes.aliasCreate,
        input: (v: { id: string; port: number; name: string }) => ({ body: { computer_id: v.id, program: 'http', port: v.port, alias: v.name } }),
        // aliasList: Programs' copy of the list (a port's aliases) is read again too.
        reads: ['aliases'], coreReads: ALIAS_READS,
        lock: aliasLock.lock, lockKey: (v: { id: string; port: number; name: string }) => ({ computer: v.id, port: v.port, name: v.name }),
        // The identity also keeps `before` (the computer's alias ids at the press: idsBefore). Only a new alias of that
        // name and port on that computer's list proves it: one another client made under the name before ours (ours
        // then refused) is in `before` or, made after the press, still not ours; with no `before` nothing proves it.
        identity: (v: { id: string; port: number; name: string; before?: readonly string[] }) => ({ computer: v.id, port: v.port, name: v.name, ...(v.before ? { before: [...v.before] } : {}) }),
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const i = (identity ?? {}) as { computer?: unknown; name?: string; port?: number; before?: unknown };
          if (typeof i.computer !== 'string' || !Array.isArray(i.before)) return undefined;
          const rows = (answers[0] ?? []).flatMap((a) => ((a ?? {}) as Record<string, Alias[] | undefined>)[i.computer as string] ?? []);
          return rows.some((a) => a.name === i.name && a.port === i.port && madeSince(i.before, a)) ? 'applied' : undefined;
        },
      },
      aliasRemove: { route: routes.aliasRemove, input: (v: { id: string; alias: string }) => ({ params: { id: v.alias } }), reads: ['aliases'], coreReads: ALIAS_READS, lock: aliasLock.lock, lockKey: (v: { alias: string }) => aliasLock.key(v.alias),
        // The identity keeps the computer the alias was removed from: only that computer's list can show it gone.
        identity: (v: { id: string; alias: string }) => ({ alias: v.alias, computer: v.id }),
        // Applied only when a fresh read of that computer's aliases answered its whole list (the read throws on anything
        // else: core aliasRowsOf with the computer, the rule Scripts and the Board prove a removal by) and no longer holds
        // it. Another computer's list, or none, proves nothing.
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const i = (identity ?? {}) as { alias?: unknown; computer?: unknown };
          if (typeof i.alias !== 'string' || i.alias === '' || typeof i.computer !== 'string' || i.computer === '') return undefined;
          const lists = (answers[0] ?? []).flatMap((a) => {
            const l = (a as Record<string, unknown> | null)?.[i.computer as string];
            return Array.isArray(l) ? [l as Alias[]] : [];
          });
          const last = lists[lists.length - 1];
          return last && !last.some((a) => a.id === i.alias) ? 'applied' : undefined;
        } },
      // Edit an alias (name, or the port of an http/https alias): only what changed is sent. The lock is the alias's own,
      // shared with its remove, so one alias takes one change at a time. The identity names the alias and what was sent.
      aliasEdit: { route: routes.aliasEdit,
        input: (v: EditAliasVars) => ({ params: { id: v.alias }, body: { ...(v.name !== undefined ? { alias: v.name } : {}), ...(v.port !== undefined ? { port: v.port } : {}) } }),
        reads: ['aliases'], coreReads: ALIAS_READS, lock: aliasLock.lock, lockKey: (v: EditAliasVars) => aliasLock.key(v.alias),
        identity: (v: EditAliasVars) => ({ alias: v.alias, computer: v.id, edit: true, ...(v.name !== undefined ? { name: v.name } : {}), ...(v.port !== undefined ? { port: v.port } : {}) }),
        // Applied only when a fresh alias list holds this alias with every value that was sent; a list that still shows
        // the old values, or no longer holds the alias, proves nothing.
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const i = (identity ?? {}) as { alias?: string; name?: string; port?: number };
          const row = i.alias ? aliasesOf(answers).find((a) => a.id === i.alias) : undefined;
          if (!row || (i.name === undefined && i.port === undefined)) return undefined;
          return (i.name === undefined || row.name === i.name) && (i.port === undefined || row.port === i.port) ? 'applied' : undefined;
        } },
      // Nothing read today proves a redeem: a computer that shows up in the realm (shared in, moved in) says nothing
      // about the code, and the account's setup state moves past the code for any unlock (another code, the gate
      // switched off, a grant). A lost redeem stays held until the person's warned Stop tracking.
      redeem: { route: routes.redeem, input: (v: { code: string }) => ({ query: { eligibility: 'full' }, body: { code: v.code } }), reads: ['computers'], ...setupLocks.redeem },
      retrySetup: { route: routes.retrySetup, input: () => ({ body: {} }), reads: ['computers'], ...setupLocks.retry },
      // A project is the same project in every realm view: create and update file their locks across realms
      // (acrossRealms); remove stays realm-filed until core reads realm-filed holds across realms. Only this
      // page sends these locks. Create and update are each proved by a fresh projects list alone.
      projectCreate: { route: routes.projectCreate, input: (v: { name: string; color: string }) => ({ body: { alias: v.name, color: v.color } }), reads: ['projects'],
        lock: 'project.create', lockKey: (v: { name: string }) => ({ name: v.name }), acrossRealms: true,
        // The identity also keeps `before` (the project ids the list showed at the press: idsBefore): only a new project
        // of that name proves it, never one another client made under the name; no `before`, no proof. And `realm`, the
        // realm it was sent under (pressRealm; the API tags a new project with the request realm): `before` holds only
        // that realm's list while the hold is also judged by an All-realms read, so a realm's create counts only a
        // project in that realm, as listMadeNew for computers; 'all' counts any; no realm, no proof.
        identity: (v: { name: string; before?: readonly string[]; realm?: string }) => ({ name: v.name, ...(v.before ? { before: [...v.before] } : {}), ...(v.realm ? { realm: v.realm } : {}) }),
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const i = (identity ?? {}) as { name?: string; before?: unknown; realm?: unknown };
          const realm = typeof i.realm === 'string' && i.realm !== '' ? i.realm : null;
          const inRealm = (p: Project) => realm === 'all' || !!realmSetOf(p.realm_ids)?.includes(realm ?? '');
          return realm && i.name && projectsOf(answers).some((p) => p.name === i.name && madeSince(i.before, p) && inRealm(p)) ? 'applied' : undefined;
        } },
      // Only what the person changed is sent (ProjectEdit): a name read earlier, sent along with a new colour, would
      // undo a rename made meanwhile in another window.
      projectUpdate: { route: routes.projectUpdate, input: (v: ProjectEdit) => ({ params: { pid: v.id }, body: { ...(v.name !== undefined ? { alias: v.name } : {}), ...(v.color !== undefined ? { color: v.color } : {}) } }), reads: ['projects'],
        // The identity names what was sent: only a list showing just that (the name, the colour or both) on that project proves it.
        lock: 'project.update', lockKey: (v: ProjectEdit) => ({ project: v.id, ...(v.name !== undefined ? { name: v.name } : {}), ...(v.color !== undefined ? { color: hex(v.color) } : {}) }), acrossRealms: true,
        proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => {
          const i = (identity ?? {}) as { project?: string; name?: string; color?: string };
          if (!i.project || (i.name === undefined && i.color === undefined)) return undefined;
          return projectsOf(answers).some((p) => p.id === i.project && (i.name === undefined || p.name === i.name) && (i.color === undefined || hex(p.color) === i.color)) ? 'applied' : undefined;
        } },
      // A project's people changed: ONE held write per project. The three
      // writes share the lock project.member under the key {project}, so a lost answer of any of them holds every
      // people write of that project (core refuses the next send, READ_BACK_FIRST) whatever account it names: no
      // per-account key another spelling of the same account could slip past. Base host, so held in every realm view.
      // A row has no version, so a write whose answer was lost can still land after any read: no read proves one (no
      // proves), it stays held until the person's warned Dismiss. The identity adds what the band shows and what Check
      // again looks for (heldNow); it names no secret. The echo is never kept.
      memberAdd: { route: routes.memberAdd, input: (v: MemberAdd) => ({ params: { pid: v.pid }, body: { ...v.target, permission_level: v.level } }), reads: ['members'],
        select: () => null, lock: 'project.member', lockKey: memberLockKey, identity: (v: MemberAdd) => ({ project: v.pid, op: 'add', level: v.level, name: v.name, ...v.target }), acrossRealms: true },
      memberSet: { route: routes.memberSet, input: (v: MemberSet) => ({ params: { pid: v.pid, mid: v.mid }, body: { permission_level: v.level } }), reads: ['members'],
        select: () => null, lock: 'project.member', lockKey: memberLockKey, identity: (v: MemberSet) => ({ project: v.pid, op: 'set', level: v.level, name: v.name, mid: v.mid, account: v.account }), acrossRealms: true },
      memberRemove: { route: routes.memberRemove, input: (v: MemberRemove) => ({ params: { pid: v.pid, mid: v.mid } }), reads: ['members'],
        select: () => null, lock: 'project.member', lockKey: memberLockKey, identity: (v: MemberRemove) => ({ project: v.pid, op: 'remove', name: v.name, mid: v.mid, account: v.account }), acrossRealms: true },
      // A project's access rules changed: ONE held write per project (lock project.rules, key {project}), made
      // against the version the tab read (If-Match: it applies at most once). No project rules is the DELETE. Base host,
      // so held in every realm view. Only a fresh read of the rules proves it (projectPerms.logic.ts
      // projectWriteVerdict); the echoed document never reaches the page.
      projectRulesSet: { route: routes.projectRulesSet, input: (v: ProjectRulesWrite) => ({ params: { pid: v.pid }, body: v.body ?? {}, ifMatch: `file:v${v.from}` }), reads: ['projectRules'],
        coreReads: LIST_AGAIN, select: () => null, lock: 'project.rules', lockKey: rulesLockKey, identity: rulesIdentity, proves: projectWriteVerdict, acrossRealms: true },
      projectRulesClear: { route: routes.projectRulesClear, input: (v: ProjectRulesWrite) => ({ params: { pid: v.pid }, ifMatch: `file:v${v.from}` }), reads: ['projectRules'],
        coreReads: LIST_AGAIN, select: () => null, lock: 'project.rules', lockKey: rulesLockKey, identity: rulesIdentity, proves: projectWriteVerdict, acrossRealms: true },
      // No list proves a delete: the projects list is this realm's view, so a project missing from it may only be
      // out of view. The page proves it itself (projectGone: the base host's 404 for that project, then complete).
      projectRemove: { route: routes.projectRemove, input: (v: { id: string }) => ({ params: { pid: v.id } }), reads: ['projects'],
        lock: 'project.remove', lockKey: (v: { id: string }) => ({ project: v.id }) },
    },
};
const source = coreSource('computers', computersTable);

/** Whether the page's list has been read, in this realm; asks nothing. */
export const useComputersKnown = (): boolean => source.useQuery<Computer[]>('computers', undefined, { enabled: false }).data !== undefined;
export function useComputers() {
  const q = source.useQuery<Computer[]>('computers');
  // A computer the list shows not running (stopped, restarting): every claim the Desktop tab keeps about its desktops
  // ends, whether that tab is open or not (a restart seen only here must not leave a stopped desktop).
  useEffect(() => {
    for (const c of q.data ?? []) if (bucket(c.status) !== 'running') { forgetComputer(computerKey(c)); forgetCpuReads(c.id); }
  }, [q.data]);
  return q;
}

const READ_TOGETHER_MS = 5000;
/** When the page of the list that holds this computer was read, for one that is not on the first page (core reads the later
 *  ones, each by itself). 0 while none holds it: what was read of the computer itself is then the newest there is. */
function laterPageOf(id: string): { at: number; scope?: Computer['proxy_permissions_scope'] } {
  let got: { at: number; scope?: Computer['proxy_permissions_scope'] } = { at: 0 };
  for (const q of queryClient.getQueryCache().findAll({ queryKey: computersPage.key(undefined).slice(0, 5) })) {
    try {
      const r = (computersPageOf(q.state.data).rows as unknown as Computer[]).find((x) => x.id === id);
      if (r && q.state.dataUpdatedAt > got.at) got = { at: q.state.dataUpdatedAt, scope: r.proxy_permissions_scope };
    } catch { /* not a list */ }
  }
  return got;
}
const openByDefault = (doc: AccessRules): boolean => plainOpen({ ...doc, allowByDefault: doc.allowByDefault ?? (doc.inherits ? true : null) });
/** What a read of a computer's access newer than its list row says, from the cache only (never a request: the
 *  Permissions tab's own reads fill it, and a save re-reads them). `ruled`: such a read shows a rule (its project has
 *  rules, or the computer's own document is anything but the plain open one), so the row's "no rules" is out of date
 *  and the tab stops warning. A document that inherits counts as open here: only the project's answer proves rules.
 *  `mode`: which of the Permissions tab's choices those rules are, when both the document and the project were read and
 *  they read as one; the places that say a computer's access in one line name it (AccessSites.tsx useAccessLine). It also
 *  counts when the list was read with it, moments later, and its row says the same: a save reads both again.
 *  A read that failed last says nothing here: its data is from before. */
export function useAccessSeen(id: string | undefined): { ruled: boolean; mode?: AccessMode } {
  const key = { id: id ?? '' };
  const list = source.useQuery<Computer[], void>('computers', undefined, { enabled: false });
  const rules = source.useQuery<Record<string, AccessRules | null>, { id: string }>('accessRules', key, { enabled: false });
  const scope = source.useQuery<Record<string, ProjectRules>, { id: string }>('accessScope', key, { enabled: false });
  if (!id) return { ruled: false };
  const held = rules.data?.[id];
  const first = list.data?.find((c) => c.id === id);
  const listed = first || !held ? { at: list.dataUpdatedAt, scope: first?.proxy_permissions_scope } : laterPageOf(id);
  const since = listed.at;
  const rulesAt = rules.isError ? 0 : rules.dataUpdatedAt;
  const scopeAt = scope.isError ? 0 : scope.dataUpdatedAt;
  const doc = rulesAt > since ? rules.data?.[id] : undefined;
  const project = scopeAt > since ? scope.data?.[id] : undefined;
  const own = doc ? !openByDefault(doc) : false;
  // Saved and not in force yet: the rules from before still hold, so no place says the new choice.
  const near = (at: number) => at > 0 && at > since - READ_TOGETHER_MS;
  const nearDoc = near(rulesAt) ? rules.data?.[id] : undefined;
  const nearProject = near(scopeAt) ? scope.data?.[id] : undefined;
  // Read just before the list: only when the list's own row agrees and they are not being read again, else they may be from
  // before a save.
  const agrees = (!!doc && !!project) || (!rules.isFetching && !!nearDoc && (listed.scope === undefined || listed.scope === scopeBy(!openByDefault(nearDoc), nearProject)));
  const mode = nearDoc && nearProject && !nearDoc.onWay && agrees ? modeOf(nearDoc, nearProject) : undefined;
  return { ruled: project === 'yes' || own, ...(mode && mode.kind !== 'advanced' ? { mode } : {}) };
}

/** The last change of a document's rules sent from this tab, by computer or project id. Beside the cache, which a change of
 *  realm empties while the list there says "has rules" at once. */
const rulesChanged = new Map<string, RulesChange>();
let changeSeq = 0;
const changeListeners = new Set<() => void>();
const changesSaid = () => { changeSeq += 1; for (const fn of [...changeListeners]) fn(); };
const onChanges = (fn: () => void) => { changeListeners.add(fn); return () => { changeListeners.delete(fn); }; };
/** Forgets the noted changes. The next account may not read these rules, and changed none of them; a test that sets the sample
 *  computers back does it too, for their versions start again. */
export const forgetRulesChanged = (): void => { rulesChanged.clear(); changesSaid(); };
onAuthPurge(forgetRulesChanged);
/** Keeps when a change was first seen as saved: later reads of the same rules must not ask for a newer list each time. The first
 *  one does: a list read sent before the change may still be out, and asking again ends it. Whether a project has rules is asked
 *  again with it: a change of a project's rules is sent under the project, and reads nothing of its computers. */
function noteSeen(id: string | undefined, read: RulesRead | undefined): void {
  const change = id ? rulesChanged.get(id) : undefined;
  if (!change) return;
  if (holdsIn(read, change)) change.held = true;
  const at = change.seen === undefined ? seenAt(read, change) : undefined;
  if (at === undefined) return;
  change.seen = at;
  for (const l of LIST_AGAIN) void l.invalidate();
  void source.invalidate(['accessScope']);
}
/** Notes each send of a change before it goes out. One that was not applied leaves what was noted before it; one whose answer
 *  was lost stays noted, and the reads after it decide (access.lock.ts). */
type Sends<T, V> = ReturnType<typeof source.useMutation<T, V>>;
function noting<T, V extends { from: number }>(m: Sends<T, V>, idOf: (v: V) => string): Sends<T, V> {
  const send = m.mutateAsync as (v: V, o?: unknown) => Promise<{ outcome: string }>;
  const noted = async (v: V, o?: unknown) => {
    const id = idOf(v), was = rulesChanged.get(id), now = { from: v.from, at: Date.now() };
    rulesChanged.set(id, now);
    changesSaid();
    const r = await send(v, o);
    if ((r.outcome === 'not_sent' || r.outcome === 'failed') && rulesChanged.get(id) === now) {
      if (was) rulesChanged.set(id, was);
      else rulesChanged.delete(id);
      changesSaid();
    }
    return r;
  };
  return { ...m, mutateAsync: noted as unknown as typeof m.mutateAsync };
}
const lockScope = (v: string | undefined): LockScope | undefined => (v === 'computer' || v === 'project' || v === 'both' || v === 'none' ? v : undefined);
const rulesRead = (doc: AccessRules | null | undefined, at: number, failed: boolean): RulesRead | undefined =>
  doc ? { version: doc.version, closes: !openByDefault(doc), onWay: doc.onWay === true, at, failed } : undefined;

/** What the padlock needs of a computer. Without the list row's own word only the reads of its rules count. */
export type LockOf = Pick<Computer, 'id' | 'project_id' | 'has_proxy_permissions' | 'proxy_permissions_scope'>;
/** What the padlock and every line beside it say (access.lock.ts lockSays): the computer as its list row, with what newer reads
 *  of its rules say in place of the row's own word; `way` while changed rules are not known to be in force. The rules are read
 *  here only for a computer whose rules were read or changed in this tab, its project's only after a change of them. `rules`: for
 *  a place that puts the rules it read itself into words (access.lock.ts rulesSay); the list has no say in that. */
export function useAccessLock<C extends LockOf>(c: C): { computer: C; way?: 'soon' | 'late'; rules: 'holds' | 'way' | 'unread' } {
  const [askOwn, setAskOwn] = useState(false);
  const [askProject, setAskProject] = useState<'often' | 'seldom' | null>(null);
  const [projectWay, setProjectWay] = useState<OnWay | null>(null);
  const pid = c.project_id;
  useSyncExternalStore(onChanges, () => changeSeq, () => 0);
  // A sign-in that may not read the rules goes by the list: a change it can't follow would never end for it.
  const canRead = useCan('resources.proxy_aliases');
  const ownChange = canRead ? rulesChanged.get(c.id) : undefined, projectChange = canRead && pid ? rulesChanged.get(pid) : undefined;
  const list = source.useQuery<Computer[], void>('computers', undefined, { enabled: false });
  const held = source.useQuery<Record<string, AccessRules | null>, { id: string }>('accessRules', { id: c.id }, { enabled: false });
  const own = useAccessRules(c.id, !!held.data?.[c.id] || !!ownChange, askOwn);
  const has = source.useQuery<Record<string, ProjectRules>, { id: string }>('accessScope', { id: c.id }, { enabled: false });
  const project = source.useQuery<Record<string, AccessRules>, { id: string }>('projectRules', { id: pid ?? '' }, {
    enabled: !!projectChange, refetchInterval: askProject === null || !projectChange ? false : askProject === 'seldom' ? ON_WAY_LATE_POLL_MS : ON_WAY_POLL_MS,
  });
  const touched = !!own.data || !!ownChange || !!projectChange;
  const listedAt = !touched || list.data?.some((x) => x.id === c.id) ? list.dataUpdatedAt : laterPageOf(c.id).at;
  const hasValue = has.data?.[c.id];
  const ownRead = rulesRead(own.data, own.dataUpdatedAt, own.isError);
  const projectDoc = projectChange && pid ? project.data?.[pid] : undefined, projectAt = project.dataUpdatedAt;
  const projectRead = rulesRead(projectDoc, projectAt, project.isError);
  useEffect(() => { setProjectWay((was) => onWayAfter(was, projectDoc, projectAt)); }, [projectDoc, projectAt]);
  const facts: LockFacts = {
    listed: lockScope(c.proxy_permissions_scope), listedAt, listFailed: list.isError, ownChange, projectChange, own: ownRead, project: projectRead,
    ...(own.isError && !own.data ? { ownFailed: true } : {}), ...(projectChange && project.isError && !project.data ? { projectFailed: true } : {}),
    projectHas: hasValue || has.isError ? { value: hasValue ?? 'unknown', at: has.dataUpdatedAt, failed: has.isError } : undefined,
  };
  const says: LockSays = touched ? lockSays(facts) : { kind: 'listed' }, rules = touched ? rulesSay(facts) : 'holds';
  // Only the list is missing: the rules are not asked for again, the list is, until a read from after the change arrives.
  const missing = says.kind === 'way' || says.kind === 'unread' ? says : null;
  // A caller without a list row waits for no list.
  const behind = missing?.list === true && 'proxy_permissions_scope' in c, ownMissing = missing?.own === true;
  const late = projectWay?.late === true;
  const projectAsk = missing?.project !== true ? null : late || project.isError ? 'seldom' : 'often';
  useEffect(() => { setAskOwn(ownMissing); setAskProject(projectAsk); }, [ownMissing, projectAsk]);
  useEffect(() => { noteSeen(c.id, ownRead); noteSeen(pid, projectRead); });
  // At once, then with each turn of the clock.
  const now = useNow(behind, ON_WAY_LATE_POLL_MS), turn = behind ? Math.floor(now / ON_WAY_LATE_POLL_MS) : 0;
  useEffect(() => { if (behind) for (const l of LIST_AGAIN) void l.invalidate(); }, [behind, turn]);
  // First seen on its way here, changed elsewhere: noted as well, so that a change of realm does not lose it.
  const { data, onWay } = own;
  useEffect(() => {
    if (!data?.onWay) return;
    const known = rulesChanged.get(c.id);
    if (!known || (known.seen !== undefined && data.version - 1 > known.from)) rulesChanged.set(c.id, { from: data.version - 1, at: Date.now() });
  }, [data, c.id]);
  if (says.kind === 'unread') return { computer: { ...c, has_proxy_permissions: null, proxy_permissions_scope: 'unknown' }, rules };
  if (says.kind === 'way') return { computer: c, way: onWay === 'late' || late ? 'late' : 'soon', rules };
  if (says.kind !== 'scope') return { computer: c, rules };
  return { computer: { ...c, has_proxy_permissions: says.scope !== 'none', proxy_permissions_scope: says.scope }, rules };
}

/** From this version of the computer's programs on, the Agent sets its timers, and gets their messages, inside the computer.
 *  Before it they went over the computer's address, where rules that let in
 *  only some addresses refuse them. A version is the time its server got the programs, not the time they were built: this is
 *  when the first servers of hoody.com got them, so that no server set up shortly before with older ones counts as new. */
const TIMERS_INSIDE_SINCE = '20261229-075138';
export const timersInside = (version: string | undefined): boolean => version !== undefined && version >= TIMERS_INSIDE_SINCE;

/** Whether rules that let in only some addresses can stop reminders and watches here: the computer has a Bot or a schedule,
 *  and its programs are older than the repair, or their build is not known. Read only while `enabled`. False while it is not
 *  known whether it has any: a list that could not be read says nothing about the computer. */
export function useTimersStop(c: { id: string; project_id: string; server_name?: string; server?: { name?: string } }, enabled: boolean): boolean {
  const subject = subjectOf(c);
  const running = useKnownVersion(c.id)?.programs?.running;
  const on = enabled && !!subject.id && !!subject.project && !!subject.server && !timersInside(running);
  const { bots } = useComputerBots(on ? targetOf(subject) : null);
  const q = source.useQuery<Record<string, boolean>, Subject>('cronEntries', subject, { enabled: on });
  return on && ((bots?.length ?? 0) > 0 || (!q.isError && q.data?.[c.id] === true));
}

/** The rules document as the API answers it, its groups' passwords and keys included: read once for one write that must send
 *  them back (or keep them until the new rules are confirmed: parts/access.kept.ts). Never cached, never logged, never put
 *  in a change's identity. Null when it could not be read. */
export async function readStoredRules(of: { computer: string } | { project: string }): Promise<{ stored: Record<string, unknown>; rules: AccessRules } | null> {
  try {
    const raw = await ('computer' in of ? api(routes.accessRules, { params: { id: of.computer } }) : api(routes.projectRules, { params: { pid: of.project } }));
    const stored = obj(obj(raw)?.data);
    const rules = rulesFrom(raw);
    return stored && rules ? { stored, rules } : null;
  } catch {
    return null;
  }
}

/** The account's computers in every realm, read only while `enabled` (the import picker is open). */
export function useAccountComputers(enabled: boolean) {
  return source.useQuery<{ rows: Computer[]; complete: boolean }>('importComputers', undefined, { enabled });
}
/** Every one of them (core whole-list.ts): `page` is useAccountComputers' answer, `opening` counts the picker's openings (a
 *  computer moved into the realm since is not offered from an earlier answer). */
const accountComputersWhole = defineWholeList<Computer>({
  name: 'computers.account',
  route: routes.accountList,
  input: (page) => ({ query: { page, limit: 100 } }),
  rows: (raw) => computersPageOf(raw).rows as unknown as Computer[],
});
export const useAllAccountComputers = (page: { rows: Computer[]; complete: boolean } | undefined, enabled: boolean, opening: number) =>
  accountComputersWhole.use({ first: page?.rows, firstIsAll: page?.complete, enabled, opening });

/** The most pages read for a whole count: 1,000 computers, as many as core's walk of a realm (useComputersAll). */
const EVERY_PAGES_MAX = 10;
/** Every computer of the account, in every realm and in none, read page by page on the base host while `enabled`: for a
 *  sentence that says how many are on a server. undefined while that is not known: a page is still out, one failed, or the
 *  list goes on past EVERY_PAGES_MAX pages. Part of the list would give a number that is too low, right beside a button that
 *  restarts the whole machine. `sure`: the list fit one page. Pages read one after the other can lack a computer (core/power.ts),
 *  so a number from several is only a least there. */
export function useEveryComputer(enabled: boolean): { rows: readonly Computer[] | undefined; sure: boolean; retry: () => void } {
  const [pages, setPages] = useState(1);
  const params = useMemo(() => Array.from({ length: pages }, (_, i) => ({ page: i + 1 })), [pages]);
  const reads = source.useQueries<{ rows: Computer[]; last: boolean }, { page: number }>('everyComputer', params, { enabled });
  const tail = reads[pages - 1]?.data;
  useEffect(() => {
    if (enabled && tail && !tail.last && pages < EVERY_PAGES_MAX) setPages(pages + 1);
  }, [enabled, tail, pages]);
  const end = reads.findIndex((q) => q.data?.last);
  const read = enabled && end >= 0 && reads.slice(0, end + 1).every((q) => q.data !== undefined && !q.isError);
  // One key for every page's answer: the rows are new only when an answer is.
  const answers = read ? reads.slice(0, end + 1).map((q) => q.dataUpdatedAt).join() : '';
  const rows = useMemo(
    () => (read ? [...new Map(reads.slice(0, end + 1).flatMap((q) => q.data?.rows ?? []).map((c) => [c.id, c])).values()] : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [read, end, answers],
  );
  return { rows, sure: read && end === 0, retry: () => { if (enabled) void source.invalidate(['everyComputer']); } };
}

const everyComputerNowQ = defineQuery<unknown, unknown, { page: number }>(routes.accountList, {
  input: (p) => ({ query: { page: p.page, limit: LIST_ROWS }, timeoutMs: PROJECT_READ_MS }),
});
/** How many of the account's computers are on a server, read again at the press of a button that restarts it (the same
 *  list as useEveryComputer, never waiting for a connection). null: not known. */
export async function countOnServer(serverId: string): Promise<{ count: number; sure: boolean } | null> {
  const on = new Set<string>();
  try {
    for (let page = 1; page <= EVERY_PAGES_MAX; page++) {
      const got = await everyComputerNowQ.readFresh({ page }, { own: true });
      if (!got) return null;
      const { rows, last } = everyPageOf(got.data, page);
      for (const c of rows) if (c.server_id === serverId) on.add(c.id);
      if (last) return { count: on.size, sure: page === 1 };
    }
  } catch {
    return null;
  }
  return null;
}

/** The default candidates (parts/defaultSwitch.logic.ts), read only while `enabled`: a sign-in session under All realms. */
export function useDefaultCandidates(enabled: boolean) {
  return source.useQuery<Candidates>('defaultCandidates', undefined, { enabled });
}
/** The guided delete's own read of the candidates, one query per opening (`opening` is in its key): it never joins a
 *  read started before the dialog opened (a menu read still out, whose answer may predate a switch), and is read only
 *  while `enabled` (the dialog open in a sign-in session under All realms). A change's read-back still matches it. */
export function useGuidedCandidates(enabled: boolean, opening: number) {
  // A closed opening's entry leaves the cache with it: a later make-default read-back re-reads every cached entry of
  // the read, so an opening kept for the cache's lifetime would be read (and could fail) again for nothing.
  const hash = source.useQueryHash('defaultCandidates', { opening });
  useEffect(() => () => queryClient.removeQueries({ predicate: (q) => q.queryHash === hash }), [hash]);
  return source.useQuery<Candidates, { opening: number }>('defaultCandidates', { opening }, { enabled });
}
export const useMakeDefault = () => source.useMutation<unknown, { id: string; name: string }>('makeDefault');
/** Reads the list and the default candidates again (a refused delete may mean the default moved). */
export const refreshDefaults = () => source.invalidate(['computers', 'defaultCandidates']);

/** `enabled` false reads only what is cached (a part mounted closed must not read the list again). */
export function useProjects(enabled = true) {
  return source.useQuery<Project[], void>('projects', undefined, { enabled });
}

/** Every project the shown realm lists (core whole-list.ts), for a chooser: `first` is useProjects' answer, which shows at
 *  once and stays the proof of a change; the later pages are read only while `enabled` (the chooser is open). */
const projectsWhole = defineWholeList<Project>({
  name: 'computers.projects',
  route: routes.projects,
  input: (page) => ({ query: { page, limit: 100 } }),
  rows: (raw) => {
    if (!Array.isArray(obj(obj(raw)?.data)?.projects)) throw new Error('projects: no rows list');
    return projectRows(raw);
  },
});
export const useAllProjects = (first: Project[] | undefined, enabled: boolean) => projectsWhole.use({ first, enabled });

/** The projects these ids name, one read each on the base host (at most MISSING_READS ids). */
export const MISSING_READS = 50;
/** A project's people. `enabled` false sends nothing (a shared-key session, or a row not shown). */
/** A people write. `name` is what the person typed or the row's name: shown in its held band, never an ID's
 *  value beyond what was typed. */
export interface MemberAdd { pid: string; target: AddTarget; level: Level; name: string }
/** `account`: the member's account id when the row named it (never sent; what Check again looks for). */
export interface MemberSet { pid: string; mid: string; level: Level; name: string; account?: string }
export interface MemberRemove { pid: string; mid: string; name: string; account?: string }
export type MemberVars = MemberAdd | MemberSet | MemberRemove;
/** One lock key per project: any held people write holds them all. */
function memberLockKey(v: MemberVars): { project: string } {
  return { project: v.pid };
}
/** A held people write's identity (data.ts memberAdd/Set/Remove `identity`): the project, the op, the name shown, and
 *  what the write named (an add's username or user_id; a row's id and account). */
export interface MemberHeldId { project: string; op: 'add' | 'set' | 'remove'; level?: Level; name: string; username?: string; user_id?: string; mid?: string; account?: string }
const nonEmpty = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
/** The held write's identity as the band reads it (unknown fields dropped). */
export function memberHeldOf(i: Record<string, unknown>): MemberHeldId {
  const op = i.op === 'set' || i.op === 'remove' ? i.op : 'add';
  const level = i.level === 'read' || i.level === 'edit' || i.level === 'delete' ? i.level : undefined;
  const h: MemberHeldId = { project: String(i.project ?? ''), op, name: String(i.name ?? '') };
  if (level) h.level = level;
  for (const k of ['username', 'user_id', 'mid', 'account'] as const) { const v = nonEmpty(i[k]); if (v) h[k] = v; }
  return h;
}
/** The variables that name a held people write again (for its Dismiss): they give the same lock key {project}. */
export function memberVarsOf(i: Record<string, unknown>): MemberVars {
  const h = memberHeldOf(i);
  const level = h.level ?? 'read';
  if (h.op !== 'add') return h.op === 'remove' ? { pid: h.project, mid: h.mid ?? '', name: h.name } : { pid: h.project, mid: h.mid ?? '', level, name: h.name };
  return { pid: h.project, target: h.user_id ? { user_id: h.user_id } : { username: h.username ?? h.name }, level, name: h.name };
}
export const useAddMember = () => source.useMutation<unknown, MemberAdd>('memberAdd');
export const useSetMember = () => source.useMutation<unknown, MemberSet>('memberSet');
export const useRemoveMember = () => source.useMutation<unknown, MemberRemove>('memberRemove');
/** One held people write as its band shows it: what it named, the variables that name it again, and the one send it
 *  is (core's HeldChange.hold, what its Dismiss frees). `key` is that send, so a band keeps its own state (its read,
 *  its dialog) while another band above it goes. */
/** One held people write: `elsewhere` when another page or sender sent it (that sender's to settle: no Check, no
 *  Dismiss here); `hold` its send token (none: nothing here can free it). */
export interface MemberHold extends MemberHeldId { key: string; hold: string | undefined; vars: MemberVars; elsewhere: boolean }
const MEMBER_CHANGE = { add: 'memberAdd', set: 'memberSet', remove: 'memberRemove' } as const;
/** The held people writes of a project in this realm view (lock project.member), re-read when core's changes move. */
export function useMemberHolds(pid: string | undefined, realm: string): MemberHold[] {
  const version = useChangesVersion();
  return useMemo(
    () => (pid ? heldChanges('project.member', { realm }).flatMap((h): MemberHold[] => {
      const identity = (h.identity ?? {}) as Record<string, unknown>;
      const id = memberHeldOf(identity);
      if (id.project !== pid) return [];
      // Each hold is attributed by its own sender (the declaration of its op), never by the first hold of the lock.
      const elsewhere = heldBy(MEMBER_CHANGE[id.op], h) === 'other';
      return [{ ...id, key: h.hold ?? `seq:${h.seq}`, hold: h.hold, vars: memberVarsOf(identity), elsewhere }];
    }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version: core's changes moved
    [pid, realm, version],
  );
}
// Check again of a held people write: the whole roster, page by page (100 rows, the API's page
// maximum) up to MEMBER_READ_MAX rows, each page a fresh read through core. Whole only when every page answered, the
// totals agree and the rows reach the total; a later page that fails or a list past the bound reads as cut. A read
// never frees the hold: it only says how the list reads now.
export const MEMBER_PAGE = 100;
export const MEMBER_READ_MAX = 1000;
const memberPageQ = defineQuery<unknown, unknown, { id: string; page: number }>(routes.members, {
  input: (p) => ({ params: { pid: p.id }, query: { page: p.page, limit: MEMBER_PAGE } }),
});
export type RosterRead = { kind: 'ok'; roster: Roster } | { kind: 'failed' };
/** `own`: the check of a send, which never waits for a connection. */
export async function readRosterAll(id: string, owner?: string, o?: { own?: boolean }): Promise<RosterRead> {
  const members: Member[] = [];
  const seen = new Set<string>();
  let unknown = 0;
  let total: number | null = null;
  for (let page = 1; page <= MEMBER_READ_MAX / MEMBER_PAGE; page++) {
    const got = await memberPageQ.readFresh({ id, page }, o).catch(() => null);
    const r = got ? membersFrom(got.data, owner) : null;
    // The first page failing reads nothing; a later one leaves what was read, never whole (no total).
    if (!r) return page === 1 ? { kind: 'failed' } : { kind: 'ok', roster: { members, unknown, total: null } };
    if (page === 1) total = r.total;
    else if (r.total !== total) total = null; // the list moved between pages: not whole
    for (const m of r.members) {
      const k = m.id || 'a:' + m.accountId;
      if (seen.has(k)) continue;
      seen.add(k);
      members.push(m);
    }
    unknown += r.unknown;
    if (r.members.length + r.unknown < MEMBER_PAGE || (total !== null && members.length + unknown >= total)) break;
  }
  return { kind: 'ok', roster: { members, unknown, total } };
}
export function useMembers(p: { id: string; owner?: string } | undefined, enabled: boolean) {
  return source.useQuery<Roster, { id: string; owner?: string }>('members', { id: p?.id ?? '', ...(p?.owner ? { owner: p.owner } : {}) }, { enabled: enabled && !!p?.id });
}

/** The caller's place on each project (the actions a level allows): 'owner' or 'unknown' with no read. A project
 *  shared with the caller takes its level from its member list, the same query as the Permissions column (one read
 *  serves both): the first MISSING_READS such projects read it; the rest only watch it, so a row the page shows (its
 *  Permissions column reads it) gets its level too, and no read goes out for rows nobody shows. The caller passes the
 *  rows shown now. A read that failed or is paused offline is 'unknown': today's actions. A read still out (the first,
 *  or a refresh of an older answer) is 'read' until it answers: no Rename or Delete from a level not yet known. */
export function useMyLevels(projects: readonly { id: string; owner?: string }[] | undefined, uid: string | null | undefined, enabled: boolean): Map<string, Mine> {
  const shared = (enabled ? projects ?? [] : []).filter((p) => sharedWithMe(p, uid));
  const key = (p: { id: string; owner?: string }) => ({ id: p.id, ...(p.owner ? { owner: p.owner } : {}) });
  const read = source.useQueries<Roster, { id: string; owner?: string }>('members', shared.slice(0, MISSING_READS).map(key));
  const watched = source.useQueries<Roster, { id: string; owner?: string }>('members', shared.slice(MISSING_READS).map(key), { enabled: false });
  const qs = [...read, ...watched];
  const m = new Map<string, Mine>();
  for (const p of projects ?? []) m.set(p.id, myLevel(p, null, uid));
  shared.forEach((p, i) => {
    const q = qs[i];
    // A level being read (its first read, a refresh of an older answer — a row shown again after a filter, while its
    // members were changed meanwhile — or a retry after a failed read) is not known yet: the least place (See) until
    // the read answers, so a level that may have been lowered never offers Rename or Delete from an old answer. Checked
    // before the error: a retry still out after a failure is a read in flight, not a settled failure.
    // The row's label (PeopleFact) keeps the last known level meanwhile; only the actions wait for a fresh answer.
    if (q?.isFetching) m.set(p.id, 'read');
    else if (!q || q.isError || q.fetchStatus === 'paused') m.set(p.id, 'unknown');
    else if (!q.isSuccess) m.set(p.id, 'read');
    else m.set(p.id, myLevel(p, q.data, uid));
  });
  return m;
}

export function useProjectsById(ids: readonly string[]) {
  return source.useQueries<Project, { id: string }>('projectOne', ids.slice(0, MISSING_READS).map((id) => ({ id })));
}

export function useRealms(): Realm[] | undefined {
  const v = useCoreRealms();
  return useMemo(() => v.rows?.map((r) => ({ id: r.id, name: 'text' in r.name ? r.name.text : r.name.kind, named: r.name.kind === 'alias', color: r.tint || 'blue', computers: r.computers })), [v.rows]);
}

/** The realm the top bar shows now ('all' or a realm id). */
export function useShownRealm(): string {
  return useCoreRealms().selected;
}

const HEX24 = /^[0-9a-f]{24}$/;

/** The realm a new computer (a create, a copy, one made from a snapshot) lands in: core sends it to a realm's API host,
 *  a token session's pinned realm (core/api.ts tokenRoute; a pin that is not a realm id is the base host), else the
 *  realm shown; undefined is the base host. That host adds its realm to the new computer (the API's own
 *  rule on a realm host). */
export function useHostRealm(): string | undefined {
  const { selected, pinned } = useCoreRealms();
  if (pinned !== null) return HEX24.test(pinned) ? pinned : undefined;
  return HEX24.test(selected) ? selected : undefined;
}

/** The realm a new computer's hold records (listMadeNew `realm`), read at the press: `hostRealm` (useHostRealm) when
 *  the page names a realm API domain, else 'all', as core then sends the change to the base host (hubApiBase), which
 *  adds no realm (a copy takes its source's realms there); 'all' too for the base host itself. */
export const pressRealm = (hostRealm: string | undefined): string => (hostRealm !== undefined && realmDomain() ? hostRealm : 'all');

export function useServers() {
  return source.useQuery<Server[]>('servers');
}

/**
 * Every server a computer may be placed on, for each picker that places one (Get a computer, Copy, a new computer from a
 * snapshot) and the list's plan filter: the servers list plus the server of each live paid subscription, with its size
 * and room read by its id (logic.ts placeServers). Undefined while the servers list, the subscriptions or a paid server's
 * own read has not answered, so no picker says "no server" or picks a default before the paid one is known. A failed
 * subscriptions read gives the servers list alone (an error when that list offers no server: unknown, not none), and a
 * failed own read a paid server of unknown size and room. `error`, `isPending`: the servers list's. `refetch` reads all
 * three again.
 */
export function usePlaceServers() {
  const shared = useSharedPlacement();
  const list = useServers();
  const subs = useSubscriptions();
  const subRows = subs.data?.items;
  // Subscriptions not known yet (no answer, no failure): wait for them.
  // A list being refreshed (a further page out) is not known either: a default picked from it could miss a paid server.
  const subsWait = (subRows === undefined && !subs.isError) || subs.data?.settling === true;
  const ids = useMemo(() => paidPlaceIds(list.data, subRows), [list.data, subRows]);
  const params = useMemo(() => ids.map((id) => ({ id })), [ids]);
  const own = source.useQueries<PlaceFacts | null, { id: string }>('placeFacts', params);
  const ownWait = own.some((r) => r.data === undefined && r.isPending);
  // A failed read (a failed refresh too) gives no size or room: its older answer may say full when it no longer is.
  const answers = useSameList(own.map((r) => (r.isError ? undefined : r.data)));
  const facts = useMemo(() => {
    const m = new Map<string, PlaceFacts>();
    ids.forEach((id, i) => {
      const f = answers[i];
      if (f) m.set(id, f);
    });
    return m;
  }, [ids, answers]);
  // A servers list that failed to read is no rows (its error still shows): a paid server proved by its own read is
  // still offered (a copy onto it keeps working). Only a list still being read is waited for.
  const listRows = list.data ?? (list.isError ? NO_SERVERS : undefined);
  const data = useMemo(() => {
    if (listRows === undefined || subsWait || ownWait) return undefined;
    const rows = placeServers(listRows, subRows, facts);
    // The last answer of the shared-placement read stays through a failed refresh (a blip never empties the list).
    if (!shared.data) return rows;
    const seen = new Set(rows.map(x => x.id));
    const extra = shared.data.rows.filter(x => !seen.has(x.id)).map(({ id, name }): Server => ({
      id, name, status: 'active', place: '', cpu: null, ram: null, disk: null, free: false, days: null, cap: null,
    }));
    return extra.length ? rows.concat(extra) : rows;
  }, [listRows, subsWait, ownWait, subRows, facts, shared.data]);
  // While a plan is being set up, its server is read again on a slow timer, so it is offered once ready, without a reload.
  const settingUp = (subRows ?? []).some((x) => x.state === 'provisioning');
  const refetchSubs = subs.refetch;
  const refetchSubsRef = useRef(refetchSubs);
  refetchSubsRef.current = refetchSubs;
  useEffect(() => {
    if (!settingUp) return;
    return joinSettingUpPoll(() => refetchSubsRef.current({ join: true }));
  }, [settingUp]);
  // A plan that becomes usable, or stops being so, while the page shows (set up, bought elsewhere, held), or one that
  // starts or stops being set up (bought, ready, or its set-up did not finish): the setup state is read again, so the
  // zero state follows (Get a computer, the plan being set up, or the free-server offer back).
  const usable = `${(subRows ?? []).filter((x) => paidPlaceable(x)).length}:${(subRows ?? []).filter((x) => paidSettingUp(x)).length}`;
  const usableSeen = useRef(usable);
  useEffect(() => {
    if (usable !== usableSeen.current) void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[q.queryKey.length - 1] === 'setup-state' });
    usableSeen.current = usable;
  }, [usable]);
  // One function for the page's life (a reload callback keeps it), reading the latest queries.
  const latest = useRef({ list, subs, own, shared });
  latest.current = { list, subs, own, shared };
  const refetch = useCallback(() => {
    const now = latest.current;
    return Promise.all([now.list.refetch(), ...(now.shared.isEnabled ? [now.shared.refetch()] : []), now.subs.refetch(), ...now.own.map((r) => r.refetch())]);
  }, []);
  // The subscriptions could not be read and the servers list offers nothing: whether a paid server is there is not
  // known, so the pickers say the servers could not be read, never "no server".
  // The same when the subscriptions read is not whole (a later page failed, the list may be cut, or a refresh of the
  // first page failed): a paid server on a page not read could be the one. Only an offered server settles it.
  const subsWhole = subRows !== undefined && !subs.isError && subs.data?.failed !== true && subs.data?.more !== true;
  const subsUnread = !subsWait && list.data !== undefined && !subsWhole && !(data ?? list.data ?? []).some((x) => (x.status === 'active' || !x.status) && !serverFull(x));
  return { data, isError: list.isError || subsUnread, error: list.error, isPending: list.isPending || (list.data !== undefined && data === undefined), refetch };
}

/** How long a read that placement waits for may take before it counts as failed (usePlaceServers falls back). */
const PLACE_READ_MS = 15_000;
/** How long a drawer that opens waits for the servers read again before it shows the ones already known: longer than the
 *  bounded subscriptions read above with core's slack, so a slow plan read is still waited for. Tests shorten it. */
export const placeWait = { ms: 21_000 };
/** No servers (one value, so a failed list read keeps its identity between renders). */
const NO_SERVERS: Server[] = [];
/** How often a plan being set up is read again while the page shows. */
export const SETTING_UP_MS = 15_000;
/** The one timer that reads a plan being set up again, shared by every part of the page that shows placement servers.
 *  Each part joins with its own read and leaves when it goes; one read is sent per tick (the first part's still
 *  there), and none while the last one has not answered: a slow answer is waited for, never cancelled by the next. */
const settingUpPoll: { readers: Set<() => Promise<unknown>>; timer: ReturnType<typeof setInterval> | undefined; busy: object | null } = { readers: new Set(), timer: undefined, busy: null };
export function joinSettingUpPoll(read: () => Promise<unknown>): () => void {
  const p = settingUpPoll;
  p.readers.add(read);
  p.timer ??= setInterval(() => {
    const first = p.readers.values().next().value;
    if (p.busy || !first) return;
    // The flag is this read's own: an older read that answers late never clears a newer one's.
    const mine = {};
    p.busy = mine;
    void Promise.resolve().then(first).catch(() => undefined).finally(() => { if (p.busy === mine) p.busy = null; });
  }, SETTING_UP_MS);
  return () => {
    p.readers.delete(read);
    if (p.readers.size === 0 && p.timer !== undefined) {
      clearInterval(p.timer);
      p.timer = undefined;
      p.busy = null;
    }
  };
}

/** The servers' AI use, read only while the Servers cards show it. */
export function useServersAi(enabled: boolean) {
  return source.useQuery<ServersAi>('aiUsage', undefined, { enabled });
}

/** The same array while its items are the same values (the further pages' answers keep their identity between renders;
 *  the list of them is new each render). */
function useSameList<T>(list: readonly T[]): readonly T[] {
  const [kept, setKept] = useState(list);
  const same = kept.length === list.length && kept.every((v, i) => v === list[i]);
  if (!same) setKept(list);
  return same ? kept : list;
}

/** One subscriptions read asks for the API's largest page; at most this many pages are read (an account has far fewer). */
const SUBS_PAGE = 200;
const SUBS_PAGES = 50;
/** One page as read: its rows, the total the API counts and the page size it used (its `limit`), each null when the
 *  answer leaves it out. */
interface SubsPage { items: Subscription[]; total: number | null; limit: number | null }

/** The subscriptions as the page holds them. `more`: the list may be cut (no total, a page failed, the page cap, or a
 *  total above the rows read). `settling`: a further page is still being read; the rows are the last whole read, kept so
 *  an open server panel stays open, and nothing absent from them is taken as gone. `failed`: a further page could not be
 *  read (Refresh reads it again). */
export interface SubsList { items: Subscription[]; more: boolean; settling: boolean; failed: boolean }

interface SubsBuilt { items: Subscription[]; more: boolean; failed: boolean }

/**
 * Every subscription: the first page, then the further pages its total names, stepped by the page size the API answered
 * with, read side by side. Until every page has answered once, the list is not known (undefined); after that, while a
 * new page is out, the last whole list stays (settling). A page whose read failed counts as not read (its older rows are
 * not shown as current), and leaves the list cut. `isError`: the first page failed (a failed refresh keeps the rows read
 * before). `error`: what a failed page answered, the first page's before a later one's. `refetch`: reads the first page again
 * and every page that failed.
 */
export function useSubscriptions(): { data: SubsList | undefined; isError: boolean; error: unknown; refetch: (o?: { join?: boolean }) => Promise<unknown> } {
  const first = source.useQuery<SubsPage, { offset: number }>('subscriptions', { offset: 0 });
  const page1 = first.data;
  // The API's page size (it may give fewer than asked), else as many as page 1 held.
  const step = page1 ? (page1.limit !== null && page1.limit > 0 ? page1.limit : page1.items.length) : 0;
  const total = page1?.total ?? null;
  const offsets = useMemo(() => {
    const o: { offset: number }[] = [];
    if (step > 0 && total !== null) for (let at = step; at < total && o.length < SUBS_PAGES - 1; at += step) o.push({ offset: at });
    return o;
  }, [step, total]);
  // The page cap stopped the walk before the total.
  const capped = total !== null && step > 0 && step * SUBS_PAGES < total;
  const rest = source.useQueries<SubsPage, { offset: number }>('subscriptions', offsets);
  const pages = useSameList(rest.map((r) => (r.isError ? undefined : r.data)));
  const settling = rest.some((r) => r.data === undefined && r.isPending);
  const failed = rest.some((r) => r.isError);
  const built = useMemo((): SubsBuilt | undefined => {
    if (!page1) return undefined;
    const seen = new Set<string>();
    const items: Subscription[] = [];
    let most = total ?? -1;
    for (const page of [page1, ...pages]) {
      if (page && page.total !== null) most = Math.max(most, page.total);
      for (const x of page?.items ?? []) {
        // A row that is not an object is one the read did not deliver (the total then says the list is cut).
        if (!x || typeof x !== 'object' || seen.has(x.id)) continue;
        seen.add(x.id);
        items.push(x);
      }
    }
    return { items, more: total === null || failed || capped || most > items.length, failed };
  }, [page1, pages, total, failed, capped]);
  const [kept, setKept] = useState<SubsBuilt | undefined>(undefined);
  if (!settling && built !== kept) setKept(built);
  const shown = settling ? kept : built;
  const data = useMemo((): SubsList | undefined => (shown ? { ...shown, more: shown.more || settling, settling } : undefined), [shown, settling]);
  // Every page again (a later page that answered before can be out of date too).
  // `join`: a read already under way is waited for, not cancelled and sent again (the timed read of a plan being set
  // up must never cut off a read the person is waiting on).
  const refetch = (o?: { join?: boolean }) => { const how = o?.join ? { cancelRefetch: false } : undefined; return Promise.all([first.refetch(how), ...rest.map((r) => r.refetch(how))]); };
  return { data, isError: first.isError, error: first.error ?? rest.find((r) => r.isError)?.error ?? null, refetch };
}

/** What this session may do: core's live token check (an account session may do everything). */
export function useCaps(): Caps {
  const granted = [
    useCan('computers.actions.start') && 'computers.actions.start',
    useCan('computers.actions.stop') && 'computers.actions.stop',
    useCan('computers.actions.restart') && 'computers.actions.restart',
    useCan('computers.update') && 'computers.update',
    useCan('computers.delete') && 'computers.delete',
    useCan('account') && 'account',
    useCan('computers.features.snapshots') && 'computers.features.snapshots',
  ].filter((x): x is string => x !== false);
  const key = granted.join('|');
  return useMemo(() => (granted.length === 7 ? 'all' : new Set(granted)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The computer the top bar shows (core's target). */
export function useCurrentComputerId(): string | undefined {
  return useCurrentComputer()?.container.id;
}


/** Bots working on the computer. Not wired: no route exists, so on a live page the read fails with not_wired and `data` stays undefined (the widget shows no count). Fixtures answer only in dev, shots and tests. */
export function useBotsHere(): number | undefined {
  return source.useQuery<number>('botsHere').data;
}

// A running computer's listeners and program counts (GET /computers/:id?runtime=...).
export function useRuntime(id: string | undefined, enabled: boolean) {
  const q = source.useQuery<Record<string, unknown>, { id: string }>('runtime', { id: id ?? '' }, { enabled: enabled && !!id });
  const data = useMemo<RuntimeInfo | undefined>(() => (enabled && id && q.data ? classifyRuntime(q.data[id] as never) : undefined), [q.data, id, enabled]);
  return { ...q, data };
}

/** Only show usage while enabled. The version check can share this same stats read. */
export function useUsage(id: string | undefined, enabled: boolean) {
  const q = source.useQuery<Record<string, Usage | null>, { id: string }>('usage', { id: id ?? '' }, { enabled: enabled && !!id });
  const data = enabled && id && q.data ? (q.data[id] ?? null) : undefined;
  return { ...q, data, isPending: enabled && q.isPending };
}

/** While the Overview shows usage (`open`): a CPU found high, but not yet often enough for the upgrade link, is read again
 *  by itself after CPU_REREAD_MS, at most twice per opened view and only while the Hub is in sight. A normal or missing
 *  figure ends it, and so does a failed read. `soon` is true while such a read is still to come: the version check, which
 *  reads the same address, waits for that one instead of adding its own (DetailView). */
export function useCpuReread(id: string, open: boolean, usage: ReturnType<typeof useUsage>, soon?: { current: boolean }): void {
  const left = useRef(0);
  useEffect(() => { left.current = open ? CPU_UPGRADE_READS - 1 : 0; }, [id, open]);
  const { refetch, dataUpdatedAt } = usage;
  const high = usage.data?.cpuHighReads ?? 0;
  const again = open && !usage.isError && !usage.isFetching && high > 0 && high < CPU_UPGRADE_READS;
  useEffect(() => {
    if (!again) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (left.current > 0 && hostEnv().visible()) timer = setTimeout(() => { left.current -= 1; void refetch(); }, CPU_REREAD_MS);
    };
    arm();
    if (soon) soon.current = left.current > 0;
    const off = hostEnv().onVisibilityChange(arm);
    return () => { off(); clearTimeout(timer); if (soon) soon.current = false; };
  }, [again, id, refetch, dataUpdatedAt, soon]);
}

/** Reuse the Overview and Programs answers in the same account, realm and computer scope.
 * These observers never start a read. A failed or paused read cannot supply a new sample. */
export function useLastUsage(c: Computer) {
  const q = source.useQuery<Record<string, Usage | null>, { id: string }>('usage', { id: c.id }, { enabled: false });
  return q.isSuccess && q.fetchStatus !== 'paused' && bucket(c.status) === 'running' ? q.data[c.id] : undefined;
}

export function useLastPrograms(c: Computer) {
  const q = source.useQuery<Record<string, Program[]>, Subject>('programs', subjectOf(c), { enabled: false });
  return q.isSuccess && q.fetchStatus !== 'paused' && bucket(c.status) === 'running' ? q.data[c.id] : undefined;
}

/** The programs as they were last read, and when, for a computer that is down now: said as "before", never as its state. Starts no read. */
export function useProgramsBefore(c: Computer): { programs: Program[]; at: number } | undefined {
  const q = source.useQuery<Record<string, Program[]>, Subject>('programs', subjectOf(c), { enabled: false });
  const programs = bucket(c.status) !== 'running' ? q.data?.[c.id] : undefined;
  return programs && { programs, at: q.dataUpdatedAt };
}

export function useAllUsage(enabled: boolean) {
  const q = source.useQuery<Record<string, Usage | null>>('usageAll', undefined, { enabled });
  return { ...q, data: enabled ? q.data : undefined };
}

export function usePrograms(c: { id: string; project_id: string; server_name?: string; server?: { name?: string } } | undefined, enabled: boolean) {
  const id = c?.id;
  const subject = c ? subjectOf(c as Parameters<typeof subjectOf>[0]) : { id: '', project: '', server: '' };
  const q = source.useQuery<Record<string, Program[]>, Subject>('programs', subject, { enabled: enabled && !!subject.id && !!subject.project && !!subject.server });
  return { ...q, data: enabled && id ? q.data?.[id] : undefined };
}

/** The programs as they were last read, by whichever part of the Hub; asks nothing itself. `at`: when that was, 0 for never. */
export function useProgramsKnown(c: Parameters<typeof subjectOf>[0]): { data: readonly Program[] | undefined; at: number } {
  const subject = subjectOf(c);
  const q = source.useQuery<Record<string, Program[]>, Subject>('programs', subject, { enabled: false });
  return { data: q.isError ? undefined : q.data?.[subject.id], at: q.dataUpdatedAt };
}

/** One session list read for the Desktop tab: the switcher's desktops (desktop 1 always), the desktops whose session
 *  is listed (null: not a list), the numbers something else holds, and each one's session (incarnation, null when not named). */
interface DesktopsRead { all: number[]; sessions: number[] | null; taken: number[]; incs: Record<number, string | null> }
function desktopsRead(raw: unknown): DesktopsRead {
  const sessions = desktopSessionsOf(raw);
  const incs: Record<number, string | null> = {};
  for (const d of sessions ?? []) {
    const sh = desktopShellOf(raw, d);
    incs[d] = sh?.listed ? sh.incarnation : null;
  }
  return { all: desktopsOf(raw), sessions, taken: desktopsTaken(raw), incs };
}

/** The desktops the computer's terminal program lists (desktop 1 always first), read only while the Desktop tab shows. */
export function useDesktops(c: { id: string; project_id: string; server_name?: string; server?: { name?: string } } | undefined, enabled: boolean) {
  const id = c?.id;
  const subject = c ? subjectOf(c as Parameters<typeof subjectOf>[0]) : { id: '', project: '', server: '' };
  const q = source.useQuery<Record<string, DesktopsRead>, Subject>('desktops', subject, { enabled: enabled && !!subject.id && !!subject.project && !!subject.server });
  const d = enabled && id ? q.data?.[id] : undefined;
  return { ...q, data: d?.all, sessions: d?.sessions ?? null, taken: d?.taken ?? [], incs: d?.incs ?? {} };
}

/** The environments the computer's terminal program lists for a desktop (null: not a list), read only while the
 *  Desktop tab shows. A program without the route answers 404: the tab then offers DESKTOP_ENVS_FALLBACK. */
export function useDesktopEnvs(c: { id: string; project_id: string; server_name?: string; server?: { name?: string } } | undefined, enabled: boolean) {
  const id = c?.id;
  const subject = c ? subjectOf(c as Parameters<typeof subjectOf>[0]) : { id: '', project: '', server: '' };
  const q = source.useQuery<Record<string, DesktopEnv[] | null>, Subject>('desktopEnvs', subject, { enabled: enabled && !!subject.id && !!subject.project && !!subject.server });
  return { ...q, data: enabled && id && q.data ? (q.data[id] ?? null) : undefined };
}

type OnComputer = Parameters<typeof subjectOf>[0];
/** The environment that really runs on each desktop, by the desktop's number: the computer's own process list says which, and each
 *  process which display it draws on. `every`: read again after so many ms (a desktop that is opening has none yet). */
export function useRunningEnvs(c: OnComputer, enabled: boolean, every: number | false): ReadonlyMap<number, string> {
  const subject = subjectOf(c);
  const on = enabled && !!subject.id && !!subject.project && !!subject.server;
  const q = source.useQuery<{ pid: number; env: string }[], Subject>('envSessions', subject, { enabled: on, refetchInterval: every });
  const rows = on && !q.isError ? q.data ?? [] : [];
  const each = source.useQueries<{ display: number | null }, Subject & { pid: number }>('envDisplay', rows.map((r) => ({ ...subject, pid: r.pid })), { enabled: on });
  const out = new Map<number, string>();
  rows.forEach((r, i) => {
    const at = each[i]?.data?.display;
    if (at != null) out.set(at - desktopDisplay(0), r.env);
  });
  return out;
}

/** The environments this computer does not have. One is missing only where its program is not found and another one's is: an answer
 *  that says "not found" to everything proves nothing. */
export function useMissingEnvs(c: OnComputer, enabled: boolean): ReadonlySet<string> {
  const subject = subjectOf(c);
  const ids = Object.keys(DESKTOP_ENV_PROGRAMS);
  const reads = source.useQueries<true, Subject & { program: string }>('envProgram', ids.map((id) => ({ ...subject, program: DESKTOP_ENV_PROGRAMS[id]!.start })), { enabled: enabled && !!subject.id && !!subject.project && !!subject.server });
  return new Set(reads.some((r) => r.data === true) ? ids.filter((_, i) => reads[i]?.data === undefined && reads[i]?.error?.status === 404) : []);
}

const desktopShellQ = defineQuery<unknown, unknown, Subject>(routes.desktopSessions, { input: (p) => ({ target: targetOf(p) }) });
/** Desktop N's session as the terminal program lists it now: a read sent by this call, never a cached answer or one
 *  already out (an earlier read of this kind, such as a check started before the Stop answered, may have left before
 *  it: it is cancelled first, never joined). Only a network answer that landed after this call began counts
 *  (readFresh: a cancelled read would otherwise resolve with the cached answer); 'unread' otherwise. */
export async function readDesktopShell(s: Subject, n: number): Promise<DesktopShell | 'unread'> {
  try {
    await queryClient.cancelQueries({ queryKey: desktopShellQ.key(s), exact: true });
    const r = await desktopShellQ.readFresh(s);
    return r ? (desktopShellOf(r.data, n) ?? 'unread') : 'unread';
  } catch {
    return 'unread';
  }
}
/** The hold core keeps for a send of Stop desktop's `lock` on this desktop whose answer was lost (undefined: none). */
export function heldDesktopSend(lock: 'computer.desktopStop' | 'computer.desktopEnd', id: string, n: number): string | undefined {
  return heldChanges(lock).find((h) => {
    const i = h.identity as { computer?: unknown; desktop?: unknown } | null;
    return !!i && i.computer === id && i.desktop === n && h.target?.container.id === id;
  })?.hold;
}
/** Whether a send of Stop desktop's `lock` on this desktop is out now, in this tab or another (sendingChanges,
 *  attributed rows only: an unattributed row names no desktop). */
export function sendingDesktopSend(lock: 'computer.desktopStop' | 'computer.desktopEnd', id: string, n: number): boolean {
  return sendingChanges(lock).some((h) => {
    const i = h.identity as { computer?: unknown; desktop?: unknown } | null;
    return h.attributed && !!i && i.computer === id && i.desktop === n && h.target?.container.id === id;
  });
}
/** Stop desktop's two changes (parts/Desktop.tsx). */
export const useDisplayStop = () => source.useMutation<unknown, Subject & { n: number }>('displayStop');
export const useDesktopEnd = () => source.useMutation<unknown, Subject & { n: number; incarnation: string }>('desktopEnd');

export { useAccessRules, useAccessScope };

/** A project's access rules, read only while enabled (never on a key session: projectPerms.logic.ts). `data` is
 *  this project's document; a refetch answers the keyed form (`x.data?.[id]`). */
/** A project's computers as its Computers tab shows them: the first 100 rows and the API's total. */
export function useProjectComputerList(p: { id: string } | undefined, enabled: boolean) {
  return source.useQuery<{ rows: ProjectComputer[]; total: number }, { id: string }>('projectComputerList', { id: p?.id ?? '' }, { enabled: enabled && !!p?.id });
}

export function useProjectRules(p: { id: string } | undefined, enabled: boolean) {
  const id = p?.id ?? '';
  const q = source.useQuery<Record<string, AccessRules>, { id: string }>('projectRules', { id }, { enabled: enabled && !!id });
  return { ...q, data: q.data?.[id] };
}

/** One project-rules write: the project, what was asked, the version it was made against and, for Only my IP
 *  or Private, the whole document (projectBodyFor). No project rules sends no body. */
export interface ProjectRulesWrite {
  pid: string;
  want: ProjectWant;
  from: number;
  body?: Record<string, unknown>;
}
// Declarations (hoisted): the change table above reads them when it is built.
function rulesLockKey(v: ProjectRulesWrite): { project: string } {
  return { project: v.pid };
}
function rulesIdentity(v: ProjectRulesWrite): Record<string, unknown> {
  return { project: v.pid, ...wantIdentity(v.want), from: v.from };
}
/** The variables that name a held project-rules write again (its Dismiss): they give the same lock key {project}. */
export const rulesVarsOf = (i: Record<string, unknown>): ProjectRulesWrite => ({ pid: String(i.project ?? ''), want: { kind: 'none' }, from: Number(i.from ?? 0) });
export const useSetProjectRules = () => noting(source.useMutation<unknown, ProjectRulesWrite>('projectRulesSet'), (v) => v.pid);
export const useClearProjectRules = () => noting(source.useMutation<unknown, ProjectRulesWrite>('projectRulesClear'), (v) => v.pid);

/** "Explain all my permissions" reads at most this many computers' rules (the snapshot names how many were left out). */
export const EXPLAIN_ALL_MAX = 20;

/** Several computers' access rules and project scopes (read only while enabled). */
export function useAccessMany(ids: readonly string[], enabled: boolean) {
  const params = ids.map((id) => ({ id }));
  return {
    rules: source.useQueries<Record<string, AccessRules | null>, { id: string }>('accessRules', params, { enabled }),
    scope: source.useQueries<Record<string, ProjectRules>, { id: string }>('accessScope', params, { enabled }),
  };
}

/** Re-reads the access rules and the project scope (the drawer opens on fresh answers, never on older ones). */
export const refreshAccess = () => source.invalidate(['accessRules', 'accessScope', 'accessOwn', 'accessEffective', 'projectRules']);

/** `reading`: no answer yet, and one is on its way.
 *  The rules that apply with the project's (parts/access.effective.ts), read while its project may have some. Only an answer
 *  about the same version of the computer's own rules counts: after a change it is read again, and until then there is none.
 *  `at`: when the own rules were read. A project's rules change without them, so each fresh read of those asks again.
 *  `since`: when the page opened. An answer kept from before says nothing of now. */
export function useAccessEffective(id: string | undefined, enabled: boolean, own: { version: number; at: number } | null, since = 0): { whole: Effective | null; reading: boolean } {
  const q = source.useQuery<Record<string, Effective | null>, { id: string }>('accessEffective', { id: id ?? '' }, { enabled: enabled && !!id && !!own });
  const { refetch, fetchStatus, dataUpdatedAt, errorUpdatedAt } = q;
  const asked = useRef(0);
  const at = own?.at ?? 0;
  useEffect(() => {
    if (!enabled || !id || !at || asked.current === at || fetchStatus !== 'idle' || Math.max(dataUpdatedAt, errorUpdatedAt) >= at) return;
    asked.current = at;
    void refetch();
  }, [enabled, id, at, fetchStatus, dataUpdatedAt, errorUpdatedAt, refetch]);
  const got = enabled && id && own && !q.isError && fetchStatus !== 'paused' ? q.data?.[id] : null;
  const whole = got && dataUpdatedAt >= since && got.rules.version === own?.version ? got : null;
  // Rules of the project on their way: asked again by themselves until they hold, slower once that takes long. An answer
  // that fails in between ends nothing.
  const waits = enabled && !!own && !!id && q.data?.[id]?.state === 'way';
  const waitsFrom = useRef(0);
  useEffect(() => {
    if (!waits) { waitsFrom.current = 0; return; }
    waitsFrom.current ||= Date.now();
    if (fetchStatus !== 'idle') return;
    const again = setTimeout(() => void refetch(), onWayPollMs(waitsFrom.current));
    return () => clearTimeout(again);
  }, [waits, fetchStatus, dataUpdatedAt, errorUpdatedAt, refetch]);
  // Asked again after a read that failed is not "reading": what the page says without the answer stays, also while the own
  // rules are read again and again. Only another version of those starts anew.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- when this version was first read, not each time it is read
  const first = useMemo(() => at, [id, own?.version]);
  return { whole, reading: enabled && !!own && !whole && fetchStatus === 'fetching' && Math.max(dataUpdatedAt, errorUpdatedAt) < Math.max(first, since) };
}

/** Replaces the computer's access rules with one of the drawer's three documents (never resent: a lost answer is
 *  read back). */
export const useSetAccess = () => noting(source.useMutation<unknown, AccessWrite>('access'), (v) => v.id);

/** Whether the computer keeps rules of its own, read only while enabled. */
export function useAccessOwn(id: string | undefined, enabled: boolean) {
  const q = source.useQuery<Record<string, OwnState | undefined>, { id: string }>('accessOwn', { id: id ?? '' }, { enabled: enabled && !!id });
  return { ...q, data: enabled && id && q.data ? (q.data[id] ?? 'unknown') : undefined };
}

/** Removes the computer's own rules so it follows only its project's (never resent: a lost answer is read back). */
export const useClearAccess = () => noting(source.useMutation<unknown, ClearWrite>('accessClear'), (v) => v.id);

/** The five step changes of "Only people or keys I pick", by the step each sends (access.picked.ts stepKey). */
const stepOf = (v: StepWrite): string => v.id;
export function useAccessSteps() {
  return {
    accessPerson: noting(source.useMutation<AccessRules | null, StepWrite>('accessPerson'), stepOf),
    accessKey: noting(source.useMutation<AccessRules | null, StepWrite>('accessKey'), stepOf),
    accessGrant: noting(source.useMutation<AccessRules | null, StepWrite>('accessGrant'), stepOf),
    accessDeny: noting(source.useMutation<AccessRules | null, StepWrite>('accessDeny'), stepOf),
    accessDrop: noting(source.useMutation<AccessRules | null, StepWrite>('accessDrop'), stepOf),
  };
}

/** The caller's address as the Hoody API sees it, read only while "Only my IP" is picked. */
export function useMyIp(enabled: boolean) {
  return source.useQuery<IpDetails | null>('myIp', undefined, { enabled });
}

/** The custom domains of one alias and their HTTPS state; read only while `alias` is set (the domain drawer is open). */
export function useCustomDomains(alias: string | null) {
  return source.useQuery<CustomDomainRow[], { alias: string }>('customDomains', { alias: alias ?? '' }, { enabled: !!alias });
}

export function useAliases(id: string | undefined) {
  const q = source.useQuery<Record<string, Alias[]>, { id: string }>('aliases', { id: id ?? '' }, { enabled: !!id });
  return { ...q, data: id ? (q.data?.[id] ?? []) : undefined };
}

export type ZeroKind = 'unavailable' | 'replacing' | 'owned' | 'paidReserved' | 'provisioning' | 'empty' | 'unknown' | 'invite' | 'waiting' | 'capacity' | 'mailbox' | 'review' | 'reviewDenied' | 'held' | 'heldClaim' | 'emailChange' | 'expired' | 'reinstalled' | 'paidSetup'
  | 'checkWaiting' | 'checkRequired' | 'checkAhead' | 'checkPhone' | 'checkPassed' | 'checkReview' | 'checkRefused';
/** The free-server check states whose next step is the check itself (done in a web browser; Home starts it there). */
export const ZERO_STARTABLE: readonly ZeroKind[] = ['checkRequired', 'checkAhead', 'checkPhone'];
/** The zero state: what the account can do when it has no computer yet, from core's setup read.
 *  'provisioning' ("being prepared") only with positive evidence: this browser's computer create in the realm shown
 *  still out (sendingChanges, attributed rows only) or held with its outcome unknown (heldChanges, attributed rows
 *  only: a sender and an identity; `held` then, so the page offers the create's check in its drawer), or a server
 *  answer that says so (none today). A held row without them (an older record converted with metadata made from
 *  its scope) proves no create of this browser and the drawer cannot show it: 'unknown' (its lock still holds).
 *  A token session never reads the setup state (can('account') false): without evidence it is 'empty' (Create
 *  follows its caps). A failed setup read is 'unknown' even over an earlier answer still cached. 'empty': no computer and no such evidence (create offer; accountComputers for the import
 *  offer). 'unknown': the setup read failed: "we couldn't check", never "being prepared". undefined while the
 *  first read is out. 'review' / 'reviewDenied': the free server is given after a review (pending / declined); 'held' /
 *  'heldClaim': it is on hold for a while after sign-up (waiting / it can be claimed now: Home claims it); 'emailChange': it waits on a
 *  recent email change; 'checkWaiting' … 'checkRefused': the free-server check (its states as Home names them; Home
 *  starts the check). Home holds what each can do. 'paidSetup': a paid plan was bought and is still being set up (core
 *  reads it again by itself, and so does this page's placement read: usePlaceServers), never a free-server reason. `room` ('reinstalled' only): core's read of the server list (core reinstalledOffers says what
 *  it offers). `reserved`: a new machine is reserved and not there yet; `reservedUnread`: the reservations could not be read, so one may be. `unclaimed`: the held creates that record no sender (core nobodysHeld), the way out of that
 *  'unknown': the person's warned Dismiss frees them (useCreate().dismissHeld), nothing else does. `releaseAt`
 *  ('held' only): when the hold ends, when the answer says. `error` ('unknown' only): the failed setup read (its Details). */
export function useZeroState(): { kind: ZeroKind | undefined; preparing?: boolean; reserved?: boolean; reservedUnread?: boolean; held: boolean; unclaimed: readonly HeldRow[]; accountComputers: boolean | null; blocked: 'full' | 'renew' | undefined; room: SetupRoom | null; releaseAt: string | null; error: HubError | null; refetch: () => Promise<unknown>; isFetching: boolean } {
  const setup = useSetupState();
  const account = useCan('account');
  const realm = useShownRealm();
  useChangesVersion();
  const sending = sendingChanges('computer.create', { realm }).some((r) => r.attributed);
  const holds = sending ? [] : heldChanges('computer.create', { realm });
  const held = holds.some((h) => h.by !== undefined && h.identity !== null && h.identity !== undefined);
  const unclaimed = sending || held ? [] : nobodysHeld('computer.create', { realm });
  const d = setup.data;
  const kind: ZeroKind | undefined = sending || held ? 'provisioning'
    : holds.length > 0 ? 'unknown'
    : !account ? 'empty'
    : setup.isError ? 'unknown'
    : !d ? undefined
    : d.kind === 'review' && d.denied ? 'reviewDenied'
    : serverStep(d) === 'claim' ? 'heldClaim'
    : d.kind === 'checkRequired' && d.ahead ? 'checkAhead'
    : d.kind;
  return { kind, preparing: d?.preparing, reserved: d?.reserved, reservedUnread: d?.reservedUnread, held, unclaimed, accountComputers: d?.kind === 'empty' ? (d.accountComputers ?? null) : null, blocked: kind === 'empty' ? d?.blocked : undefined, room: d?.kind === 'reinstalled' || d?.kind === 'owned' ? (d.room ?? null) : null,
    releaseAt: kind === 'held' ? (d?.releaseAt ?? null) : null, error: kind === 'unknown' && setup.isError ? setup.error : null, refetch: setup.refetch, isFetching: setup.isFetching };
}

// ── changes: each resolves with a change outcome, never retries, never resends ──────────────

/** Core's one lifecycle change: its lock and its proof (the containers list shows the target state) are shared with every page. */
/** Whether this page sent a held change of a shared lock ('self'), another page did ('other'), or core cannot
 *  tell (undefined: recorded before core named senders). `key` is this page's change (its coreSource key). */
export const heldBy = (key: string, h: HeldChange): 'self' | 'other' | undefined => source.heldBy(key, h);
/** The shared lifecycle change, sent as this page (Home, Board and Bots mount it as theirs). */
export const useLifecycle = () => computerLifecycle.use({ page: 'computers' });
export const useRename = () => source.useMutation<unknown, { id: string; name: string }>('rename');
export const useSetColour = () => source.useMutation<unknown, { id: string; color: string }>('setColour');
/** `expected`: the computer's realms as read right before the send (the API's precondition; never part of the lock key
 *  or the proof). A hold resumed after a reload carries none. */
export const useSetRealms = () => source.useMutation<unknown, { id: string; realmIds: string[]; expected?: string[] }>('setRealms');
const computerReadQ = defineQuery<unknown, unknown, { id: string }>(routes.read, { input: (p) => ({ params: { id: p.id } }) });
/** A computer's realms, read fresh on the base host (every realm): core's readFresh, a network answer that landed
 *  after the call began (one already out is joined only while no change went pending since). Null when the read
 *  did not answer, or its realm_ids is not a list of ids (never filtered into a smaller list that could pass as proof);
 *  a repeated id counts once. */
export async function readRealmIds(id: string, o: { own?: boolean } = {}): Promise<string[] | null> {
  // `own` (Save's check): a request sent after the press, never one an earlier opening of the drawer left out.
  const got = await computerReadQ.readFresh({ id }, o).catch(() => null);
  // Only this computer's own row: an answer naming another computer (or none) is no baseline for it.
  const row = obj(obj(got?.data)?.data);
  if (row?.id !== id) return null;
  return realmSetOf(row.realm_ids);
}
export const useSetSshKey = () => source.useMutation<unknown, { id: string; key: string | null }>('sshKey');
export const useCreateProject = () => source.useMutation<unknown, { name: string; color: string; before?: readonly string[]; realm?: string }>('projectCreate');
/** A project's new name, its new colour, or both: one left out is not sent and stays as it is. */
export interface ProjectEdit { id: string; name?: string; color?: string }
export const useUpdateProject = () => source.useMutation<unknown, ProjectEdit>('projectUpdate');
export const useRemoveProject = () => source.useMutation<unknown, { id: string }>('projectRemove');

// Both delete reads (count and check) are bounded: they run one after another, so one that never answers must
// not hold up every later count or check. A read that timed out proves nothing (null).
export const PROJECT_READ_MS = 10_000;
const projectComputersQ = defineQuery<unknown, unknown, { id: string }>(routes.projectComputers, {
  input: (p) => ({ params: { pid: p.id }, query: { page: '1', limit: '1', include_expired: 'true', include_deleting: 'true' }, timeoutMs: PROJECT_READ_MS }),
});
// Counts run one after another: each is a request of its own (the count just before sending must be read after the
// press), which would end one still out, so each waits for the one before it. Without a connection the answer is null at
// once: a count that waited for it would let the delete go by itself later.
let counting: Promise<unknown> = Promise.resolve();
/** How many computers the project has, counted by the API account-wide (every realm; expired and deleting ones
 *  too: the API refuses the delete while any is there); null when the answer does not say. Reads only. */
export async function countProjectComputers(id: string): Promise<number | null> {
  try {
    const mine = counting.catch(() => undefined).then(() => projectComputersQ.readFresh({ id }, { own: true }));
    counting = mine;
    const d = obj(obj((await mine)?.data)?.data);
    const total = num(obj(d?.pagination)?.total);
    return total !== null && total >= 0 ? total : null;
  } catch {
    return null;
  }
}
// The project's computers for a project-rules confirm (read for the owner's confirm only): the first
// 100 (the API's page maximum; the confirm counts only "the computers shown"), expired and deleting ones too.
const projectComputersListQ = defineQuery<unknown, unknown, { id: string }>(routes.projectComputers, {
  input: (p) => ({ params: { pid: p.id }, query: { page: '1', limit: '100', include_expired: 'true', include_deleting: 'true' }, timeoutMs: PROJECT_READ_MS }),
});
// Each press's list read is its own request: a fresh read joins one already out, which may have gone before this press
// (a closed drawer's), so each waits for the one before it, as projectGone's reads do.
let listing: Promise<unknown> = Promise.resolve();
/** The project's computers as the API lists them now, each with what says whether it keeps rules of its own
 *  (proxy_permissions_computer_state, else its scope: projectPerms.logic.ts ownOf); null when the read did not answer
 *  or the answer has no list (never "no computers"). A request sent by this call, after any earlier one ended. */
export async function readProjectComputers(id: string): Promise<{ proxy_permissions_scope?: string; proxy_permissions_computer_state?: string }[] | null> {
  const mine = listing.catch(() => undefined).then(() => projectComputersListQ.readFresh({ id }));
  listing = mine;
  const got = await mine.catch(() => null);
  const rows = obj(obj(got?.data)?.data)?.computers;
  if (!Array.isArray(rows)) return null;
  return rows.map((r) => {
    const x = obj(r);
    const scope = str(x?.proxy_permissions_scope);
    const st = str(x?.proxy_permissions_computer_state);
    return { ...(scope ? { proxy_permissions_scope: scope } : {}), ...(st ? { proxy_permissions_computer_state: st } : {}) };
  });
}
const projectQ = defineQuery<unknown, unknown, { id: string }>(routes.project, { input: (p) => ({ params: { pid: p.id }, timeoutMs: PROJECT_READ_MS }) });
// Reads run one after another, as counts do: a fetch would join a read already in flight, which went out before
// this check began (before a later send it is asked about), so each waits for the one before it.
let reading: Promise<unknown> = Promise.resolve();
/** Whether the project is gone, read fresh on the base host (every realm): true only on its 404, false while it
 *  is there, null when the read did not answer (proves nothing). Reads only. */
export async function projectGone(id: string): Promise<boolean | null> {
  try {
    const mine = reading.catch(() => undefined).then(() => projectQ.fetch({ id }));
    reading = mine;
    await mine;
    return false;
  } catch (e) {
    return (e as { status?: unknown } | null)?.status === 404 ? true : null;
  }
}
// The same bounded, one-after-another reads as projectGone's, for a computer.
const computerGoneQ = defineQuery<unknown, unknown, { id: string }>(routes.read, { input: (p) => ({ params: { id: p.id }, timeoutMs: PROJECT_READ_MS }) });
let readingComputer: Promise<unknown> = Promise.resolve();
/** Whether the computer is gone, read fresh on the base host (every realm): true only on its 404, false while it is
 *  there, null when the read did not answer (proves nothing). Reads only. The proof of every delete (live or expired). */
export async function computerGone(id: string): Promise<boolean | null> {
  try {
    const mine = readingComputer.catch(() => undefined).then(() => computerGoneQ.fetch({ id }));
    readingComputer = mine;
    await mine;
    return false;
  } catch (e) {
    return (e as { status?: unknown } | null)?.status === 404 ? true : null;
  }
}
/** A copy's variables: the source computer (`id`), the name, the target project and server (sent, and kept in
 *  the held change's identity as `server`), whether it takes over the firewall and network rules (`rules`: always sent,
 *  as the API leaves both behind unless asked), and, never sent, `before` (every id the page's list showed at the press:
 *  pressBefore) and `realm` (the realm it is sent under, 'all' for the base host), as a create's
 *  (CreateVars). */
export type CopyVars = { id: string; name: string; project: string; server: string; rules: CopyRulesPicked; before?: readonly string[]; realm?: string };
export const useCopy = () => source.useMutation<unknown, CopyVars>('copy');
export const useRemove = () => source.useMutation<unknown, { id: string }>('remove');
export const useRemoveExpired = () => source.useMutation<unknown, { id: string }>('removeExpired');
/** A create's variables: the project, the body sent, `before`, every id the page's list showed at the press
 *  (pressBefore), and `realm`, the realm it is sent under ('all' for the base host). `before` and `realm` are
 *  never sent; they are kept in the held change's identity, the read-back's proof, with the body's `server_id` as
 *  `server`. */
export type CreateVars = { project: string; body: Record<string, unknown>; before?: readonly string[]; realm?: string };
export const useCreate = () => source.useMutation<unknown, CreateVars>('create');
/** One run: the command and the folder it runs in (absolute). */
export type RunVars = Subject & { command: string; cwd: string };
export const useRunCommand = () => source.useMutation<CommandResult, RunVars>('run');
type RestartReceipt = { success?: boolean; state?: string | null; outcome?: string | null };
/** A restart's receipt (the daemon's RestartAnswer): only `completed` with `restarted` applied; `completed` with
 *  `failed` stopped a target that did not start again; anything else proves nothing. */
export function restartVerdict(r: RestartReceipt | null | undefined): 'completed' | 'failed' | 'unknown' {
  if (!r || r.state !== 'completed') return 'unknown';
  return r.outcome === 'restarted' ? 'completed' : r.outcome === 'failed' ? 'failed' : 'unknown';
}
/** The key of a restart held under the shared lock (Programs or this tab sent it) for this program and computer:
 *  null when one is held without a key, undefined when none is held. */
export function heldRestartKey(v: Subject & { program: string; port?: number; range?: boolean }): string | null | undefined {
  const want = JSON.stringify(progOp('restart')(v).identity);
  const h = heldChanges(programLock.restart).find((c) => JSON.stringify(c.identity) === want && c.target?.container.id === v.id && c.target?.project.id === v.project);
  return h ? h.key : undefined;
}
const restartReceiptQ = defineQuery<RestartReceipt, RestartReceipt, { s: Subject; program: string; key: string }>(routes.programRestartReceipt, {
  input: (p) => ({ target: targetOf(p.s), params: { id: p.program }, query: { key: p.key } }),
});
/** Reads a restart's receipt on its own computer (reads only, never resends): 'completed' | 'failed' | 'unknown'. */
export async function readRestartReceipt(v: Subject & { program: string }, key: string): Promise<'completed' | 'failed' | 'unknown'> {
  try {
    return restartVerdict(await restartReceiptQ.fetch({ s: { id: v.id, project: v.project, server: v.server }, program: v.program, key }));
  } catch {
    return 'unknown';
  }
}
/** One hook per action (each its own route); `mutateAsync` picks by `act`. Every one is a single, never-resent request. */
export function useProgramAction() {
  const m = {
    start: source.useMutation<unknown, PV>('programStart'),
    stop: source.useMutation<unknown, PV>('programStop'),
    restart: source.useMutation<unknown, PV>('programRestart'),
    boot: source.useMutation<unknown, PV>('programBoot'),
  };
  return {
    mutateAsync: (v: PV & { act: keyof typeof m }) => m[v.act].mutateAsync(v),
    /** Reads the programs back (nothing is sent) for this action's held change. With `hold` (the send a row shows)
     *  only that send is judged and freed, never another pending send of the action. A restart declares no read:
     *  only its receipt proves it, so this is false for it. */
    // Without the shown send's token nothing is read back or judged (false): a bare read-back would judge every
    // pending send of the action, other rows' included.
    readBack: (a: keyof typeof m, hold?: string): Promise<boolean> => (hold !== undefined && hold !== '' ? m[a].readBack({ hold }) : Promise.resolve(false)),
    /** The hold of the send of these variables held now (core's token for that one send), or undefined. */
    holdOf: (v: PV, a: keyof typeof m): Promise<string | undefined> => m[a].holdOf(v),
    /** Proven applied (a completed receipt): lock and key go, so the next press is a new request. `hold` is the
     *  send the proof concerns, captured before the receipt was read; a later send of it is left held. True when
     *  it freed that send. */
    complete: (v: PV, a: keyof typeof m, hold: string): Promise<boolean> => m[a].complete(v, hold),
    discard: (v: PV, a: keyof typeof m, hold: string): Promise<boolean> => m[a].discard(v, hold),
    /** The person's warned Dismiss of a held press ("may have gone through"): frees only the `hold` shown. */
    dismiss: (v: PV, a: keyof typeof m, hold: string): Promise<boolean> => m[a].dismiss(v, hold),
    receipt: readRestartReceipt,
    heldKey: heldRestartKey,
    heldBy: programHeldBy,
    /** Another page holds these variables' change: then a dismiss or settle here frees nothing (core). */
    heldByOther: (v: PV, a: keyof typeof m): Promise<unknown> => m[a].heldByOther(v),
  };
}
const PROGRAM_KEY: Readonly<Record<ProgramAct, string>> = { start: 'programStart', stop: 'programStop', restart: 'programRestart', boot: 'programBoot' };
/** Who sent a held program change (core's sender per action): 'self' this page, 'other' another page. One
 *  function for the page's life, so what is held is worked out again only when core's holds change. */
function programHeldBy(a: ProgramAct, h: HeldChange): 'self' | 'other' | undefined {
  return source.heldBy(PROGRAM_KEY[a], h);
}
export const useCreateAlias = () => source.useMutation<Alias, { id: string; port: number; name: string; before?: readonly string[] }>('aliasCreate');
export const useRemoveAlias = () => source.useMutation<unknown, { id: string; alias: string }>('aliasRemove');
/** An alias edit: `id` the computer, `alias` the alias id, then only what changes (`name`, `port`). */
export interface EditAliasVars { id: string; alias: string; name?: string; port?: number }
export const useEditAlias = () => source.useMutation<unknown, EditAliasVars>('aliasEdit');
export const useRedeem = () => source.useMutation<unknown, { code: string }>('redeem');
