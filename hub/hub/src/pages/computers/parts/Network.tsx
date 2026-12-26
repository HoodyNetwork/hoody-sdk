// Network tab: at a glance first, then internet access (blocked or allowed), then where
// traffic leaves from (the exit, which only an account owner can change), then the firewall rules, then using this
// computer as a proxy for another device. Internet access and the rules share one Firewall part (its sends and holds),
// so Firewall renders the exit section between its two sections, and the exit's "Disable internet" choice asks
// Internet access to block.
import { focusSection, useSearchParam } from '@kit';
import { useEffect, useState } from 'react';
import { withoutKit } from '../logic';
import type { Computer } from '../types';
import { ConnectProxy } from './ConnectProxy';
import { Firewall } from './Firewall';
import { NetworkSummary } from './NetworkSummary';
import { TabColumn } from './TabA';

/** The Firewall section's anchor: `?at=firewall` (links.firewall) shows the tab with it in view. */
export const FIREWALL_SECTION = 'net-firewall';

const LAND_EVERY_MS = 100;
const LAND_TRIES = 50;

/** Show network settings and focus linked firewall rules after the reads settle. */
export function Network({ c, canWrite }: { c: Computer; canWrite: boolean }) {
  // A link to the firewall (the Permissions tab's reminder) lands on its heading: in view and focused, so a screen
  // reader says where it is. The key is read once and dropped (replace), so Back returns to where the link was.
  const [at, setAt] = useSearchParam('at');
  const [settled, setSettled] = useState<string>();
  useEffect(() => {
    if (at !== 'firewall') return;
    // The section may not be drawn yet when the tab first shows: the landing waits for it (a few seconds at most),
    // and the key stays until then.
    let tries = 0;
    const land = () => {
      // The exit diagram above the target can grow after the first render. Give the existing
      // reads up to one second to settle. A slow or offline read must never block the link.
      if (settled !== c.id && (tries + 1) * LAND_EVERY_MS < 1000) return false;
      // focusSection scrolls the heading clear of the sticky header and tab bar, then focuses it.
      if (!focusSection(FIREWALL_SECTION)) return false;
      setAt(undefined, { replace: true });
      return true;
    };
    // Use the first tick after the read so the surrounding sections have measured their content.
    const timer = setInterval(() => { if (land() || ++tries >= LAND_TRIES) clearInterval(timer); }, LAND_EVERY_MS);
    return () => clearInterval(timer);
  }, [at, setAt, c.id, settled]);
  return (
    <TabColumn>
      <NetworkSummary c={c} onSettled={at === 'firewall' ? setSettled : undefined} />
      {/* Keyed like the other parts of a computer (Desktop, Run, AccessPanel): a change of several steps started for one
          computer (Block / Allow internet access, an edit, a preset) reads its rules between the steps through this
          instance's query, which would follow the page to the computer picked next while the steps still went to the first.
          The exit and the proxy are a program of the Hoody Kit: a computer made without it has neither. */}
      <Firewall key={c.id} c={c} canWrite={canWrite} withExit={!withoutKit(c)} />
      {withoutKit(c) ? null : <ConnectProxy c={c} />}
    </TabColumn>
  );
}
