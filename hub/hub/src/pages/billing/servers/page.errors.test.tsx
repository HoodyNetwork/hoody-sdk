// A balance refresh that fails is not shown as the old amount, neither in the page's head nor in the opened machine;
// and every failed read of the machines offers its details for support.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import kit from '@kit/states/strings.en.json';
import words from '../lineup/strings.en.json';
import page from '../page';
import billingStrings from '../strings.en.json';

const WAIT = { timeout: 10_000 };
const PATH = '/billing?view=plans';
/** The error surfaces that offer their Details (status, code, trace id and Copy details for support). */
const details = () => screen.queryAllByRole('button', { name: kit['err.details'] });
const readout = () => document.querySelector<HTMLElement>('[data-header-readout]')!;

describe('a failed balance refresh', () => {
  it('drops the old amount from the head and from the opened machine, and says nothing is missing', async () => {
    const { queryClient } = await renderPage(page, { path: `${PATH}&sel=l01` });
    // An amount that is known stands as plain words; reading and a failed read are the kit's readout.
    await waitFor(() => expect(screen.getByRole('group', { name: billingStrings['balance.aria'] })).toHaveTextContent('$42.50'), WAIT);
    expect(await screen.findByText(words['open.wallet'], { selector: 'dt' })).toBeInTheDocument();
    // A failed refetch as TanStack leaves it: status error, the previous answer still in `data`.
    await act(async () => {
      const qs = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('balance'));
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) {
        expect(q.state.data).not.toBeUndefined();
        q.setState({ status: 'error', error: Object.assign(new Error('refetch failed'), { status: 503, code: 'UNAVAILABLE' }), fetchStatus: 'idle' });
      }
    });
    expect(await screen.findByText(billingStrings['balance.failed'])).toBeInTheDocument();
    expect(readout().textContent).not.toMatch(/\$\d/);
    expect(within(readout()).getByRole('button')).toBeEnabled();
    // The machine keeps the line and says there that it can't be read.
    expect(screen.getByText(words['open.wallet'], { selector: 'dt' }).nextElementSibling).toHaveTextContent(words['open.wallet.unread']);
    expect(screen.queryByText(words['open.missing'], { selector: 'dt' })).toBeNull();
  });
});

describe('a failed read of the machines offers its details for support', () => {
  it.each([
    ['servers-one-failed', words['part.machines']],
    ['servers-both-failed', words['part.machines.all']],
  ])('%s', async (state, said) => {
    await renderPage(page, { path: PATH, state });
    expect(await screen.findByText(said, {}, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(details()).toHaveLength(1));
  });
});

describe('the suspended band shows the refusal behind it', () => {
  it('a read refused as suspended: the band offers that refusal, ACCOUNT_BANNED, in its details, and no second band repeats it', async () => {
    const { queryClient } = await renderPage(page, { path: PATH });
    expect(await screen.findByRole('list', { name: words.table }, WAIT)).toBeInTheDocument();
    await act(async () => {
      const qs = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('stock'));
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) q.setState({ status: 'error', error: Object.assign(new Error('refused'), { status: 403, code: 'ACCOUNT_BANNED' }), fetchStatus: 'idle' });
    });
    expect(await screen.findByText(billingStrings['band.suspendedTitle'])).toBeInTheDocument();
    await waitFor(() => expect(details()).toHaveLength(1));
    act(() => details()[0]!.click());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('ACCOUNT_BANNED')).toBeInTheDocument();
    expect(within(dialog).getByText('403')).toBeInTheDocument();
  });
  it('the account read says banned: an account state, no failed request, so no details', async () => {
    await renderPage(page, { path: PATH, state: 'servers-banned' });
    expect(await screen.findByText(billingStrings['band.suspendedTitle'], {}, WAIT)).toBeInTheDocument();
    expect(details()).toHaveLength(0);
  });
});
