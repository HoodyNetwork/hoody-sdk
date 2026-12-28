// New realm, Next pressed around the end of the limit's read: until that read has ended Next is off and says why, and the
// live Next is another element. The off one takes no press; the live one names the broken rule at the first press.
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Core from '@core';

let end = () => {};
let read: Promise<void> = Promise.resolve();
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), loadRealms: () => read }));

const { default: page } = await import('./page');
const { default: strings } = await import('./strings.en.json');
const { resetRealmsWorld } = await import('./fixtures');

const T = 8000;
const SENTENCE = '\u201cglobal\u201d is a word the Hub uses. Pick another name.';
const nextNow = () => screen.getByRole('button', { name: strings.next });

beforeEach(() => {
  resetRealmsWorld();
  read = new Promise<void>((r) => { end = r; });
});
afterEach(() => { end(); });

async function opened() {
  await renderPage(page, { path: '/realms/new' });
  const field = await screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
  // The names are read, only the limit is still out.
  await waitFor(() => expect(screen.queryByText(strings['names.reading'])).toBeNull(), { timeout: T });
  return field;
}
const answer = () => act(async () => { end(); await read; });

describe('New realm: Next around the end of the limit\'s read', () => {
  it('the off Next is taken away when the limit is read; a press on it does nothing, the live one says the rule at once', async () => {
    const field = await opened();
    const off = nextNow();
    expect(off).toHaveAttribute('aria-disabled', 'true');
    // toBeEnabled looks only at `disabled`: it calls this button enabled.
    expect(off).toBeEnabled();
    await userEvent.type(field, 'Global');
    await answer();
    expect(off.isConnected).toBe(false);
    await userEvent.click(off);
    expect(screen.queryByText(SENTENCE)).toBeNull();
    expect(nextNow()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(nextNow());
    expect(await screen.findByText(SENTENCE, undefined, { timeout: T })).toBeInTheDocument();
  });

  it('pressed while it is off, it shows why; after the answer one press says the rule', async () => {
    const field = await opened();
    await userEvent.type(field, 'Global');
    await userEvent.click(nextNow());
    const why = document.getElementById(nextNow().getAttribute('aria-describedby') ?? '');
    expect(why).toHaveTextContent(strings['limit.checking']);
    expect(screen.queryByText(SENTENCE)).toBeNull();
    await answer();
    await userEvent.click(nextNow());
    expect(await screen.findByText(SENTENCE, undefined, { timeout: T })).toBeInTheDocument();
  });
});
