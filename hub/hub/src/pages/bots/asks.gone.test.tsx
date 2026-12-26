// Vitest: two requests of one task that were both answered somewhere else, before the list of tasks is read again. Each is left out once and
// the list is asked for; the page never goes back and forth between them.
import { renderPage, waitFor } from '@app/testing';
import { useEffect } from 'react';
import { expect, it, vi } from 'vitest';
import type { TaskAskCardProps } from './parts/TaskAskCard';
import type * as Waits from './waits';

const shown: string[] = [];
// Every request that is drawn is gone in its task's conversation.
vi.mock('./parts/TaskAskCard', () => ({
  TaskAskCard: function Gone({ ask, onGone }: TaskAskCardProps) {
    useEffect(() => { shown.push(ask.id); if (shown.length < 40) onGone(); }, [ask.id, onGone]);
    return null;
  },
}));
// The one task that waits has two requests, and the Bot itself has none.
vi.mock('./waits', async (real) => {
  const w = await real<typeof Waits>();
  return { ...w, waitItems: (_own: string, tasks: Parameters<typeof w.waitItems>[1]) => w.waitItems('', tasks.filter((d) => d.state === 'waiting').slice(0, 1).map((d) => ({ ...d, asks: [...(d.asks ?? []), { id: 'second', kind: 'approval' as const, summary: 'bash: ls' }] }))) };
});

it('each is left out once', async () => {
  const { default: page } = await import('./page');
  await renderPage(page, { state: 'tasksLive', path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}` });
  await waitFor(() => expect(shown).toContain('second'), { timeout: 20000 });
  await new Promise((r) => { setTimeout(r, 400); });
  expect(shown.length).toBeLessThanOrEqual(4);
}, 60000);
