// What the Storage tab has in the terminal only (more.term.tsx). On the web a storage has its own page with all of it
// (places/PlacePage.tsx), so the tab gets nothing here.
import type { StorageComputer } from '../storage/StorageTab';
import type { StorageMore } from '../storage/ways';

export function useStorageMore(_c: StorageComputer, _canWrite: boolean): StorageMore | undefined {
  return undefined;
}
