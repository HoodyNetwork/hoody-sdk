// A focused field and the bar at the foot, in a terminal: the scroll region itself brings what has the focus into view, and no bar
// lies over the rows. So nothing is followed here; the web's module reads the page's own elements, which a terminal does not have.
import { useCallback, type RefObject } from 'react';
import type * as Web from './fieldAboveFoot';

/** Nothing covers a field, so no move is needed. */
export const fieldShift: typeof Web.fieldShift = () => 0;

/** A terminal has no element that scrolls. */
export const scrollBox: typeof Web.scrollBox = () => null;

/** Never: the caller shows its field in its own way. */
export const handlesField: typeof Web.handlesField = () => false;

/** Terminal useFieldAboveFoot — hands the bar to the caller's own ref, as on the web, and follows nothing. */
export const useFieldAboveFoot: typeof Web.useFieldAboveFoot = <T extends HTMLElement = HTMLElement>(ref?: RefObject<T | null>) =>
  useCallback((foot: T | null) => {
    if (!ref) return undefined;
    ref.current = foot;
    return () => { ref.current = null; };
  }, [ref]);
