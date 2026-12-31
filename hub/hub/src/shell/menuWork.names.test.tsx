// A Bot brings its computer's name from the same answer. The picker's list of computers is filtered, so a Bot's computer may not be in it.
// drawn: useBotRows is a hook over the shell's reads, so the names it gives can only be read by running it
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useBotRows } from './menuWork';

vi.mock('./context', async (load) => ({
  ...(await load<object>()),
  useShellData: () => ({ computers: [{ id: 'near', name: 'keen-jade-ferret' }] }),
}));
vi.mock('@core', async (load) => ({
  ...(await load<object>()),
  useCore: () => ({ account: 'a', realm: 'all', loggingOut: false }),
  useAgentBackoffRev: () => 0, agentHeld: () => false,
  coreSource: () => ({
    useQueries: (_: string, ids: readonly string[]) => ids.map((id) => ({
      isError: false,
      data: { computerId: id, bots: [{ id: 'chief', realm: 'global', name: 'Chief' }], items: [{ id: 'chief', realm: 'global' }] },
    })),
  }),
}));

it('two Bots of one name are told apart by their computers, also where the picker does not list one of them', () => {
  const host = (id: string, name?: string) => ({ id, project: 'p', addressed: true, ...(name ? { name } : {}) });
  const rows = renderHook(() => useBotRows([host('near', 'keen-jade-ferret'), host('far', 'relay-staging'), host('bare')])).result.current;
  expect(rows.map((b) => [b.name, b.computer, b.computerName])).toEqual([
    ['Chief', 'near', 'keen-jade-ferret'], ['Chief', 'far', 'relay-staging'], ['Chief', 'bare', ''],
  ]);
});
