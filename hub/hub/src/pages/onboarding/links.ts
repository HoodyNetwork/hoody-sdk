// Public hrefs of the onboarding page: the only file other pages may import from this folder.
export const links = {
  page: '/onboarding',
} as const;

// Public first-run components shared with Home, which owns the actual setup controls.
export { Arrival, WaitDetails, sceneFor } from './arrival';
export { Opportunities, useStepWords } from './options';
export { GetServer, useSells } from './GetServer';
export { BuyServer, Offers, OrInvite, useFirstOffer, useOfferWays, useOfferWords, useOnSale } from './Offers';
export type { Stage } from './logic';
