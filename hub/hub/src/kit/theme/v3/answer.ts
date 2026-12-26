// One question of the `hoody` program or of the dashboard agent's tool, answered: {"action": ..., ...} in, an object out.
// This file is what the program bundles (scripts/hub-theme/bundle-reader.ts). A wrong question is answered with what is
// allowed, never thrown.
import { draft } from './draft';
import { catalogue, check, examples, outline, patch } from './program';
import { isObj } from './short';
import type { Json } from './walk';

type O = Record<string, Json>;
export const ACTIONS = ['catalogue', 'examples', 'check', 'outline', 'patch', 'draft', 'picture'] as const;

export function answer(q: Json): O {
  const bad = (path: string, problem: string, may?: Json): O => ({ ok: false, faults: [{ path, problem, ...(may === undefined ? {} : { allowed: may }) }] });
  if (!isObj(q)) return bad('', 'is not a JSON object');
  const need = (key: string): boolean => Object.hasOwn(q, key);
  switch (q.action as (typeof ACTIONS)[number]) {
    case 'catalogue': return catalogue(typeof q.part === 'string' ? q.part : undefined);
    case 'examples': return examples(typeof q.wish === 'string' ? q.wish : '');
    case 'check': return need('document') ? check(q.document!) : bad('document', 'is missing');
    case 'outline': return need('document') ? outline(q.document!) : bad('document', 'is missing');
    case 'patch': return !need('document') ? bad('document', 'is missing') : !need('changes') ? bad('changes', 'is missing') : patch(q.document!, q.changes!);
    case 'draft': {
      const said = Object.fromEntries(Object.entries(q).filter(([key]) => key !== 'action' && key !== 'before'));
      return draft(said, isObj(q.before) ? q.before : null);
    }
    case 'picture': return bad('action', 'there is no picture here: read "views" in the answer of draft, or use outline');
    default: return bad('action', `${JSON.stringify(q.action ?? null).slice(0, 60)} is no action`, [...ACTIONS]);
  }
}
