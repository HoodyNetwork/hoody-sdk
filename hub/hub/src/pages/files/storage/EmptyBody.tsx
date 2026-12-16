// Empty-list body for Connected storage: names the best-known storage kinds the picker connects and how many more,
// as one plain sentence matching the terminal view (EmptyBody.term.tsx).
import { useStrings } from '@kit';
import strings from './strings.en.json';

export interface EmptyBodyProps {
  /** The six kinds named, in order (their shown names). */
  names: readonly string[];
  /** How many more kinds the picker connects. */
  more: number;
}

/** Render the plain list of best-known storage providers and the remaining count. */
export function EmptyBody({ names, more }: EmptyBodyProps) {
  const t = useStrings(strings);
  return <>{t('works.label', { list: names.join(', '), count: more })}</>;
}
