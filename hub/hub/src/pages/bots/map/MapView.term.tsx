// The terminal draws no map: an address that asks for one (copied from the browser) goes on to the list, which holds the same tasks.
import { useSearchParam } from '@kit';
import { useEffect } from 'react';
import type { BotMapProps } from './host';
import { WVIEW } from './MapSwitch';

export default function MapView(_: BotMapProps) {
  const [, setMapOn] = useSearchParam(WVIEW);
  useEffect(() => { setMapOn(undefined, { replace: true }); }, [setMapOn]);
  return null;
}
