// On a phone the way back is the arrow in the page's own head (kit/look): this hands it over. Null on the first page of a visit.
import type { ReactNode } from 'react';
import { WayBackContext } from '@kit/look/places';
import { PlaceList } from './BackPart';
import { usePlaceName, useWayBack } from './way';

export function WayPhone({ phone, children }: { phone: boolean; children: ReactNode }) {
  const { here, back, go } = useWayBack();
  const called = usePlaceName();
  const to = back[0];
  return <WayBackContext value={phone && to ? { name: called(to, here), back: () => go(to), list: (close) => <PlaceList close={close} /> } : null}>{children}</WayBackContext>;
}
