// The terminal's OwnLook: the content alone. A terminal keeps its own colours, so a document's look is not drawn there
// (nothing of kit/theme/look is loaded).
import type * as Web from './OwnLook';

export const OwnLook: typeof Web.OwnLook = ({ children }) => <>{children}</>;
