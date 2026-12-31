// A link or an id typed into the search on top: the thing itself comes first, with what it is and the ways on. Plain data, as
// find.pure.ts; CommandPalette.tsx runs the rows. Nothing here reads anything: the text is compared with the lists the shell holds.
// "Open the page" and "Copy" take the address the Hub itself builds for the computer it found, never the pasted one: of that one only
// a port's page is kept, and only where it can start nothing and holds no key (core linkPage).
import { computerFinder, computerHandle, computerHref, computerSel, computersMeant, hubIsAbout, idFits, isPrivate, pageOfLink, placeMeant, portAddress, type Meant } from '@core';
import { shownStateOf, type ShellComputer, type ShellRealm } from '../../context';
import type { FindRow } from './FindWindow';
import type { Thing } from './find.pure';

/** The rows that act in place: open an address in a new tab, copy, look in every realm. */
export const PASTE_OPEN = 'paste:open', PASTE_COPY = 'paste:copy', PASTE_ALL = 'paste:all';

type Word =
  | 'find.p.terminal' | 'find.p.desktop' | 'find.p.files' | 'find.p.notes' | 'find.p.browser' | 'find.p.ssh' | 'find.p.program' | 'find.p.port' | 'find.p.project' | 'find.p.server' | 'find.p.realm' | 'find.p.repo'
  | 'find.p.snapshot' | 'find.p.vm' | 'find.p.on' | 'find.p.open' | 'find.p.copy' | 'find.p.copySsh' | 'find.p.all' | 'find.p.title' | 'find.p.reading' | 'find.p.noId' | 'find.p.noLink' | 'find.p.noIdIn' | 'find.p.noLinkIn' | 'find.p.some' | 'find.p.part' | 'find.p.unread';
type Say = (key: Word, vars?: Record<string, string | number>) => string;

/** An address of the person's own list (pages/domains menuRows). */
export interface OwnAddress { readonly key: string; readonly name: string; readonly href: string; readonly url?: string | undefined; readonly host?: string | undefined; readonly computer?: string | null | undefined }

/** The person's projects and servers, also those without a computer (pages/computers menuHolders). */
export interface Holders {
  readonly projects: readonly { readonly id: string; readonly name: string }[];
  readonly servers: readonly { readonly id: string; readonly name: string; readonly host: string }[];
  /** Neither list has more than was read. */
  readonly whole: boolean;
}

export interface Lists {
  readonly computers: readonly ShellComputer[];
  readonly realms: readonly ShellRealm[];
  readonly realmId: string;
  /** Bots, chats and what else the shell holds; undefined: still being read. null: not compared here (the terminal). */
  readonly things: readonly Thing[] | null | undefined;
  /** undefined: still being read, or not asked for; null: they could not be read. */
  readonly addresses?: readonly OwnAddress[] | null | undefined;
  readonly holders?: Holders | null | undefined;
  /** The list of computers has not answered yet; it could not be read; it has more pages than were read. */
  readonly loading: boolean;
  readonly unread?: boolean;
  readonly more: boolean;
  /** The person may look in all realms from here. */
  readonly mayAll: boolean;
  readonly serves: (to: string) => boolean;
}

export interface Pasted {
  /** The things meant, the best first; empty: nothing the person may see has it. */
  readonly found: readonly FindRow[];
  /** What can be done with the first one besides going there. */
  readonly ways: readonly FindRow[];
  /** Where a row leads. The rows without one act in place. */
  readonly to: ReadonlyMap<string, string>;
  readonly open?: string | undefined;
  readonly copy?: string | undefined;
  /** The title above the first row: what it was found by, or why nothing was. */
  readonly title: string;
  /** The text is a link or an id and nothing else: nothing else is searched with it, and no AI is offered it. */
  readonly only: boolean;
  /** It was found by the name of a server or a project, which may be a word of the search too ("Notes"): what the search finds itself
   *  stands above it. */
  readonly named: boolean;
}

/** Whether a text may name a project or a server that has no computer: only then their lists are read. */
export const asksHolders = (m: Meant): boolean => m.sure && (m.kind === 'id'
  || (m.kind === 'hub' && /^\/computers\/(?:projects|servers)\?/.test(m.to))
  || (m.kind === 'api' && /^(?:project|server)$/.test(m.things.at(-1)?.kind ?? '')));

const BOARD = new Set(['terminal', 'browser', 'code', 'sqlite']);
const WORD: Readonly<Record<string, Word>> = { terminal: 'find.p.terminal', desktop: 'find.p.desktop', display: 'find.p.desktop', files: 'find.p.files', notes: 'find.p.notes', browser: 'find.p.browser', ssh: 'find.p.ssh' };
/** How many computers of a project or a server stand under it. */
const ON_IT = 6;
const isPort = (program: string) => program === 'http' || program === 'https';

/** What the text means on these lists, or null where it is words for the search. */
export function pastedOf(m: Meant, lists: Lists, t: Say): Pasted | null {
  if (!m.text) return null;
  const { computers, realms, serves } = lists, things = lists.things ?? [];
  const only = isPrivate(m);
  let named = false;
  const to = new Map<string, string>();
  const found: FindRow[] = [];
  let open: string | undefined, copy: string | undefined, copies: Word = 'find.p.copy';
  const add = (row: FindRow, leads: string) => { if (serves(leads) && !found.some((x) => x.id === row.id)) { found.push(row); to.set(row.id, leads); } };
  const mark = (c: ShellComputer) => ({ kind: 'computer', name: c.name, color: c.color }) as const;
  const at = (c: ShellComputer) => ({ ...(c.place ? { line: c.place } : {}), ...(c.flag ? { flag: c.flag } : {}), computer: c.id });
  const addThing = (x: Thing) => add({ ...x, id: 'paste:' + x.id }, x.to);
  const addComputer = (c: ShellComputer) => {
    const own = things.find((x) => x.id === 'computer:' + c.id);
    if (own) addThing(own);
    else add({ id: 'paste:computer:' + c.id, name: c.name, mark: mark(c), ...at(c) }, computerHref(computerSel(c)));
  };
  // By its id: two servers of one account can stand on one host and then have the same exact name.
  const addServer = (c: ShellComputer) => c.server && add({ id: 'paste:server:' + (c.server.id ?? c.server.host ?? c.server.name), name: t('find.p.server', { name: c.server.name }), mark: { kind: 'sign', sign: 'server' }, ...(c.place ? { line: c.place } : {}), ...(c.flag ? { flag: c.flag } : {}) },
    '/computers/servers?server=' + encodeURIComponent(c.server.id ?? c.server.host ?? c.server.name));
  const addProjectOf = (id: string, name: string | undefined) => add({ id: 'paste:project:' + id, name: t('find.p.project', { name: name ?? id.slice(-4) }), mark: { kind: 'sign', sign: 'folder' } },
    '/computers/projects?psel=' + encodeURIComponent(`${name ?? 'project'}.${id.slice(-4)}`) + '&win=project-overview');
  const addProject = (c: ShellComputer) => c.project && addProjectOf(c.project, c.projectName);
  /** A project or a server no listed computer is in or on. */
  const addHolders = (project: ((id: string) => boolean) | null, server: ((s: Holders['servers'][number]) => boolean) | null) => {
    if (project) for (const p of lists.holders?.projects ?? []) if (project(p.id)) addProjectOf(p.id, p.name);
    if (server) for (const s of lists.holders?.servers ?? []) if (server(s)) add({ id: 'paste:server:' + (s.id || s.host), name: t('find.p.server', { name: s.name }), mark: { kind: 'sign', sign: 'server' } }, '/computers/servers?server=' + encodeURIComponent(s.id || s.host));
  };
  const addRealm = (r: ShellRealm) => { const id = 'realm:' + r.id; if (!found.some((x) => x.id === id)) found.push({ id, name: t('find.p.realm', { name: r.name }), mark: { kind: 'icon', icon: 'realm' } }); };

  /** A program, a port or the SSH of a computer: its place in the Hub, then its own page. */
  const addProgram = (c: ShellComputer, program: string, n: number) => {
    const sel = computerHref(computerSel(c)), handle = encodeURIComponent(computerHandle(c)), runs = shownStateOf(c) === 'running';
    const name = isPort(program) ? t('find.p.port', { port: n, name: c.name })
      : WORD[program] ? t(WORD[program], { name: c.name }) + (n > 1 && (program === 'terminal' || program === 'desktop') ? ` (${n})` : '')
        : t('find.p.program', { program, name: c.name });
    const place = program === 'ssh' ? sel + '&tab=connect'
      : program === 'desktop' || program === 'display' ? sel + '&tab=desktop'
        : isPort(program) ? (runs ? `/board/open/${handle}/port-${n}` : sel + '&tab=programs')
          : program === 'files' && runs ? '/files?' + new URLSearchParams({ a: computerHandle(c), ap: '~/', acid: c.id }).toString()
            : program === 'notes' && runs ? '/notes'
              : BOARD.has(program) && runs ? `/board/open/${handle}/${program}-${Math.max(n, 1)}` : sel + '&tab=programs';
    add({ id: `paste:${c.id}:${program}-${n}`, name, mark: mark(c), ...at(c) }, serves(place) ? place : sel);
    if (program === 'ssh') { if (c.ssh) { copy = `ssh ${c.ssh}`; copies = 'find.p.copySsh'; } }
    else if (c.target) {
      const own = portAddress(c.target.project, c.target.container, n, program);
      const page = own && isPort(program) && /^https?:/i.test(m.text) ? pageOfLink(m.text, n) : null;
      copy = own ? own + (page && page !== '/' ? page : '') : undefined;
      if (runs && copy) open = copy;
    }
    addComputer(c);
  };

  const fits = computerFinder(m);
  const listed = computers.filter((c) => c.lifecycle !== 'gone');
  /** A server's or a project's whole name ("Bright Lynx", "fra-7"; of a technical one its beginning): it, then its computers. No other
   *  search knows these names. A computer called the same stands first. */
  const addNamed = () => {
    const said = m.text.toLowerCase();
    // A technical name is no word of a language: what it finds stands first.
    const byHost = (c: ShellComputer) => /[-\d]/.test(said) && (c.server?.host?.toLowerCase() === said || (said.length > 2 && !!c.server?.host?.toLowerCase().startsWith(said)));
    const onServer = (c: ShellComputer) => byHost(c) || c.server?.name.toLowerCase() === said || c.server?.host?.toLowerCase() === said;
    const inProject = (c: ShellComputer) => c.projectName?.toLowerCase() === said;
    const hits = listed.filter((c) => onServer(c) || inProject(c));
    if (!hits.length) return;
    named = !hits.some(byHost);
    listed.filter((c) => c.name.toLowerCase() === said).forEach(addComputer);
    for (const c of hits) { if (onServer(c)) addServer(c); if (inProject(c)) addProject(c); }
    hits.slice(0, ON_IT).forEach(addComputer);
  };
  switch (m.kind) {
    case 'program': {
      const c = listed.find(fits);
      if (c) addProgram(c, m.program, m.n);
      break;
    }
    case 'id': {
      for (const c of listed.filter((x) => idFits(x.id, m))) addComputer(c);
      for (const c of listed.filter((x) => idFits(x.project, m))) addProject(c);
      for (const c of listed.filter((x) => idFits(x.server?.id, m))) addServer(c);
      for (const r of realms) if (idFits(r.id, m)) addRealm(r);
      if (!found.length && m.sure) addHolders((id) => idFits(id, m), (s) => idFits(s.id, m));
      if (!m.part) listed.filter((x) => idFits(x.project, m) || idFits(x.server?.id, m)).slice(0, ON_IT).forEach(addComputer);
      for (const x of things) if (x.group !== 'computers' && x.group !== 'files' && placeMeant(x.to, m)) addThing(x);
      break;
    }
    case 'sel': case 'ref': {
      for (const x of things) if (x.group !== 'files' && placeMeant(x.to, m)) addThing(x);
      if (m.kind === 'sel') for (const c of computersMeant(m, listed)) if (m.sure || c.id.endsWith(m.end)) addComputer(c);
      break;
    }
    case 'host': {
      const c = listed.find((x) => x.ssh?.toLowerCase() === m.host) ?? listed.find((x) => x.name.toLowerCase() === m.host);
      if (c) addProgram(c, 'ssh', 22);
      const own = lists.addresses?.find((x) => x.host?.toLowerCase() === m.host || x.name.toLowerCase() === m.host);
      if (own) {
        const on = listed.find((x) => x.id === own.computer);
        add({ id: 'paste:address', name: own.host ?? own.name, mark: { kind: 'sign', sign: 'web' }, ...(on ? { line: t('find.p.on', { name: on.name }) } : {}) }, own.href);
        copy = open = own.url;
        if (on) addComputer(on);
      }
      break;
    }
    case 'hub': {
      const thing = things.find((x) => x.group !== 'files' && placeMeant(x.to, m));
      if (thing) { addThing(thing); break; }
      const [path = '', q = ''] = m.to.split('?');
      const board = /^\/board\/open\/[^/]+\/([a-z]+)-(\d{1,5})$/.exec(path), tab = new URLSearchParams(q).get('tab');
      const c = listed.find(path.startsWith('/computers/') ? fits : (x) => hubIsAbout(x, m.to));
      if (!c) {
        const asked = new URLSearchParams(q), psel = asked.get('psel'), server = asked.get('server');
        if (path === '/computers/projects' && psel) addHolders((id) => id.endsWith(psel.slice(psel.lastIndexOf('.') + 1)), null);
        if (path === '/computers/servers' && server) addHolders(null, (s) => s.host === server || s.id === server);
        break;
      }
      if (path === '/computers/servers') addServer(c);
      else if (path === '/computers/projects') addProject(c);
      else if (board) addProgram(c, board[1] === 'port' ? 'http' : board[1]!, Number(board[2]));
      else if (path === '/files') addProgram(c, 'files', 1);
      else if (tab === 'desktop') addProgram(c, 'desktop', 1);
      else addComputer(c);
      // The very place that was pasted, where it says more than the thing's own page.
      if (found[0] && !board && path !== '/files' && serves(m.to)) to.set(found[0].id, m.to);
      break;
    }
    case 'api': {
      const last = m.things.at(-1)!;
      const c = listed.find(fits);
      if (c && last.kind === 'computer') addComputer(c);
      else if (c && last.kind === 'project') addProject(c);
      else if (c && last.kind === 'server') addServer(c);
      else if (c && (last.kind === 'snapshot' || last.kind === 'vm')) {
        const vm = last.kind === 'vm';
        add({ id: 'paste:' + last.kind, name: t(vm ? 'find.p.vm' : 'find.p.snapshot', { name: c.name }), mark: mark(c), ...at(c) }, computerHref(computerSel(c)) + (vm ? '&tab=programs' : '&tab=storage'));
        addComputer(c);
      } else if (last.kind === 'project') addHolders((id) => id === last.id, null);
      else if (last.kind === 'server') addHolders(null, (s) => s.id === last.id);
      else if (last.kind === 'realm') for (const r of realms) { if (r.id === last.id) addRealm(r); }
      for (const x of things) if (x.group !== 'computers' && placeMeant(x.to, m)) addThing(x);
      break;
    }
    case 'repo': {
      add({ id: 'paste:repo', name: m.repo, mark: { kind: 'icon', icon: 'github' }, line: t('find.p.repo') }, '/programs?win=run&gh=' + encodeURIComponent(m.repo));
      open = copy = 'https://github.com/' + m.repo;
      break;
    }
  }
  if (!found.length && !m.sure) addNamed();
  // A part of an id, or a name with a dot, is a word like any other until something has it.
  if (!found.length && !only) return null;
  if (found.length) {
    const ways: FindRow[] = [
      ...(open ? [{ id: PASTE_OPEN, name: t('find.p.open'), mark: { kind: 'icon', icon: 'external' } } satisfies FindRow] : []),
      ...(copy ? [{ id: PASTE_COPY, name: t(copies), mark: { kind: 'icon', icon: 'copy' } } satisfies FindRow] : []),
    ];
    return { found, ways, to, open, copy, title: t('find.p.title'), only, named };
  }
  const holds = asksHolders(m), ofThings = m.kind !== 'host' && m.kind !== 'program';
  const waits = lists.loading || (m.kind === 'host' && lists.addresses === undefined) || (holds && lists.holders === undefined) || (ofThings && lists.things === undefined);
  // What was not compared is not called missing.
  const part = lists.things === null || (m.kind === 'host' && lists.addresses === null) || (holds && !lists.holders?.whole);
  const realm = lists.realmId === 'all' ? '' : realms.find((r) => r.id === lists.realmId)?.name ?? '';
  const byId = m.kind === 'id' || m.kind === 'ref' || m.kind === 'sel';
  const title = waits ? t('find.p.reading') : lists.unread ? t('find.p.unread') : lists.more ? t('find.p.some', { count: computers.length }) : part ? t('find.p.part')
    : realm ? t(byId ? 'find.p.noIdIn' : 'find.p.noLinkIn', { realm }) : t(byId ? 'find.p.noId' : 'find.p.noLink');
  return { found, ways: !waits && realm && lists.mayAll ? [{ id: PASTE_ALL, name: t('find.p.all'), mark: { kind: 'icon', icon: 'realm' } }] : [], to, title, only, named };
}
