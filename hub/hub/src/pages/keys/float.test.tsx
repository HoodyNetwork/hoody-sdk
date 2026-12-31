// Keys: each view's main action stands in the page's head, on a phone too: nothing floats over the list. SSH keys has none
// (Set and Replace sit on the computer's own row). On a phone an open key has the screen to itself: the head, and New key
// with it, steps back until the key is closed. jsdom has no layout: the width of the page is given (testNarrow.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { closeKey } from './testInsp';
import { narrowWindow } from './testNarrow';

const SLOW = { timeout: 10000 };
const header = () => document.querySelector('header');
const floats = () => document.querySelector('[data-hub-fab]');
/** The button in the head, the yellow one, with this drawing. */
const inHead = async (name: string, sign: string) => {
  const b = await screen.findByRole('button', { name }, SLOW);
  expect(header()!.contains(b)).toBe(true);
  expect(b).toHaveAttribute('data-variant', 'primary');
  expect(b.querySelector(`[data-px="${sign}"]`)).not.toBeNull();
  expect(floats()).toBeNull();
};

describe('keys: the main action on a phone', () => {
  let wide = () => {};
  beforeEach(() => { wide = narrowWindow(); });
  afterEach(() => wide());

  it('API keys: New key in the head, with the plus', async () => {
    await renderPage(page, { path: '/keys' });
    await inHead(strings['action.new'], 'plus');
  }, 30000);

  it('Shared access: Share this realm in the head, with the arrow (not a create)', async () => {
    await renderPage(page, { state: 'shared', path: '/keys/shared' });
    await inHead(strings['action.share'], 'arrow');
  }, 30000);

  it('an open key has the screen to itself; closed, New key is back', async () => {
    await renderPage(page, { state: 'default' });
    await userEvent.click(await screen.findByRole('row', { name: /ci-deploy/ }, SLOW));
    await screen.findByRole('button', { name: strings['act.editKey'] });
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['action.new'] })).toBeNull());
    await closeKey();
    await inHead(strings['action.new'], 'plus');
  }, 60000);

  it('SSH keys: no main action', async () => {
    await renderPage(page, { path: '/keys/ssh' });
    await waitFor(() => expect(header()).not.toBeNull(), SLOW);
    expect(document.querySelector('[data-variant="primary"]')).toBeNull();
    expect(floats()).toBeNull();
  }, 30000);
});

describe('keys: the main action on a wide screen', () => {
  it('API keys: New key is the last button of the head', async () => {
    await renderPage(page, { path: '/keys' });
    await inHead(strings['action.new'], 'plus');
    expect([...header()!.querySelectorAll('button')].at(-1)).toHaveTextContent(strings['action.new']);
  }, 30000);
});
