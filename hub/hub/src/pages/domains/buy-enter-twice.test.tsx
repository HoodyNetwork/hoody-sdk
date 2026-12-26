// Vitest: Find a domain: Enter on a name's Buy opens its checkout, and more Enters never buy. The order goes out only after
// the agreement is accepted and the checkout's own Buy is pressed. (The terminal's: buy-enter-twice.term.test.tsx.)
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const NAME = 'ada-studio.com';
const TITLE = strings['buy.title'].replace('{{name}}', NAME);

/** The keyboard of a person: `delay` null presses the next key in the same turn. */
const WAYS: Record<string, { delay: number | null; keys: string[] }> = {
  'both in one turn': { delay: null, keys: ['{Enter}{Enter}'] },
  'the second a turn later': { delay: 0, keys: ['{Enter}{Enter}'] },
  'the second once the checkout stands': { delay: 0, keys: ['{Enter}', '{Enter}'] },
};

describe('Enter twice on Buy in Find', () => {
  it.each(Object.entries(WAYS))('%s: the checkout opens and no order is sent', async (_way, { delay, keys }) => {
    let orders = 0;
    const register = reply(routes.register, () => {
      orders += 1;
      return answers.pending5xx(502);
    });
    await renderPage(page, { path: '/domains/new', rules: [register] as never });
    const user = userEvent.setup({ delay });
    await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }, { timeout: 20000 }), NAME);
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    const buy = await screen.findByRole('button', { name: strings['buy.ctaNoPrice'] }, { timeout: 20000 });
    act(() => buy.focus());
    expect(document.activeElement).toBe(buy);

    await user.keyboard(keys[0]!);
    const dialog = await screen.findByRole('dialog', { name: TITLE }, { timeout: 20000 });
    if (keys[1]) await user.keyboard(keys[1]);
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    expect(orders).toBe(0);
    // Pressed four more times: still nothing.
    await user.keyboard('{Enter}{Enter}{Enter}{Enter}');
    expect(orders).toBe(0);

    // The watch does see an order: the agreement accepted, then the checkout's own Buy.
    if (screen.queryByRole('listbox')) await user.keyboard('{Escape}');
    const open = await screen.findByRole('dialog', { name: TITLE });
    await user.click(within(open).getByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 30)}`) }));
    await user.click(within(open).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!);
    await waitFor(() => expect(orders).toBe(1), { timeout: 10000 });
  }, 60000);
});
