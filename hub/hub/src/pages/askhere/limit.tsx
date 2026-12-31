// What is left of the free Hoody AI of one server, from Billing's own read (pages/billing/bar.ts), as the top bar takes it. A load
// without Billing says nothing, and nothing waits for it.
import { useEffect, useState, type ReactNode } from 'react';

interface Low { left: number; text: string }
interface Reader { useBarMoney(server: { name: string; host?: string } | undefined): { ai?: Low } }

const load = Object.values(import.meta.glob<Reader>('../billing/bar.ts'))[0];

function Left({ reader, server, tell }: { reader: Reader; server: string; tell: (used: { server: string; text: string } | null) => void }) {
  const { ai } = reader.useBarMoney({ name: server, host: server });
  const text = ai && ai.left <= 0 ? ai.text : null;
  useEffect(() => { tell(text === null ? null : { server, text }); }, [server, text, tell]);
  return null;
}

/** Once the free Hoody AI of `server` is used up: until when, in words; '' until then and where it isn't known. `reads` is drawn beside the
 *  box, never around it: what it learns must not draw the box anew under the person's hands. '' as `server` reads nothing. */
export function useAiUsedUp(server: string): { when: string; reads: ReactNode } {
  const [reader, setReader] = useState<Reader | null>(null);
  const [used, setUsed] = useState<{ server: string; text: string } | null>(null);
  useEffect(() => {
    let here = true;
    load?.().then((r) => { if (here) setReader(r); }, () => undefined);
    return () => { here = false; };
  }, []);
  return {
    when: server !== '' && used?.server === server ? used.text : '',
    reads: reader && server !== '' ? <Left reader={reader} server={server} tell={setUsed} /> : null,
  };
}
