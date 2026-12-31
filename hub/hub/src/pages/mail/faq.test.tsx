// The "?" of Email: the same fourteen questions on the list and on the other places, none over an open email or one mailbox, and each
// answer's link leads to a place of the Hub.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitQuestions from '@kit/strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const mark = () => screen.findByRole('button', { name: kitQuestions['faq.title'] }, WAIT);
const none = () => expect(document.querySelector('[data-faq-folded]')).toBeNull();

it.each(['/mail', '/mail/addresses', '/mail/senders'])('%s has the fourteen questions', async (path) => {
  await renderPage(page, { path });
  // While the page still reads, its head is drawn anew and takes the "?" with it, so a press as early as a test's may meet the
  // old one. It is pressed again then. (In a browser the first press holds, also at once: looked at on 29 December.)
  const shown = () => screen.queryByRole('dialog', { name: kitQuestions['faq.title'] });
  await waitFor(async () => {
    if (!shown()) await userEvent.click(await mark());
    expect(shown()).not.toBeNull();
  }, WAIT);
  const panel = shown()!;
  for (const id of ['sendLimit', 'spamHeld', 'notArrived', 'size', 'rename', 'anyName', 'ownDomain', 'mailApps', 'fromApp', 'testCode', 'webhook', 'cost', 'kept', 'noServer'] as const) expect(within(panel).getByRole('button', { name: strings[`faq.${id}.q`] })).toBeInTheDocument();
});

it('an answer names what to press and leads on', async () => {
  await renderPage(page, { path: '/mail#faq-spamHeld' });
  const link = await screen.findByRole('link', { name: strings['faq.spamHeld.go'] }, WAIT);
  expect(link.getAttribute('href')).toContain('/mail/senders');
  expect(strings['faq.spamHeld.a']).toContain(`**${strings['inbox.letIn']}**`);
});

it('no questions over an open email', async () => {
  await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Fm0001` });
  await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0), WAIT);
  none();
});
