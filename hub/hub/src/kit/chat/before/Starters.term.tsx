// "Start from an example" in the terminal: one button, its menu holds the same examples as Starters.tsx.
import { Button } from '../../controls/Button';
import { ActionMenu } from '../../overlays/Menu';
import { useStrings } from '../../strings';
import { withStarter } from './before.pure';
import type { StartersProps } from './Starters';
import strings from './strings.en.json';

export type { Starter, StartersProps } from './Starters';

export function Starters({ items, draft, onWords, taken, isDisabled = false }: StartersProps) {
  const t = useStrings(strings);
  const take = (words: string) => {
    onWords(withStarter(draft, taken.current, words));
    taken.current = words;
  };
  return (
    <ActionMenu label={t('starters')} placement="bottom start" items={items.map((x) => ({ id: x.id, label: x.words, onAction: () => take(x.words) }))}
      trigger={<Button variant="ghost" size="sm" iconEnd="chevron-down" isDisabled={isDisabled}>{t('starters')}</Button>} />
  );
}
