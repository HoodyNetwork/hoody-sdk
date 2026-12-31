// The window that removes an address stays mounted between openings. A removal the API refused says so in it; opening it
// again (for this address or another) starts clean, never showing the earlier refusal as this one's outcome.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import type * as dataModule from './data';
import page from './page';
import { PLACE, pressInAddressMenu, words } from './place.testing';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ sends: 0 }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof dataModule>();
  return {
    ...real,
    useRemoveAlias: () => ({ ...real.useRemoveAlias(), mutateAsync: async () => { h.sends += 1; return { outcome: 'failed', code: 'SERVER_ERROR' }; } }),
  };
});

const title = interpolate(strings['aliasr.title'], { name: 'my-app' });
async function openRemove() {
  await pressInAddressMenu('web', 'my-app', words['alias.remove']);
  return screen.findByRole('dialog', { name: title });
}

describe('computers: removing an address starts clean on every opening', () => {
  it('a refused removal is not shown again when the window opens next', async () => {
    await renderPage(page, { path: PLACE });
    const d = await openRemove();
    const fresh = d.textContent;
    await userEvent.click(within(d).getAllByRole('button', { name: strings['alias.remove'] }).at(-1)!);
    await waitFor(() => expect(h.sends).toBe(1));
    await waitFor(() => expect(screen.getByRole('dialog', { name: title }).textContent).not.toBe(fresh));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
    expect((await openRemove()).textContent).toBe(fresh);
  }, 60000);
});
