// The five places of an opened computer in the browser. The left menu shows them as rows under the computer; `?tab=` names
// them. Every address from before (?tab=connect, ports, run ...) stays good: it opens the place that took its content.
export type PlaceId = 'overview' | 'programs' | 'access' | 'storage' | 'settings';

/** What each place took over, in the order shown while its old tabs still stand in it. */
export const PLACES: readonly { id: PlaceId; took: readonly string[] }[] = [
  { id: 'overview', took: ['overview', 'run'] },
  { id: 'programs', took: ['programs', 'ports'] },
  { id: 'access', took: ['permissions', 'connect', 'network'] },
  { id: 'storage', took: ['storage', 'backups'] },
  { id: 'settings', took: ['settings'] },
];

/** The place an address opens; `desktop` is a thing of its own, no place. An unknown one opens the Overview. */
export function placeOf(tab: string | undefined): PlaceId | 'desktop' {
  if (tab === 'desktop') return 'desktop';
  return PLACES.find((p) => p.id === tab || p.took.includes(tab ?? ''))?.id ?? 'overview';
}
