// A billing read the Hub refused itself under an access-key session (TOKEN_SESSION_REFUSED, sent nowhere) drew a bare
// "Couldn't load the offer. [Try again]" (Plans) and "Both … failed to load. Try again in a moment." (Bare metal) on the
// live data: a retry cannot change it. refusedHere picks those refusals; the two states then
// pass the error (the kit's token-session sentence) and no retry. Web twin of the terminal refused-here.term.test.tsx.
// Below: the whole pages and the small card on Home for such a sign-in. Nothing there offers "Try again" for a read it may never
// make, and the failure is still said.
import { act, renderPage } from '@app/testing';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ErrorState } from '@kit';
import { refusedHere } from './logic';
import page from './page';
import strings from './strings.en.json';

const TOKEN = { kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' };
const T = 60_000;
const REFUSED = Object.assign(new Error('refused'), TOKEN);
const LOST = Object.assign(new Error('lost'), { kind: 'network', status: 0 });
type Client = Awaited<ReturnType<typeof renderPage>>['queryClient'];

/** Every read of Billing (or the named ones) answers with this error, as if it had never been read. */
const fail = async (client: Client, error: Error, only = /"billing","/) => {
  await act(async () => {
    for (const q of client.getQueryCache().getAll().filter((x) => only.test(JSON.stringify(x.queryKey)))) q.setState({ data: undefined, status: 'error', error, fetchStatus: 'idle' });
  });
};
const again = () => screen.queryAllByRole('button', { name: /try again|read again|retry/i }).map((b) => (b.closest('[role="alert"], [data-band], [role="group"]') ?? b.parentElement?.parentElement)?.textContent?.slice(0, 90));
const card = () => renderPage({ ...page, load: () => import('./widget') }, {});
/** The page at this address with every read of it answered. */
const settled = async (at: string) => {
  const { queryClient } = await renderPage(page, { path: `/billing?${at}` });
  await screen.findByRole('heading', { level: 1 }, { timeout: 20_000 });
  await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 20_000 });
  return queryClient;
};

describe('refusedHere', () => {
  it('the Hub\'s own unsent refusals only', () => {
    expect(refusedHere(TOKEN)).toBe(true);
    expect(refusedHere({ kind: 'not_sent', notSent: true, code: 'TOKEN_LACKS' })).toBe(true);
    expect(refusedHere({ kind: 'not_sent', notSent: true, code: 'FRAMED_ACTION_REFUSED' })).toBe(false);
    expect(refusedHere({ status: 500, code: 'INTERNAL_SERVER_ERROR' })).toBe(false);
    expect(refusedHere({ status: 0 })).toBe(false);
    expect(refusedHere(null)).toBe(false);
    expect(refusedHere(undefined)).toBe(false);
  });
  it('Plans: the offer state under a key session names it and offers no retry', () => {
    render(<ErrorState size="sm" title="Couldn't load the offer." error={TOKEN} onRetry={refusedHere(TOKEN) ? undefined : () => {}} />);
    expect(document.body.textContent).toContain("An access key can't do this in the Hub.");
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });
  it('Bare metal: the market state under a key session has no "try again" line and no retry', () => {
    render(<ErrorState title="The market could not be loaded" error={TOKEN} />);
    expect(document.body.textContent).toContain("An access key can't do this in the Hub.");
    expect(document.body.textContent).not.toMatch(/try again/i);
  });
});

describe('the card on Home', () => {
  it('says once that this key cannot read the wallet, with nothing to press', async () => {
    const { queryClient } = await card();
    await screen.findByText('$42.50');
    await fail(queryClient, REFUSED);
    expect(await screen.findByText(strings['widget.locked'])).toBeInTheDocument();
    expect(screen.queryByText(strings.balanceErr)).toBeNull();
    expect(screen.queryByText(strings['subs.loadErr'])).toBeNull();
    expect(again()).toEqual([]);
  }, T);

  it('keeps Try again for a read that was only lost', async () => {
    const { queryClient } = await card();
    await screen.findByText('$42.50');
    await fail(queryClient, LOST);
    expect(await screen.findByText(strings.balanceErr)).toBeInTheDocument();
    expect(again()).toHaveLength(2);
  }, T);

  it('a key that reads the wallet but not the servers: the amount stays, the servers are said without Try again', async () => {
    const { queryClient } = await card();
    await screen.findByText('$42.50');
    await fail(queryClient, REFUSED, /"billing","subs"/);
    expect(await screen.findByText(strings['subs.loadErr'])).toBeInTheDocument();
    expect(screen.getByText('$42.50')).toBeInTheDocument();
    expect(again()).toEqual([]);
  }, T);
});

describe('one list closed to the key', () => {
  /** The page once it has read its lists of servers. Its part that reads them may load after the title: before that there is no read
   *  to fail, and the page then reads everything as usual. */
  const listed = async (at: string) => {
    const queryClient = await settled(at);
    await waitFor(() => {
      for (const list of ['"billing","subs"', '"billing","kinds"']) expect(queryClient.getQueryCache().getAll().some((x) => x.state.status === 'success' && JSON.stringify(x.queryKey).includes(list)), list).toBe(true);
      expect(queryClient.isFetching()).toBe(0);
    }, { timeout: 20_000 });
    return queryClient;
  };

  it.each(['view=wallet', 'view=plans'])('%s, the other only lost: Try again stays, because it can bring the other one', async (at) => {
    const queryClient = await listed(at);
    await fail(queryClient, REFUSED);
    await fail(queryClient, LOST, /"billing","kinds"/);
    await waitFor(() => expect(again().length).toBeGreaterThan(0));
  }, T);

  it.each(['view=wallet', 'view=plans'])('%s, the other one came back empty and cut short: Try again stays', async (at) => {
    const queryClient = await listed(at);
    const kinds = queryClient.getQueryCache().getAll().filter((x) => JSON.stringify(x.queryKey).includes('"billing","kinds"'));
    expect(kinds.length).toBeGreaterThan(0);
    const was = kinds.map((q) => q.state.data as object);
    await fail(queryClient, REFUSED);
    await act(async () => { kinds.forEach((q, i) => q.setState({ data: { ...was[i], servers: [], incomplete: true }, status: 'success', error: null, fetchStatus: 'idle' })); });
    await waitFor(() => expect(again().length).toBeGreaterThan(0));
  }, T);
});

describe('the pages of Billing', () => {
  const SAID = /couldn.t|could not|can.t (read|open|see)|access key/i;
  it.each(['view=wallet', 'view=plans', 'view=documents', 'view=wallet&show=movements', 'view=wallet&show=usage', 'view=wallet&show=codes'])('%s: nothing offers to read again what the key may never read', async (at) => {
    await fail(await settled(at), REFUSED);
    await waitFor(() => expect(document.body.textContent, 'the page says that something could not be read').toMatch(SAID));
    expect(again()).toEqual([]);
  }, T);
});
