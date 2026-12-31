// The Setup panel's pure part: the person's choices, checked, turned into the CLI and SDK text
// they copy, plus the warnings that go with them. The commands are the hoody-sdk CLI's own
// (`hoody --computer <id> tunnel expose <target> [--port N]`, `tunnel pull …`) and the
// SDK's `box.tunnel.expose/pull({ computerPort, to })` (lib/tunnel-service-extensions.ts). Every value that reaches
// shell text is shell-quoted; a kit password never reaches any text: the CLI asks for it on the terminal or reads
// HOODY_KIT_PASSWORD, and the SDK reads it from the environment.

export type SetupMode = 'expose' | 'pull';

/** What the person typed, as typed. */
export interface SetupInput {
  mode: SetupMode;
  /** The laptop-side host; empty means this laptop (localhost). */
  host: string;
  /** The laptop-side port. */
  port: string;
  /** The computer-side port, typed; empty: `same` decides. */
  computerPort: string;
  /** Nothing typed: each port keeps its own number on the computer, so its address stays. Otherwise a free one is picked. */
  same?: boolean;
  /** The computer's settings ask for a kit login on the tunnel program. */
  kitLogin: boolean;
  kitUser: string;
  /** More ports of the same device, one command each. */
  more?: readonly string[];
  /** Publishing at a fixed port: take it from another device that holds it. */
  takeover?: boolean;
}

export interface SetupValue {
  mode: SetupMode;
  /** '' for this laptop. */
  host: string;
  port: number;
  computerPort: number | null;
  /** The further ports keep their numbers on the computer too. */
  same: boolean;
  kitUser: string | null;
  more: number[];
  takeover: boolean;
}

export type SetupProblem = 'range' | 'low' | 'host' | 'v4only' | 'required' | 'user';
export type SetupProblems = Partial<Record<'port' | 'computerPort' | 'host' | 'kitUser', SetupProblem>> & { more?: Record<number, 'range' | 'twice'> };
/** The words of a user name problem: an empty box asks for the name; a name typed but refused gives the rule. */
export function kitUserErrorKey(problem: string): 'setup.err.user' | 'setup.err.userRule' {
  return problem === 'required' ? 'setup.err.user' : 'setup.err.userRule';
}

export type SetupCheck = { ok: true; value: SetupValue } | { ok: false; problems: SetupProblems };

export type SetupWarning = 'risky' | 'otherHost' | 'privileged';

export interface SetupBuild {
  /** The one command that opens the tunnel (after install and sign-in). */
  cli: string;
  /** The same for each further port, each in a terminal of its own. */
  cliMore: { port: number; cli: string }[];
  /** A Node/Bun program doing the same with the SDK. */
  sdk: string;
  warnings: SetupWarning[];
  /** EXPOSE with a fixed computer port: that port, for the address preview; else null (known when it connects). */
  previewPort: number | null;
  /** PULL with a fixed computer port: where programs on the computer connect; else null. */
  inside: string | null;
}

/**
 * Ports that often belong to a database or an admin screen. `both` warns in either mode; `expose` adds web admin
 * screens that matter only once they get a public address. A port not listed is never called safe: the page just
 * says nothing about it.
 */
export const RISKY_PORTS = {
  both: [5432, 3306, 6379, 27017, 9200, 2375, 2376, 5984, 11211, 22, 3389, 5900],
  expose: [5432, 3306, 6379, 27017, 9200, 2375, 2376, 5984, 11211, 22, 3389, 5900, 8080, 9000, 15672, 8500],
} as const;

const SAFE_WORD = /^[A-Za-z0-9_.:/@%+=,-]+$/;
/** One shell word: plain words as they are, anything else single-quoted (a quote inside closes, escapes, reopens). */
export function shq(s: string): string {
  if (s !== '' && SAFE_WORD.test(s)) return s;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** A JavaScript string literal in single quotes. */
const jsq = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;

const portNum = (raw: string): number | null => {
  const t = raw.trim();
  if (!/^\d{1,5}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 65535 ? n : null;
};

/** The program refuses ports below 80 in both modes (BIND_ERR PRIVILEGED_PORT). */
const LOWEST = 80;
/** Where a further port lands on the computer: its own number, or null for a free one. */
const ownPort = (port: number, same: boolean): number | null => (same && port >= LOWEST ? port : null);

/** A host name or an IPv4 address: letters, digits, dots, dashes. */
const HOST = /^[A-Za-z0-9.-]{1,253}$/;
/** Looks like an IPv6 address (a colon, maybe in brackets): Hoody networks use IPv4 only, so it gets its own reason. */
const IPV6_LIKE = /^\[?[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*\]?$/;
// A kit user name: printable, no control characters; quoted wherever it goes.
const USER = /^[^\p{Cc}]{1,64}$/u;

export function checkSetup(i: SetupInput): SetupCheck {
  const problems: SetupProblems = {};
  const port = portNum(i.port);
  if (port === null) problems.port = 'range';
  let computerPort: number | null = null;
  if (i.computerPort.trim() !== '') {
    computerPort = portNum(i.computerPort);
    if (computerPort === null) problems.computerPort = 'range';
    else if (computerPort < LOWEST) problems.computerPort = 'low';
  } else if (port !== null) computerPort = ownPort(port, i.same === true);
  const host = i.host.trim();
  if (host !== '' && IPV6_LIKE.test(host)) problems.host = 'v4only';
  else if (host !== '' && !HOST.test(host)) problems.host = 'host';
  let kitUser: string | null = null;
  if (i.kitLogin) {
    const u = i.kitUser.trim();
    if (u === '') problems.kitUser = 'required';
    else if (!USER.test(u)) problems.kitUser = 'user';
    else kitUser = u;
  }
  const more: number[] = [];
  (i.more ?? []).forEach((raw, n) => {
    const p = portNum(raw);
    const why = p === null ? 'range' : p === port || more.includes(p) ? 'twice' : null;
    if (why) problems.more = { ...problems.more, [n]: why };
    else if (p !== null) more.push(p);
  });
  if (Object.keys(problems).length > 0 || port === null) return { ok: false, problems };
  return { ok: true, value: { mode: i.mode, host, port, computerPort, same: i.same === true, kitUser, more, takeover: i.mode === 'expose' && i.takeover === true && (computerPort !== null || more.some((p) => ownPort(p, i.same === true) !== null)) } };
}

/**
 * A shared place's key that survives its session reconnecting (the row id changes then): session + bind id. A
 * listener the kit names no session for keeps its own row id (two of them can share a bind id).
 */
export const placeKey = (row: { id: string; sessionId: string; bindId: number | null }): string =>
  row.sessionId ? `${row.sessionId}~${row.bindId ?? 'idle'}` : row.id;

/** The row an open row id names now: the same id, else the same place under its other id (its device dropped, or came
 *  back, since it was opened). */
export function openRow<R extends { id: string; sessionId: string; bindId: number | null }>(rows: readonly R[], id: string | undefined): R | undefined {
  if (id === undefined) return undefined;
  const place = id.replace(/^r~/, '');
  return rows.find((x) => x.id === id) ?? rows.find((x) => x.sessionId !== '' && placeKey(x) === place);
}

const isThisLaptop = (host: string): boolean => {
  const h = host.toLowerCase();
  return h === '' || h === 'localhost' || /^127(\.\d{1,3}){3}$/.test(h);
};

/** Which of the two ports is a risky one, so the warning sits under the field that holds it (both when both are). */
export function riskyPorts(v: SetupValue): { laptop: boolean; computer: boolean } {
  const risky: readonly number[] = v.mode === 'expose' ? RISKY_PORTS.expose : RISKY_PORTS.both;
  return { laptop: risky.includes(v.port) || v.more.some((p) => risky.includes(p)), computer: v.computerPort !== null && risky.includes(v.computerPort) };
}

/** A port of the computer a tunnel holds now. */
export interface UsedPort {
  port: number;
  kind: SetupMode;
  addr: string | null;
  /** The place's own key (placeKey): a port taken over from another device is a new place at the same port. */
  key: string;
  /** Its device is not connected right now. */
  away: boolean;
}
/** The ports the command asks for that a tunnel holds, and whether the command may take them over (web addresses only:
 *  the program takes no port over from, or for, a service inside the computer). A service on another inner address of the
 *  computer is in the way of a web address, not of another service. */
export function takenPorts(v: SetupValue, used: readonly UsedPort[]): { ports: number[]; canTake: boolean } {
  const wanted = [v.computerPort, ...v.more.map((p) => ownPort(p, v.same))].filter((p): p is number => p !== null);
  const held = used.filter((u) => wanted.includes(u.port) && (v.mode === 'expose' || u.kind === 'expose' || u.addr === null || u.addr === '127.0.0.1' || u.addr === '0.0.0.0'));
  return { ports: [...new Set(held.map((u) => u.port))], canTake: v.mode === 'expose' && held.every((u) => u.kind === 'expose') };
}

/** The next port above the wanted one that no tunnel holds and the command does not ask for itself; null where there is no
 *  one port to move (the computer picks it, or a further port is the one that is held). What other programs of the
 *  computer listen on is not known here. */
export function nextPort(v: SetupValue, used: readonly UsedPort[], held: readonly number[]): number | null {
  if (v.computerPort === null || held.some((p) => p !== v.computerPort) || v.more.some((p) => ownPort(p, v.same) === v.computerPort)) return null;
  const busy = new Set([...used.map((u) => u.port), ...v.more]);
  for (let p = Math.max(v.computerPort + 1, 1024); p <= 65535; p++) if (!busy.has(p)) return p;
  return null;
}

/** The places this very command opened: connected, not there when the window opened, at a port it asks for (any port
 *  nobody held before, where the computer picks one). */
export function arrivedPlaces(v: SetupValue, now: readonly UsedPort[], before: readonly UsedPort[]): UsedPort[] {
  const wanted = [v.computerPort, ...v.more.map((p) => ownPort(p, v.same))];
  const picks = wanted.filter((p) => p === null).length;
  const came = now.filter((u) => u.kind === v.mode && !u.away && !before.some((b) => b.key === u.key));
  const fixed = came.filter((u) => wanted.includes(u.port));
  const free = came.filter((u) => !wanted.includes(u.port) && !before.some((b) => b.port === u.port));
  return [...fixed, ...free.slice(0, picks)];
}

/** The CLI's local target: a bare port for this laptop, else host:port. */
const target = (v: SetupValue): string => (v.host === '' || v.host.toLowerCase() === 'localhost' ? String(v.port) : `${v.host}:${v.port}`);

/** `api`: the platform's API host (kit currentPlatformHosts().api), the SDK example's baseURL; only that changes per platform,
 *  never the host or user the person typed. */
export function buildSetup(v: SetupValue, computerId: string, api = 'api.hoody.com'): SetupBuild {
  const flags = ['hoody', '--computer', shq(computerId)];
  if (v.kitUser !== null) flags.push('--kit-auth', 'password', '--kit-user', shq(v.kitUser));
  const command = (port: number, at: number | null): string =>
    [...flags, 'tunnel', v.mode, shq(target({ ...v, port })), ...(at !== null ? ['--port', String(at), ...(v.takeover ? ['--takeover'] : [])] : [])].join(' ');
  const cli = command(v.port, v.computerPort);
  const cliMore = v.more.map((port) => ({ port, cli: command(port, ownPort(port, v.same)) }));

  const sdkHost = v.host === '' ? 'localhost' : v.host;
  const kitAuth = v.kitUser !== null ? `, kitAuth: { type: 'password', username: ${jsq(v.kitUser)}, password: kitPassword }` : '';
  // The password comes from the environment, checked (the SDK takes a string, never undefined).
  const readPassword =
    v.kitUser !== null ? ['const kitPassword = process.env.HOODY_KIT_PASSWORD;', "if (!kitPassword) throw new Error('Set HOODY_KIT_PASSWORD first.');"] : [];
  const sdk = [
    "import { HoodyClient, keepTunnelAlive } from 'hoody-sdk';",
    `const hoody = new HoodyClient({ baseURL: ${jsq(`https://${api}`)}, token: process.env.HOODY_TOKEN });`,
    ...readPassword,
    `const { data: computer } = await hoody.api.computers.get(${jsq(computerId)});`,
    'const box = await hoody.withComputer(computer);',
    '// Opens one port and connects again by itself after a drop.',
    'async function open(computerPort, port) {',
    `  const to = { host: ${jsq(sdkHost)}, port };`,
    `  const tunnel = await box.tunnel.${v.mode}({ computerPort, to${v.takeover ? ', takeover: true' : ''}${kitAuth} });`,
    `  console.log(port, 'is at', ${v.mode === 'expose' ? 'tunnel.publicUrl' : "'port ' + tunnel.bind.computerPort + ' of the computer'"});`,
    `  const kept = keepTunnelAlive(tunnel, { mode: '${v.mode}', computer: hoody.getKitUrl('tunnel', computer), to${kitAuth} });`,
    "  kept.ended.then((end) => console.log(port, 'ended:', end.reason));",
    '}',
    `await open(${v.computerPort ?? 0}, ${v.port});${v.computerPort === null ? ' // 0: a free port is picked' : ''}`,
    ...v.more.map((p) => `await open(${ownPort(p, v.same) ?? 0}, ${p});`),
  ].join('\n');

  const warnings: SetupWarning[] = [];
  const risky = riskyPorts(v);
  if (risky.laptop || risky.computer) warnings.push('risky');
  if (!isThisLaptop(v.host)) warnings.push('otherHost');
  if (v.computerPort !== null && v.computerPort < 1024) warnings.push('privileged');

  return {
    cli,
    cliMore,
    sdk,
    warnings,
    previewPort: v.mode === 'expose' ? v.computerPort : null,
    inside: v.mode === 'pull' && v.computerPort !== null ? `127.0.0.1:${v.computerPort}` : null,
  };
}
