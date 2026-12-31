// The copies of one app opened on this computer, and an app's one line. Pure.
import type { Translate } from '@kit';
import { candidateOf, sameApp, type OpenApp } from '../logic';
import type strings from './strings.en.json';
import { isWorded, type Thing } from './things';

export const wordsOf = (t: Translate<typeof strings>, x: Thing): string =>
  x.agent ? t('what.agent') : isWorded(x.item.id) ? t(`what.${x.item.id}`) : x.item.description || t('what.app');

/** Every copy of an app in the list, the newest first. */
export function copiesOf(rows: readonly OpenApp[], x: Thing): OpenApp[] {
  const mine = rows.filter((r) => {
    if (x.agent) return r.agent === x.agent.id;
    const candidate = candidateOf(x.item);
    return sameApp(r, { ...(x.item.type === 'starter' ? { catalogId: x.item.id } : {}), app: x.item.app || x.item.name, ...(candidate ? { candidate } : {}) });
  });
  return mine.sort((p, q) => q.startedAt - p.startedAt);
}

/** The newest one. */
export const runOf = (rows: readonly OpenApp[], x: Thing): OpenApp | undefined => copiesOf(rows, x)[0];
