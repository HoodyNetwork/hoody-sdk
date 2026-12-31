// Vitest: the number of shared ports other pages show (links.ts useTunnelCount). It says a number only when it is known, and
// counting never asks the tunnel program while that program is stopped.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { useCurrentComputer } from '@core';
import { links, useTunnelCount } from './links';
import page from './page';
import { routes } from './routes';

function Count() {
  const n = useTunnelCount(useCurrentComputer()?.container.id ?? '');
  const other = useTunnelCount('0'.repeat(24));
  return <p data-testid="n">{`${n ?? 'unknown'} / ${other ?? 'unknown'}`}</p>;
}
// The page's own fixtures answer; only the count is drawn.
const counting = { ...page, load: () => Promise.resolve({ default: Count }) };
const said = () => screen.getByTestId('n').textContent;

describe('useTunnelCount', () => {
  it('counts every shared port of the current computer, one that reconnects too, and says nothing of another computer', async () => {
    await renderPage(counting);
    await waitFor(() => expect(said()).toBe('6 / unknown'));
  });

  it('with the program stopped it is 0, and the program is not asked', async () => {
    const { queryClient } = await renderPage(counting, { state: 'program-stopped' });
    await waitFor(() => expect(said()).toBe('0 / unknown'));
    const own = queryClient.getQueryCache().getAll().filter((q) => [routes.tunnels.id, routes.bindings.id].some((id) => JSON.stringify(q.queryKey).includes(JSON.stringify(id))));
    expect(own.length).toBeGreaterThan(0);
    for (const q of own) expect([q.state.fetchStatus, q.state.dataUpdateCount, q.state.errorUpdateCount]).toEqual(['idle', 0, 0]);
  });

  it('links to one computer by its handle', () => {
    expect(links.of('atlas')).toBe('/tunnels?computer=atlas');
    expect(links.of('')).toBe('/tunnels');
  });
});
