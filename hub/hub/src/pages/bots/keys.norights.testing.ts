// The page's sample answers as they are where the API says nothing of what a key can do: no `key_access` on the link, no
// `access` on a key, neither listed nor just made (data.ts linkOf and keyOf then leave the fields away). For the tests beside it.
import fixtures from './fixtures';

/** Takes the fields out of every sample answer; returns what puts them back. */
export function withoutKeyRights(): () => void {
  const undo: Array<() => void> = [];
  const seen = new Set<object>();
  const drop = (o: Record<string, unknown>, name: string, to?: unknown): void => {
    const was = o[name];
    if (to === undefined) delete o[name];
    else o[name] = to;
    undo.push(() => { o[name] = was; });
  };
  const walk = (v: unknown): void => {
    if (typeof v !== 'object' || v === null || seen.has(v)) return;
    seen.add(v);
    const o = v as Record<string, unknown>;
    // Such an API is older than the switch for files too.
    if ('keysKnown' in o) for (const name of ['keyAccess', 'keyFiles']) if (name in o) drop(o, name, false);
    if ('botKey' in o && 'secret' in o && 'keyAccess' in o) drop(o, 'keyAccess');
    if ('prefix' in o && 'allowlist' in o) for (const name of ['access', 'accessChosen', 'files']) if (name in o) drop(o, name);
    for (const x of Object.values(o)) walk(x);
  };
  walk(fixtures);
  if (undo.length === 0) throw new Error('no sample answer names a key right: this test proves nothing');
  return () => { for (const f of undo.reverse()) f(); };
}
