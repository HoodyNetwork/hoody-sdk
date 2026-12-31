// The keys of a schedule in the list the page opens with: r runs it now, e edits it and p turns it off, as on a row of the table. A key
// with Ctrl, and one that is no action's, is left to the rest of the Hub.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const heard = vi.fn();
const onWindow = (e: KeyboardEvent) => heard(e.key, e.defaultPrevented);
beforeEach(() => { heard.mockClear(); window.addEventListener('keydown', onWindow); });
afterEach(() => window.removeEventListener('keydown', onWindow));

/** The focus on the name of the first schedule that comes next (it has a menu), or, with `again`, of the first that can be run again;
 *  with `named`, of that one. */
async function told(state?: string, again = false, named = '') {
  const r = await renderPage(page, { path: '/schedules', ...(state ? { state } : {}) });
  const name = await waitFor(() => {
    const x = [...document.querySelectorAll<HTMLElement>('li p > button')].filter((b) => b.textContent!.includes(named)).find((b) => (again ? b.closest('li')!.textContent!.includes(strings['u.againShort']) : b.closest('li')!.querySelector('[aria-haspopup]')));
    if (!x) throw new Error('nothing told yet');
    return x;
  }, { timeout: 15000 });
  act(() => name.focus());
  expect(document.querySelector('tbody tr'), 'the table is not what stands here').toBeNull();
  return { name, at: () => r.router.state.location.href };
}

describe('schedules: the keys of a schedule in the list that opens first', () => {
  it('e opens its editor', async () => {
    // Not the agent's loop that comes first: only its chat changes that one.
    const { name } = await told(undefined, false, 'ping-api');
    fireEvent.keyDown(name, { key: 'e' });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(heard).toHaveBeenCalledWith('e', true);
  }, 40000);

  it('r runs it now', async () => {
    const { name } = await told('act-slow', true);
    fireEvent.keyDown(name, { key: 'r' });
    await waitFor(() => expect(name.closest('li')!.querySelector('[data-op="working"]')?.textContent ?? '').toContain(strings['u.working.run']));
  }, 40000);

  it('p turns it off', async () => {
    const { name } = await told('act-slow');
    fireEvent.keyDown(name, { key: 'p' });
    await waitFor(() => expect(name.closest('li')!.querySelector('[data-op="working"]')).toBeTruthy());
    expect(name.closest('li')!.querySelector('[data-op="working"]')!.textContent).not.toContain(strings['u.working.run']);
  }, 40000);

  it('Ctrl with the letter, and any other key, does nothing and goes on to the Hub', async () => {
    const { name, at } = await told();
    const before = at();
    fireEvent.keyDown(name, { key: 'e', ctrlKey: true });
    fireEvent.keyDown(name, { key: 'j' });
    expect(heard.mock.calls).toEqual([['e', false], ['j', false]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(at()).toBe(before);
  }, 40000);
});
