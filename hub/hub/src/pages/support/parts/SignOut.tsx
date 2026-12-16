// The way out of a session that cannot use Support (an access key, a realm sign-in, an account support is not for):
// the shell's own Sign out, so the person can sign in with their own account. Nothing when the shell has no sign-out.
// The terminal says Leave the Hub (SignOut.term.tsx).
import { Button, useShellData, useStrings } from '@kit';
import strings from '../strings.en.json';

export function SignOutAction() {
  const t = useStrings(strings);
  const { signOut } = useShellData();
  if (!signOut) return null;
  return (
    <Button icon="logout" onPress={signOut}>
      {t('action.signOut')}
    </Button>
  );
}
