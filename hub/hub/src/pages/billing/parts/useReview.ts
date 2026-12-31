import { useGo, useLiveLocation, useSearch, useWindow } from '@kit';
import { useCallback, useEffect, useState } from 'react';

/** Only the row identity travels in the address. A direct visit must find
 * an eligible row before taking its snapshot. Refreshes keep the snapshot
 * until the dialog's own comparison accepts a change or closes it. */
export function useReview<T extends object>(
  name: string,
  restore: (id: string) => T | null,
  identity?: (value: T) => string,
) {
  const [open, setOpen] = useWindow(name);
  const q = useSearch();
  const selected = identity ? q.review : '';
  const [snapshot, setSnapshot] = useState<{ id: string; value: T } | null>(null);
  const go = useGo();
  const live = useLiveLocation();
  const shown = open && snapshot && snapshot.id === selected ? snapshot.value : null;
  useEffect(() => {
    if (!open) setSnapshot(null);
  }, [open]);
  useEffect(() => {
    if (!open || shown || selected === undefined) return;
    const value = restore(selected);
    if (value) setSnapshot({ id: selected, value });
  }, [open, shown, selected, restore]);

  const change = useCallback((value: T | null) => {
    const { pathname, searchStr } = live();
    const params = new URLSearchParams(searchStr);
    if (value === null) {
      if (!open || params.get('win') !== name || (identity && params.get('review') !== selected)) return;
      if (params.get('docsel') !== (q.docsel ?? null)) return;
      params.delete('win');
      if (identity) params.delete('review');
      go(pathname + (params.size ? '?' + params : ''), { replace: true, keepScroll: true });
      return;
    }
    const id = identity?.(value) ?? '';
    setSnapshot({ id, value });
    if (open && selected === id) return;
    if (!identity) return setOpen(true);
    params.set('win', name);
    params.set('review', id);
    go(pathname + '?' + params, { keepScroll: true });
  }, [go, identity, live, name, open, q.docsel, selected, setOpen]);
  return [shown, change] as const;
}
