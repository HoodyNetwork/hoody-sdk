// The terminal draws the Files page without the list of places, whatever the address says.
import type * as Web from './PlacesPage';

export const PlacesPage: typeof Web.PlacesPage = ({ page: Page }) => <Page />;
