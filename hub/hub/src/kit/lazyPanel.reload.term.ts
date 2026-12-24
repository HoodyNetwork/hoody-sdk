// lazyPanel.reload in the terminal: there is no page to load again, so a panel that did not arrive offers Try again only.
import type * as Web from './lazyPanel.reload';

export const canReload: typeof Web.canReload = () => false;

export const reloadPage: typeof Web.reloadPage = () => {};
