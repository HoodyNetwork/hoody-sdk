// Vitest: the line at the head of the list ("11 running on atlas. 4 need a look.") is live status: it stands there
// whole (the page's own head says what the page is for: app/pageSays), and it counts every program that needs a look, one whose sandbox is not as it was set included.
import { expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import { sandboxRulesFor } from './sandbox/fixtures';
import { hostSamples, statusSamples } from './sandbox/samples';
import sb from './sandbox/strings.en.json';

const LINE = /(\d+) running on atlas\. (\d+) needs? a look/;
const head = () => [...document.querySelectorAll('section > p')].map((p) => p.textContent ?? '').find((text) => LINE.test(text)) ?? '';
const looks = () => Number(LINE.exec(head())?.[2] ?? NaN);
const world = (status: NonNullable<Parameters<typeof sandboxRulesFor>[0]>['status']) => sandboxRulesFor({ status: status ?? {}, host: hostSamples.ok });

it('the line stands whole at the head of the list: how many run, and how many need a look', async () => {
  await renderPage(page, { state: 'attention' });
  await waitFor(() => expect(head()).toMatch(LINE));
});

it('a running program whose sandbox is not as it was set says so in a sentence and counts; once it is, neither', async () => {
  const clean = await renderPage(page, { rules: world({ '1': statusSamples.set }) });
  await screen.findByText('web', { selector: 'article bdi' });
  await waitFor(() => expect(head()).toMatch(LINE));
  const before = looks();
  expect(screen.queryByText(sb['sb.say.problem'])).toBeNull();
  clean.unmount();

  await renderPage(page, { rules: world({ '1': statusSamples.tableMismatch }) });
  const said = await screen.findByText(sb['sb.say.problem']);
  expect(within(said.closest('article') as HTMLElement).getByText('web', { selector: 'bdi' })).toBeInTheDocument();
  await waitFor(() => expect(looks()).toBe(before + 1));
  // One word says nothing outside a Sandbox column.
  expect(screen.queryByText(sb['sb.chip.problem'])).toBeNull();
});
