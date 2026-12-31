import { AreaHere } from '@kit/layouts/AreaList';
import { useContext, useLayoutEffect } from 'react';
import type { BillingView } from '../links';
import type { T } from './Bits';

/** The page's places stand in the menu. The page draws none of them; it only tells the menu which view is open, for an
 *  address that names none. */
export function BillingPlaces({ view }: { t: T; view: BillingView }) {
  const tell = useContext(AreaHere);
  useLayoutEffect(() => {
    if (!tell) return;
    tell(`?view=${view}`);
    return () => tell(null);
  }, [tell, view]);
  return null;
}
