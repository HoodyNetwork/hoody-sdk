// Two lists of the person for the search on top to compare a pasted text with: the own web addresses (short ones, own domains, Bots), and
// the projects and servers. They are the lists the pages themselves read; each is read only while such a text stands in the field, and
// the text itself is never asked. Both draw nothing.
import { lazy, Suspense, useEffect } from 'react';
import { usePageLink } from '../../pageLinks';
import type { Holders, OwnAddress } from './pasted';

type OnAddresses = (rows: readonly OwnAddress[] | null) => void;
type OnHolders = (holders: Holders | null) => void;
/** The addresses do not say that they could not be read: after this long they are not waited for. */
const WAIT_MS = 10_000;

const load = Object.values(import.meta.glob<{ useMenuRows(): readonly OwnAddress[] | null }>('../../../pages/domains/menuRows.ts'))[0];
const Read = load && lazy(async () => {
  const page = await load().catch(() => null);
  const useRows = page?.useMenuRows ?? (() => null);
  return {
    default: function AddressRead({ onAddresses }: { onAddresses: OnAddresses }) {
      const rows = useRows();
      const text = rows && JSON.stringify(rows.map(({ key, name, href, url, host, computer }) => ({ key, name, href, url, host, computer })));
      useEffect(() => {
        if (text) { onAddresses(JSON.parse(text) as OwnAddress[]); return; }
        const id = window.setTimeout(() => onAddresses(null), WAIT_MS);
        return () => window.clearTimeout(id);
      }, [text, onAddresses]);
      return null;
    },
  };
});

export function AddressProbe({ onAddresses }: { onAddresses: OnAddresses }) {
  const served = !!usePageLink('domains') && !!Read;
  // Without the page there is no list to wait for.
  useEffect(() => { if (!served) onAddresses(null); }, [served, onAddresses]);
  return served && Read ? <Suspense fallback={null}><Read onAddresses={onAddresses} /></Suspense> : null;
}

const loadHolders = Object.values(import.meta.glob<{ useHolders(): Holders | null | undefined }>('../../../pages/computers/menuHolders.ts'))[0];
const ReadHolders = loadHolders && lazy(async () => {
  const page = await loadHolders().catch(() => null);
  const useHolders = page?.useHolders ?? (() => null);
  return {
    default: function HoldersRead({ onHolders }: { onHolders: OnHolders }) {
      const now = useHolders();
      const text = now === undefined ? undefined : JSON.stringify(now);
      useEffect(() => { if (text !== undefined) onHolders(JSON.parse(text) as Holders | null); }, [text, onHolders]);
      return null;
    },
  };
});

export function HoldersProbe({ onHolders }: { onHolders: OnHolders }) {
  const served = !!usePageLink('computers') && !!ReadHolders;
  useEffect(() => { if (!served) onHolders(null); }, [served, onHolders]);
  return served && ReadHolders ? <Suspense fallback={null}><ReadHolders onHolders={onHolders} /></Suspense> : null;
}
