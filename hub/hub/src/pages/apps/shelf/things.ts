// What stands on the shelf: the catalogue's apps and the coding agents, in one order (the one of the window "Open an
// app"), and the address of each app's own view. An app the table does not know keeps the catalogue's own words and
// comes last, so one the run kit adds still shows. Pure: no DOM, no network.
import type { PixelSignName } from '@kit/PixelSign';
import { AGENTS, type Agent } from '../agents';
import { categoryOf, type Category } from '../categories';
import { LOGO_FILES, type LogoFile } from '../logos/files';
import type { Item } from '../logic';

export type Kind = Category | 'agents';
/** The shelf's kinds, as its menu lists them. */
export const KINDS: readonly Kind[] = ['agents', 'code', 'web', 'data', 'graphics', 'monitors', 'more'];

export type Thing = { key: string; name: string; kind: Kind } & ({ agent: Agent; item?: undefined } | { item: Item; agent?: undefined });

const ORDER = ['firefox', 'vscodium', 'agent:claude', 'jupyterlab', 'agent:codex', 'agent:gemini', 'agent:opencode', 'mousepad', 'pcmanfm', 'miniserve', 'gimp', 'htop', 'btop', 'ncdu'];
const place = (key: string): number => { const i = ORDER.indexOf(key); return i < 0 ? ORDER.length : i; };

/** Everything on the shelf, in its order. */
export function shelfOf(items: readonly Item[]): Thing[] {
  const all: Thing[] = [
    ...items.map((item): Thing => ({ key: item.id, name: item.name, kind: categoryOf(item.id), item })),
    ...AGENTS.map((agent): Thing => ({ key: `agent:${agent.id}`, name: agent.name, kind: 'agents', agent })),
  ];
  return all.map((x, i) => ({ x, i })).sort((a, b) => place(a.x.key) - place(b.x.key) || a.i - b.i).map(({ x }) => x);
}

/** The apps whose one line this page words itself (strings `what.<id>`). */
export const WORDED = ['firefox', 'vscodium', 'jupyterlab', 'mousepad', 'pcmanfm', 'miniserve', 'gimp', 'htop', 'btop', 'ncdu'] as const;
export type Worded = (typeof WORDED)[number];
export const isWorded = (id: string): id is Worded => (WORDED as readonly string[]).includes(id);

/** The program an app is on the computer, where it is not the app's own id: what "is it there already" looks for. */
const PROGRAM: Readonly<Record<string, string>> = { jupyterlab: 'jupyter-lab', vscodium: 'codium' };
export const programName = (x: Thing): string => (x.agent ? x.agent.exe : x.item.type === 'starter' ? (PROGRAM[x.item.id] ?? x.item.id) : x.item.name);

/** An app's logo (logos.json), by its id or its name in lower case. */
const LOGOS: Readonly<Record<string, string>> = {
  firefox: 'firefox', vscodium: 'vscodium', jupyterlab: 'jupyter', jupyter: 'jupyter', 'jupyter-notebook': 'jupyter', gimp: 'gimp', htop: 'htop',
  claude: 'claude', 'claude code': 'claude', codex: 'codex', 'codex cli': 'codex', gemini: 'gemini', 'gemini cli': 'gemini', opencode: 'opencode',
  ollama: 'ollama', n8n: 'n8n', metabase: 'metabase', gitea: 'gitea', excalidraw: 'excalidraw', grafana: 'grafana', 'uptime kuma': 'uptimekuma', 'uptime-kuma': 'uptimekuma', uptimekuma: 'uptimekuma',
};
/** One of our signs for an app without a logo here. */
const SIGNS: Readonly<Record<string, PixelSignName>> = {
  mousepad: 'list', pcmanfm: 'folder', miniserve: 'share', 'shared folder': 'share', btop: 'pulse', ncdu: 'disk',
};
/** The makers' logos kept as files (../logos/files.ts), by id, name and repository, letters and digits only. */
const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const FILE_OF: ReadonlyMap<string, string> = new Map(Object.entries(LOGO_FILES).flatMap(([id, f]) => [plain(id), ...(f.also ?? [])].map((k) => [k, id] as const)));
export function markOf(...keys: (string | undefined)[]): { logo: string; file?: LogoFile } | { sign: PixelSignName } | null {
  for (const raw of keys) {
    const k = raw?.trim().toLowerCase();
    if (!k) continue;
    if (Object.hasOwn(LOGOS, k)) return { logo: LOGOS[k]! };
    if (Object.hasOwn(SIGNS, k)) return { sign: SIGNS[k]! };
    const id = FILE_OF.get(plain(k));
    if (id !== undefined) return { logo: id, file: LOGO_FILES[id]! };
  }
  return null;
}
/** The one calm sign of every program that has no logo here. */
export const NO_LOGO: PixelSignName = 'window';
export const hasLogo = (...keys: string[]): boolean => { const m = markOf(...keys); return m !== null && 'logo' in m; };

// ── Addresses ──
/** The key that names the app shown. */
export const APP_PARAM = 'app';
const at = (key: string): string => `/apps?${APP_PARAM}=${encodeURIComponent(key)}`;
export const appHref = {
  shelf: '/apps',
  /** An app or agent on the shelf. */
  thing: (x: Pick<Thing, 'key'>): string => at(x.key),
  /** One opened app, by its key in the list of opened apps. */
  run: (key: string): string => at(`run:${key}`),
  /** A GitHub program: its library id, or its address after github.com. */
  github: (key: string): string => at(`github:${key}`),
  /** The whole GitHub library. */
  library: at('library'),
  /** Every opened app. */
  opened: at('opened'),
  /** A search result; what it is stays in memory (results.ts), a reload searches its name again. */
  found: (name: string): string => at(`found:${name}`),
};
export type Shown = { view: 'shelf' } | { view: 'library' } | { view: 'opened' } | { view: 'thing' | 'run' | 'github' | 'found'; id: string };
export function shownOf(value: string): Shown {
  if (!value) return { view: 'shelf' };
  if (value === 'library' || value === 'opened') return { view: value };
  for (const view of ['run', 'github', 'found'] as const) if (value.startsWith(`${view}:`)) return { view, id: value.slice(view.length + 1) };
  return { view: 'thing', id: value };
}
