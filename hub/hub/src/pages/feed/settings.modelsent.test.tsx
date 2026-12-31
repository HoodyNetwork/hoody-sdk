// A Feed's Settings: the model picked in the real list, then the thinking level beside it, are what the change of the Feed carries
// (PATCH of the Feed, `models`). The small model stays as it was.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });
const SOON = { timeout: 8000 };

const OPUS = { model: 'claude-code/claude-opus-5-6', via: 'claude-code' };
const HAIKU = { model: 'claude-code/claude-haiku-5-5', via: 'claude-code' };

/** The open list of the row "Model". */
async function openList(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: /(^|\s)Model$/ }, SOON));
  return screen.findByRole('dialog', { name: 'Model' }, SOON);
}

test('the Feed is sent the picked model, then the picked level with that same model', async () => {
  const sent: unknown[] = [];
  const rule = reply(routes.update, (req) => {
    sent.push(structuredClone(req.body));
    const engine = engineOf('running')!;
    return answers.ok(engine.patch(engine.feeds[0]!.wire.id, req.body as Record<string, unknown>));
  });
  await renderPage(page, { state: 'running', path: '/feed?sheet=settings', rules: [rule] });
  await screen.findByRole('dialog', { name: 'Settings' }, SOON);

  const list = await openList();
  // The short list may leave the model out: a search finds every one.
  await userEvent.type(within(list).getByRole('combobox'), 'opus');
  await userEvent.click(await within(list).findByRole('option', { name: /Opus 5\.6/ }, SOON));
  await waitFor(() => expect(sent).toHaveLength(1), SOON);
  expect(sent[0]).toMatchObject({ models: { work: OPUS, questions: HAIKU, work_effort: '', questions_effort: '' } });

  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Model' })).toBeNull(), SOON);
  await waitFor(() => expect(screen.getByRole('button', { name: /(^|\s)Model$/ })).toHaveTextContent('Opus 5.6'), SOON);
  const thinking = await within(await openList()).findByRole('group', { name: levels['tl.title'] }, SOON);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await waitFor(() => expect(sent).toHaveLength(2), SOON);
  expect(sent[1]).toMatchObject({ models: { work: OPUS, questions: HAIKU, work_effort: 'high', questions_effort: '' } });
}, 30_000);
