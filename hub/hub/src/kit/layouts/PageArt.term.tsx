// PageArt in the terminal: nothing. A page's head there is its words, and a cell holds no picture.
import type * as Web from './PageArt';
export type { PageArtName } from './PageArt';

/** Terminal PageArt: nothing (an empty element: the web's never returns null). */
export const PageArt: typeof Web.PageArt = () => <></>;

/** Terminal artVars: no object, so no sizes. */
export const artVars: typeof Web.artVars = () => ({});

/** Terminal usePageArt: no page has an object. */
export const usePageArt: typeof Web.usePageArt = () => undefined;

/** Terminal PageArtProvider: only the page. */
export const PageArtProvider: typeof Web.PageArtProvider = ({ children }) => <>{children}</>;
