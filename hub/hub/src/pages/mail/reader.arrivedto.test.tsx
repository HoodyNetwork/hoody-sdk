// Where an email reached the person, under the reader's From: "to <address>" for an alias of the mailbox, and for a
// made-up name on a catch-all domain "to <name> Catch-all", the word opening a tip that says how it came. Every other
// email says the address it was written to. The address it was delivered to comes before its To and Cc.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { MB_MAIN, world } from './fixtures';
import { replyButton } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const path = `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001`;
afterEach(() => cleanup());

// The words, written out: a missing string must fail here, never match by an empty text.
const MAIN = 'ada@hoody.email';
const ALIAS = 'signups@ada.hoody.email';
const CAUGHT = 'signups-x@ada.hoody.email';
const TIP = "This name isn't one of your addresses. It reached you through your catch-all.";
const ABOUT = 'About Catch-all';
const to = (a: string) => `to ⁨${a}⁩`;
const anyArrival = () => screen.queryByText((text) => text.startsWith('to ⁨'));

// Every read done (the mailboxes, the addresses and the domains), so "nothing" is the answer, not a read still on its way.
async function open(rules: ReturnType<typeof world>) {
  const r = await renderPage(page, { rules, path });
  await replyButton();
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  return r;
}

describe('where an email reached the person, in the reader', () => {
  it('the strings carry the words', () => {
    expect(strings['arrival.to']).toBe('to {{address}}');
    expect(strings['arrival.catchAll']).toBe('Catch-all');
    expect(strings['arrival.catchAllTip']).toBe(TIP);
    expect(strings['arrival.catchAllAbout']).toBe(ABOUT);
  });

  it('an email to an alias says "to <alias>" after the sender, with no Catch-all tag', async () => {
    await open(world({ firstDetail: { to: [ALIAS] } }));
    expect(await screen.findByText(to(ALIAS), undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText('Catch-all')).toBeNull();
  });

  it('"to …" is a piece of its own beside the sender, never run together with it', async () => {
    await open(world({ firstDetail: { to: [ALIAS] } }));
    const piece = await screen.findByText(to(ALIAS), undefined, WAIT);
    // Its own element holds exactly the words, none of the sender's (run together, the sender's text and "to …" would be
    // one text in one element, and no exact match would be found above); the sender comes before it in the byline.
    expect(piece.textContent).toBe(to(ALIAS));
    let row: HTMLElement | null = piece.parentElement;
    while (row && row.textContent === piece.textContent) row = row.parentElement;
    const text = row?.textContent ?? '';
    expect(text.slice(0, text.indexOf(to(ALIAS))).trim()).not.toBe('');
  });

  it('a made-up name on the catch-all subdomain says "to <name> Catch-all"; the word itself opens its tip, by click and by keyboard', async () => {
    const user = userEvent.setup();
    await open(world({ catchAllReply: true }));
    expect(await screen.findByText(to(CAUGHT), undefined, WAIT)).toBeInTheDocument();
    // One control: the word Catch-all, named for what it opens; no boxed tag beside it and no separate tip button.
    const word = screen.getByRole('button', { name: ABOUT });
    expect(word.textContent).toBe('Catch-all');
    expect(screen.getAllByText('Catch-all')).toEqual([word]);
    expect(screen.getAllByRole('button', { name: /Catch-all/ })).toEqual([word]);
    expect(word.tabIndex).toBeGreaterThanOrEqual(0);
    await user.click(word);
    expect(await screen.findByText(TIP, undefined, WAIT)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText(TIP)).toBeNull(), WAIT);
    word.focus();
    expect(word).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText(TIP, undefined, WAIT)).toBeInTheDocument();
  });

  it('the address it was delivered to comes before its To', async () => {
    await open(world({ firstDetail: { delivered_to: ALIAS, to: [MAIN] } }));
    // The To it was written to is counted after it.
    expect((await waitFor(() => { const el = anyArrival(); expect(el).not.toBeNull(); return el!; }, WAIT)).textContent).toBe(`${to(ALIAS)} +1`);
  });

  it('the mailbox\'s main address, or a +tag form of it, is said as it was written, with no Catch-all', async () => {
    await open(world());
    expect(anyArrival()?.textContent).toBe(to(MAIN));
    cleanup();
    await open(world({ firstDetail: { to: ['ada+news@hoody.email'] } }));
    expect(anyArrival()?.textContent).toBe(to('ada+news@hoody.email'));
    expect(screen.queryByText('Catch-all')).toBeNull();
  });

  it('a list\'s address is said as the email names it, never as one of the person\'s', async () => {
    await open(world({ firstDetail: { to: ['team@acme.example.test'], cc: [] } }));
    expect(anyArrival()?.textContent).toBe(to('team@acme.example.test'));
    expect(screen.queryByText('Catch-all')).toBeNull();
  });
});
