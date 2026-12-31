// A half-written email in the side drawer is never lost without a question: an address of this same page without the
// drawer (the command palette's "Email" over a new email, a reply or a forward) asks "Discard changes?", as Close does.
// An empty form asks nothing, and closing by its own Discard asks once. While its send is out the step waits: a form that
// goes deletes its attached files, which the send may still need. The other forms of Email: forms.words-kept.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import overlayStrings from '@kit/overlays/strings.en.json';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const TEXT = 'The invoice is attached.';
afterEach(() => cleanup());

type R = Awaited<ReturnType<typeof renderPage>>;
/** A step the form may hold with its question, so it is never waited for. */
const go = (r: R, href: string) =>
  act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 20));
  });
const search = (r: R) => r.router.state.location.search as Record<string, unknown>;
const form = (title: string) => screen.findByRole('region', { name: title }, WAIT);
const gone = (title: string) => waitFor(() => expect(screen.queryByRole('region', { name: title })).toBeNull(), WAIT);
/** The question names what would be lost: this email, or this reply. */
const ASK = (text: string) => text === strings['compose.discard'] || text === strings['compose.discardReply'];
const asks = () => screen.findByText(ASK, undefined, WAIT);
const asksNothing = () => expect(screen.queryByText(ASK)).toBeNull();
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }, WAIT));

const FORMS = [
  { what: 'a new email', param: 'new', value: '1', title: strings['compose.title'], field: strings['compose.subject'] },
  { what: 'a reply', param: 'reply', value: `${MB_MAIN}/m0001`, title: strings['compose.replyTitle'], field: strings['compose.body'] },
  { what: 'a forward', param: 'fwd', value: `${MB_MAIN}/m0001`, title: strings['compose.forwardTitle'], field: strings['compose.note'] },
];

describe.each(FORMS)('$what half written in the side drawer', ({ param, value, title, field }) => {
  const path = `/mail?${param}=${value}`;
  const box = async () => within(await form(title)).findByRole('textbox', { name: field }, WAIT);

  it('this page without the drawer: asks; Keep editing keeps the text, Discard closes it', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path });
    await userEvent.type(await box(), TEXT);
    await go(r, '/mail');
    await asks();
    expect(search(r)).toMatchObject({ [param]: value });
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(asksNothing, WAIT);
    expect(await box()).toHaveValue(TEXT);
    await go(r, '/mail');
    await asks();
    await press(kitStrings['drawer.discard']);
    await gone(title);
    expect(search(r)).not.toHaveProperty(param);
  });

  it('nothing written: goes at once', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path });
    await box();
    await go(r, '/mail');
    await gone(title);
    asksNothing();
  });
});

it('while its send is out: the step waits and the attached file stays; the answer then closes the form', { timeout: 60000 }, async () => {
  const title = strings['compose.title'];
  const dropped: string[] = [];
  const slow = reply(routes.send, () => answers.slow({ send_id: '5e0000000000000000000777', state: 'queued', unconfirmed: false, recipients: [] }, 1500));
  // Seen only: the page's own rule answers it.
  const drops = reply(routes.uploadRemove, () => answers.ok({}), { when: (q) => { dropped.push(q.path); return false; } });
  const r = await renderPage(page, { path: '/mail?new=1', rules: [slow, drops] });
  const d = await form(title);
  const file = await waitFor(() => {
    const el = d.querySelector<HTMLInputElement>('input[type="file"]');
    expect(el).not.toBeNull();
    expect(el!.disabled).toBe(false);
    return el!;
  }, WAIT);
  await userEvent.upload(file, new File(['hello'], 'notes.txt', { type: 'text/plain' }));
  await within(d).findByText('notes.txt', undefined, WAIT);
  await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
  await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
  await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), TEXT);
  const send = () => within(d).getByRole('button', { name: strings['compose.send'] });
  await waitFor(() => expect(send().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
  await userEvent.click(send());
  await go(r, '/mail');
  expect(await screen.findByText(overlayStrings.busyLeave, undefined, WAIT)).toBeInTheDocument();
  expect(search(r)).toMatchObject({ new: '1' });
  expect(dropped).toEqual([]);
  await gone(title);
  expect(search(r)).not.toHaveProperty('new');
  expect(dropped).toEqual([]);
});

it('closed by its own Discard: asked once, and the address lets the form go', { timeout: 60000 }, async () => {
  const title = strings['compose.title'];
  const r = await renderPage(page, { path: '/mail?new=1' });
  await userEvent.type(await within(await form(title)).findByRole('textbox', { name: strings['compose.subject'] }, WAIT), TEXT);
  await userEvent.keyboard('{Escape}');
  await asks();
  await press(kitStrings['drawer.discard']);
  await gone(title);
  asksNothing();
  expect(search(r)).not.toHaveProperty('new');
});
