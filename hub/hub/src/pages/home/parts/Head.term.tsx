// A terminal keeps the page template's own header (view.tsx gives it), so this head draws nothing there.
import type * as Web from './Head';

export const Head: typeof Web.Head = () => <></>;
