// The search on the other computers asks each one at its own server; one whose server is not known is not asked at all.
import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider } from '../../shell/context';
import type { LogsApi } from './api';
import { DEFAULT_VIEW } from './logic';
import { Elsewhere } from './parts/Elsewhere';

const target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'node-2' } };
const computers = [
  { id: 'c1', name: 'atlas', running: true },
  { id: 'c2', name: 'borealis', running: true, target },
  { id: 'c3', name: 'cedar', running: true, project: 'p1' },
];

it('asks the computers that have an address, with their server', async () => {
  const elsewhere = vi.fn(async (..._: unknown[]) => ({ total: 4 }));
  render(
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers, computerId: 'c1' }}>
      <Elsewhere t={((k: string) => k) as never} api={{ elsewhere } as unknown as LogsApi} v={{ ...DEFAULT_VIEW, search: 'timeout' }} currentId="c1" onPick={() => undefined} />
    </ShellDataProvider>,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: /borealis/ })).toHaveTextContent('4'));
  expect(elsewhere.mock.calls.map((c) => c[0])).toEqual([target]);
  expect(screen.queryByText(/cedar/)).toBeNull();
});
