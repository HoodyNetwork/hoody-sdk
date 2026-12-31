// The answer to a mailbox's delete can come after the person went on: it takes them to Addresses only while that mailbox's
// own page is shown. Another mailbox's settings, opened meanwhile, stay open with the text typed there.
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { MB_MAIN, MB_WORK } from './fixtures';
import page from './page';
import { openArea } from './mailbox.testkit';
import strings from './strings.en.json';

const wire = vi.hoisted(() => ({ sent: 0, answered: 0, release: () => undefined as void, gate: Promise.resolve() as Promise<void> }));
// Only the delete's answer waits for the test; everything else is the page's own.
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const useWrite = (key: string) => {
    const w = real.useWrite<unknown>(key);
    if (key !== 'mailboxRemove') return w;
    return { ...w, run: async (v: unknown) => { wire.sent += 1; await wire.gate; const r = await w.run(v); wire.answered += 1; return r; } };
  };
  return { ...real, useWrite };
});

vi.setConfig({ testTimeout: 40_000 });
const WAIT = { timeout: 8000 };
const signature = () => screen.findByRole('textbox', { name: strings['box.signature'] }, WAIT);
const addresses = () => screen.queryByRole('heading', { name: strings['tab.addresses'], level: 1 });

beforeEach(() => { wire.sent = 0; wire.answered = 0; wire.gate = new Promise<void>((r) => { wire.release = r; }); });
afterEach(cleanup);

/** The settings of the main mailbox, its delete confirmed, the answer still out. */
async function deleting() {
  const { router } = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
  await signature();
  await openArea(strings['box.data']);
  const more = () => within(screen.getByRole('heading', { name: strings['box.data'] }).closest('section')!).getAllByRole('button').filter((b) => b.getAttribute('aria-haspopup') === 'true');
  await waitFor(() => expect(more().length).toBeGreaterThan(0), WAIT);
  let item: HTMLElement | null = null;
  for (const b of more()) {
    await userEvent.click(b);
    item = screen.queryByRole('menuitem', { name: new RegExp(`^${strings['addr.delete']}`) });
    if (item) break;
    await userEvent.keyboard('{Escape}');
  }
  await userEvent.click(item!);
  await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['addr.delete'] }));
  await waitFor(() => expect(wire.sent).toBe(1), WAIT);
  const path = () => router.state.location.pathname;
  const go = (href: string) => act(async () => { await router.navigate({ href } as never); });
  const answer = async () => {
    await act(async () => { wire.release(); await wire.gate; });
    await waitFor(() => expect(wire.answered).toBe(1), WAIT);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
  };
  return { path, go, answer };
}

describe('the answer to a mailbox delete comes late', () => {
  it('another mailbox is open with typed text: it stays open, and the text stays', async () => {
    const { path, go, answer } = await deleting();
    await go(`/mail/addresses/${MB_WORK}?section=identity`);
    await waitFor(() => expect(path()).toBe(`/mail/addresses/${MB_WORK}`), WAIT);
    const box = await signature();
    await userEvent.type(box, ' and more');
    const typed = (box as HTMLTextAreaElement).value;
    expect(typed).toContain(' and more');
    await answer();
    expect(path()).toBe(`/mail/addresses/${MB_WORK}`);
    expect(await signature()).toHaveValue(typed);
    expect(addresses()).toBeNull();
  });

  it('the person is still on the deleted mailbox: they are taken to Addresses', async () => {
    const { path, answer } = await deleting();
    await answer();
    await waitFor(() => expect(path()).toBe('/mail/addresses'), WAIT);
    expect(addresses()).not.toBeNull();
  });

  it('they went away and came back to it: they are taken to Addresses too', async () => {
    const { path, go, answer } = await deleting();
    await go(`/mail/addresses/${MB_WORK}?section=identity`);
    await signature();
    await go(`/mail/addresses/${MB_MAIN}?section=identity`);
    await signature();
    await answer();
    await waitFor(() => expect(path()).toBe('/mail/addresses'), WAIT);
  });
});
