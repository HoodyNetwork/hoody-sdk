// project-owner.ts: whether a project is the signed-in account's own, for a frame that may read this device's clipboard.
//
// Contract, in plain words:
//   - useOwnProject(pid) → true when the platform says the project is this account's own (GET /projects/:pid on the base
//     host answers that very project with user_id = the signed-in account), false when it is not or cannot be known
//     (another account's project, a failed or unreadable read, an answer about another project, no project id, no
//     account), null while its read is out. Only `true` grants anything: a caller treats false and null alike as not own
//     (and may wait on null).
//   - One read per account, core generation and project for the whole load: every caller of the same project shares it,
//     and it is never sent again for that key. A failed read stays false until the generation moves (a realm or account
//     change, a sign-out) or the page loads again: never retried on its own, so a page full of frames sends one read
//     per project. Only a person's press reads it again (isOwnProjectNow: the login form of a computer, which says first
//     that the owner could not be read: projectOwnerUnread).
//   - The read goes through defineQuery's fetch (core's query client, no React provider needed), so a part drawn alone
//     in a test or the terminal still renders; nothing is read without an account.
//   - useOthersProject() answers the other question, for a control that only a project's owner can use: see there.
import { useCallback, useEffect, useState } from 'react';
import { projectReadRoute } from './agent-signin';
import { snapshot } from './ctx';
import { defineQuery, useCore } from './query';
import { probeRoute } from './realm';

const projectRead = defineQuery(projectReadRoute, { input: (pid: string) => ({ params: { pid } }) });

/** The owner a project read names, '' when the answer is not that project's or names no owner. */
export function projectOwnerOf(raw: unknown, pid: string): string {
  const d = raw && typeof raw === 'object' ? (raw as { data?: unknown }).data : null;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return '';
  const r = d as { id?: unknown; user_id?: unknown };
  return r.id === pid && typeof r.user_id === 'string' ? r.user_id : '';
}

/** The projects this account can open, shared ones too, by their owner. A row without one is left out. */
export function projectOwnersOf(raw: unknown): ReadonlyMap<string, string> {
  const rows = (raw as { data?: { projects?: unknown } | null } | null)?.data?.projects;
  const out = new Map<string, string>();
  for (const r of Array.isArray(rows) ? (rows as unknown[]) : []) {
    const { id, user_id } = (r && typeof r === 'object' ? r : {}) as { id?: unknown; user_id?: unknown };
    if (typeof id === 'string' && typeof user_id === 'string' && user_id !== '') out.set(id, user_id);
  }
  return out;
}
const projectList = defineQuery(probeRoute, { input: () => ({ query: { page: 1, limit: 100 } }), select: projectOwnersOf, staleTime: 60_000 });

/** Whether a project is known to be another account's, from one read of the open realm's projects (none while `enabled` is
 *  false). Unknown is never true: a failed read or a project past the first hundred must not take from an owner what is
 *  theirs, and the API decides. `reading`: the answer is still out. Unlike useOwnProject, this only takes offers away. */
export function useOthersProject(enabled = true): { readonly isOthers: (pid: string) => boolean; readonly reading: boolean } {
  const { account } = useCore();
  const q = projectList.use(undefined, { enabled });
  const owners = enabled ? q.data : undefined;
  const isOthers = useCallback((pid: string) => {
    const owner = owners?.get(pid);
    return Boolean(account) && owner !== undefined && owner !== account;
  }, [owners, account]);
  return { isOthers, reading: enabled && q.isPending };
}

/** Owners read this load, by `<account>|<gen>|<pid>`: the owner's id ('' for a failed or unreadable read), or the read
 *  still out. */
const owners = new Map<string, string | Promise<string>>();
const readOwner = (pid: string): Promise<string> => projectRead.fetch(pid).then((raw) => projectOwnerOf(raw, pid), () => '');

/** Whether `pid` is the signed-in account's own project: true, false, or null while its read is out (see the contract). */
export function useOwnProject(pid: string): boolean | null {
  const { account, gen } = useCore();
  const key = account && pid ? `${account}|${gen}|${pid}` : '';
  const [, settled] = useState(0);
  useEffect(() => {
    if (!key || typeof owners.get(key) === 'string') return;
    let on = true;
    let out = owners.get(key) as Promise<string> | undefined;
    if (!out) {
      const read = readOwner(pid);
      owners.set(key, read);
      void read.then((v) => { if (owners.get(key) === read) owners.set(key, v); });
      out = read;
    }
    void out.then(() => { if (on) settled((n) => n + 1); });
    return () => { on = false; };
  }, [key, pid]);
  if (!key) return false;
  const got = owners.get(key);
  return typeof got === 'string' ? got === account : null;
}
/** Whether useOwnProject is false for this project only because its owner could not be read. */
export function projectOwnerUnread(pid: string): boolean {
  const { account, gen } = snapshot();
  return owners.get(`${account}|${gen}|${pid}`) === '';
}
/** How long a press waits for that read; no answer by then counts as a failed one. */
const PRESS_MS = 5_000;
/** useOwnProject for the moment of a press: a read that failed goes out once more. Null: another account is shown by now, so
 *  what was pressed is not to be done any more. */
export async function isOwnProjectNow(pid: string): Promise<boolean | null> {
  const { account, gen } = snapshot(), key = `${account}|${gen}|${pid}`;
  if (!account || !pid) return false;
  const read = owners.get(key) || readOwner(pid).then((v) => { owners.set(key, v); return v; });
  const found = await new Promise<string>((r) => {
    const timer = setTimeout(r, PRESS_MS, '');
    void Promise.resolve(read).then((v) => { clearTimeout(timer); r(v); });
  });
  return snapshot().account === account ? found === account : null;
}
