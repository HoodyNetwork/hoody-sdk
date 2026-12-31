// Which server a computer runs on, as the lines of a tip: the server's name, then its exact name (the one support asks for),
// then its place. The facts come from the computers the shell has listed (useShellData), so asking sends no request. No line
// where that list does not hold the computer or tells nothing about its server, and for a computer that is gone.
import { useCallback } from 'react';
import { type ShellComputer, useShellData } from '../../shell/context';
import type { TableGroup } from '../data/DataTableItems';
import { says } from '../purchase/placeWords';
import { useServerWords } from '../thing/serverThing';

const serverOf = (computer: ShellComputer | undefined) => (computer?.lifecycle === 'gone' ? undefined : computer?.server);
/** The names that are known, each once: a server may be saved under its exact name, or under its city's. */
const told = (...names: readonly (string | undefined)[]): readonly string[] => names.filter((n, i): n is string => !!n && names.indexOf(n) === i);

/** The tip's lines for one listed computer; empty when there is nothing to say. */
export const serverTip = (computer: ShellComputer | undefined): readonly string[] => {
  const server = serverOf(computer);
  if (!server) return [];
  // The city with its region or country. A name that says the city already is followed by the rest alone.
  const { name, city = '' } = server;
  const place = computer?.place || city;
  const rest = says(name, city) && place.startsWith(city) ? place.slice(city.length).replace(/^[,،]\s*/, '') : place;
  return told(name, server.host, says(name, rest) ? undefined : rest);
};

/** The line a phone shows instead: the saved name and the exact name, or the exact name alone while no name is saved. */
const serverLine = (computer: ShellComputer | undefined): readonly string[] => {
  const server = serverOf(computer);
  if (!server) return [];
  return server.saved || !server.host ? told(server.name, server.host) : [server.host];
};

/** What a table that heads its groups with computers says of their servers, by a computer's full id: spread it into the
 *  group (TableGroup `tip` and `touchLine`). `computer` gives the head the computer's sign. */
export function useServerTips(): (id: string) => Pick<TableGroup, 'tip' | 'touchLine' | 'computer'> {
  const { computers } = useShellData();
  const words = useServerWords();
  return useCallback((id) => {
    const computer = computers.find((c) => c.id === id);
    const names = serverTip(computer);
    // The facts of the server's card (kit/thing serverThing), as lines: what it needs first, its plan and size, until when it is paid.
    const say = names.length > 0 && computer?.serverFacts && computer.server ? words(computer.serverFacts, computer.server.name) : undefined;
    const more = say ? [say.state?.label, [say.word, say.size?.value].filter(Boolean).join(' · '), say.paid && `${say.paid.label} ${say.paid.value}`].filter((x) => !!x) : [];
    return { tip: [...names, ...more as string[]], touchLine: serverLine(computer), ...(computer ? { computer: { color: computer.color } } : {}) };
  }, [computers, words]);
}
