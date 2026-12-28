// drawn: which model the row shows while two changes are on their way is known only to the open sheet
// The settings of a running Feed, opened from its menu: a model that was given up does not come back.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });
const SOON = { timeout: 8000 };

interface Sent { name?: string; models?: { work: { via: string }; checks: boolean } }

test('one model picked, Checks switched off, the model from before picked again, all while an earlier change is out: that one stays', async () => {
  const sent: Sent[] = [];
  let letGo = (): void => undefined;
  const gate = new Promise<void>((r) => { letGo = r; });
  const held = reply(routes.update, async (req) => {
    const edit = req.body as Sent;
    sent.push(structuredClone(edit));
    await gate;
    const engine = engineOf('running')!;
    return answers.ok(engine.patch(engine.feeds[0]!.wire.id, edit as Record<string, unknown>));
  });
  await renderPage(page, { state: 'running', path: '/feed?sheet=settings', rules: [held] });
  const dialog = await screen.findByRole('dialog', { name: 'Settings' }, SOON);
  const pick = async (group: string): Promise<void> => {
    await userEvent.click(await screen.findByRole('button', { name: /(^|\s)Model$/ }, SOON));
    const list = await screen.findByRole('listbox', undefined, SOON);
    await userEvent.click(within(within(list).getByRole('group', { name: group })).getAllByRole('option').at(-1)!);
  };
  // The first change is out and has no answer yet.
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), ' 2');
  await userEvent.tab();
  await expect.poll(() => sent.length, SOON).toBe(1);
  await pick('Hoody AI');
  await userEvent.click(within(dialog).getByRole('button', { name: /^More/ }));
  await userEvent.click(within(dialog).getByRole('switch', { name: 'Checks by Hoody AI' }));
  await pick('Claude');
  letGo();
  await expect.poll(() => sent.length, SOON).toBe(3);
  expect(sent.map((x) => x.models && [x.models.work.via, x.models.checks])).toEqual([undefined, ['claude-code', false], ['claude-code', false]]);
  await expect.poll(() => (engineOf('running')!.feeds[0]!.wire.settings.models as Sent['models'])?.work.via, SOON).toBe('claude-code');
}, 30_000);
