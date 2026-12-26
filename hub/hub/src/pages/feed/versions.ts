// "Make it again" writes a new thing and leaves the old one as it is; the new one names the one it takes the place of
// (`before`). The old one is then dealt with: what is shown, opened and offered is the newest. Pure: no React.
import type { Made, Place, Since } from './types';

/** Its text exists. The agent gives the text of an unfinished thing to nobody. */
export const hasText = (m: Made): boolean => m.state !== 'writing' && m.state !== 'not_finished';

/** Something in `made` takes its place. */
export const hasNewer = (m: Made, made: readonly Made[]): boolean => made.some((x) => x.before === m.id);

/** Without what was replaced: a new version counts only once it can be shown itself. */
export function currentOf(made: readonly Made[], shown: (m: Made) => boolean): Made[] {
  const all = made.filter(shown);
  return all.filter((m) => !hasNewer(m, all));
}

/** What takes the place of a thing, however often it was made again; undefined when nothing does. */
export function newestFor(id: string, made: readonly Made[]): Made | undefined {
  const been = new Set([id]);
  let newest: Made | undefined;
  for (let at = id; ;) {
    const next = made.filter((m) => m.before === at && !been.has(m.id)).sort((a, b) => b.at - a.at)[0];
    if (!next) return newest;
    been.add(next.id);
    newest = next;
    at = next.id;
  }
}

/** What was decided after a draft was finished, the newest first, without what the agent names itself (`since`) and what the draft
 *  is out of date for. The agent says when a draft was finished, not when it was ordered: what was decided while it was being
 *  written is not among these. */
export const decidedAfter = (m: Made, places: readonly Place[], named: readonly Since[]): Place[] =>
  (m.state !== 'draft' || m.at === 0 ? [] : places
    .filter((p) => (p.state === 'decided' || p.state === 'for_you') && p.at > m.at && p.value !== '' && !(m.stale && m.restsOn.includes(p.id)) && !named.some((x) => (x.place ? x.place === p.id : x.question === p.question)))
    .sort((a, b) => b.at - a.at));

/** Where a draft goes when it is put in. */
export const pathIn = (folder: string, m: Made): string => `${folder.replace(/\/$/, '')}/${m.file}`;

/** `a` is an earlier version of `m`, however often it was made again. */
function isEarlier(a: Made, m: Made, made: readonly Made[]): boolean {
  const been = new Set([m.id]);
  for (let at = m.before; at && !been.has(at); at = made.find((x) => x.id === at)?.before ?? '') {
    if (at === a.id) return true;
    been.add(at);
  }
  return false;
}

/** The version of a thing that lies where this one would go, so that this one has no place there yet, and whether it is the older
 *  or the newer one. Another thing with the same file name is not among them: the agent refuses that and shows both texts. */
export function lyingFor(m: Made, made: readonly Made[], folder: string): { made: Made; is: 'older' | 'newer' } | undefined {
  const x = made.find((o) => o.id !== m.id && o.state === 'put_in' && o.putInPath === pathIn(folder, m));
  if (!x) return undefined;
  return isEarlier(x, m, made) ? { made: x, is: 'older' } : isEarlier(m, x, made) ? { made: x, is: 'newer' } : undefined;
}
