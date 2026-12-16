// Turning auto-reply off with words longer than the API saves (subject 200, message 4000 characters): the plain off
// call runs (it is always taken), and the edited words stay in the form.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const on = { mailbox_id: MB_MAIN, enabled: true, subject: 'Away', body_text: 'Back soon', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null };
const section = async (title: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name: title }, WAIT)).closest('section') as HTMLElement;

async function run(field: 'subject' | 'message', text: string): Promise<{ puts: number; offs: () => number; s: HTMLElement }> {
  let puts = 0;
  let offs = 0;
  let saved = on;
  await renderPage(page, {
    path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
    rules: [
      reply(routes.autoReply, () => answers.ok(saved)),
      reply(routes.autoReplySet, () => { puts++; return answers.refused(400, 'VALIDATION_ERROR'); }),
      reply(routes.autoReplyOff, () => { offs++; saved = { ...saved, enabled: false }; return answers.ok(saved); }),
    ],
  });
  const s = await section(strings['ar.title']);
  await within(s).findByDisplayValue('Away', undefined, WAIT);
  const box = within(s).getByRole('textbox', { name: new RegExp(strings[field === 'subject' ? 'compose.subject' : 'ar.message']) });
  await userEvent.clear(box);
  await userEvent.click(box);
  await userEvent.paste(text);
  await userEvent.click(within(s).getByRole('switch', { name: strings['ar.on'] }));
  await userEvent.click(within(s).getByRole('button', { name: strings['box.save'] }));
  await waitFor(() => expect(offs).toBe(1), WAIT);
  return { puts, offs: () => offs, s };
}

describe('auto-reply turned off with words over the limits', () => {
  it('a subject over 200 characters: the off call runs and the subject stays', T, async () => {
    const long = 'S'.repeat(201);
    const r = await run('subject', long);
    expect(r.puts).toBe(0);
    await waitFor(() => expect(within(r.s).getByRole('switch', { name: strings['ar.on'] })).not.toBeChecked(), WAIT);
    expect(within(r.s).getByDisplayValue(long)).toBeInTheDocument();
    cleanup();
  });

  it('a message over 4000 characters: the off call runs and the message stays', T, async () => {
    const long = 'm'.repeat(4001);
    const r = await run('message', long);
    expect(r.puts).toBe(0);
    await waitFor(() => expect(within(r.s).getByRole('switch', { name: strings['ar.on'] })).not.toBeChecked(), WAIT);
    expect(within(r.s).getByDisplayValue(long)).toBeInTheDocument();
    cleanup();
  });
});
