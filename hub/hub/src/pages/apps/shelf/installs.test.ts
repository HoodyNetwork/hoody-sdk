// Vitest: Install in one press goes to the computer it was pressed for: in "Add a tile" that can be another one than the top bar
// shows. For the shown one, and without a computer, the start goes to the shown one as before.
import { setTarget } from '@core/ctx';
import { beforeEach, expect, it, vi } from 'vitest';
import { installByAgent, resetInstalls } from './installs';

const start = vi.hoisted(() => vi.fn());
vi.mock('@kit', async (orig) => ({ ...(await orig<object>()), startAgentConversation: start }));

const shown = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n1' } };
const other = { project: { id: 'p2' }, container: { id: 'c2', server_name: 'n2' } };
beforeEach(() => { start.mockClear(); resetInstalls(); setTarget(shown); });
const press = (target?: typeof shown) => {
  installByAgent({ cid: target?.container.id, agent: 'claude', text: 'Install it', source: 'Apps', ...(target ? { target } : {}) });
  return start.mock.calls[0]![0] as { computer?: unknown };
};

it('another computer than the shown one: the start names it', () => {
  expect(press(other).computer).toEqual({ id: 'c2', project_id: 'p2', server_name: 'n2' });
});
it('the shown computer, or none named: the start goes to the shown one', () => {
  expect(press(shown)).not.toHaveProperty('computer');
  start.mockClear();
  expect(press()).not.toHaveProperty('computer');
});
