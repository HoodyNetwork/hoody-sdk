// PickedActs: what can be done with the files that are picked. Where the bar has no room for words side by side (a phone) the first
// one is a button, in one word, and the rest are in a menu, so all of it stays on one row.
import { ActionMenu, Button, useStrings, type RowAction } from '@kit';
import transferStrings from '../Transfer.strings.en.json';
import strings from '../strings.en.json';

function Act({ act, word }: { act: RowAction; word?: string }) {
  return (
    <Button literal size="sm" {...(word ? { 'aria-label': act.label } : act.icon ? { icon: act.icon } : {})} {...(act.tone === 'danger' ? { tone: 'danger' as const } : {})}
      isDisabled={act.isDisabled === true} {...(act.disabledReason ? { disabledReason: act.disabledReason } : {})} onPress={() => act.onAction()}>{word ?? act.label}</Button>
  );
}

export function PickedActs({ copy, move, remove, tight }: { copy: RowAction; move: RowAction; remove: RowAction; tight: boolean }) {
  const t = useStrings(strings);
  const tt = useStrings(transferStrings);
  return tight
    ? <><Act act={copy} word={tt('copy.primary')} /><ActionMenu size="sm" label={t('action.more')} items={[move, remove]} /></>
    : <><Act act={copy} /><Act act={move} /><Act act={remove} /></>;
}
