// Vitest: a reply to a notice asks before the list's own address takes the notice away with what was typed; a notice only
// read goes at once.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { LONG, WAIT, answer, asks, asksNothing, step, typed } from '@app/testing.kept';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { resetDraftsForTests } from './abuse';
import { NOTICE_PLAIN, resetAbuseFixtures } from './fixtures';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => {
  resetAttempts();
  resetChanges();
  resetDraftsForTests();
  resetAbuseFixtures();
});
afterEach(() => cleanup());

const LIST = '/notifications/notices';

// An open notice opens under its own row and not in a window (parts/Waiting.tsx), so kit's keepsWords, which looks for a window, does not fit.
const { fill, holds } = typed(strings['an.reply.label'], 'It was a test server.');
const field = () => screen.findByRole('textbox', { name: strings['an.reply.label'] }, WAIT);
const closed = () => waitFor(() => expect(screen.queryByRole('textbox', { name: strings['an.reply.label'] })).toBeNull(), WAIT);
const start = () => renderPage(page, { path: `${LIST}?sel=${NOTICE_PLAIN}` });

it('half filled in, the list without the notice: asks; Keep editing keeps it, Discard closes it', LONG, async () => {
  const r = await start();
  await field();
  await fill(document.body);
  await step(r, LIST);
  await asks();
  await answer('keepEditing');
  await waitFor(asksNothing, WAIT);
  await holds(document.body);
  await step(r, LIST);
  await asks();
  await answer('discard');
  await closed();
  asksNothing();
});

it('nothing filled in: goes at once', LONG, async () => {
  const r = await start();
  await field();
  await step(r, LIST);
  await closed();
  asksNothing();
});
