// "Use with your agent" opened by the page (isOpen): the page's own menu entry is its way in, so the drawer comes without the
// button, without the first-visit tip and without Hide, and a hint hidden earlier opens all the same.
// drawn: the drawer opened by the page, without its own button, only shows once drawn
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atRoute } from '../layouts/scenarioRoute';
import { AgentHint } from './AgentHint';
import { hideHint } from './agentHints';
import strings from './AgentHint.strings.en.json';

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);
const facts = { realm: null, computer: null };
function Page({ onChange }: { onChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>From my menu</button>
      <AgentHint page="files" facts={facts} isOpen={open} onOpenChange={(o) => { onChange(o); setOpen(o); }} />
    </>
  );
}

describe('AgentHint opened by the page', () => {
  it.each([false, true])('has no button of its own, opens and closes as told (hidden earlier: %s)', async (hidden) => {
    if (hidden) hideHint('files');
    const onChange = vi.fn();
    render(atRoute(() => createElement(Page, { onChange })));
    await userEvent.click(await screen.findByRole('button', { name: 'From my menu' }));
    const drawer = await screen.findByRole('dialog', { name: strings['hint.title'] });
    expect(screen.queryByRole('button', { name: strings['hint.label'], hidden: true })).toBeNull();
    expect(within(drawer).queryByRole('button', { name: strings['hint.hide'] })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('without isOpen it is the button it was', async () => {
    render(atRoute(() => createElement(AgentHint, { page: 'files', facts })));
    await userEvent.click(await screen.findByRole('button', { name: strings['hint.label'] }));
    expect(within(await screen.findByRole('dialog', { name: strings['hint.title'] })).getByRole('button', { name: strings['hint.hide'] })).toBeInTheDocument();
  });
});
