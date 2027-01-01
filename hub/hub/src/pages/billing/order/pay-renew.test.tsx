// Vitest: paying for a server on hold. The payment leaves auto-renew as it was, so where it is off the window says beside
// the date that the server isn't renewed after it; where it is on, or a new server is bought, it says nothing of the kind.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { resetUnknownCheckouts } from '../data';
import page from '../page';
import { PAY, lineOf } from './order.testing';
import strings from '../strings.en.json';
import order from './strings.en.json';

afterEach(cleanup);

const WAIT = { timeout: 20_000 };
async function open(query: string, name: RegExp, state?: string) {
  resetUnknownCheckouts();
  await renderPage(page, { path: `/billing?${query}`, ...(state ? { state } : {}) });
  const dialog = await screen.findByRole('dialog', undefined, WAIT);
  await within(dialog).findByRole('checkbox', undefined, WAIT);
  expect(within(dialog).getByRole('button', { name })).toBeInTheDocument();
  return dialog;
}

describe('what the window says of auto-renew', () => {
  it('off: says so under the date the payment reaches, with the switch for it', async () => {
    const dialog = await open('view=wallet&checkout=pay&sub=a1b2c3d4e5f60718293a4b02', PAY.pay, 'many');
    expect(lineOf(dialog, order.until)).toHaveTextContent(/^\D+\d+, \d{4}$/);
    const line = lineOf(dialog, strings['subs.autoRenew'])!;
    // One word beside the switch; what it means stands in the note about a server that isn't renewed.
    expect(within(line).getByRole('status')).toHaveTextContent(new RegExp(`^${order['renew.off']}$`));
    expect(dialog).toHaveTextContent(order['note.end']);
    expect(within(line).getByRole('switch')).not.toBeChecked();
  }, 60_000);

  it('on: nothing of it', async () => {
    const dialog = await open('view=wallet&checkout=pay&sub=a1b2c3d4e5f60718293a4b01', PAY.pay, 'plans-sub-held');
    expect(lineOf(dialog, order.until)).toHaveTextContent(/^\D+\d+, \d{4}$/);
    expect(dialog).not.toHaveTextContent(order['note.off']);
  }, 60_000);

  it('a new server: nothing of it', async () => {
    const dialog = await open('view=plans&checkout=buy&plan=plan-plus-v2&exact=1', PAY.buy);
    expect(dialog).not.toHaveTextContent(order['note.off']);
  }, 60_000);
});
