// The address an email arrived at (`delivered_to`) is left out of a Reply all only when it is a name on the account's own
// subdomain or on one of its catch-all custom domains. An address on any other domain (one that left the account, or a
// subdomain that changed since) stays in the Reply all, as before, in the composer and in the reader alike.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { MB_MAIN, served, world } from './fixtures';
import { catchAllArrival } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const GONE = 'desk@gone.example.test';
afterEach(() => cleanup());

/** The world's own m0001, arriving at GONE (also in its To, beside `others`). */
function arrivedAtGone(o: Parameters<typeof world>[0], others: (to: string[]) => string[]) {
  const rules = world(o);
  const own = rules.find((r) => r.route === routes.message)!;
  const wrapped = reply(routes.message, async (req: FixtureRequest) => {
    const a = (typeof own.answer === 'function' ? await own.answer(req) : own.answer) as FixtureAnswer<{ data?: Record<string, unknown> }>;
    const body = a.body as { data?: Record<string, unknown> } | undefined;
    if (!body?.data || body.data.message_id !== 'm0001') return a;
    return { ...a, body: { ...body, data: { ...body.data, delivered_to: GONE, to: [...others((body.data.to as string[]) ?? []), GONE] } } };
  });
  return [wrapped, ...rules];
}

describe('Reply all and an address the email arrived at on another domain', () => {
  it('the composer keeps it in the audience it shows and names', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: arrivedAtGone({ ccFirst: true }, (to) => to), path: `/mail?reply=${MB_MAIN}/m0001/all` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyAllTitle'] }, WAIT);
    await within(d).findByText(GONE, undefined, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(send);
    await waitFor(() => expect(served.reply).not.toBeNull(), WAIT);
    expect((served.reply as { expect_to?: string[] }).expect_to).toContain(GONE);
  });

  it('the reader offers Reply all when that address is the only other one', async () => {
    await renderPage(page, { rules: arrivedAtGone({}, () => []), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    expect(await screen.findByRole('button', { name: strings['reader.replyAll'] }, WAIT)).toBeInTheDocument();
  });
});

describe('the rules under these screens', () => {
  it('which arrival address a Reply all leaves out', () => {
    const own = { subdomains: ['ada.hoody.email', undefined], domains: [{ name: 'shop.example.test', catchAll: true }, { name: 'plain.example.test', catchAll: false }] };
    expect(catchAllArrival('Shop-X+news@Ada.Hoody.Email', own)).toBe('shop-x@ada.hoody.email');
    expect(catchAllArrival('any@shop.example.test', own)).toBe('any@shop.example.test');
    expect(catchAllArrival('any@plain.example.test', own)).toBeNull();
    expect(catchAllArrival('desk@gone.example.test', own)).toBeNull();
    expect(catchAllArrival(undefined, own)).toBeNull();
    expect(catchAllArrival('any@shop.example.test', { subdomains: [], domains: undefined })).toBeNull();
  });
});
