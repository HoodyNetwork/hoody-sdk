// Public hrefs of the onboarding page: the only file other pages may import from this folder.
export const links = {
  page: '/onboarding',
  signIn: '/onboarding/signin',
  signUp: '/onboarding/signup',
  checkEmail: '/onboarding/check-email',
  signedOut: '/onboarding/signed-out',
} as const;

// Public first-run components shared with Home, which owns the actual setup controls.
export { Arrival, DetailLine, WaitDetails, sceneFor } from './arrival';
export { Opportunities, useStepWords } from './options';
export { GetServer, useSells } from './GetServer';
/** The star button for a row of buttons while somebody waits for the free server; loaded when it is drawn, so the first page is not longer for it. */
export const loadStarBeside = () => import('./StarBeside');
// What the part for an account with no server (pages/noserver) says of the plans on sale.
export { usePlans } from './data';
export { planOffers, priceText, shownTerm } from './logic';
export { BuyServer, Offers, OrInvite, useFirstOffer, useOfferWays, useOfferWords, useOnSale } from './Offers';
export type { Stage } from './logic';
