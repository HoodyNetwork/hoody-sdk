// How the menu shows Plans: an ordinary entry for somebody who pays for a server, the filled tile for everybody else (owner). The last
// answer is remembered for the account, so the menu is right from its first picture on; until there is one, it is the ordinary entry.
import { localSetting, useLocalSetting } from '@core';
import { usePathname } from '@kit/nav';
import { useEffect, useState } from 'react';
import { Money } from './bar/money';

/** '1': the account pays for a server; '0': it does not. Gone at sign-out, as every key of this family (core/registry.ts). */
// Made on first use: this file loads before the session is there.
let made: ReturnType<typeof localSetting> | undefined;
const kept = () => (made ??= localSetting('hub.v3.pane.pays:{uid}', { account: true }));

function Keep({ pays }: { pays: boolean }) {
  useEffect(() => { kept().set(pays ? '1' : '0'); }, [pays]);
  return null;
}

/** Reads who pays, as Billing knows it (pages/billing/bar.ts), and remembers it. Mounted once with the menu; it draws nothing. While
 *  that is not known, or a read failed, the answer before it stays. */
export function PaysReader() {
  return <Money>{({ pays }) => (typeof pays === 'boolean' ? <Keep pays={pays} /> : null)}</Money>;
}

/** Whether Plans is the filled tile. It never turns into the ordinary entry in front of the person, only with the next page they open. */
export function usePlansFilled(): boolean {
  const [says] = useLocalSetting(kept());
  const path = usePathname();
  const [last, setLast] = useState({ filled: false, path });
  const filled = says === '0' || (last.filled && last.path === path);
  if (last.filled !== filled || last.path !== path) setLast({ filled, path });
  return filled;
}
