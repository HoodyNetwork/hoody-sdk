// The emails held back, answered in the list: while one answer is under way no other way of answering that email takes a press,
// neither its buttons nor its "..." menu; Move to Spam moves the email and sends no report.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const more = () => screen.findAllByRole('button', { name: new RegExp(`^${strings['door.more'].split('{{')[0]!.trim()}`) }, WAIT);

describe('an email held back', () => {
  it('its menu waits while an answer is under way', async () => {
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    const late = reply(routes.messageSet, async () => { await gate; return answers.refused(500, 'SERVER_ERROR'); });
    await renderPage(page, { path: '/mail/senders', rules: [late] });
    const dots = (await more())[0]!;
    const row = dots.closest('li')!;
    await userEvent.click(within(row).getByRole('button', { name: strings['door.in'] }));
    await userEvent.click(dots);
    const items = await screen.findAllByRole('menuitem', undefined, WAIT);
    expect(items.length).toBeGreaterThan(0);
    for (const x of items) expect(x).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { open(); await gate; });
  });

  it('Move to Spam moves it, and nothing is reported', async () => {
    const moved: unknown[] = [], reported: unknown[] = [];
    await renderPage(page, { path: '/mail/senders', rules: [
      reply(routes.messageSet, (q) => { moved.push(q.body); return answers.refused(500, 'SERVER_ERROR'); }),
      reply(routes.report, (q) => { reported.push(q.body); return answers.refused(500, 'SERVER_ERROR'); }),
    ] });
    const dots = (await more())[0]!;
    await waitFor(() => expect(within(dots.closest('li')!).getByRole('button', { name: strings['door.block'] })).toBeInTheDocument(), WAIT);
    await userEvent.click(dots);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['door.spam'] }, WAIT));
    await waitFor(() => expect(moved).toHaveLength(1), WAIT);
    expect(moved[0]).toMatchObject({ folder: 'spam' });
    expect(reported).toEqual([]);
  });
});
