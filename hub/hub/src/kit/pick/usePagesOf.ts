// Where a server, a computer or a realm has its page, for a fact that names it: in a picker's detail, on a hover card, in a list of
// facts. A name whose page isn't known stays plain words: no link that lands on nothing.
import { useMemo } from 'react';
import { computerHref, computerSel } from '@core';
import { useShellData } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';

/** By its id, else by a name that only one of the listed has. */
interface Named { id?: string | undefined; name: string }

export interface PagesOf {
  /** The page of a computer's server. `known`: the server's id as the caller's own row has it, for a computer the Hub's list does not hold. */
  server: (computer: string | undefined, known?: string) => string | undefined;
  computer: (c: Named) => string | undefined;
  realm: (r: Named) => string | undefined;
}

const only = <T extends { name: string }>(list: readonly T[], name: string): T | undefined => {
  const all = list.filter((x) => x.name === name);
  return all.length === 1 ? all[0] : undefined;
};

export function usePagesOf(): PagesOf {
  const { computers, realms } = useShellData();
  const machines = usePageLink('computers')?.href;
  const rooms = usePageLink('realms')?.href;
  return useMemo(() => ({
    server: (computer, known) => {
      const facts = computers.find((c) => c.id === computer)?.serverFacts;
      // One whose time is over has no page any more.
      const id = facts ? (facts.ended ? undefined : facts.id ?? known) : known;
      return machines && id ? `${machines}/servers?server=${encodeURIComponent(id)}` : undefined;
    },
    computer: ({ id, name }) => {
      const c = id ? computers.find((x) => x.id === id) : only(computers, name);
      const at = c ?? (id ? { id, name } : undefined);
      return machines && at && c?.lifecycle !== 'gone' ? computerHref(computerSel(at)) : undefined;
    },
    realm: (r) => {
      const id = r.id ?? only(realms, r.name)?.id;
      // One the list was read without is deleted.
      const there = !realms.length || realms.some((x) => x.id === id);
      return rooms && id && id !== 'all' && id !== 'global' && there ? `${rooms}/${encodeURIComponent(id)}` : undefined;
    },
  }), [computers, realms, machines, rooms]);
}
