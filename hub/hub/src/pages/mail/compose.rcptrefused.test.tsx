// A new email or a forward whose recipient the API refuses (400 VALIDATION_ERROR naming the field: to, cc or bcc): the
// refused field says so in friendly words, the others stay quiet, the draft stays as it was, and the words go once that
// field is changed or Send is pressed again. The next Send sends the changed list.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { MB_MAIN, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true';
const said = () => strings['compose.rcptRefused' as keyof typeof strings];

describe('a new email with a recipient the API refuses', () => {
  it('marks the refused field only, keeps the draft, clears once that field changes, and sends the changed list', async () => {
    const bodies: Record<string, unknown>[] = [];
    const sent = reply(routes.send, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return bodies.length === 1
        ? { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: "cc has an address we can't send to.", data: { field: 'cc' } } }
        : { status: 200, body: { statusCode: 200, message: 'OK', data: { send_id: 'snd_0001', state: 'queued' } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [sent, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('ada@'), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await user.click(within(d).getByRole('button', { name: strings['compose.addCc'] }));
    const cc = within(d).getByRole('textbox', { name: strings['compose.cc'] });
    await user.type(cc, 'a=b@example.test, ');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(1), WAIT);
    expect(typeof said()).toBe('string');
    await waitFor(() => expect(cc).toHaveAccessibleDescription(expect.stringContaining(said())), WAIT);
    expect(within(d).getByRole('textbox', { name: strings['compose.to'] })).not.toHaveAccessibleDescription(expect.stringContaining(said()));
    // The draft is kept: both chips and the words.
    expect(within(d).getByText('pat@example.test')).toBeInTheDocument();
    expect(within(d).getByText('a=b@example.test')).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['compose.subject'] })).toHaveValue('Hello');
    // Changing that field clears the words.
    await user.type(cc, 'ab@example.test, ');
    await waitFor(() => expect(cc).not.toHaveAccessibleDescription(expect.stringContaining(said())), WAIT);
    // The next Send sends the list as it is now.
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(2), WAIT);
    expect(bodies[1]).toMatchObject({ to: ['pat@example.test'], cc: ['a=b@example.test', 'ab@example.test'] });
  });

  it('clears the words when Send is pressed again', async () => {
    const bodies: Record<string, unknown>[] = [];
    const sent = reply(routes.send, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return bodies.length === 1
        ? { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: "to has an address we can't send to.", data: { field: 'to' } } }
        : { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: 'Add a subject.', data: { field: 'subject' } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [sent, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('ada@'), WAIT);
    const to = within(d).getByRole('textbox', { name: strings['compose.to'] });
    await user.type(to, 'a=b@example.test, ');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(to).toHaveAccessibleDescription(expect.stringContaining(said())), WAIT);
    // Send again with nothing changed: the second answer names no recipient field, so To is quiet again.
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(2), WAIT);
    await waitFor(() => expect(to).not.toHaveAccessibleDescription(expect.stringContaining(said())), WAIT);
    expect(to.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('a forward marks the refused field the same way', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fwd = reply(routes.forward, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: "to has an address we can't send to.", data: { field: 'to' } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [fwd, ...world()], path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    const to = within(d).getByRole('textbox', { name: strings['compose.to'] });
    await user.type(to, 'a=b@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(1), WAIT);
    await waitFor(() => expect(to).toHaveAccessibleDescription(expect.stringContaining(said())), WAIT);
    expect(within(d).getByText('a=b@example.test')).toBeInTheDocument();
  });

  it('a refusal naming a non-recipient field leaves the address fields quiet', async () => {
    const sent = reply(routes.send, () => ({ status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: 'Add at least one recipient.', data: { field: 'subject' } } }));
    const user = userEvent.setup();
    await renderPage(page, { rules: [sent, ...world()], path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('ada@'), WAIT);
    const to = within(d).getByRole('textbox', { name: strings['compose.to'] });
    await user.type(to, 'pat@example.test, ');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await within(d).findByText(strings['compose.failed'], undefined, WAIT);
    expect(to.getAttribute('aria-invalid')).not.toBe('true');
  });
});
