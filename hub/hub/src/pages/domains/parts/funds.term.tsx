// The way back from Add funds, in the terminal. A live terminal Hub pays for no domain (money.term.tsx: no checkout or
// Renew now is drawn there, so no Add funds row either); fixtures and tests keep the web's steps but have no payment
// provider to come back from. The facts are drawn as they are and no resume record is written.
import type * as Web from './funds';

export const FundsPress: typeof Web.FundsPress = ({ children }) => <>{children}</>;

// A terminal has no second tab: Add funds leaves the checkout, which asks first once details are typed.
export const fundsBeside: typeof Web.fundsBeside = () => false;
