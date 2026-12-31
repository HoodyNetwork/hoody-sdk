import { focusSection, useSearchParam } from '@kit';
import { useEffect, useState } from 'react';
import { useAccessRules } from '../../../data';

const LAND_EVERY_MS = 100;
const LAND_TRIES = 50;

/** `?at=firewall` (links.firewall) shows the rules in view and focused. The key is read once and dropped, so Back returns to
 *  where the link was. What stands above grows with its reads: they get up to one second, a slow one never blocks the link.
 *  `show` opens the firewall's part where it is folded. */
export function useFirewallLanding(id: string, canAccess: boolean, show?: () => void): (id: string) => void {
  const [at, setAt] = useSearchParam('at');
  const [settled, setSettled] = useState<string>();
  const rules = useAccessRules(id, canAccess);
  const ready = settled === id && !(canAccess && rules.isPending);
  useEffect(() => {
    if (at !== 'firewall') return undefined;
    show?.();
    let tries = 0;
    const land = () => {
      if (!ready && (tries + 1) * LAND_EVERY_MS < 1000) return false;
      if (!focusSection('net-firewall')) return false;
      setAt(undefined, { replace: true });
      return true;
    };
    const timer = setInterval(() => { if (land() || ++tries >= LAND_TRIES) clearInterval(timer); }, LAND_EVERY_MS);
    return () => clearInterval(timer);
  }, [at, setAt, ready, show]);
  return setSettled;
}
