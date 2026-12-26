// What the list is made of, for the browser (Choose.tsx) and the terminal (List.tsx): runs of Bots, each with its heading.
// While nothing is asked, a run is one kind of Bot. A search sorts by how well a Bot fits instead. It can be wrong, so it
// never hides a Bot: what fits stands on top, and where nothing fits for sure, the few that come near; all the others follow.
import type { Kind, ReadyBot } from './catalogue';
import { searchBots } from './search';
import { KIND_ORDER, inOrder, kindName, type Own, type T } from './words';

export interface Run {
  readonly id: string;
  readonly label: string;
  readonly text: string | undefined;
  readonly bots: readonly ReadyBot[];
}
/** More than these are no guess any more. */
const NEAR_MOST = 3;

/** The runs for the words `q` and one kind (empty: every kind), none of them empty. One kind alone is one list. */
export function answerRuns(t: T, own: Own, all: readonly ReadyBot[], q: string, kind: string): Run[] {
  const ofKind = (bots: readonly ReadyBot[]): ReadyBot[] => bots.filter((b) => kind === '' || b.kind === kind);
  const wanted = q.trim() === '' ? null : searchBots(all, q, (k) => kindName(t, k));
  if (wanted === null) {
    const bots = ofKind(inOrder(all));
    const kinds = kindOptions(t, bots);
    if (kinds.length > 1) return kinds.map(({ value, label }) => ({ id: value, label, text: undefined, bots: bots.filter((b) => b.kind === value) }));
    return bots.length > 0 ? [{ id: 'all', label: t('title'), text: undefined, bots }] : [];
  }
  const fits = ofKind(wanted.fits);
  const near = fits.length > 0 ? [] : ofKind(wanted.near).slice(0, NEAR_MOST);
  const others = ofKind(inOrder(all)).filter((b) => !fits.includes(b) && !near.includes(b));
  return [
    { id: 'fits', label: own('fits'), text: undefined, bots: fits },
    { id: 'near', label: own('near'), text: own('near.text'), bots: near },
    fits.length + near.length > 0 ? { id: 'rest', label: own('rest'), text: undefined, bots: others } : { id: 'none', label: t('noHit.title'), text: own('none.text'), bots: others },
  ].filter((run) => run.bots.length > 0);
}

/** Whether the runs need their headings: one list, or words that fit every Bot, part nothing. */
export const isParted = (runs: readonly Run[]): boolean => runs.length > 1 || (runs[0] !== undefined && runs[0].id !== 'all' && runs[0].id !== 'fits');

/** Whether the headings are kinds of Bots, not a search's answer. */
export const isByKind = (runs: readonly Run[]): boolean => runs.length > 1 && runs.every((run) => KIND_ORDER.some((kind) => kind === run.id));

/** The runs as the table's groups. "No ready-made Bot fits" has no number: the Bots under it are not what it counts. */
export const groupsOf = (runs: readonly Run[]) => runs.map(({ bots, ...run }) => ({ ...run, count: bots.length, ...(run.id === 'none' ? { countLabel: '' } : {}) }));

/** The run each Bot stands in, by its id. */
export const runIds = (runs: readonly Run[]): ReadonlyMap<string, string> => new Map(runs.flatMap((run) => run.bots.map((b) => [b.id, run.id] as const)));

/** Only the kinds somebody would find something under, in the order of the list. */
export function kindOptions(t: T, all: readonly ReadyBot[]): { value: Kind; label: string }[] {
  const used = new Set<Kind>(all.map((b) => b.kind));
  return KIND_ORDER.filter((k) => used.has(k)).map((k) => ({ value: k, label: kindName(t, k) }));
}
