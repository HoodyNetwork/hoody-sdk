// The three dots of a computer on its page: they open the same menu as the row in the left list (quick/Host.tsx).
import { ComputerLetter, IconButton, useStrings } from '@kit';
import { quick } from '@kit/quick/ask';
import type { Computer } from '../types';
import strings from './strings.en.json';

export function More({ c }: { c: Computer }) {
  const t = useStrings(strings);
  return (
    <IconButton icon="dots" size="sm" label={t('actions', { name: c.name })} aria-haspopup="menu"
      onPress={(e) => quick.openMenu({ at: e.target, computer: c.id, name: c.name, mark: <ComputerLetter name={c.name} color={c.color} /> })} />
  );
}
