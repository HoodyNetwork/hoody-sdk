// hosts.ts: the addresses of a computer's ports (buildPortUrl, agentBaseFor).
//
// Contract:
//   - Every port on a computer: https://<project>-<computer>-<protocol>-<port>.<server>.<proxy domain>.
//     Empty without a server or a proxy domain. The proxy domain comes from the host env (hostEnv().proxyDomain;
//     web: the page's data-proxy-domain attribute; terminal: none), an unrendered {{placeholder}} counting as none.
//     The standalone Hub has no rendered page, so there it is the domain its chosen Hoody named (origin.ts), and ''
//     until one is chosen. hosts.ts reads no browser global itself (the terminal allows none).
//   - A host label holds 63 characters (RFC 1035), and two ids of 24 characters take 50 of them. The proxy serves two
//     programs under a short name too (SHORT_NAMES): the terminal as `t-<N>`, Notifications as `n-<N>`. A label that
//     would not fit takes the short name (the SDK's terminalHostLabel rule). Pages, access rules and stored values always
//     say the program's own name: only this file shortens it, and what reads an address back here gives the own name.
//   - The computer's agent is its named URL <project>-<computer>-agent-1, the only one that starts an idle
//     agent. Every Hub call to the agent uses it.
//   - portAddress is the address a page shows for a port (http unless named). In fixture mode with no proxy
//     domain (a page test that boots no fixture core) it is the same address under cloud.example, so the page
//     still has one to show.
//   - routingNode is the one server name an address takes: the flat server_name, never the subserver's display name
//     server.name (a host the proxy does not serve); a row without it has no address.
//   - maskAddress is how an address shows on screen: the middle of every 24-hex run (the project and computer
//     ids, which grant access) hidden. Copy, Open and the QR code always take the whole address.
import type { Target } from './ctx';
import { hostEnv } from './host-env';

const MAX_HOST_LABEL = 63;
let override: string | null = null;
let source: (() => string | null) | null = null;

/** The page's proxy domain, or ''. */
export function proxyDomain(): string {
  if (override !== null) return override;
  const chosen = source ? source() : null;
  if (chosen !== null) return chosen;
  let raw = '';
  try { raw = hostEnv().proxyDomain || ''; } catch { raw = ''; }
  return /\{\{/.test(raw) ? '' : raw;
}

/** origin.ts: the standalone Hub's proxy domain reader. It answers null on a served page (the page is read) and a
 *  string, possibly '', on the standalone one. Kept as a hook so this file imports nothing at run time. */
export function setProxyDomainSource(read: (() => string | null) | null): void {
  source = read;
}

/** Fixture mode and tests: a fixed proxy domain (null reads the page again). */
export function setProxyDomain(d: string | null): void {
  override = d;
}

/** The programs the proxy serves under a short name too. */
const SHORT_NAMES: ReadonlyMap<string, string> = new Map([['terminal', 't'], ['notifications', 'n']]);
const OWN_NAMES: ReadonlyMap<string, string> = new Map([...SHORT_NAMES].map(([own, short]) => [short, own]));

/** The protocol part of a port's host label: the program's short name (SHORT_NAMES) when its long label would pass 63
 *  characters, else the protocol. The label measured is `<pid>-<cid>-<protocol>-<port>` (no server or proxy domain), from
 *  the parts as they appear in it: pass them URI-encoded, as buildPortUrl does. */
export function hostSegment(pid: string, cid: string, protocol: string, port: string): string {
  return (pid + '-' + cid + '-' + protocol + '-' + port).length > MAX_HOST_LABEL ? SHORT_NAMES.get(protocol) ?? protocol : protocol;
}

/** The own name of the program a host label names: `n` is `notifications`, `t` is `terminal`, any other name is its own. */
export function programName(segment: string): string {
  return OWN_NAMES.get(segment) ?? segment;
}

/** A stored `<program>-<n>` of a computer by the program's own name (`n-3` is `notifications-3`), where the long name does
 *  not fit beside an id as long as this one: there the short label is the one the Hub builds. */
export function programLabel(label: string, id: string): string {
  const at = label.lastIndexOf('-'), short = label.slice(0, at), n = label.slice(at + 1), own = programName(short);
  return own !== short && hostSegment(id, id, own, n) === short ? `${own}-${n}` : label;
}

/**
 * The routing node of a computer row: the flat `server_name` the API sends (the parent routing host, for a computer on a
 * subserver too), or '' when the row has none. It is the only server name an address, a Target or an identity may take.
 * The nested `server.name` is the subserver's own display name, a host the proxy does not serve: never read it for routing.
 */
export function routingNode(row: { readonly server_name?: unknown } | null | undefined): string {
  const n = row?.server_name;
  return typeof n === 'string' ? n : '';
}

/** A computer a request can be sent to: its server is named. */
export interface AddressedTarget extends Target {
  readonly container: { readonly id: string; readonly server_name: string };
}

/** The Target of a computer row, the one way to make it: null while the row names no project or withholds its server, since a
 *  call to it would be refused unsent (kit.ts admit). A Target put together from an id alone is never sent. */
export function targetOfRow(row: { readonly id: string; readonly project_id?: unknown; readonly server_name?: unknown } | null | undefined): AddressedTarget | null {
  const project = row?.project_id, node = routingNode(row);
  return row && row.id && typeof project === 'string' && project && node ? { project: { id: project }, container: { id: row.id, server_name: node } } : null;
}

/** Builds the URL for an exposed port. */
export function buildPortUrl(project: Target['project'] | null | undefined, container: Target['container'] | null | undefined, protocol: string, port: number | string): string {
  return portUrlOn(proxyDomain(), project, container, protocol, port);
}

function portUrlOn(d: string, project: Target['project'] | null | undefined, container: Target['container'] | null | undefined, protocol: string, port: number | string): string {
  if (!project || !container || !container.server_name || !d) return '';
  const e = encodeURIComponent;
  const pid = e(project.id), cid = e(container.id), proto = e(String(protocol)), n = e(String(port));
  return 'https://' + pid + '-' + cid + '-' + hostSegment(pid, cid, proto, n) + '-' + n + '.' + e(container.server_name) + '.' + d;
}

/** The computer id of a program address buildPortUrl (or portAddress) makes, read back only from the whole shape:
 *  `https://<project id>-<computer id>-<protocol>-<port>.<server>.<proxy domain>` with no port of its own, the proxy
 *  domain this Hub uses (fixture builds: also portAddress's cloud.example stand-in). Null for anything else: another
 *  scheme, a host that only begins like one, another domain, no URL at all. The one reader of that host format. */
export function computerOfPortUrl(url: string): string | null {
  return programOfPortUrl(url)?.computer ?? null;
}

/** The same reader with the program's own name too (`terminal`, `desktop`, `http`, …): what the address opens. A short name
 *  (`n`, `t`) and the long one read the same, also in an address too long to open. */
export function programOfPortUrl(url: string): { computer: string; program: string } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || u.port !== '' || u.username !== '' || u.password !== '') return null;
  const m = /^[0-9a-f]{24}-([0-9a-f]{24})-([a-z][a-z0-9]*)-(\d{1,5})\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(.+)$/.exec(u.hostname);
  if (!m) return null;
  const port = Number(m[3]), program = programName(m[2]!);
  // Port 0 is only a terminal's: `terminal-0` (or its short `t-0` label) is a new temporary terminal
  // (pages/computers/urls.ts temporaryTerminalUrl).
  if (port < (program === 'terminal' ? 0 : 1) || port > 65535 || String(port) !== m[3]) return null;
  const domains = [proxyDomain(), ...(__HUB_FIXTURES__ ? ['cloud.example'] : [])].filter((d) => d !== '').map((d) => d.toLowerCase());
  return domains.includes(m[4]!) ? { computer: m[1]!, program } : null;
}

/** The target a program's address was made for (the ids and the server in it), or null for any other address. */
export function targetOfPortUrl(url: string): Target | null {
  const m = programOfPortUrl(url) && /^([0-9a-f]{24})-([0-9a-f]{24})-[^.]+\.([^.]+)\./.exec(new URL(url).hostname);
  return m ? { project: { id: m[1]! }, container: { id: m[2]!, server_name: m[3]! } } : null;
}

/** An address as a browser can open it: a program's address written before with a label over 63 characters gets the short
 *  name buildPortUrl gives it today (`…-notifications-1` is `…-n-1`); every other text comes back as it is. */
export function openableAddress(url: string): string {
  const t = targetOfPortUrl(url);
  if (!t) return url;
  const u = new URL(url), dot = u.hostname.indexOf('.');
  if (dot <= MAX_HOST_LABEL) return url;
  const [, program = '', n = ''] = /-([a-z0-9]+)-(\d+)$/.exec(u.hostname.slice(0, dot)) ?? [];
  const pid = t.project.id, cid = t.container.id;
  u.hostname = `${pid}-${cid}-${hostSegment(pid, cid, program, n)}-${n}${u.hostname.slice(dot)}`;
  return u.href;
}

/** The program label (`agent-1`, `notifications-3`) of a request address, by the program's own name, or null unless its
 *  origin is exactly the one buildPortUrl makes for this target: what a login for this computer may be sent to
 *  (computer-login.ts). */
export function programOf(url: string, t: Target): string | null {
  let origin: string;
  try { origin = new URL(url).origin; } catch { return null; }
  const e = encodeURIComponent, head = `https://${e(t.project.id)}-${e(t.container.id)}-`.toLowerCase();
  const m = origin.startsWith(head) ? /^([a-z][a-z0-9]*)-(\d{1,5})\./.exec(origin.slice(head.length)) : null;
  if (!m) return null;
  // The own name when the Hub builds this very origin from it, else the label as it is (`t-1` where `terminal-1` fits is an
  // origin of its own).
  const name = [programName(m[1]!), m[1]!].find((p) => buildPortUrl(t.project, t.container, p, m[2]!).toLowerCase() === origin);
  return name === undefined ? null : `${name}-${m[2]!}`;
}

/** Resolves the agent base address for a target. */
export function agentBaseFor(project: Target['project'] | null | undefined, container: Target['container'] | null | undefined): string {
  return buildPortUrl(project, container, 'agent', 1);
}

/**
 * The address a page shows for a port of a computer, or '' while the server or proxy domain is unknown. Fixture builds
 * (__HUB_FIXTURES__) instead fall back to a cloud.example stand-in, so a fixture computer always has an address.
 */
export function portAddress(project: Target['project'] | null | undefined, container: Target['container'] | null | undefined, port: number | string, protocol = 'http'): string {
  const real = buildPortUrl(project, container, protocol, port);
  return real || !__HUB_FIXTURES__ ? real : portUrlOn('cloud.example', project, container, protocol, port);
}

/** An address as it shows on screen: every 24-hex run (any case) as its first and last four characters. */
export function maskAddress(u: string | null | undefined): string {
  return String(u ?? '').replace(/[0-9a-f]{24}/gi, (m) => `${m.slice(0, 4)}…${m.slice(-4)}`);
}

// The two host families of a computer's programs: `<server>.computers.<realm>` and `<server>.containers.<realm>` are both
// served, so a check against "the proxy domain" has to take both (mirrors the API side).
const FAMILY_LABELS: readonly string[] = ['computers', 'containers'];

/**
 * The domains a configured proxy domain stands for: itself, and the same domain under the sibling family label when its
 * first label is a family label (`computers.example.test` also stands for `containers.example.test`). A domain whose
 * first label is not a family label stands for itself only. Lower case, no trailing dot; '' gives none.
 */
export function familyDomains(configured: string): string[] {
  const d = String(configured || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!d) return [];
  const [first, ...rest] = d.split('.');
  return rest.length > 0 && first !== undefined && FAMILY_LABELS.includes(first) ? FAMILY_LABELS.map((label) => [label, ...rest].join('.')) : [d];
}

/**
 * True when `host` is under the configured proxy domain or its family twin: the exact suffix only, a dot before it
 * (`evilcomputers.x` and `computers.x.evil.org` are never under `computers.x`). Case and a trailing dot are ignored.
 * `strict` leaves the domain itself out (a host must be a subdomain of it).
 */
export function hostUnderFamily(host: string, configured: string, strict = false): boolean {
  const h = String(host || '').toLowerCase().replace(/\.+$/, '');
  if (!h) return false;
  return familyDomains(configured).some((d) => h.endsWith('.' + d) || (!strict && h === d));
}
