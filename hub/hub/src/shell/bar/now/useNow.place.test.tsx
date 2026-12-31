// "Working now": a Bot is named with its computer; where the Hub cannot name that one, the line says nothing instead of half a sentence.
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const bot = (key: string, computer: string) => ({ key, computer, realm: 'r', name: key, running: true, waiting: false, why: '', ask: '' });
vi.mock('../../context', async (load) => ({ ...(await load<object>()), useShellData: () => ({ computers: [{ id: 'one', name: 'atlas', project: 'p', status: 'running' }], realmId: 'r' }) }));
vi.mock('../../pageLinks', async (load) => ({ ...(await load<object>()), usePageLink: (id: string) => (id === 'bots' ? { href: '/bots' } : undefined) }));
vi.mock('../../menuWork', async (load) => ({ ...(await load<object>()), useMenuBots: () => [bot('Ada', 'one'), bot('Bo', 'two')], useAllMenuChats: () => [], usePanelWaiting: () => false }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useBotsAwaitingDecision: () => ({ gates: new Map() }) }));
import { useNow } from './useNow';

it('names the computer it knows, and no empty one', () => {
  const { result } = renderHook(() => useNow());
  expect(result.current.works.map((w) => [w.name, w.note])).toEqual([['Ada', 'Bot on atlas'], ['Bo', '']]);
});
