// "Use <model> for its helpers too": the one checkbox that says what a Bot's helpers run on, in New Bot and on Settings > Helpers.
//
// Contract:
//   - Checked means that nothing is set for the helpers: they follow the Bot's own model, also when that changes later. The
//     caller sends nothing on a create, and logic.ts FOLLOW_BOT once on a change.
//   - It names the model the Bot has now, so the name changes with the choice.
//   - A combined model is never handed on to helpers: there is no checkbox then, and one line says why a model is chosen here.
//   - An older agent gets the Bot's model for them by a second call right after the create (data.ts helpersOnBot). When that did
//     not go through, HelpersUnset says so where the create's end is said, with the place where it is put right.
import { Checkbox, RowNote, useStrings } from '@kit';
import strings from '../strings.en.json';

export interface HelperFollowProps {
  /** The Bot's model by its public name; '' where it has none to say. */
  model: string;
  combined: boolean;
  follow: boolean;
  onFollow: (follow: boolean) => void;
  /** Settings > Helpers has said what a helper is: say there that the same sign-in or AI credit is used, so nothing else is needed. */
  access?: boolean;
  isDisabled?: boolean;
}

export function HelperFollow({ model, combined, follow, onFollow, access = false, isDisabled }: HelperFollowProps) {
  const t = useStrings(strings);
  if (combined) return <RowNote>{t('helpers.combined')}</RowNote>;
  return (
    <Checkbox
      label={model === '' ? t('helpers.followAny') : t('helpers.follow', { model })}
      description={t(access ? 'helpers.sameAccess' : 'helpers.followHelp')}
      isSelected={follow}
      onChange={onFollow}
      isDisabled={isDisabled}
    />
  );
}

export function HelpersUnset() {
  const t = useStrings(strings);
  return <RowNote>{t('helpers.unset')}</RowNote>;
}
