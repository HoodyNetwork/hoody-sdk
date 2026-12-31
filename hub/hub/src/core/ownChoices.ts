// ownChoices.ts: what a person may choose behind an own data entry: their computers, and on a chosen one its scripts,
// programs, pages or Bots. Read only while something is being chosen (`on`); it lists, it never calls a script.
import { useQuery } from '@tanstack/react-query';
import { compareNatural } from '../kit/lang';
import type { OwnShape } from '../kit/theme/v3/tiles';
import type { Reading } from '../kit/tiles/tile.read';
import { api } from './api';
import { useDashboardBots } from './bots';
import { computerState } from './computer';
import { capture } from './ctx';
import { readingOf, mapReading } from './dashboardSources';
import { EXEC_DEFAULT, execRoot } from './exec';
import { connectionOf, useOwnComputers, type OwnConnection } from './ownData';
import { useComputersAll } from './power';
import { programModel } from './program-model';
import { programRoutes } from './programs';
import { prefix, useCore } from './query';
import { isPlainRecord } from './shape';
import { scriptListRoute } from './sharedReads';

export interface OwnChoice {
  id: string;
  name: string;
  /** What is written beside it: a script's path, a page's port. */
  small?: string;
  connection: OwnConnection;
}
export interface ComputerChoice { id: string; name: string; running: boolean }

const FILE = /^default\/([1-9]\d{0,3})\/(.+)\.(?:ts|js)$/;
/** The address a script answers on, from its file ("default/1/my-app/signups.ts" is "/my-app/signups", an index file its folder);
 *  null for one with a changing part in its address, and for a file that is no script (a test, a hidden or shared one). */
export function scriptAddress(file: unknown): { folder: number; path: string } | null {
  const m = typeof file === 'string' ? FILE.exec(file) : null;
  if (!m) return null;
  const parts = m[2]!.split('/');
  if (parts.some((p) => !/^[A-Za-z0-9~-][A-Za-z0-9._~-]*$/.test(p)) || /\.(d|test|spec)$/.test(m[2]!) || parts.includes('node_modules')) return null;
  if (parts.at(-1) === 'index') parts.pop();
  return { folder: Number(m[1]), path: `/${parts.join('/')}` };
}

/** The scripts of a list answer that can be called: `scripts` (paths from the root) or `entries` (paths below the folder that
 *  was asked for). One that is switched off is left out. Null: not a list, which is not the same as an empty one. */
export function scriptsOf(raw: unknown, shape: 'values' | 'script' | 'page', computer: string): OwnChoice[] | null {
  const body = isPlainRecord(raw) ? raw : {};
  const list = [body.scripts, body.entries, body.files, body.items].find(Array.isArray) as unknown[] | undefined;
  if (!list) return null;
  return list.flatMap((f): OwnChoice[] => {
    if (!isPlainRecord(f) || typeof f.path !== 'string' || f.isDirectory === true || (typeof f.type === 'string' && f.type !== 'file')) return [];
    const at = scriptAddress(/^default\/\d+\//.test(f.path) ? f.path : execRoot(EXEC_DEFAULT) + f.path.replace(/^\/+/, ''));
    const notes = isPlainRecord(f.magicComments) ? f.magicComments : {};
    if (!at || notes.enabled === false) return [];
    const connection = connectionOf(shape === 'page' ? { shape, computer, at: { exec: at.folder }, path: at.path } : { shape, computer, folder: at.folder, path: at.path });
    const label = typeof notes.label === 'string' ? notes.label.trim() : '';
    const address = at.path.slice(1) || 'index';
    return connection ? [{ id: `${at.folder}${at.path}`, name: label || address, ...(label ? { small: address } : {}), connection }] : [];
  }).sort((a, b) => compareNatural(a.name, b.name));
}

function programsOf(raw: unknown, shape: 'program' | 'page', computer: string): OwnChoice[] | null {
  const rows = programModel(raw)?.rows.filter((r) => r.scope === 'yours');
  return rows ? rows.flatMap((r): OwnChoice[] => {
    // A page of a program: the port it listens on.
    const connection = connectionOf(shape === 'program' ? { shape, computer, program: r.id } : { shape, computer, at: { http: r.port }, path: '/' });
    return connection ? [{ id: r.key, name: r.name, ...(shape === 'page' ? { small: String(r.port) } : {}), connection }] : [];
  }) : null;
}

/** The computers to choose from, and what the chosen one offers for this shape (a `computer` or `bot` needs no computer). */
export function useOwnChoices(shape: OwnShape, computer: string | null, on: boolean): { computers: Reading<readonly ComputerChoice[]>; choices: Reading<readonly OwnChoice[]> } {
  const s = useCore();
  const all = useComputersAll({ enabled: on });
  const find = useOwnComputers(on);
  const { read: bots } = useDashboardBots(on && shape === 'bot');
  const at = computer !== null ? find(computer) : null;
  const target = at && 'target' in at ? at.target : null;
  const signedIn = on && s.account !== null && !s.loggingOut;
  const key = (what: string) => [...prefix(s), 'own-choices', what, computer];
  const scripts = useQuery<unknown>({
    queryKey: key('scripts'),
    queryFn: ({ signal }) => api(scriptListRoute, { target: target!, index: EXEC_DEFAULT, query: { recursive: true, metadata: true, include_comments: true }, ctx: capture(target!), signal }),
    enabled: signedIn && target !== null && (shape === 'values' || shape === 'script' || shape === 'page'),
  });
  const programs = useQuery<unknown>({
    queryKey: key('programs'),
    queryFn: ({ signal }) => api(programRoutes.overview, { target: target!, ctx: capture(target!), signal }),
    enabled: signedIn && target !== null && (shape === 'program' || shape === 'page'),
  });

  const computers: Reading<readonly ComputerChoice[]> = all.rows === null
    ? (all.failed ? { s: 'no', why: { w: 'unreachable' } } : { s: 'loading' })
    : { s: 'ok', v: all.rows.flatMap((c) => (typeof c.id === 'string' && typeof c.name === 'string' ? [{ id: c.id, name: c.name, running: computerState(c.status) === 'running' }] : [])), ...(all.failed || all.more || all.capped ? { part: true as const } : {}) };

  const choices = ((): Reading<readonly OwnChoice[]> => {
    if (shape === 'computer') return mapReading(computers, (list) => list.map((c): OwnChoice => ({ id: c.id, name: c.name, connection: { shape, computer: c.id } })));
    if (shape === 'bot') {
      return mapReading(bots, (list) => list.flatMap((b): OwnChoice[] => {
        const [c, realm, bot] = b.key.split('~');
        const connection = connectionOf({ shape, computer: c, realm, bot });
        return connection ? [{ id: b.key, name: b.name, connection }] : [];
      }));
    }
    if (computer === null || at === null) return { s: 'loading' };
    if ('why' in at) return at.why === 'loading' ? { s: 'loading' } : { s: 'no', why: at.why };
    if (shape === 'program') return mapReading(readingOf<unknown>(programs), (raw) => programsOf(raw, shape, computer));
    const files = mapReading(readingOf<unknown>(scripts), (raw) => scriptsOf(raw, shape, computer));
    if (shape !== 'page') return files;
    const pages = mapReading(readingOf<unknown>(programs), (raw) => programsOf(raw, shape, computer));
    if (files.s === 'loading' || pages.s === 'loading') return { s: 'loading' };
    // One of the two lists is enough to choose from; only without both there is nothing to say.
    if (files.s === 'no' && pages.s === 'no') return files;
    return { s: 'ok', v: [...(files.s === 'ok' ? files.v : []), ...(pages.s === 'ok' ? pages.v : [])] };
  })();
  return { computers, choices };
}
