// What a Bot's row says is one rule for the menu, Search, "What is going on" and the phone's list of Bots.
import { expect, test } from 'vitest';
import { botSays } from './menuWork';

const bot = (says: Record<string, unknown>) => botSays({ id: 'ledger', name: 'Ledger', realm: 'r1', turn_running: false, queued: 0, ...says });

test('a Bot at its limit needs you, and says why', () => {
  expect(bot({ autonomy: { used: 20, max: 20 } })).toMatchObject({ waiting: true, why: 'limit', running: false });
});

test('a question, a task that waits and people who ask need you too', () => {
  expect(bot({ pending_gate: { gate_id: 'g1', type: 'confirm', summary: 'May I send it?' } })).toMatchObject({ waiting: true, why: 'answer', ask: 'May I send it?' });
  expect(bot({ waiting_delegates: 1 })).toMatchObject({ waiting: true, why: 'tasks' });
  expect(bot({ channels: [{ kind: 'telegram', requested_chats: 2 }] })).toMatchObject({ waiting: true, why: 'people' });
});

test('a waiting message and working agents are work; a quiet Bot rests', () => {
  expect(bot({ queued: 1 })).toMatchObject({ waiting: false, why: '', running: true });
  expect(bot({ working_delegates: 2 })).toMatchObject({ running: true, tasks: 2 });
  expect(bot({})).toMatchObject({ waiting: false, running: false, at: null });
});
