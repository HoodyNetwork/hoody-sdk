// Do the words in an empty search field fit it? Measured on the drawn field, in its own font: a toolbar gives the field
// what its other controls leave, and the same words are more than twice as long in one language as in another.
import { type RefObject, useLayoutEffect, useState } from 'react';
import { measure } from '../data/DataTableLayout';
import { useFontsReady } from '../data/fontsReady';

/** True while `hint` is wider than the room `field` has for it. False without a hint, and where nothing is laid out. */
export function useHintCut(field: RefObject<HTMLInputElement | null>, hint: string | undefined): boolean {
  const fontsReady = useFontsReady();
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || hint === undefined) {
      setCut(false);
      return;
    }
    const judge = () => {
      const st = getComputedStyle(el);
      const room = el.clientWidth - (parseFloat(st.paddingLeft) || 0) - (parseFloat(st.paddingRight) || 0);
      setCut(room > 0 && Math.ceil(measure(hint, st.font || undefined)) > Math.ceil(room));
    };
    judge();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(judge);
    ro.observe(el);
    return () => ro.disconnect();
  }, [field, hint, fontsReady]);
  return cut;
}
