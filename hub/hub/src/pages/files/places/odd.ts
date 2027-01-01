// Why a folder or a file of the listing can't be opened in the Hub because of its name or its place, and the way out of it. Pure:
// logic.ts blockedPath says what the Hub can't send; view.tsx draws the words and the way in the row (places/frame.strings).
import type { useStrings } from '@kit';
import { blockedPath, displayName, entryOk, joinPath, type Blocked, type Entry } from '../logic';
import type strings from './frame.strings.en.json';

/** `way`: a name is changed in a terminal, which takes any name; a folder named as the files program's command opens
 *  on the computer's own page of it. `sign`: the character the Hub can't send. */
export interface Odd { readonly why: Blocked; readonly way: 'rename' | 'outside' | null; readonly sign?: string }

/** What logic.ts blockedPath refuses of a name's characters: a control character, and a `\` at the very start of the path. */
const SIGN = /^\\|[\u0000-\u001f\u007f]/;

export function oddOf(folder: string, e: Entry): Odd | null {
  const why = entryOk(e) ? blockedPath(joinPath(folder, e.name)) : 'lossy';
  if (why === 'lossy') return { why, way: 'rename' };
  if (why === 'name') {
    const sign = SIGN.exec(e.name)?.[0];
    return sign === undefined ? { why: 'long', way: null } : { why, way: 'rename', sign };
  }
  // The place of a file is its folder's: a file whose path is too long says so in its actions.
  if (why === null || !e.dir) return null;
  return { why, way: why === 'long' ? null : 'outside' };
}

/** oddOf for the entries of one folder, each worked out once: a list asks for every entry, in its order and at each draw. */
export function oddsIn(folder: string): (e: Entry) => Odd | null {
  const known = new WeakMap<Entry, Odd | null>();
  return (e) => {
    let odd = known.get(e);
    if (odd === undefined) known.set(e, odd = oddOf(folder, e));
    return odd;
  };
}

/** Why it can't be opened, in one short sentence; the way out is the row's button. */
export function oddWords(t: ReturnType<typeof useStrings<typeof strings>>, o: Odd): string {
  switch (o.why) {
    case 'lossy': return t('odd.lossy');
    // A character nobody can see or type has no name a person knows: it is a broken one to them.
    case 'name': return o.sign !== undefined && (o.sign < ' ' || o.sign === '\u007f') ? t('odd.lossy') : t('odd.name', { sign: displayName(o.sign ?? '') });
    case 'alias': return t('odd.alias');
    case 'long': return t('odd.long');
  }
}
