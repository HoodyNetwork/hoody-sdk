// Public hrefs of the onboarding page: the only file other pages may import from this folder.
export const links = {
  page: '/onboarding',
} as const;

// Public first-run components shared with Home, which owns the actual setup controls.
export { Arrival, WaitDetails, sceneFor } from './arrival';
export { Opportunities } from './options';
export { usePlans } from './data';
export { lowestMonthly, planOffers, priceText, type Stage } from './logic';
