// What is in a realm and what reaches it: counts of everything that carries it (GET /realms), the keys, and the number of its
// Vault entries. Reads only. A read that failed says "not known", never "none".
import { defineQuery, vaultNamesRoute } from '@core';
import { REALM_ID } from './logic';
import { routes } from './routes';

/** How many of each kind carry the realm; null: this answer did not say. */
export interface Usage { computers: number | null; projects: number | null; servers: number | null; keys: number | null }

const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** The counts by realm. The list holds only realms something carries, so an answer that counts every realm it lists also says that
 *  any other one is empty (usageIn). One that does not is no answer to that: it throws, and the counts stay "not known". */
export function usageOf(raw: unknown): Readonly<Record<string, Usage>> {
  const { realm_ids: ids, usage } = rec(rec(raw).data);
  if (!Array.isArray(ids) || usage === null || typeof usage !== 'object' || Array.isArray(usage)) throw new Error('realms: no counts');
  const out: Record<string, Usage> = {};
  for (const [id, u] of Object.entries(usage)) {
    const x = rec(u);
    if (REALM_ID.test(id)) out[id] = { computers: num(x.computers), projects: num(x.projects), servers: num(x.servers), keys: num(x.auth_tokens) };
  }
  if (ids.some((id: unknown) => typeof id === 'string' && REALM_ID.test(id) && !Object.hasOwn(out, id))) throw new Error('realms: a listed realm without counts');
  return out;
}
const EMPTY: Usage = Object.freeze({ computers: 0, projects: 0, servers: 0, keys: 0 });
/** What a realm holds; null only while the counts are not read. */
export const usageIn = (read: Readonly<Record<string, Usage>> | undefined, realm: string): Usage | null => (read ? read[realm] ?? EMPTY : null);

/** person: made with "Share this realm" for somebody. agent: the Agent's own. key: any other. */
export type ReachKind = 'person' | 'agent' | 'key';
export interface Reach {
  id: string;
  name: string;
  kind: ReachKind;
  /** The realms it is limited to; empty with `everywhere`. */
  realms: string[];
  everywhere: boolean;
  paused: boolean;
}

const SHARE = /^hoody share [a-z0-9]{12}(?: (.+))?$/;
const AGENT = /^hoody-agent\b/;

/** The live keys: an ended one reaches nothing any more. A key without realms reaches all of them. */
export function reachOf(raw: unknown, now = Date.now()): Reach[] {
  const rows = rec(raw).data;
  if (!Array.isArray(rows)) throw new Error('keys: no rows list');
  return rows.flatMap((r: unknown): Reach[] => {
    const x = rec(r);
    if (typeof x.id !== 'string') return [];
    const ends = typeof x.expires_at === 'string' ? Date.parse(x.expires_at) : NaN;
    if (ends <= now) return [];
    const alias = typeof x.alias === 'string' ? x.alias : '';
    const share = SHARE.exec(alias);
    const realms = Array.isArray(x.realm_ids) ? x.realm_ids.filter((i): i is string => typeof i === 'string' && REALM_ID.test(i)) : [];
    return [{ id: x.id, name: share ? share[1] ?? '' : alias, kind: share ? 'person' : AGENT.test(alias) ? 'agent' : 'key', realms, everywhere: realms.length === 0, paused: x.is_enabled === false }];
  });
}

/** The entries of one realm's own Vault; `more`: there are more than one answer holds. */
export interface VaultCount { n: number; more: boolean }
export function vaultCountOf(raw: unknown): VaultCount {
  const x = rec(raw);
  if (!Array.isArray(x.data)) throw new Error('vault: no rows list');
  return { n: x.data.length, more: typeof x.next_cursor === 'string' && x.next_cursor !== '' };
}

const usageQ = defineQuery<unknown, ReturnType<typeof usageOf>>(routes.usage, { input: () => ({ query: { include_usage: true } }), select: usageOf });
const keysQ = defineQuery<unknown, Reach[]>(routes.keys, { select: (raw) => reachOf(raw) });
const vaultQ = defineQuery<unknown, VaultCount, { realm: string }>(vaultNamesRoute, { input: (p) => ({ query: { realm_id: p.realm } }), select: vaultCountOf });

export const useUsage = () => usageQ.use(undefined);
export const useReach = () => keysQ.use(undefined);
export const useVaultCount = (realm: string) => vaultQ.use({ realm });
/** The facts a removal rests on, read again at the press; null when one of them did not answer. */
export async function readHolders(realm: string): Promise<{ usage: Usage | null; vault: number } | null> {
  const [u, v] = await Promise.all([usageQ.readFresh(undefined, { own: true }), vaultQ.readFresh({ realm }, { own: true })]);
  if (!u || !v) return null;
  return { usage: usageIn(u.data, realm), vault: v.data.n };
}
