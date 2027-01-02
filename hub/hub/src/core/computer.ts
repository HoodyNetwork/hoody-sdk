// computer.ts: the current computer, the one the top bar shows and every computer-scoped page acts on.
//
// Contract, in plain words:
//   - The choice is this browser's, per account: the id is remembered under hub_active_computer:<account>
//     (removed at sign-out). Choosing sends nothing, so there is no request outcome: it moves the core target
//     (setTarget; queries keyed by the computer read again) and remembers the id. chooseComputer answers false
//     when the browser refused to remember it (the choice still holds for this page).
//   - chooseNoComputer(): the person chose none. It clears the target and remembers the choice as NO_COMPUTER
//     ('*', never a computer id), so no list answer picks one for them until they choose a computer again.
//   - computerChoiceRev(): moves on every choice a person makes (chooseComputer without `auto`, chooseNoComputer),
//     never on the shell's own picks ({ auto: true }) or a drop. A flow that acts later for the person (a new
//     computer selected once its create is proved) captures it at the press and acts only while it is unchanged,
//     so a person's pick in between (X, then All computers, ending where it started) always wins.
//   - noComputerChosen(): the remembered choice is NO_COMPUTER (the person chose All computers).
//   - dropComputer(): a target the selected realm's list does not hold is dropped, not forgotten. It clears the
//     target and keeps the remembered choice, so the next list answer picks again (the remembered computer when
//     that list holds it). No bump, no notice: the target change alone re-keys computer-scoped reads.
//   - pickComputer(list): the one pick rule, applied at every list answer before a view reads it. The list is
//     the selected realm's rows (filterRows). The remembered computer while the list still has it, even stopped;
//     else the first running one; else the first starting one (a new account's first computer); else the first
//     that needs attention (failed), so its owner lands on "did not start" with Retry. Stopped and paused
//     computers are never picked on their own: with nothing else the answer is null ("Pick a computer").
//     A remembered NO_COMPUTER answers null whatever the list holds.
//   - useCurrentComputer(): the core target (null when none).
//   - noteComputerRows(account, rows): a current, successful read of the account's computers (the shell's list). Its rows
//     are the routing evidence (routing.ts), and the current target follows its own row's routing node: a row naming
//     another server moves the target to it, a row withholding it leaves the target with no server (no address, nothing
//     sent), a row naming it again gives it back. No choice moves (computerChoiceRev, the remembered id) and nothing else
//     of the target changes; a read that does not hold the target's row changes nothing.
//   - containerRowOf(raw, realms): one computer as every list of computers shows it
//     (ContainerTable), or null when raw is not a computer row (no non-empty string id and name). Only it builds a
//     ContainerRowView (a brand on the type), so a list cannot show a hand-made row. It shows only what the answer
//     carries: anything it cannot prove is 'unknown' (state, realms, image, region) or absent (color, project, sshHost,
//     createdAt). A missing or non-string status is 'unknown', never 'stopped'. realm_ids absent or not a list of realm
//     ids is 'unknown'; [] is proven none. A realm's name and colour come from core's realm list when it holds the
//     realm, else its short id and the default colour (the realm list itself may still be loading: null). createdAt
//     is kept only for a valid ISO 8601 date-time. Invalid calendar fields never roll into the next month.
//     Field names are the published ones: the image is computer_image (read by imageWords; there is no `image` on
//     the wire) and the project is project_alias (null when the project is outside the realm: absent here).
//   - imageWords(raw): an image name as people read it. A known distribution (debian, ubuntu, alpine, fedora, rocky,
//     alma, arch, centos; image-server spellings such as rockylinux, almalinux, archlinux, centos-stream, an `images:` remote
//     prefix, and the API's `debian-13` shorthand) with a numeric version (13, 24.04, 3.20) reads "Debian 13"; a bare
//     name reads "Debian". Anything else, a known name with a part that is not such a version included (a codename,
//     a custom alias such as `debian-13backup` or `debian/13/custom-x`), is the raw string with no distro: the
//     distro is named, and its mark shown, only when the whole name is proved. Not a non-empty string = undefined
//     (not known). `raw` is always the string as given, for a tooltip.
import { snapshot, subscribe, setTarget, type Target } from './ctx';
import { serverDisplay, computerPresentation } from './server-display';
import { routingNode } from './hosts';
import { noteRoutingRows } from './routing';
import { localSetting } from './prefs';
import { displayName, filterRows, noteComputerRealms, rowRealmsKnown, tint } from './realm';
import { isRealmId } from './realm-id';
import type { RealmRow } from './realms';
import { defineRoute } from './routes';
import { isoTime } from './shape';
import { useSyncExternalStore } from 'react';

export interface ComputerRow {
  readonly id: string;
  readonly project_id?: string;
  readonly status?: unknown;
  readonly server_name?: string;
  readonly realm_ids?: readonly string[];
}

export type ComputerState = 'running' | 'stopped' | 'starting' | 'attention';

/** How a computer is addressed in a URL and a link: its name and the last four characters of its id, never the
 *  full id (the Computers page's handle; Home, Guide and Bots link with it). */
export function computerHandle(c: { id: string; name: string }): string {
  return `${c.name}.${c.id.slice(-4)}`;
}

/** How a link names ONE computer for certain: its name and the last twelve characters of its id, still never the full id.
 *  Two computers can have the same computerHandle (one recreated under its name), never the same of this. Links to a
 *  computer's page, its logs, its schedules and its Bots carry it; what reads them takes a computerHandle too. */
export function computerSel(c: { id: string; name: string }): string {
  return `${c.name}.${c.id.slice(-12)}`;
}
/** The computerHandle of a computerSel, for the addresses that take only that (a script's key, a Board tile). */
export function handleOfSel(sel: string): string {
  const dot = sel.lastIndexOf('.');
  return dot < 1 ? sel : `${sel.slice(0, dot)}.${sel.slice(dot + 1).slice(-4)}`;
}
/** Whether a link's text can name one computer only (computerSel): a computerHandle, four characters after the dot, may name two. */
export const namesOneComputer = (sel: string): boolean => sel.lastIndexOf('.') > 0 && sel.length - sel.lastIndexOf('.') - 1 > 4;

/** The listed computers a computerHandle or a computerSel names. A computerSel goes by its end alone: a rename since the link was
 *  made changes nothing. Any other text (empty, no name before the dot, a whole id or another part of one) names none. */
export function computersByHandle<T extends { id: string; name: string }>(list: readonly T[], handle: string | null | undefined): T[] {
  if (!handle) return [];
  const dot = handle.lastIndexOf('.');
  const name = handle.slice(0, dot), tail = handle.slice(dot + 1);
  if (dot < 1) return [];
  return list.filter((c) => (namesOneComputer(handle) ? c.id.slice(-12) === tail : c.id.length >= 4 && c.id.slice(-4) === tail && c.name === name));
}
/** The one listed computer with this handle, only while no other listed computer has it (say a computer recreated under
 *  the same name): a handle two computers share names neither, so nothing opens, reads or changes the wrong one. */
export function computerByHandle<T extends { id: string; name: string }>(list: readonly T[], handle: string | null | undefined): T | undefined {
  const hits = computersByHandle(list, handle);
  return hits.length === 1 ? hits[0] : undefined;
}

/** Where a computer's page is in the Hub, by its computerSel (an older link has its computerHandle): the one builder, so kit parts and pages/computers/links.ts agree. */
export const computerHref = (handle: string): string => `/computers?sel=${encodeURIComponent(handle)}`;

/** A status word as the API sent it, lower case; anything that is not a string is no status (never coerced: an array or
 *  an object is not a state word). */
const statusWord = (s: unknown): string => (typeof s === 'string' ? s.toLowerCase() : '');

/** A computer's status in four buckets (paused counts as stopped). */
export function computerState(s: unknown): ComputerState {
  const v = statusWord(s);
  if (v === 'running') return 'running';
  if (v === 'stopped' || v === 'paused') return 'stopped';
  return /^(starting|creating|claiming|copying|provisioning|restarting|pending)$/.test(v) ? 'starting' : 'attention';
}

/** The state a computer's card shows, in the words the Computers page draws: unlike `computerState` (selection and the
 *  coarse lifecycle), paused and failed keep their own word, and a computer being deleted or on a reinstalled host has one. */
export type ComputerDisplayState = 'running' | 'stopped' | 'paused' | 'failed' | 'starting' | 'gone' | 'reinstalled' | 'attention';

/** The status words of the API folded into the display states; an unknown or malformed status needs attention. */
export function computerDisplayState(status: unknown): ComputerDisplayState {
  const s = statusWord(status);
  if (s === 'running' || s === 'stopped' || s === 'paused' || s === 'failed') return s;
  if (/^(creating|copying|claiming|starting|provisioning|restarting|pending)$/.test(s)) return 'starting';
  if (s === 'deleting' || s === 'deleted') return 'gone';
  // The server it ran on was reinstalled: its files are gone and nothing can run it again (only Delete is left).
  if (s === 'host_reinstalled') return 'reinstalled';
  return 'attention';
}

/** Whether a status says the computer is being made and has never run yet. Starting and restarting do not: a stopped computer
 *  of an old account passes through them too. */
export function computerBeingMade(status: unknown): boolean {
  return /^(creating|claiming|copying|provisioning|pending)$/.test(statusWord(status));
}

/** How a computer stands for a page that needs it running: its display state, or expired. When the server a computer
 *  runs on ends, the API writes the status `stopped` and marks the row `server_expired`: only that mark tells it from a
 *  computer somebody stopped, and nothing can start it again. */
export type ComputerStanding = ComputerDisplayState | 'expired';
export function computerStanding(row: { readonly status?: unknown; readonly server_expired?: unknown }): ComputerStanding {
  const s = computerDisplayState(row.status);
  return row.server_expired === true && s !== 'gone' && s !== 'reinstalled' ? 'expired' : s;
}

/** The API's words for a computer that was never made: its creation or the copy never ended. */
const NEVER_MADE: ReadonlySet<unknown> = new Set(['CREATE_NOT_STARTED', 'CREATE_FAILED', 'COPY_FAILED']);
/** Whether nothing can be on a computer, so no list asks it or says that it could not: it is deleted (an admin's archive is that too),
 *  its server was reinstalled, or it was never made. By its state alone, never by its name. One that is `failed` without such a reason
 *  did run once (it is gone from its server, or did not start): what was on it is missed, so it is still told. */
export function computerHoldsNothing(row: { readonly status?: unknown; readonly failure_reason?: unknown }): boolean {
  const s = computerDisplayState(row.status);
  if (s === 'gone' || s === 'reinstalled') return true;
  const why = row.failure_reason;
  return s === 'failed' && typeof why === 'object' && why !== null && NEVER_MADE.has((why as { code?: unknown }).code);
}

/** The one rule for "needs a look": Home's count, the Computers page's count and its "Need a look" filter all ask it, so
 *  the three name the same computers. Not one that runs, is on its way, is stopped or is paused. */
export function computerNeedsLook(row: { readonly status?: unknown; readonly server_expired?: unknown }): boolean {
  const s = computerStanding(row);
  return s !== 'running' && s !== 'starting' && s !== 'stopped' && s !== 'paused';
}

let remembered: ReturnType<typeof localSetting> | null = null;
function slot() { return remembered || (remembered = localSetting('hub_active_computer:{uid}', { account: true })); }

/** What chooseNoComputer remembers: never a computer id (ids are not '*'). */
const NO_COMPUTER = '*';

/** Whether a list row's realm membership is readable, so a realm view leaving it out proves it is not in that realm. */
export function computerRealmsKnown(row: unknown): boolean { return rowRealmsKnown(row); }

/** The remembered computer id of the shown account, or null (none remembered, or none chosen). */
export function rememberedComputerId(): string | null {
  const v = slot().get();
  return v === NO_COMPUTER ? null : v;
}

/** One realm a computer is in, as a list shows it: its name (alias, else short id) and colour. */
export interface RealmRef { readonly id: string; readonly name: string; readonly color?: string }
declare const containerRowBrand: unique symbol;
/** One computer as a list shows it; built only by containerRowOf (see the contract). The full id is never shown:
 *  handle is computerHandle(), and the id is for IdChip and routing only. */
export type ContainerRowView = {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly color?: string;
  /** Every realm the computer is in; [] = proven none. */
  readonly realms: readonly RealmRef[] | 'unknown';
  readonly state: ComputerState | 'unknown';
  /** The image as people read it (imageWords): words, and the distro when one is known. */
  readonly image?: { readonly label: string; readonly distro?: DistroId } | 'unknown';
  /** flag: ISO country code. */
  readonly region?: { readonly flag?: string; readonly city?: string; readonly server?: string } | 'unknown';
  readonly project?: string;
  readonly sshHost?: string;
  /** created_at, as epoch milliseconds. */
  readonly createdAt?: number;
  readonly [containerRowBrand]: true;
};

/** The distributions core names; each has a kit mark of the same name (kit/icons.tsx DISTRO). */
export type DistroId = 'debian' | 'ubuntu' | 'alpine' | 'fedora' | 'rocky' | 'alma' | 'arch' | 'centos';
export interface ImageWords {
  readonly label: string;
  readonly distro?: DistroId;
  /** The image string as the answer gave it. */
  readonly raw: string;
}

const DISTROS: Readonly<Record<string, readonly [DistroId, string]>> = Object.freeze(Object.assign(Object.create(null) as Record<string, readonly [DistroId, string]>, {
  debian: ['debian', 'Debian'], ubuntu: ['ubuntu', 'Ubuntu'], alpine: ['alpine', 'Alpine'], alpinelinux: ['alpine', 'Alpine'],
  fedora: ['fedora', 'Fedora'], rocky: ['rocky', 'Rocky Linux'], rockylinux: ['rocky', 'Rocky Linux'], alma: ['alma', 'AlmaLinux'],
  almalinux: ['alma', 'AlmaLinux'], arch: ['arch', 'Arch Linux'], archlinux: ['arch', 'Arch Linux'], centos: ['centos', 'CentOS'],
  'centos-stream': ['centos', 'CentOS Stream'],
}));
// A version: one to three dot-separated numbers (13, 24.04, 3.20, 41). An image variant after it (default, cloud) is
// not part of the name people read; any other third part leaves the name unproved.
const VERSION = /^\d{1,4}(?:\.\d{1,4}){0,2}$/;
const VARIANT = new Set(['default', 'cloud']);

/** An image name as people read it, or undefined when raw is not a non-empty string (see the contract). */
export function imageWords(raw: unknown): ImageWords | undefined {
  if (typeof raw !== 'string') return undefined;
  const given = raw.trim();
  if (given === '') return undefined;
  const name = given.toLowerCase().replace(/^images:/, '');
  let parts = name.split('/');
  if (parts.length === 1) {
    // The API's own shorthand: `debian-13` is debian/13. A name that is itself a key (centos-stream) is not split.
    const m = /^([a-z]+)-(\d.*)$/.exec(name);
    if (m && !(name in DISTROS)) parts = [m[1]!, m[2]!];
  }
  const hit = DISTROS[parts[0]!];
  if (hit) {
    const [distro, word] = hit;
    const [, version, variant, ...rest] = parts;
    if (parts.length === 1) return Object.freeze({ label: word, distro, raw });
    if (version !== undefined && VERSION.test(version) && rest.length === 0 && (variant === undefined || VARIANT.has(variant))) {
      return Object.freeze({ label: `${word} ${version}`, distro, raw });
    }
  }
  return Object.freeze({ label: given, raw });
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);


function realmRefs(ids: unknown, realms: readonly RealmRow[] | null): readonly RealmRef[] | 'unknown' {
  if (!Array.isArray(ids)) return 'unknown';
  // Indexed, not every(): every() skips the holes of a sparse array.
  for (let i = 0; i < ids.length; i++) if (!isRealmId(ids[i])) return 'unknown';
  return Object.freeze([...new Set(ids as string[])].map((id): RealmRef => {
    const row = realms?.find((r) => r.id === id);
    const n = row ? row.name : displayName(id);
    const name = 'text' in n ? n.text : id.slice(-4);
    const color = (row ? row.tint : tint(id)) || undefined;
    return Object.freeze(color ? { id, name, color } : { id, name });
  }));
}

function imageOf(v: unknown): ContainerRowView['image'] {
  const w = imageWords(v);
  if (!w) return 'unknown';
  return Object.freeze(w.distro ? { label: w.label, distro: w.distro } : { label: w.label });
}

/** One computer as a list shows it, or null when raw is not a computer row (see the contract). */
export function containerRowOf(raw: unknown, realms: readonly RealmRow[] | null): ContainerRowView | null {
  const r = rec(raw);
  const id = str(r?.id), name = str(r?.name);
  if (!r || !id || !name) return null;
  const server = rec(r.server);
  // The server's facts, by the names the computers list sends (computer.wire.test.ts holds them against the API).
  const facts = computerPresentation({
    server_id: r.server_id, server_display_name: r.server_display_name,
    ...(server ? { server: { display_name: server.display_name, is_free: server.is_free, paid_subserver: server.paid_subserver, city: server.city, country: server.country, specs: server.specs } } : {}),
  });
  const shown = serverDisplay(facts);
  const flag = str(server?.country), city = shown.includesCity ? undefined : facts.city;
  const host = server || r.server_id || r.server_name || facts.display ? shown.label : undefined;
  const created = isoTime(r.created_at);
  const out: Record<string, unknown> = {
    id, name, handle: computerHandle({ id, name }),
    realms: realmRefs(r.realm_ids, realms),
    state: typeof r.status === 'string' && r.status !== '' ? computerState(r.status) : 'unknown',
    image: imageOf(r.computer_image),
    region: city || flag || host ? Object.freeze({ ...(flag ? { flag } : {}), ...(city ? { city } : {}), ...(host ? { server: host } : {}) }) : 'unknown',
  };
  const color = str(r.color), project = str(r.project_alias), ssh = str(r.ssh_hostname);
  if (color) out.color = color;
  if (project) out.project = project;
  if (ssh) out.sshHost = ssh;
  if (created !== undefined) out.createdAt = created;
  return Object.freeze(out) as unknown as ContainerRowView;
}

const DEFAULT_ORDER: readonly ComputerState[] = ['running', 'starting', 'attention'];

/** The computer to show from a list answer (see the contract), or null. */
export function pickComputer<T extends ComputerRow>(rows: readonly T[], o: { realm?: string; remembered?: string | null } = {}): T | null {
  const list = o.realm === undefined ? filterRows(rows) : filterRows(rows, o.realm);
  const want = o.remembered === undefined ? slot().get() : o.remembered;
  if (want === NO_COMPUTER) return null;
  if (want) { const hit = list.find((c) => c.id === want); if (hit) return hit; }
  for (const k of DEFAULT_ORDER) { const first = list.find((c) => computerState(c.status) === k); if (first) return first; }
  return null;
}

// The person's choices so far (see the contract): a module counter, never stored.
let choiceRev = 0;
/** Moves on every choice a person makes (see the contract). */
export function computerChoiceRev(): number { return choiceRev; }
/** The person chose no computer (All computers) and core remembers it. */
export function noComputerChosen(): boolean { return slot().get() === NO_COMPUTER; }

/** Shows this computer everywhere and remembers it (see the contract). `auto`: a pick core or the shell made, not the
 *  person's (computerChoiceRev does not move). */
export function chooseComputer(c: ComputerRow, o?: { auto?: true }): boolean {
  if (!c || typeof c.id !== 'string' || !c.id) return false;
  if (!o?.auto) choiceRev += 1;
  const t: Target = { project: { id: String(c.project_id ?? '') }, container: c.server_name !== undefined ? { id: c.id, server_name: c.server_name } : { id: c.id } };
  setTarget(t);
  return slot().set(c.id);
}

/** Shows no computer and remembers that choice (see the contract). False when the browser refused to remember it
 *  (the choice still holds for this page). */
export function chooseNoComputer(): boolean {
  choiceRev += 1;
  setTarget(null);
  return slot().set(NO_COMPUTER);
}

/** Clears the target and keeps the remembered choice (see the contract). */
export function dropComputer(): void {
  setTarget(null);
}

/** A current, successful read of `account`'s computers (see the contract). */
export function noteComputerRows(account: string | null | undefined, rows: readonly unknown[]): void {
  if (!account) return;
  noteRoutingRows(account, rows);
  const s = snapshot();
  if (s.account !== account) return;
  noteComputerRealms(rows);
  const t = s.target;
  if (!t) return;
  const row = rows.find((r): r is { id: string; server_name?: unknown } => !!r && typeof r === 'object' && (r as { id?: unknown }).id === t.container.id);
  if (!row) return;
  const node = routingNode(row);
  if (node === (t.container.server_name ?? '')) return;
  setTarget({ project: { id: t.project.id }, container: node ? { id: t.container.id, server_name: node } : { id: t.container.id } });
}

const targetOf = () => snapshot().target;
/** The computer every computer-scoped page acts on, or null. */
export function useCurrentComputer(): Target | null {
  return useSyncExternalStore(subscribe, targetOf, targetOf);
}

/** The remembered computer forgotten (session disposal, dispose.ts; tests). */
export function resetComputer(): void { remembered = null; }

/** GET /computers under the selected realm: the top bar's and pages' computer list (core's fixtures answer it from fixtureWorld)
 *  and setup's expired/deleting check. One route object per endpoint: fixture rules match by route object. */
export const containersRoute = defineRoute<{ data?: { computers?: unknown[] } }>({ method: 'GET', path: '/computers', scope: 'realm', query: ['page', 'limit', 'include_expired', 'include_deleting'] });
