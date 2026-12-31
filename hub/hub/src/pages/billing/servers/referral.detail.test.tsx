// Vitest: an opened machine on the Servers page counts Referral credit and names it. Today's sum, setup included, is
// compared with the wallet and Referral credit together (Referral credit pays the setup too); each has its own row, so
// the wallet's amount is the one the page's head shows, never the sum of both.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import lineup from '../lineup/strings.en.json';
import page from '../page';

const WAIT = { timeout: 15_000 };
const SLOW = 30_000;

/** l03 opened ($179 and $49 setup, $228 today) with these amounts in the wallet. */
async function opened(general: string, referral: string) {
  const { queryClient } = await renderPage(page, { path: '/billing?view=plans&sel=l03' });
  await screen.findByRole('list', { name: lineup.table }, WAIT);
  const row = document.getElementById('row-machine:l03')!;
  await within(row).findByText(lineup['open.wallet'], { selector: 'dt' }, WAIT);
  await act(async () => {
    const qs = queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'fx' && q.queryKey[2] === 'balance');
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) queryClient.setQueryData(q.queryKey, { ...(q.state.data as Record<string, string>), general, referral });
  });
  const fact = (label: string) => within(row).queryByText(label, { selector: 'dt' })?.nextElementSibling?.textContent ?? null;
  return { row, fact };
}

describe('Referral credit in the opened machine', () => {
  it('wallet and credit together cover it: both are named, and nothing is missing', async () => {
    const { row, fact } = await opened('140.00', '100.00');
    await waitFor(() => expect(fact(lineup['open.credit'])).toBe('$100'), WAIT);
    expect(fact(lineup['open.wallet'])).toBe('$140');
    expect(fact(lineup['open.missing'])).toBeNull();
    expect(within(row).queryByRole('button', { name: lineup['open.fill'] })).toBeNull();
    expect(row).not.toHaveTextContent('$240');
  }, SLOW);

  it('$228 against $140 and $80 is $8 short, with Add funds', async () => {
    const { row, fact } = await opened('140.00', '80.00');
    await waitFor(() => expect(fact(lineup['open.credit'])).toBe('$80'), WAIT);
    expect(fact(lineup['open.wallet'])).toBe('$140');
    expect(fact(lineup['open.missing'])).toBe('$8');
    expect(within(row).getByRole('button', { name: lineup['open.fill'] })).toBeEnabled();
  }, SLOW);

  it('without Referral credit there is no row for it', async () => {
    const { fact } = await opened('300.00', '0.00');
    await waitFor(() => expect(fact(lineup['open.wallet'])).toBe('$300'), WAIT);
    expect(fact(lineup['open.credit'])).toBeNull();
    expect(fact(lineup['open.missing'])).toBeNull();
  }, SLOW);
});
