// What a copy takes over besides the files: the source's firewall rules and its network setting (a proxy or a block for its
// outgoing traffic). The API leaves both behind unless it is asked (scripts rely on that), so every form that makes a copy
// asks for them and shows them as ticked boxes (CopyRules.tsx). A box this login has no right for is never sent as true:
// the API would refuse the whole copy.
// The network setting is asked for only when the source has one. The API turns Autostart off on every copy it is asked for
// that, also when there is nothing to copy: the copy may not start before its proxy or block is in place.
import { useCan } from '@core';
import { useState } from 'react';
import { useNetworkSet } from '../firewall.data';
import { useServersLate } from './create/useServersLate';

/** The two choices as a copy's variables carry them. */
export interface CopyRulesPicked { firewall: boolean; network: boolean }
/** The two choices as the API takes them. */
export const copyRulesBody = (v: CopyRulesPicked) => ({ copy_firewall_rules: v.firewall, copy_network_rules: v.network });

export interface CopyRulesForm {
  /** The boxes ticked and allowed: what is sent. */
  value: CopyRulesPicked;
  may: CopyRulesPicked;
  /** The network box is there: the source has a network setting, or the Hub could not find out. */
  hasNetwork: boolean;
  /** Whether the source has a network setting is still being read. The form must not send: the network box may be to come. */
  reading: boolean;
  /** The person cleared a box: a change that leaving the form loses. */
  changed: boolean;
  /** The boxes ticked now, by name. */
  set: (picked: readonly string[]) => void;
  /** Both ticked again (the form opens on another computer or snapshot). */
  reset: () => void;
}

const BOTH: CopyRulesPicked = { firewall: true, network: true };

/** Keep the two choices of one copy form: ticked until the person clears one. `source` is the computer copied from, '' while
 *  no form is open. */
export function useCopyRules(source: string): CopyRulesForm {
  const [want, setWant] = useState(BOTH);
  const may = { firewall: useCan('resources.firewalls'), network: useCan('computers.features.networking') };
  const read = useNetworkSet(source);
  // A read that never answers does not keep the form off for good: after the servers' own wait the setting counts as not
  // known, so its box is there and ticked. An answer that comes later still counts.
  const { late } = useServersLate(source !== '' && read === 'reading', undefined);
  const net = late ? 'unknown' : read;
  const hasNetwork = net === 'set' || net === 'unknown';
  const value = { firewall: want.firewall && may.firewall, network: want.network && may.network && hasNetwork };
  return {
    value,
    may,
    hasNetwork,
    reading: net === 'reading',
    changed: (may.firewall && !value.firewall) || (may.network && hasNetwork && !value.network),
    // A box that is off for this login, or not there, keeps its wish: it is not the person who cleared it.
    set: (picked) => setWant((was) => ({
      firewall: may.firewall ? picked.includes('firewall') : was.firewall,
      network: may.network && hasNetwork ? picked.includes('network') : was.network,
    })),
    reset: () => setWant(BOTH),
  };
}
