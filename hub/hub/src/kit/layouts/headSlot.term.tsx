// The terminal keeps the view strip at its original position.
import type * as Web from './headSlot';

export const HeadSlot: typeof Web.HeadSlot = ({ children }) => <>{children}</>;
export const connectHead: typeof Web.connectHead = () => undefined;
