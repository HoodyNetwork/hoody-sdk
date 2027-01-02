// whatText.ts: what a typed or pasted text means, for every field that finds things (the menus' "Find", the search on top).
//
// Contract:
//   - Pure: no I/O, no page state. Nothing of a pasted address is ever opened, asked or run: it is only taken apart, and its parts
//     are compared with what the caller already lists. No path, query or command of it comes out, but for a Hub address, of which the
//     page and the keys that select something are kept (HUB_KEYS).
//   - The shapes are the ones the Hub and the SDK build: program addresses and ports (hosts.ts buildPortUrl, its short names too), SSH
//     (`<project>-<computer>-ssh.<server>...`), Hub links (computer.ts computerSel, computerHandle), API paths, GitHub repositories.
//     Any other address is a `host`: only a list of addresses (short ones, own domains, Bots) can tell whose it is.
//   - `alone`: the text is nothing but that link or id. `sure`: its shape can be nothing else (a whole id, a link with https://). What
//     is not sure ("cafe", "node.js") is compared as well, but is words as long as nothing has it.
//   - A text that is alone and sure is private: it is never offered to an AI (isPrivate).
import { foundByBoth } from '../kit/placeNames';
import { familyDomains, programName } from './hosts';

/** The kinds of things that have an id or a name of their own to find them by. */
export const ID_KINDS = ['computer', 'project', 'server', 'realm', 'bot', 'chat', 'snapshot', 'vm', 'note'] as const;
export type IdKind = (typeof ID_KINDS)[number];

export type Shape =
  | { readonly kind: 'words' }
  /** A whole id (24 characters), or its start and end. `part`: letters of it, from anywhere. */
  | { readonly kind: 'id'; readonly start: string; readonly end: string; readonly part?: boolean }
  /** The id of a chat, a note or a Bot, as its own program writes it. */
  | { readonly kind: 'ref'; readonly ref: string }
  /** A computer as links name it: its name and the end of its id. */
  | { readonly kind: 'sel'; readonly name: string; readonly end: string }
  /** A program, a port or the SSH of a computer. `n`: its number, or the port. */
  | { readonly kind: 'program'; readonly project: string; readonly computer: string; readonly program: string; readonly n: number; readonly server: string }
  | { readonly kind: 'host'; readonly host: string }
  /** A page of the Hub: its path and the keys that select something. */
  | { readonly kind: 'hub'; readonly to: string }
  /** What an API address names, from the outside in. */
  | { readonly kind: 'api'; readonly things: readonly { readonly kind: IdKind; readonly id: string }[] }
  | { readonly kind: 'repo'; readonly repo: string };

export type Meant = Shape & { readonly text: string; readonly alone: boolean; readonly sure: boolean };

export interface TextEnv {
  /** This Hub's origin, '' outside a browser. */
  readonly origin?: string;
  /** The domain computers have their addresses under, '' when it is not known. */
  readonly proxy?: string;
}

/** Longer than any address a person pastes to find something: past it the text is words. */
const TEXT_MAX = 4096;
const ID = /^[0-9a-f]{24}$/;
const PROGRAM_LABEL = /^([0-9a-f]{24})-([0-9a-f]{24})-([a-z][a-z0-9]*)(?:-(\d{1,5}))?$/;
const GAP = '(?:…|\\.{3})';
/** A program's address as the Hub shows it on screen (hosts.ts maskAddress). */
const MASKED_PROGRAM = new RegExp(`([0-9a-f]{4}${GAP}[0-9a-f]{4})-([0-9a-f]{4}${GAP}[0-9a-f]{4})-([a-z][a-z0-9]*)(?:-(\\d{1,5}))?(?:\\.([a-z0-9-]+))?`, 'i');
const MASKED_ID = new RegExp(`^([0-9a-f]{3,12})${GAP}([0-9a-f]{3,12})$`, 'i');
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HOST = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}\p{N}][\p{L}\p{N}-]*$/u;
/** The keys of a Hub address that select something. A key that starts something (do, new, edit, connect, drawer) is left out. */
const HUB_KEYS = ['b', 'sel', 'psel', 'computer', 'cid', 'realm', 'idend', 'server', 'address', 'tab', 'section', 'view', 'state', 'path', 'box', 'mb', 'all', 'a', 'ap', 'acid'];
const HUB_FILES = /^\/auth\/home(?:\.html|-legacy\.html)?\/?$/;
const HUB_PATH = /^(?:\/[\w.~%:@-]+)+\/?$/;
const API_KIND: Readonly<Record<string, IdKind>> = {
  computers: 'computer', containers: 'computer', projects: 'project', servers: 'server', realms: 'realm', snapshots: 'snapshot', vms: 'vm', notes: 'note', bots: 'bot', chats: 'chat', sessions: 'chat',
};
const METHOD = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD)\s+(?=\/|https?:)/;
/** What people write before an id they pass on ("Project ID: 6a00..."). */
const LABEL = /^(?:(?:computer|container|project|server|realm|bot|chat|session|snapshot|vm|note|link|url|address|host|hostname)(?:[\s_-]*(?:id|name))?|id)\s*[:=]\s*/i;
const SSH_COMMAND = /^(?:ssh|scp|sftp|mosh|rsync)$/;
const LINK_COMMAND = /^(?:curl|wget|open|xdg-open|git|hoody)$/;
/** The options of ssh and its like that take a value of their own. */
const SSH_VALUE = /^-[a-zA-Z0-9]*[bcDEeFIiJLlmOopPQRSWw]$/;
const PAIRS: readonly (readonly [string, string])[] = [['"', '"'], ["'", "'"], ['`', '`'], ['“', '”'], ['„', '“'], ['‘', '’'], ['«', '»'], ['(', ')'], ['[', ']'], ['{', '}'], ['<', '>']];

const count = (s: string, c: string): number => s.split(c).length - 1;

/** The text without what came along when it was copied: quotes, brackets, a full stop, invisible characters. */
function bare(raw: string): string {
  let s = raw.replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/[\u00a0\u202f]/g, ' ').trim();
  for (let before = ''; s !== before;) {
    before = s;
    const link = /^!?\[[^\]]*\]\(\s*<?([^\s<>]+?)>?\s*\)$/.exec(s);
    if (link) s = link[1]!;
    for (const [a, z] of PAIRS) {
      if (s.length > 1 && s.startsWith(a) && s.endsWith(z)) s = s.slice(1, -1).trim();
      // One of a pair, left over from the text around it.
      else if (s.startsWith(a) && count(s, z) === (a === z ? 1 : 0)) s = s.slice(1).trim();
      else if (s.endsWith(z) && count(s, a) === (a === z ? 1 : 0)) s = s.slice(0, -1).trim();
    }
    if (!/(?:\.{3})$/.test(s)) s = s.replace(/[\s,;.!]+$/, '');
  }
  return s;
}

/** A link or an id a terminal or a mail broke over several lines is one again; several of them are read as the first. */
function oneLine(s: string): string {
  if (!/[\r\n]/.test(s)) return s;
  const lines = s.split(/[\r\n]+/).map((x) => x.trim()).filter(Boolean);
  const first = lines[0] ?? '';
  const joined = lines.map((x) => x.replace(/\\$/, '')).join('');
  const begins = SCHEME.test(first) || /^#?\//.test(first) || (/^[0-9a-f-]+$/i.test(first) && !ID.test(first.toLowerCase()));
  if (begins && !/\s/.test(joined) && count(joined, '://') < 2) return joined;
  if (lines.length > 1 && !/\s/.test(first) && (SCHEME.test(first) || ID.test(first.toLowerCase()))) return first;
  return lines.map((x) => x.replace(/\s*\\$/, '')).join(' ');
}

const decoded = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };

/** The page an address of the Hub opens, without what would start something there; null for no page. */
function hubPlace(hash: string): string | null {
  const s = hash.replace(/^#/, '');
  const at = s.indexOf('?');
  const page = at < 0 ? s : s.slice(0, at);
  if (!HUB_PATH.test(page) || page.startsWith('//')) return null;
  const keep = new URLSearchParams();
  if (at >= 0) for (const [k, v] of new URLSearchParams(s.slice(at + 1))) if (HUB_KEYS.includes(k) && !keep.has(k)) keep.set(k, v);
  const q = keep.toString();
  return q ? `${page}?${q}` : page;
}

function apiThings(path: string, host: string): Extract<Shape, { kind: 'api' }> | null {
  const parts = path.split('/').filter(Boolean).map(decoded);
  const things: { kind: IdKind; id: string }[] = [];
  const realm = /^([0-9a-f]{24})\./.exec(host)?.[1];
  if (realm) things.push({ kind: 'realm', id: realm });
  parts.forEach((p, i) => {
    const kind = Object.hasOwn(API_KIND, p) ? API_KIND[p] : undefined;
    const id = parts[i + 1];
    if (kind && id && (ID.test(id.toLowerCase()) || kind === 'snapshot' || kind === 'vm' || kind === 'note' || kind === 'chat' || kind === 'bot')) things.push({ kind, id: ID.test(id.toLowerCase()) ? id.toLowerCase() : id });
  });
  return things.length ? { kind: 'api', things } : null;
}

const repoOf = (path: string): Shape | null => {
  const m = /^\/?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:[/?#].*)?$/.exec(path);
  return m ? { kind: 'repo', repo: `${m[1]}/${m[2]}` } : null;
};

/** What a host names by itself: a program of a computer, or some address. */
function hostShape(host: string): Shape {
  const dot = host.indexOf('.');
  const m = PROGRAM_LABEL.exec(dot < 0 ? host : host.slice(0, dot));
  if (!m) return { kind: 'host', host };
  const program = programName(m[3]!);
  return { kind: 'program', project: m[1]!, computer: m[2]!, program, n: Number(m[4] ?? (program === 'ssh' ? 22 : 1)), server: dot < 0 ? '' : host.slice(dot + 1).split('.')[0]! };
}

type Found = { readonly shape: Shape; readonly sure: boolean };
const sure = (shape: Shape): Found => ({ shape, sure: true });
const maybe = (shape: Shape): Found => ({ shape, sure: false });

function readUrl(t: string, env: TextEnv): Found | null {
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.+$/, '');
  if (u.protocol === 'ssh:' || u.protocol === 'sftp:') return host === 'github.com' ? sure(repoOf(u.pathname) ?? { kind: 'host', host }) : sure(hostShape(host));
  if (u.protocol !== 'http:' && u.protocol !== 'https:' && u.protocol !== 'ws:' && u.protocol !== 'wss:') return host ? sure({ kind: 'host', host }) : null;
  let own = '';
  try { own = env.origin ? new URL(env.origin).hostname.toLowerCase() : ''; } catch { own = ''; }
  const mine = own !== '' && (host === own || host.endsWith('.' + own));
  if (u.hash.startsWith('#/') && (mine || HUB_FILES.test(u.pathname) || host === 'localhost' || host === '127.0.0.1')) {
    const to = hubPlace(u.hash);
    if (to) return sure({ kind: 'hub', to });
  }
  const shape = hostShape(host);
  if (shape.kind === 'program') return sure(shape);
  if (host === 'github.com' || host === 'www.github.com') return sure(repoOf(u.pathname) ?? shape);
  if (/^\/api\//.test(u.pathname) || /(?:^|\.)api\./.test(host)) return sure(apiThings(u.pathname, host) ?? shape);
  return sure(shape);
}

/** One piece of text without a space in it. */
function readToken(t: string, env: TextEnv): Found | null {
  const low = t.toLowerCase();
  if (ID.test(low)) return sure({ kind: 'id', start: low, end: low });
  const shown = MASKED_PROGRAM.exec(low);
  if (shown) {
    const program = programName(shown[3]!);
    return sure({ kind: 'program', project: shown[1]!.replace('...', '…'), computer: shown[2]!.replace('...', '…'), program, n: Number(shown[4] ?? (program === 'ssh' ? 22 : 1)), server: shown[5] ?? '' });
  }
  const masked = MASKED_ID.exec(t);
  if (masked) return sure({ kind: 'id', start: masked[1]!.toLowerCase(), end: masked[2]!.toLowerCase() });
  if (/^\/?#\//.test(t)) { const to = hubPlace(t.replace(/^\//, '')); return to ? sure({ kind: 'hub', to }) : null; }
  if (SCHEME.test(t)) return readUrl(t, env);
  const git = /^git@github\.com:(.+)$/i.exec(t);
  if (git) { const repo = repoOf(git[1]!); return repo && sure(repo); }
  if (t.startsWith('/')) {
    const api = apiThings(t.split(/[?#]/)[0]!, '');
    if (api) return sure(api);
    const to = /[?&](?:sel|psel|computer|server|address)=/.test(t) ? hubPlace(t) : null;
    return to ? sure({ kind: 'hub', to }) : null;
  }
  // A note, a Bot or a chat with the computer it is on: `<computer>~<note>`, `<computer>|<realm>/<bot>`.
  if (/^[0-9a-f]{24}[~|]./i.test(t)) return sure({ kind: 'ref', ref: t });
  if (/^(?:ses|cht|chat|msg|bot|snap|note)_[A-Za-z0-9_-]{6,}$/.test(t)) return sure({ kind: 'ref', ref: t });
  // A bare host, with or without a user, a port or a path.
  const m = /^(?:[^\s/@]+@)?([^\s/@:?#]+)(?::(\d{1,5}|[~/][^\s]*)?)?([/?#].*)?$/u.exec(t);
  const host = m?.[1]?.toLowerCase().replace(/\.+$/, '');
  if (host && (HOST.test(host) || PROGRAM_LABEL.test(host))) {
    const shape = hostShape(host);
    if (shape.kind === 'program') return sure(shape);
    if (m![3] && !t.includes('@')) {
      const read = readUrl('https://' + t, env);
      if (read && read.shape.kind !== 'host') return read;
    }
    // `atlas.00a1`: the end of an id has no host's ending in it but for a few ("ab.cafe"): the caller compares both.
    const sel = m![3] || t.includes('@') ? null : /^(.+)\.([0-9a-f]{4}|[0-9a-f]{12})$/i.exec(t);
    if (sel) return { shape: { kind: 'sel', name: sel[1]!, end: sel[2]!.toLowerCase() }, sure: sel[2]!.length === 12 };
    return env.proxy && familyDomains(env.proxy).some((d) => host.endsWith('.' + d)) ? sure(shape) : maybe(shape);
  }
  const named = /^(.+)\.([0-9a-f]{12})$/i.exec(t);
  if (named) return sure({ kind: 'sel', name: named[1]!, end: named[2]!.toLowerCase() });
  // Four letters of an id may be a word as well ("cafe", "2024"); eight with a digit among them hardly are.
  if (/^[0-9a-f]{4,23}$/.test(low)) return { shape: { kind: 'id', start: low, end: low, part: true }, sure: low.length >= 8 && /[0-9]/.test(low) && /[a-f]/.test(low) };
  return null;
}

/** The host in the words of an ssh command (without `ssh` itself). */
function sshHost(words: readonly string[], env: TextEnv): Found | null {
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (SSH_VALUE.test(w)) { i++; continue; }
    if (w.startsWith('-')) continue;
    const t = bare(w);
    const read = readToken(t, env);
    if (read && (read.shape.kind === 'program' || read.shape.kind === 'host')) return { shape: read.shape, sure: true };
    // rsync and scp name files before the host.
    const name = /^(?:[^\s@/]+@)?([^\s@/:]+)(?::.*)?$/.exec(t)?.[1], said = t.includes('@') || t.includes(':');
    // Only a word behind ssh ("ssh keys", "ssh into my server") may be a name, and is a search as well.
    if (name && (said || i === words.length - 1)) return { shape: { kind: 'host', host: name.toLowerCase() }, sure: said || words.some((x) => /^-[a-zA-Z]/.test(x)) };
  }
  return null;
}

/** What the text means. Never throws; what it cannot read is words. */
export function whatText(raw: string, env: TextEnv = {}): Meant {
  const words = (text: string): Meant => ({ kind: 'words', text, alone: false, sure: false });
  if (raw.length > TEXT_MAX) return words(raw.slice(0, TEXT_MAX).trim());
  const text = bare(oneLine(bare(raw)));
  if (!text) return words('');
  const given = bare(text.replace(/^[$#>]\s+/, '').replace(METHOD, '').replace(LABEL, ''));
  const as = (f: Found, alone: boolean): Meant => ({ ...f.shape, text: given, alone, sure: f.sure });
  if (!/\s/.test(given)) {
    const read = readToken(given, env);
    return read ? as(read, true) : words(text);
  }
  const parts = given.split(/\s+/);
  const command = parts[0]!.toLowerCase();
  if (SSH_COMMAND.test(command)) {
    const read = sshHost(parts.slice(1), env);
    if (read) return as(read, true);
  }
  let best: Found | null = null, others = 0;
  for (const p of parts) {
    const read = readToken(bare(p), env);
    if (read?.sure && !best) best = read;
    else others++;
  }
  if (!best) return words(text);
  return as(best, LINK_COMMAND.test(command) || others < 2);
}

/** The text is a link or an id and nothing else: it stays here, no AI is offered it. An address with an id in it opens something for
 *  whoever has it. */
export const isPrivate = (m: Meant): boolean => m.alone && m.sure && m.kind !== 'repo';

// ---- comparing with what the person has ----

/** A computer as the lists of the Hub hold it. */
export interface FindableComputer {
  readonly id: string;
  readonly name: string;
  readonly project?: string | undefined;
  readonly projectName?: string | undefined;
  /** The name its SSH is reached by. */
  readonly ssh?: string | undefined;
  readonly location?: string | undefined;
  readonly place?: string | undefined;
  readonly server?: { readonly name: string; readonly host?: string | undefined; readonly city?: string | undefined; readonly id?: string | undefined } | undefined;
}

/** Whether an id is the one meant: whole, by its start and end (`c0a7…00a1`), or by a part of it that was typed. */
export function idFits(id: string | undefined, m: { readonly start: string; readonly end: string; readonly part?: boolean }): boolean {
  if (!id) return false;
  const x = id.toLowerCase();
  if (m.part) return x.startsWith(m.start) || x.endsWith(m.end) || (m.start.length >= 6 && x.includes(m.start));
  return x.startsWith(m.start) && x.endsWith(m.end);
}
/** An id in an address, whole or as it is shown there. */
export const idIs = (id: string | undefined, shown: string): boolean => {
  const [start = '', end = start] = shown.split('…');
  return idFits(id, { start, end });
};

/** `c.name`, as a link has it (computerSel, computerHandle). A link of today goes by the end of the id alone. */
const selFits = (c: FindableComputer, name: string, end: string): boolean =>
  c.id.endsWith(end) && (end.length >= 12 || c.name.toLowerCase() === name.toLowerCase());

/** Whether a Hub address is about this computer. */
export function hubIsAbout(c: FindableComputer, to: string): boolean {
  const [path = '', q = ''] = to.split('?');
  const keys = new URLSearchParams(q);
  if (keys.get('cid') === c.id || (keys.get('idend') && c.id.endsWith(keys.get('idend')!))) return true;
  const named = [keys.get('computer'), keys.get('a'), path.startsWith('/computers') || path.startsWith('/notes') || path.startsWith('/bots') ? keys.get('sel') : null, /^\/board\/open\/([^/]+)/.exec(path)?.[1]];
  return named.some((v) => {
    if (!v) return false;
    const sel = decoded(v);
    if (sel.startsWith(c.id)) return true;
    const m = /^(.+)\.([0-9a-f]{4}|[0-9a-f]{12})$/i.exec(sel);
    return !!m && selFits(c, m[1]!, m[2]!.toLowerCase());
  });
}

const PARTS = /[\s·,./-]+/;
/** The words a person may say for a computer, folded once: with 500 of them a letter costs no time. */
const said = new WeakMap<object, { name: string; begins: readonly string[] }>();
function wordsOf(c: FindableComputer): { name: string; begins: readonly string[] } {
  const had = said.get(c);
  if (had) return had;
  const around = [c.server?.name, c.server?.host, c.server?.city, c.location, c.place, c.projectName].filter((x): x is string => !!x).map((x) => foundByBoth(x).toLowerCase());
  const own = { name: c.name.toLowerCase(), begins: [...new Set([...around, ...around.flatMap((x) => x.split(PARTS))])].filter(Boolean) };
  said.set(c, own);
  return own;
}

/** Whether the typed words name this computer: each of them is in its name, or begins its server, its place or its project. Those are
 *  meant only by a longer word. */
export function wordsFit(c: FindableComputer, words: readonly string[], whole = words.join(' ')): boolean {
  const w = wordsOf(c);
  if (w.name.includes(whole) || (whole.length > 2 && w.begins.some((x) => x.startsWith(whole)))) return true;
  return words.length > 1 && words.every((x) => w.name.includes(x) || (x.length > 2 && w.begins.some((y) => y.startsWith(x))));
}

/** Tells which of the listed computers a text means. One reading per text; then a comparison per computer. */
export function computerFinder(m: Meant): (c: FindableComputer) => boolean {
  const low = m.text.toLowerCase();
  const words = low.split(/\s+/).filter(Boolean);
  // A name or a place always counts: "cafe" is a computer before it is a part of an id.
  const byWords = (c: FindableComputer) => words.length > 0 && wordsFit(c, words, low);
  switch (m.kind) {
    case 'words': return byWords;
    case 'id': return (c) => idFits(c.id, m) || idFits(c.project, m) || idFits(c.server?.id, m) || (!m.sure && byWords(c));
    case 'sel': return (c) => selFits(c, m.name, m.end) || (!m.sure && byWords(c));
    case 'ref': return (c) => m.ref.toLowerCase().startsWith(c.id);
    case 'program': return (c) => idIs(c.id, m.computer);
    case 'host': return (c) => c.ssh?.toLowerCase() === m.host || c.name.toLowerCase() === m.host || c.server?.host?.toLowerCase() === m.host || (!m.sure && byWords(c));
    case 'hub': {
      const [path = '', q = ''] = m.to.split('?');
      const server = path === '/computers/servers' ? new URLSearchParams(q).get('server') : null;
      const project = path === '/computers/projects' ? new URLSearchParams(q).get('psel') : null;
      if (server) return (c) => c.server?.host === server || c.server?.id === server;
      if (project) return (c) => !!c.project && c.project.endsWith(project.slice(project.lastIndexOf('.') + 1));
      return (c) => hubIsAbout(c, m.to);
    }
    case 'api': {
      const of = (kind: IdKind) => m.things.findLast((x) => x.kind === kind)?.id;
      const computer = of('computer'), project = of('project'), server = of('server');
      return (c) => computer ? c.id === computer : project ? c.project === project : !!server && c.server?.id === server;
    }
    case 'repo': return () => false;
  }
}

/** The computers a typed or pasted text means, in the order they are listed. */
export const computersMeant = <C extends FindableComputer>(m: Meant, list: readonly C[]): C[] => list.filter(computerFinder(m));

/** Whether what is listed under this address (or name) is meant: Bots, chats and notes, which carry their id in their address. */
export function placeMeant(to: string, m: Meant): boolean {
  const at = decoded(to);
  switch (m.kind) {
    case 'ref': return at.includes(m.ref);
    case 'id': return m.part ? m.start.length >= 6 && at.toLowerCase().includes(m.start) : m.start === m.end && at.toLowerCase().includes(m.start);
    case 'hub': {
      const [path = '', q = ''] = m.to.split('?'), [own = '', has = ''] = to.split('?');
      if (path !== own) return false;
      const asked = new URLSearchParams(q), have = new URLSearchParams(has);
      if (path.startsWith('/ai/c/')) return !asked.get('idend') || !have.get('idend') || asked.get('idend') === have.get('idend');
      return !!asked.get('sel') && asked.get('sel') === have.get('sel');
    }
    case 'api': {
      const last = m.things.at(-1);
      return !!last && (last.kind === 'bot' || last.kind === 'chat' || last.kind === 'note') && at.includes(last.id);
    }
    default: return false;
  }
}
