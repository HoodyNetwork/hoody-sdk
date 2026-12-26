// Which server a computer runs on, as the lines of a tip: the server's name, then its exact name (the one support asks for),
// then its city. The facts come from the computers the shell has listed (useShellData), so asking sends no request. No line
// where that list does not hold the computer or tells nothing about its server, and for a computer that is gone.
import { useCallback } from 'react';
import { type ShellComputer, useShellData } from '../../shell/context';
import type { TableGroup } from '../data/DataTableItems';

const serverOf = (computer: ShellComputer | undefined) => (computer?.lifecycle === 'gone' ? undefined : computer?.server);
/** The names that are known, each once: a server may be saved under its exact name, or under its city's. */
const told = (...names: readonly (string | undefined)[]): readonly string[] => names.filter((n, i): n is string => !!n && names.indexOf(n) === i);

/** The tip's lines for one listed computer; empty when there is nothing to say. */
export const serverTip = (computer: ShellComputer | undefined): readonly string[] => {
  const server = serverOf(computer);
  return server ? told(server.name, server.host, server.city) : [];
};

/** The line a phone shows instead: the saved name and the exact name, or the exact name alone while no name is saved. */
const serverLine = (computer: ShellComputer | undefined): readonly string[] => {
  const server = serverOf(computer);
  if (!server) return [];
  return server.saved || !server.host ? told(server.name, server.host) : [server.host];
};

/** What a table that heads its groups with computers says of their servers, by a computer's full id: spread it into the
 *  group (TableGroup `tip` and `touchLine`). */
export function useServerTips(): (id: string) => Pick<TableGroup, 'tip' | 'touchLine'> {
  const { computers } = useShellData();
  return useCallback((id) => {
    const computer = computers.find((c) => c.id === id);
    return { tip: serverTip(computer), touchLine: serverLine(computer) };
  }, [computers]);
}
