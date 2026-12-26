// One quiet sentence for each new computer that takes long to be made: its server is still being prepared, which can take
// several minutes, and nothing has to be done. Nothing in the first minute, when most of them run (the toast and the computer's
// own row say that it is being made). It goes by itself once the computer runs (core being-made.ts useLongMaking).
import { useLongMaking } from '@core';
import { Notice, useStrings } from '@kit';
import strings from '../strings.en.json';
import type { Computer } from '../types';

/** With more new computers at once the same sentence again and again would push the list out of view: each has its own row. */
const MOST = 2;

export function MakingNote({ computers }: { computers: readonly Computer[] | undefined }) {
  const t = useStrings(strings);
  const long = useLongMaking(computers);
  return <>{computers?.filter((c) => long.has(c.id)).slice(0, MOST).map((c) => <Notice key={c.id} level="calm">{t('making.long', { name: c.name })}</Notice>)}</>;
}
