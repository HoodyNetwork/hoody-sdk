// How many browsers are open on one computer, for its row in the left menu: from what the Hub has seen of them already. It asks
// nothing, so a computer whose browsers nobody has looked at yet has no number.
import { useLayoutEffect } from 'react';
import { useShelf } from './data';
import { doingOf } from './logic';

export function BrowsersOf({ computer, onNumber }: { computer: string; onNumber: (n: number | undefined) => void }) {
  const seen = [...useShelf().values()].filter((e) => e.computer.id === computer && e.checked !== undefined);
  const open = seen.length ? seen.filter((e) => e.session && !e.session.attached && doingOf({ available: true, entry: e }) !== 'off').length : undefined;
  useLayoutEffect(() => { onNumber(open); }, [onNumber, open]);
  return null;
}
