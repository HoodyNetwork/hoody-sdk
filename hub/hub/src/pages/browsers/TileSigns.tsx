// What kind of browser a Board tile shows, in its head: the same signs and card as on the page (Signs.tsx). It looks as the page
// does, which never counts as use of a browser nobody uses.
import { useEffect, useMemo } from 'react';
import { glance, useShelf } from './data';
import { useLooks } from './farm';
import { keyOf, type Machine } from './logic';
import { Signs } from './Signs';

export function TileSigns({ computer, index }: { computer: Machine; index: number }) {
  const at = useMemo(() => ({ computer, index }), [computer, index]);
  const key = keyOf(at);
  const entry = useShelf().get(key);
  const available = computer.status === 'running';
  useEffect(() => {
    if (available) void glance(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each browser; useLooks goes on from there
  }, [key, available]);
  useLooks(available ? [at] : []);
  return <Signs at={{ ...at, available, entry }} slim />;
}
