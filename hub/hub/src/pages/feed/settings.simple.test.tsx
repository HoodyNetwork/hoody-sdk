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
import { NAME_MOST } from './parts/AboutFields';
import { SAMPLE_CHOICES } from './sampleEngine';
import { moreButton } from './testRig';
import strings from './strings.en.json';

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
    await userEvent.click(within(list).getAllByRole('option', { name: new RegExp(`${group}$`) }).at(-1)!);
  };
  // The first change is out and has no answer yet.
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), ' 2');
  await userEvent.tab();
  await expect.poll(() => sent.length, SOON).toBe(1);
  await pick('Hoody');
  await userEvent.click(within(dialog).getByRole('button', { name: /^More/ }));
  await userEvent.click(within(dialog).getByRole('switch', { name: 'Checks by Hoody AI' }));
  await pick('Claude');
  letGo();
  await expect.poll(() => sent.length, SOON).toBe(3);
  expect(sent.map((x) => x.models && [x.models.work.via, x.models.checks])).toEqual([undefined, ['claude-code', false], ['claude-code', false]]);
  await expect.poll(() => (engineOf('running')!.feeds[0]!.wire.settings.models as Sent['models'])?.work.via, SOON).toBe('claude-code');
}, 30_000);

async function choose(name: string) {
  await expect.poll(moreButton, SOON).not.toBeNull();
  await userEvent.click(moreButton()!);
  await userEvent.click(await screen.findByRole('menuitem', { name }, SOON));
  return within(await screen.findByRole('alertdialog', undefined, SOON));
}

test('Rename sends just the new name and a refusal stays in the dialog until a successful edit', async () => {
  const sent: unknown[] = [];
  const rule = reply(routes.update, (req) => {
    sent.push(req.body);
    if (sent.length === 1) return answers.refused(400, 'bad_request', { field: 'name' });
    const engine = engineOf('running')!;
    return answers.ok(engine.patch(engine.feeds[0]!.wire.id, req.body as Record<string, unknown>));
  });
  await renderPage(page, { state: 'running', path: '/feed', rules: [rule] });
  const rename = await choose(strings['set.rename']);
  const field = rename.getByRole('textbox', { name: strings['start.name'] });
  const save = rename.getByRole('button', { name: strings['set.save'] });
  expect(field).toHaveValue('CLI launch');
  expect(field).toHaveAttribute('maxlength', String(NAME_MOST));
  expect(save).toBeDisabled();
  await userEvent.clear(field);
  await userEvent.type(field, '  Launch notes  ');
  await userEvent.click(save);
  expect(await rename.findByText(strings['change.failed'], undefined, SOON)).toBeVisible();
  expect(sent).toEqual([{ name: 'Launch notes' }]);
  await userEvent.clear(field);
  await userEvent.type(field, 'Release notes');
  await userEvent.click(save);
  await expect.poll(() => screen.queryByRole('alertdialog'), SOON).toBeNull();
  expect(engineOf('running')!.feeds[0]!.wire.name).toBe('Release notes');
});

test.each(['refused', 'lost'])('a %s restart stays in the dialog with the Feed intact', async (how) => {
  const rule = reply(routes.remove, how === 'lost' ? answers.lost() : answers.refused(403, 'FORBIDDEN'));
  const { router } = await renderPage(page, { state: 'blog', path: '/feed', rules: [rule] });
  const dialog = await choose(strings['set.restart']);
  expect(dialog.getByText(strings['set.restartHelp'])).toBeVisible();
  expect(dialog.queryByRole('textbox')).toBeNull();
  await userEvent.click(dialog.getByRole('button', { name: strings['set.over'] }));
  expect(await dialog.findByText(strings[how === 'lost' ? 'change.pending' : 'change.failed'], undefined, SOON)).toBeVisible();
  expect(router.history.location.href).toContain(`/feed?win=feed-restart.${engineOf('blog')!.feeds[0]!.wire.id}.`);
  expect(document.querySelector('[data-feed-cards]')).not.toBeNull();
  expect(engineOf('blog')!.feeds).toHaveLength(1);
});

// Wrong once (29 December): with a key of a provider and no sign-in to its plan, "Sign in to choose its models" looked pressable and did nothing.
test('a plan that is not signed in, beside a key of the same provider: no row that promises a sign-in and has none', async () => {
  const [ai] = (SAMPLE_CHOICES.choices as { via: string }[]).filter((c) => c.via === 'hoody-ai');
  const key = { ...(JSON.parse(JSON.stringify(ai).replaceAll('hoody-ai/hoody-free', 'openai/gpt-6-luna').replaceAll('"via":"hoody-ai"', '"via":"key"')) as object), provider: 'openai', pays: 'key' };
  const both = { ...SAMPLE_CHOICES, choices: [...(SAMPLE_CHOICES.choices as unknown[]), key] };
  await renderPage(page, { state: 'running', path: '/feed?sheet=settings', rules: [reply(routes.modelChoices, () => answers.ok(both))] });
  await userEvent.click(await screen.findByRole('button', { name: /(^|\s)Model$/ }, SOON));
  const list = within(await screen.findByRole('listbox', undefined, SOON));
  expect(list.getAllByRole('option').length).toBeGreaterThan(3);
  expect(list.queryByRole('option', { name: /^Sign in to choose its models/ })).toBeNull();
}, 30_000);
