// Sign in for a notice a page draws itself (an EmptyState, a grouped note): ErrorState, Band and ComputerReads carry their
// own. The page draws the button (the layout check reads what stands in an action slot); the word and the press come from
// here. Null while the computer asks for no login, so the page's other action stands in its place.
import { loginLapsed, loginWanted } from '@core';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import { useComputerLogin } from './useComputerLogin';

export interface SignInAction {
  /** Opens the Hub's form for the computer that asks. */
  readonly press: () => void;
  readonly label: string;
  /** What is missing, in one sentence: in place of the page's own words for a computer that keeps the Hub out. */
  readonly title: string;
}

/** `at`: the address that refused the read, "<computer>/<program>" (`loginAt` of its error, or the one address the page
 *  reads); undefined while nothing was refused. `again`: reads once more after the login was given. */
export function useSignInAction(at: string | undefined, again?: () => unknown): SignInAction | null {
  const ts = useStrings(strings);
  const press = useComputerLogin(at, again);
  const place = at === undefined ? null : loginWanted(at);
  return press && place ? { press, label: ts('state.signIn'), title: ts(loginLapsed(place) ? 'err.computerLoginLapsed' : 'err.computerLogin') } : null;
}
