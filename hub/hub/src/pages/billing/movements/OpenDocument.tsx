// The document opened from Money in and out (?docsel=<id>): the same window as on Documents, over this list, so closing it
// comes back to the payment it was opened from.
import { useCallback } from 'react';
import { useDrawerParam, useGo, useLiveLocation, useSearch, useStrings } from '@kit';
import { DocumentDrawer } from '../documents/DocumentDrawer';
import { useMovedGate, useProfile } from '../documents/data';
import strings from '../strings.en.json';

export function OpenDocument({ banned }: { banned: boolean }) {
  const { docsel } = useSearch();
  return docsel && /^[0-9a-f]{24}$/.test(docsel) ? <One key={docsel} id={docsel} banned={banned} /> : null;
}

function One({ id, banned }: { id: string; banned: boolean }) {
  const t = useStrings(strings);
  const profile = useProfile();
  const stale = useMovedGate(profile);
  const [, , close] = useDrawerParam('docsel');
  const { win, review } = useSearch();
  const go = useGo();
  const live = useLiveLocation();
  // A document named by this one, or the invoice that replaces it, takes its place in the address.
  const open = useCallback((next: string) => {
    const { pathname, searchStr } = live();
    const q = new URLSearchParams(searchStr);
    // A late answer: the address shows something else by now.
    if (q.get('docsel') !== id || q.get('win') !== (win ?? null) || q.get('review') !== (review ?? null)) return;
    q.delete('win');
    q.delete('review');
    q.set('docsel', next);
    go(`${pathname}?${q}`, { replace: true });
  }, [go, id, live, review, win]);
  return (
    <DocumentDrawer id={id} profile={profile.isError ? null : (profile.data ?? null)} onOpenDoc={open} onClose={close}
      off={banned ? t('doc.banned') : stale ? t('doc.profile.reading') : undefined} />
  );
}
