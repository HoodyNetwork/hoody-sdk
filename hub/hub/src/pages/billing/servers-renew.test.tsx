// Dedicated rentals' auto-renew in Your servers (PUT /rentals/{id}/auto-renew), on the fixture API (fixtures.ts
// extendRules: the switch's sends land in the rentals the page reads again, as the API's do). The switch appears only
// when the API reports the field; both directions ask first, and turning on names the term and price the API reports
// (the row shows the same); a new price is accepted by off then on, and a second step that fails leaves the truth (off)
// on screen with a way back; a limiter refusal and a lost answer are said as such; Extend rental stays.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { landRenew, renewSent, resetExtendFixture, setRenewQuote } from './fixtures';
import { answers, reply, type FixtureRule } from '@core';
import page from './page';
import { rentalRoute } from './renew.data';
import strings from './strings.en.json';

const timeout = { timeout: 15000 };
let qc: Awaited<ReturnType<typeof renderPage>>['queryClient'];
const open = async (state: string, rules: FixtureRule[] = []) => {
  ({ queryClient: qc } = await renderPage(page, { path: '/billing?view=wallet', state, rules }));
  return screen.findByRole('region', { name: strings['subs.heading'] }, timeout);
};
/** What stands under Tokyo Workshop's row, opened when it is not; also behind an open question. */
async function tokyo(section: HTMLElement) {
  const press = await within(section).findByRole('button', { name: 'Tokyo Workshop', hidden: true }, timeout);
  if (press.getAttribute('aria-expanded') !== 'true') await userEvent.click(press);
  return waitFor(() => {
    const more = press.closest('li')!.nextElementSibling as HTMLElement | null;
    expect(more).toHaveTextContent(strings['more.pay']);
    return more!;
  }, timeout);
}
const toggle = (row: HTMLElement) => within(row).queryByRole('switch', { name: /Auto-renew for Tokyo Workshop/i });
/** The one button of the row itself. */
const inlineExtend = (more: HTMLElement) => within(more.previousElementSibling as HTMLElement).queryByRole('button', { name: /^Extend rental for Tokyo Workshop$/ });
const dialog = () => screen.findByRole('alertdialog', {}, timeout);

beforeEach(resetExtendFixture);
afterEach(resetExtendFixture);

describe('Dedicated auto-renew', { timeout: 45000 }, () => {
  it('an API without the field keeps the manual Extend rental and shows no switch', async () => {
    const s = await open('wallet-dedicated');
    const row = await tokyo(s);
    expect(toggle(row)).toBeNull();
    expect(inlineExtend(row)).toBeVisible();
    expect(row).toHaveTextContent(strings['servers.manualRow']);
  });

  it('off: the row shows the term and price the API would renew for, and turning on asks with them first', async () => {
    const s = await open('wallet-renew-off-90');
    const row = await tokyo(s);
    // The API previews its 90-day term, not the shortest extension (30 days, $35.00).
    expect(row).toHaveTextContent('$99.00 every 90 days');
    expect(row).not.toHaveTextContent('$35.00');
    expect(inlineExtend(row)).toBeVisible();
    expect(toggle(row)).not.toBeChecked();
    await userEvent.click(toggle(row)!);
    const d = await dialog();
    expect(d).toHaveTextContent('Turn on auto-renew?');
    expect(d).toHaveTextContent('Tokyo Workshop renews from your wallet for $99.00 every 90 days');
    expect(d).toHaveTextContent('We never charge your card');
    expect(renewSent).toEqual([]);
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.renewOn'] }));
    await waitFor(() => expect(renewSent).toEqual([{ auto_renew: true }]), timeout);
    await waitFor(async () => expect(toggle(await tokyo(s))).toBeChecked(), timeout);
    const on = await tokyo(s);
    expect(on).toHaveTextContent(/Renews [A-Z][a-z]{2} \d/);
    expect(on).toHaveTextContent('$99.00 every 90 days');
    expect(on).toHaveTextContent(strings['servers.renewCard']);
    // While it renews by itself, Extend rental is no longer the next thing to do: it stands with the other changes.
    expect(inlineExtend(on)).toBeNull();
    expect(within(on).getByRole('button', { name: 'Extend rental for Tokyo Workshop' })).toBeVisible();
  });

  it('on: turning it off asks first, names the end date, and sends off only on confirm', async () => {
    const s = await open('wallet-renew-on');
    const row = await tokyo(s);
    expect(toggle(row)).toBeChecked();
    await userEvent.click(toggle(row)!);
    const d = await dialog();
    expect(d).toHaveTextContent("Tokyo Workshop won't renew. Its rental ends");
    // When its data is deleted, with the days the rental's own answer gives.
    await waitFor(() => expect(d).toHaveTextContent('After that, the server is on hold for 7 days and you can still extend it. Its computers run for the first 24 hours of the hold, then they are stopped until you extend. After the hold, its data is permanently deleted.'), timeout);
    expect(renewSent).toEqual([]);
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(renewSent).toEqual([{ auto_renew: false }]), timeout);
    await waitFor(async () => expect(toggle(await tokyo(s))).not.toBeChecked(), timeout);
  });

  it('off: without the number of days the question still says the data is deleted, and names no number', async () => {
    const asked: string[] = [];
    const s = await open('wallet-renew-on', [reply(rentalRoute, (req) => { asked.push(req.path); return answers.refused(500, 'SERVER_ERROR'); })]);
    // Nothing is read for it before the question opens.
    expect(asked).toEqual([]);
    await userEvent.click(toggle(await tokyo(s))!);
    const d = await dialog();
    expect(d).toHaveTextContent(strings['servers.renewOffHoldNoDays']);
    await waitFor(() => expect(asked.length).toBeGreaterThan(0), timeout);
    expect(d).not.toHaveTextContent(/on hold for \d/);
    expect(within(d).getByRole('button', { name: strings['subs.offConfirm'] })).toBeEnabled();
  });

  it('every language says that the computers stop after 24 hours, but not where the hold is one day', () => {
    const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
    expect(Object.keys(files)).toHaveLength(12);
    for (const [file, words] of Object.entries(files)) {
      const held = Object.entries(words).filter(([k]) => k.startsWith('servers.renewOffHold'));
      expect(held.length, file).toBeGreaterThan(1);
      for (const [k, text] of held) expect({ file, k, stops: text.includes('24') }).toEqual({ file, k, stops: !/_(zero|one)$/.test(k) });
    }
  });

  it('on: the question says nothing about deleted data', async () => {
    const s = await open('wallet-renew-off-90');
    await userEvent.click(toggle(await tokyo(s))!);
    expect(await dialog()).not.toHaveTextContent('permanently deleted');
  });

  it('a new price is shown and accepted by turning auto-renew off and on', async () => {
    const s = await open('wallet-renew-confirm');
    const row = await tokyo(s);
    expect(row).toHaveTextContent('$39.00 every 30 days');
    expect(row).toHaveTextContent(strings['servers.renewConfirm']);
    // Once, in the row itself: what stands under it does not offer it a second time.
    expect(within(row).queryByRole('button', { name: /Accept the new renewal price/ })).toBeNull();
    await userEvent.click(within(s).getByRole('button', { name: /Accept the new renewal price for Tokyo Workshop/ }));
    await waitFor(() => expect(renewSent).toEqual([{ auto_renew: false }, { auto_renew: true }]), timeout);
    await waitFor(async () => expect(await tokyo(s)).toHaveTextContent(strings['servers.renewCard']), timeout);
    expect(within(s).queryByRole('button', { name: /Accept the new renewal price/ })).toBeNull();
    expect(toggle(await tokyo(s))).toBeChecked();
  });

  it('a new price that can not be read is said and read again from the row, and then accepted there; nothing is sent before', async () => {
    const s = await open('wallet-renew-confirm-unread');
    expect(await tokyo(s)).toHaveTextContent(strings['servers.renewConfirmUnread']);
    expect(within(s).queryByRole('button', { name: /Accept the new renewal price/ })).toBeNull();
    setRenewQuote(3900);
    await userEvent.click(within(s).getByRole('button', { name: 'Read the new price of Tokyo Workshop again' }));
    expect(await within(s).findByRole('button', { name: /Accept the new renewal price for Tokyo Workshop/ }, timeout)).toBeEnabled();
    expect(await tokyo(s)).toHaveTextContent(strings['servers.renewConfirm']);
    expect(renewSent).toEqual([]);
  });

  it('an accept whose second step is refused says auto-renew is off now and offers to turn it on', async () => {
    const s = await open('wallet-renew-confirm-rate');
    await tokyo(s);
    await userEvent.click(within(s).getByRole('button', { name: /Accept the new renewal price for Tokyo Workshop/ }));
    await waitFor(() => expect(renewSent).toEqual([{ auto_renew: false }, { auto_renew: true }]), timeout);
    expect(await within(s).findByText(/Auto-renew is off now: the new price wasn't accepted\. Turned on, it renews at \$39\.00 every 30 days/, {}, timeout)).toBeVisible();
    expect(within(s).getByRole('button', { name: 'Turn on at $39.00' })).toBeVisible();
    await waitFor(async () => expect(toggle(await tokyo(s))).not.toBeChecked(), timeout);
    // Never the plain "couldn't change" (the first step did change it).
    expect(s).not.toHaveTextContent(strings['subs.toggleErr']);
  });

  it('a turn-on refused by the request limiter says so in the dialog and leaves it off', async () => {
    const s = await open('wallet-renew-rate');
    await userEvent.click(toggle(await tokyo(s))!);
    const d = await dialog();
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.renewOn'] }));
    expect(await within(d).findByText(strings['servers.renewTooMany'], { exact: false }, timeout)).toBeVisible();
    expect(d).not.toHaveTextContent('Nothing was charged');
    expect(toggle(await tokyo(s))).not.toBeChecked();
  });

  it('a send whose answer was lost is held: Check again reads the rentals, sends nothing, and settles on a late commit', async () => {
    const s = await open('wallet-renew-unknown');
    await userEvent.click(toggle(await tokyo(s))!);
    const d = await dialog();
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.renewOn'] }));
    const check = await within(d).findByRole('button', { name: strings['buy.checkAgain'] }, timeout);
    expect(renewSent).toHaveLength(1);
    // Not committed yet: Check again proves nothing and sends nothing.
    await userEvent.click(check);
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['buy.checkAgain'] })).toBeEnabled(), timeout);
    expect(renewSent).toHaveLength(1);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // The late commit lands: the next Check again proves it, closes the dialog and the row reads on.
    landRenew(true);
    await userEvent.click(within(d).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), timeout);
    await waitFor(async () => expect(toggle(await tokyo(s))).toBeChecked(), timeout);
    expect(renewSent).toHaveLength(1);
  });

  it('an accept whose first step offers another price stops there: off, the new price shown, never sent on unseen', async () => {
    const s = await open('wallet-renew-confirm-moved');
    await tokyo(s);
    await userEvent.click(within(s).getByRole('button', { name: /Accept the new renewal price for Tokyo Workshop/ }));
    // The turn-off answered with $79.00, not the $39.00 accepted: no second send.
    expect(await within(s).findByText(/renews at \$79\.00 every 30 days/, {}, timeout)).toBeVisible();
    expect(renewSent).toEqual([{ auto_renew: false }]);
    expect(within(s).getByRole('button', { name: 'Turn on at $79.00' })).toBeVisible();
    await waitFor(async () => expect(toggle(await tokyo(s))).not.toBeChecked(), timeout);
  });

  it('a price that moves while the turn-on dialog is open is shown again and nothing is sent until confirmed again', async () => {
    const s = await open('wallet-renew-off');
    await userEvent.click(toggle(await tokyo(s))!);
    const d = await dialog();
    expect(d).toHaveTextContent('for $35.00 every 30 days');
    // A fresh read reports $50.00 while the dialog is open.
    setRenewQuote(5000);
    await act(async () => { await qc.invalidateQueries(); });
    await waitFor(async () => expect(await tokyo(s)).toHaveTextContent('$50.00 every 30 days'), timeout);
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.renewOn'] }));
    expect(await within(d).findByText(strings['servers.renewPriceMoved'], { exact: false }, timeout)).toBeVisible();
    expect(d).toHaveTextContent('for $50.00 every 30 days');
    expect(renewSent).toEqual([]);
    await userEvent.click(within(d).getByRole('button', { name: strings['subs.renewOn'] }));
    await waitFor(() => expect(renewSent).toEqual([{ auto_renew: true }]), timeout);
  });

  it('on with its term no longer priced: paused, nothing to pay, no price on the row', async () => {
    const s = await open('wallet-renew-paused');
    const row = await tokyo(s);
    expect(row).toHaveTextContent(strings['servers.renewPaused']);
    expect(row).not.toHaveTextContent(/\$\d+\.\d\d every/);
    expect(row).not.toHaveTextContent(strings['servers.renewCard']);
  });
});
