// One navigation carries both the selected row and the window. Keep the folder, view and
// filters intact. An answer arriving after Back must not close the next window.
import { useGo, useLiveLocation, usePathname, useSearch } from '@kit';

export function useCurrentFolderWindow() {
  const path = usePathname();
  const search = useSearch();
  const live = useLiveLocation();
  return () => {
    const location = live();
    if (location.pathname !== path) return null;
    const query = new URLSearchParams(location.searchStr);
    const matches = ['computer', 'realm', 'tab', 'repo', 'win', 'row'].every((k) => query.get(k) === (search[k] ?? null));
    return matches ? query : null;
  };
}

export function useRowWindow() {
  const { win, row } = useSearch();
  const path = usePathname();
  const current = useCurrentFolderWindow();
  const go = useGo();
  const change = (name?: string, key?: string) => {
    const query = current();
    if (!query) return;
    if (name && key) {
      query.set('win', name);
      query.set('row', key);
    } else {
      query.delete('win');
      query.delete('row');
    }
    const rest = query.toString();
    go(rest ? `${path}?${rest}` : path, { keepScroll: true });
  };
  return { win, row, open: (name: string, key: string) => change(name, key), close: () => change() };
}
