// The words for what an agent does in a browser (browserSteps.ts): what it did, and to what.
import { useStrings } from '@kit';
import { useMemo } from 'react';
import type { DeedWords } from './browserSteps';
import strings from './browserSteps.strings.en.json';

export function useDeedWords(): DeedWords {
  const t = useStrings(strings);
  return useMemo(() => ({ did: (d, now) => t(now ? `${d.k}.now` : d.k), what: (d) => d.what ?? t(`${d.k}.o`) }), [t]);
}
