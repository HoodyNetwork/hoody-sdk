// Public hrefs of the Tunnels page: the only file other pages may import from this folder.
import { bindingsQ, overviewQ, tunnelsQ, useComputer } from './data.pure';
import { joinRows } from './logic';

export const links = {
  list: '/tunnels',
  /** The page at one computer, named as core computerSel names it (never the full id). */
  of: (handle: string) => (handle ? `/tunnels?computer=${encodeURIComponent(handle)}` : '/tunnels'),
} as const;

/** How many ports the current computer's tunnels share, as the page lists them (one reconnecting counts too). Undefined
 *  while it is not known: another computer than the current one is meant, it is off, or a read is out or failed. The
 *  tunnel program is asked only when the program overview says it runs, so counting never starts it. */
export function useTunnelCount(computerId: string): number | undefined {
  const { data: c } = useComputer();
  const on = !!c && c.id === computerId && c.running;
  const overview = overviewQ.use(undefined, { enabled: on });
  const live = { enabled: on && overview.data === 'running' };
  const tunnels = tunnelsQ.use(undefined, live);
  const bindings = bindingsQ.use(undefined, live);
  if (!on || overview.data === undefined) return undefined;
  if (overview.data !== 'running') return 0;
  if (!tunnels.data || !bindings.data) return undefined;
  return joinRows(tunnels.data, null, bindings.data.list).rows.filter((r) => r.port !== null).length;
}
