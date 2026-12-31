// The one line beside a model picker where the model chosen last can't run on this computer: what it starts with, and the way to repair it.
import { TextButton } from '../controls/Link';
import type { ModelOff } from '../pickers/lastModel';
import { useStrings } from '../strings';
import strings from './ModelInstead.strings.en.json';

/** `free`: what stands in. `cant`: the place itself can't take that model. `onPress`: connects it, or opens the list of models. */
export interface InsteadOf { model: string; computer: string; free: string; why: ModelOff | 'cant'; onPress: () => void }

export function ModelInstead({ of }: { of: InsteadOf }) {
  const t = useStrings(strings);
  const v = { model: of.model, computer: of.computer, free: of.free };
  return (
    <span role="status">
      {of.why === 'out' ? t('out', v) : of.why === 'gone' ? t('gone', v) : t('cant', v)}{' '}
      <TextButton onPress={of.onPress}>{of.why === 'out' ? t('connect') : t('another')}</TextButton>
    </span>
  );
}
