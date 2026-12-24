// What both paid servers come with, in the terminal: the first six of the line's features on one plain line, standing still.
import { useStrings } from '@kit';
import { Text } from '@term/prim';
import { FEATURES } from './features';
import type * as Web from './Included';
import strings from './strings.en.json';

export const Included: typeof Web.Included = () => {
  const t = useStrings(strings);
  const words = FEATURES.slice(0, 6).map((f) => t(f.word)).join(' · ');
  return <Text colour="muted" sem={{ role: 'text', name: words }}>{words}</Text>;
};
