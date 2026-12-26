// The Projects explanations in the terminal stand on the page itself: there is no picture behind it, and a frame would take
// two rows of the list.
import type * as Web from './GuideCard';

export const GuideCard: typeof Web.GuideCard = ({ children }) => <>{children}</>;
