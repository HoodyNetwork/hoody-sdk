// The name that opens the page's "...", in a terminal: the dots stand on the title's own line there and have their key, so the name stays
// plain words and the menu is the kit's own.
import { ActionMenu } from './Menu';
import type * as Web from './NameMenu';

/** Terminal NameMenuScope — its content alone. */
export const NameMenuScope: typeof Web.NameMenuScope = ({ children }) => <>{children}</>;

/** Terminal HeadNameMenu — its content alone. */
export const HeadNameMenu: typeof Web.HeadNameMenu = ({ children }) => <>{children}</>;

/** Terminal NamedMenu — the menu behind the dots. */
export const NamedMenu: typeof Web.NamedMenu = (props) => <ActionMenu {...props} />;

/** Terminal useHasNamedMenu — its head keeps the "?". */
export const useHasNamedMenu: typeof Web.useHasNamedMenu = () => false;

/** Terminal useLendHelp — nothing to hand over. */
export const useLendHelp: typeof Web.useLendHelp = () => {};

/** Terminal useFoldedMenu — no head folds its menu away here. */
export const useFoldedMenu: typeof Web.useFoldedMenu = () => undefined;

/** Terminal NameOpens — the title's words. */
export const NameOpens: typeof Web.NameOpens = ({ children }) => <>{children}</>;

/** Terminal MarkOpens — the sign. */
export const MarkOpens: typeof Web.MarkOpens = ({ children }) => <>{children}</>;
