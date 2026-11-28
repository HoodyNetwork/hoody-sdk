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
//     per project.
//   - The read goes through defineQuery's fetch (core's query client, no React provider needed), so a part drawn alone
//     in a test or the terminal still renders; nothing is read without an account.
import { useEffect, useState } from 'react';
import { projectReadRoute } from './agent-signin';
import { defineQuery, useCore } from './query';

const projectRead = defineQuery(projectReadRoute, { input: (pid: string) => ({ params: { pid } }) });

/** The owner a project read names, '' when the answer is not that project's or names no owner. */
export function projectOwnerOf(raw: unknown, pid: string): string {
  const d = raw && typeof raw === 'object' ? (raw as { data?: unknown }).data : null;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return '';
  const r = d as { id?: unknown; user_id?: unknown };
  return r.id === pid && typeof r.user_id === 'string' ? r.user_id : '';
}

/** Owners read this load, by `<account>|<gen>|<pid>`: the owner's id ('' for a failed or unreadable read), or the read
 *  still out. */
const owners = new Map<string, string | Promise<string>>();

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
      const read: Promise<string> = projectRead.fetch(pid).then((raw) => projectOwnerOf(raw, pid), () => '');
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
