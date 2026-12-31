// A reply the API refuses for an address it carried over from the email (400 VALIDATION_ERROR naming the address: one
// it can't send to). The Hub tells the sender from the others itself:
//   - another address (a reply to all): the drawer names it, says what an address can hold, and offers the reply to the
//     sender, which goes to the sender alone; nothing went on the first press;
//   - the sender's own address: the same words without the offer (a reply to the sender would go there too);
//   - an address the Hub does not keep (a space in it): the same words without the address;
//   - a look-alike spelling of the sender is not the sender: compared as the API compares (A-Z only).
// A new email or a forward refused the same way still marks only its field.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { MB_MAIN, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

const S = strings as Record<string, string | undefined>;
/** A sentence of the page, with its address filled in; a key the page lacks gives a text no screen shows. */
const say = (key: string, address?: string): string => {
  const s = S[key];
  if (s === undefined) return `(no string ${key})`;
  return address === undefined ? s : s.replace('{{address}}', address);
};
const REPLY_TEXTS = ['compose.replyRefusedOther', 'compose.replyRefusedSender', 'compose.replyRefusedOtherAny', 'compose.replyRefusedSenderAny'];
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true';
const offer = (d: HTMLElement) => within(d).queryByRole('button', { name: strings['compose.replySenderOnly'] });
const refused = (address: string | null, field = 'cc') => ({
  status: 400,
  body: { statusCode: 400, error: 'VALIDATION_ERROR', message: "This reply has an address we can't send to.", data: address === null ? { field } : { field, address } },
});
const accepted = { status: 202, body: { statusCode: 202, message: 'OK', data: { send_id: 'snd_0001', state: 'queued' } } };

/** A reply (all or not) to m0001 laid over with `detail`, refused once with `answer`, then accepted. */
async function replyRefusedOnce(detail: Record<string, unknown>, all: boolean, answer: ReturnType<typeof refused>) {
  const bodies: Record<string, unknown>[] = [];
  const rule = reply(routes.reply, (r) => {
    bodies.push((r.body ?? {}) as Record<string, unknown>);
    return bodies.length === 1 ? answer : accepted;
  });
  const user = userEvent.setup();
  await renderPage(page, { rules: [rule, ...world({ firstDetail: detail })], path: `/mail?reply=${MB_MAIN}/m0001${all ? '/all' : ''}` });
  const d = await screen.findByRole('region', { name: strings[all ? 'compose.replyAllTitle' : 'compose.replyTitle'] }, WAIT);
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks all');
  await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  await user.click(sendBtn(d));
  await waitFor(() => expect(bodies.length).toBe(1), WAIT);
  return { d, user, bodies };
}

describe('a reply refused for an address it carried over', () => {
  it('a reply all refused on a Cc names it and offers the reply to the sender, which goes to the sender alone', async () => {
    const odd = "o'neil@lab.example.test";
    const { d, user, bodies } = await replyRefusedOnce({ cc: [odd] }, true, refused(odd));
    await within(d).findByText(say('compose.replyRefusedOther', odd), undefined, WAIT);
    expect(bodies[0]).toMatchObject({ reply_all: true });
    // The same reply would be refused again: Send is off until the offer is taken.
    expect(isOn(sendBtn(d))).toBe(false);
    const go = offer(d);
    expect(go).not.toBeNull();
    await user.click(go!);
    // The offer is taken: the words go, the text stays, and the next Send goes to the sender alone.
    await waitFor(() => expect(within(d).queryByText(say('compose.replyRefusedOther', odd))).toBeNull(), WAIT);
    expect((within(d).getByRole('textbox', { name: strings['compose.body'] }) as HTMLTextAreaElement).value).toBe('Thanks all');
    expect(bodies.length).toBe(1);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(2), WAIT);
    expect(bodies[1]).toMatchObject({ reply_all: false, expect_to: ['billing@acme.example.test'], expect_cc: [] });
  });

  it('a reply refused on the sender names it and offers nothing more', async () => {
    const sender = "o'neil@acme.example.test";
    // A plain reply: it goes to the sender, so there is no one else to reply to.
    const one = await replyRefusedOnce({ from: sender }, false, refused(sender, 'to'));
    await within(one.d).findByText(say('compose.replyRefusedSender', sender), undefined, WAIT);
    expect(offer(one.d)).toBeNull();
    expect(within(one.d).queryByText(say('compose.replyRefusedOther', sender))).toBeNull();
    cleanup();
    // A reply all refused on the sender (not on its Cc): the same words, and no offer either.
    const all = await replyRefusedOnce({ from: sender, cc: ['lee@lab.example.test'] }, true, refused(sender, 'to'));
    await within(all.d).findByText(say('compose.replyRefusedSender', sender), undefined, WAIT);
    expect(offer(all.d)).toBeNull();
    expect(within(all.d).queryByText(say('compose.replyRefusedOther', sender))).toBeNull();
  });

  it('an address the Hub cannot keep gets the sentence without it, and the offer only on a reply all', async () => {
    // A no-break space in the address: the Hub keeps no such address, so the words name none.
    const spaced = 'pat\u{A0}x@lab.example.test';
    const all = await replyRefusedOnce({ cc: ['lee@lab.example.test'] }, true, refused(spaced));
    await within(all.d).findByText(say('compose.replyRefusedOtherAny'), undefined, WAIT);
    expect(offer(all.d)).not.toBeNull();
    expect(within(all.d).queryByText((t) => t.includes('pat\u{A0}x'))).toBeNull();
    cleanup();
    const one = await replyRefusedOnce({}, false, refused(spaced, 'to'));
    await within(one.d).findByText(say('compose.replyRefusedSenderAny'), undefined, WAIT);
    expect(offer(one.d)).toBeNull();
    cleanup();
    // A bidi control in the address could turn the sentence around it: it is not named either.
    const turned = 'pat\u{202E}x@lab.example.test';
    const bidi = await replyRefusedOnce({ cc: ['lee@lab.example.test'] }, true, refused(turned));
    await within(bidi.d).findByText(say('compose.replyRefusedOtherAny'), undefined, WAIT);
    expect(within(bidi.d).queryByText((t) => t.includes('\u{202E}'))).toBeNull();
  });

  it('a look-alike spelling of the sender is not the sender: the reply all offers the reply to the sender', async () => {
    // The Kelvin sign in place of k: the API compares A-Z only, so this is another address than the sender's.
    const sender = 'kate@lab.example.test';
    const lookAlike = '\u{212A}ate@lab.example.test';
    const { d } = await replyRefusedOnce({ from: sender, cc: [lookAlike] }, true, refused(lookAlike));
    await within(d).findByText(say('compose.replyRefusedOther', lookAlike), undefined, WAIT);
    expect(offer(d)).not.toBeNull();
    expect(within(d).queryByText(say('compose.replyRefusedSender', lookAlike))).toBeNull();
  });

  it('a new email or a forward refused on an address still marks only its field', async () => {
    const odd = 'a=b@example.test';
    const sent = reply(routes.send, () => refused(odd));
    const user = userEvent.setup();
    await renderPage(page, { rules: [sent, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('ada@'), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await user.click(within(d).getByRole('button', { name: strings['compose.addCc'] }));
    const cc = within(d).getByRole('textbox', { name: strings['compose.cc'] });
    await user.type(cc, `${odd}, `);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(cc).toHaveAccessibleDescription(expect.stringContaining(strings['compose.rcptRefused'])), WAIT);
    await within(d).findByText(strings['compose.failed'], undefined, WAIT);
    for (const k of REPLY_TEXTS) expect(within(d).queryByText((t) => t.includes(say(k, odd).slice(0, 24)))).toBeNull();
    expect(offer(d)).toBeNull();
    cleanup();
    const fwd = reply(routes.forward, () => refused(odd, 'to'));
    await renderPage(page, { rules: [fwd, ...world()], path: `/mail?fwd=${MB_MAIN}/m0001` });
    const f = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    const to = within(f).getByRole('textbox', { name: strings['compose.to'] });
    await user.type(to, `${odd}, `);
    await waitFor(() => expect(isOn(sendBtn(f))).toBe(true), WAIT);
    await user.click(sendBtn(f));
    await waitFor(() => expect(to).toHaveAccessibleDescription(expect.stringContaining(strings['compose.rcptRefused'])), WAIT);
    for (const k of REPLY_TEXTS) expect(within(f).queryByText((t) => t.includes(say(k, odd).slice(0, 24)))).toBeNull();
  });

  it('a reply all refused for an expired attachment, not an address, says only that it was not sent', async () => {
    // The API's answer for an attachment upload that is gone: VALIDATION_ERROR naming the field upload_ids.
    const gone = { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: 'An attachment upload is missing or expired. Attach the file again.', data: { field: 'upload_ids', missing_upload_ids: ['upl_0001'] } } };
    const { d, bodies } = await replyRefusedOnce({ cc: ['lee@lab.example.test'] }, true, gone);
    await within(d).findByText(strings['compose.failed'], undefined, WAIT);
    expect(bodies[0]).toMatchObject({ reply_all: true });
    for (const k of REPLY_TEXTS) expect(within(d).queryByText((t) => t.includes(say(k, 'lee@lab.example.test').slice(0, 30)))).toBeNull();
    expect(offer(d)).toBeNull();
  });
});
