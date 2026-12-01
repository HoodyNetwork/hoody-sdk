// The way out of a session that cannot use Support, in a terminal: the shell's sign-out action there leaves the Hub (it
// never signs the command line out; the next start signs in), so the button says Leave the Hub. Focused, as the state's
// one action.
import type * as Web from './SignOut';
import { Button, useShellData, useStrings } from '@kit';
import strings from '../strings.en.json';

export const SignOutAction: typeof Web.SignOutAction = () => {
  const t = useStrings(strings);
  const { signOut } = useShellData();
  if (!signOut) return null;
  return (
    // eslint-disable-next-line jsx-a11y/no-autofocus -- the no-access state has nothing else to do
    <Button icon="logout" autoFocus onPress={signOut}>
      {t('action.leave')}
    </Button>
  );
};
