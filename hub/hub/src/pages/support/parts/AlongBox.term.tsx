// The terminal sends a person's own words only: nothing goes along (NewTicket), so nothing is listed.
import type { AlongBox as Web } from './AlongBox';

export const AlongBox = (_: Parameters<typeof Web>[0]): null => null;
