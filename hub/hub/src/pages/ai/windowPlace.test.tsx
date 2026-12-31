// A question in the address belongs to the computer it was asked on: another one chosen, or Back to it later, never asks it there.
import { chooseComputer, fixtureWorld } from '@core';
import { act, cleanup, renderPage, screen, waitFor } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import page from './page';
import { isQuestion } from './windowPlace';

const SLOW = { timeout: 8000 };
const box = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!;
const win = (r: Awaited<ReturnType<typeof renderPage>>) => (r.router.state.location.search as { win?: string }).win;
afterEach(cleanup);

describe('a question in the address', () => {
  it('which windows are questions: what changes or removes one thing, never a form for something new', () => {
    for (const x of ['agent-reset', 'agent-delete', 'hooks-switch', 'hooks-trust', 'hook-delete.user.PreToolUse', 'rule-remove.user.1', 'mcp-remove.user.docs', 'mcp-on.user.docs', 'github-logout.ada']) expect(isQuestion(x), x).toBe(true);
    for (const x of [undefined, 'new-agent', 'new-workflow', 'new-loop', 'rule-add', 'mcp-add', 'github-add', 'chat-options']) expect(isQuestion(x), x).toBe(false);
  });
  it('another computer chosen: it leaves the address, nothing is asked', async () => {
    const r = await renderPage(page, { path: '/ai/rules?win=hooks-switch' });
    await waitFor(() => expect(win(r)).toBe('hooks-switch'), SLOW);
    await screen.findByRole('heading', { level: 1 }, SLOW);
    act(() => chooseComputer(box('borealis')));
    await waitFor(() => expect(win(r)).toBeUndefined(), SLOW);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
  it('a form for something new stays where the person is typing', async () => {
    const r = await renderPage(page, { path: '/ai/auto/workflows?win=new-workflow' });
    await screen.findByRole('dialog', {}, SLOW);
    act(() => chooseComputer(box('borealis')));
    await screen.findByRole('dialog', {}, SLOW);
    expect(win(r)).toBe('new-workflow');
  });
});
