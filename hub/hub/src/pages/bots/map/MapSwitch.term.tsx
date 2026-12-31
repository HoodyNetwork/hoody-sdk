// The terminal draws no map (it has no lines, no zoom and no measured boxes): the list alone, so there is nothing to switch.
export const WVIEW = 'wview';

export function MapSwitch(_: { view: 'list' | 'map'; onView: (view: 'list' | 'map') => void }) {
  return null;
}
