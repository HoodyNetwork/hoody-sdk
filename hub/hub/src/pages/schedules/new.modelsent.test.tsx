// New schedule, an AI task: the model picked in the real list and the thinking level pressed beside it are what Create hands to the
// panel's next conversation (the dock's kept start). From there to the create body: src/ask/start.pick.test.tsx.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, plan, providers, reply } from '@core';
import { setAskForFixtures, useAskDock } from '@kit';
import { choseModel, forgetLastForTests } from '@kit/pickers/lastModel';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import page from './page';
import strings from './strings.en.json';
import type * as Data from './data';
import { EVERY_15, box, createIn, expectWhen, isOn, newWindow, pickWhen, whenChip } from './testNew';

const asked = vi.hoisted((): string[] => []);
vi.mock('./data', async (orig) => ({
  ...(await orig<typeof Data>()),
  useReadTime: () => (_model: string, words: string) => { asked.push(words); return Promise.resolve('{"repeat":"daily","time":"07:00"}'); },
}));

const SOON = { timeout: 8000 };
const GPT = 'openai/gpt-5';
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };
const rules = [
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: ready },
  ] })),
  reply(providers.providerRoutes.models, answers.ok({ models: [
    { spec: providers.FREE, display_name: 'Hoody Free' },
    { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
    { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
  ] })),
  reply(providers.providerRoutes.version, answers.ok({ capabilities: [{ name: providers.CAPS.sessionEffort, supported: true, available: true }] })),
  reply(plan.planRoutes.acp, answers.ok({ status: 'ok', report: { agents: [] } })),
];

// Read outside act(): a hook rendered inside act() has not rendered yet.
const dock = () => renderHook(() => useAskDock()).result.current;

beforeEach(() => { setAskForFixtures(true); asked.length = 0; });
afterEach(() => {
  const d = dock();
  act(() => { d.close(); d.takeDraft(); forgetLastForTests(); });
  setAskForFixtures(false);
});

const field = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`(^|\\s)${strings['nw.ai']}$`) });
async function openList(d: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(field(d));
  return screen.findByRole('dialog', { name: strings['nw.ai'] }, SOON);
}

it('the task starts on the picked model at the picked level', async () => {
  await renderPage(page, { path: '/schedules?edit=new', rules });
  const d = await newWindow();
  await pickWhen(d, EVERY_15);
  await userEvent.click(await within(await openList(d)).findByRole('option', { name: /^GPT-5/ }, SOON));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['nw.ai'] })).toBeNull(), SOON);
  await waitFor(() => expect(field(d)).toHaveTextContent('GPT-5'), SOON);
  const thinking = await within(await openList(d)).findByRole('group', { name: levels['tl.title'] }, SOON);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['nw.ai'] })).toBeNull(), SOON);
  await userEvent.type(box(d, 'ai'), 'Check the certificates');
  await userEvent.click(createIn(d));
  await waitFor(() => expect(dock().draft).toMatchObject({ start: true, model: GPT, level: 'high' }), SOON);
}, 30_000);

const write = async (d: HTMLElement, words: string) => { await userEvent.click(box(d, 'ai')); await userEvent.paste(words); };
/** OpenAI's answers can't be kept short here, so its models are never asked for the time in the words. */
const unread = rules.map((r, i) => (i ? r : reply(providers.providerRoutes.providers, answers.ok({ providers: [
  { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
  { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: { ...ready, output_cap: false } },
] }))));

it('it starts on the model chosen last; one that can\'t read the time leaves a usual time open, with the reason, and the person\'s own stays', async () => {
  await renderPage(page, { path: '/schedules?edit=new', rules: unread });
  act(() => choseModel(GPT, 'high', 'GPT-5'));
  const d = await newWindow();
  await waitFor(() => expect(field(d)).toHaveTextContent('GPT-5'), SOON);
  await write(d, 'Every morning at 7, check the certificates');
  expect(await within(d).findByText(strings['nw.when.cannot'].replace('{{ai}}', 'GPT-5'), undefined, SOON)).toBeInTheDocument();
  expect(asked).toEqual([]);
  expectWhen(d, 'Every day', '08:00');
  // Nobody said eight: Create waits for a yes or for another time.
  expect(isOn(d)).toBe(false);
  await userEvent.click(within(d).getByRole('button', { name: strings['nw.when.right'] }));
  expect(isOn(d)).toBe(true);
  expect(within(d).queryByRole('button', { name: strings['nw.when.right'] })).toBeNull();
  // The keyboard goes on in the time, not to the page behind.
  await waitFor(() => expect(d.contains(document.activeElement) && document.activeElement !== d).toBe(true), SOON);
  await pickWhen(d, EVERY_15);
  await write(d, ' and the backups');
  expect(whenChip(d)).toHaveTextContent(EVERY_15);
}, 30_000);

it('a time that was read stays when another AI is chosen afterwards', async () => {
  await renderPage(page, { path: '/schedules?edit=new', rules: unread });
  const d = await newWindow();
  await write(d, 'Every morning at 7, check the certificates');
  await waitFor(() => expectWhen(d, 'Every day', '07:00'), SOON);
  await userEvent.click(await within(await openList(d)).findByRole('option', { name: /^GPT-5/ }, SOON));
  await waitFor(() => expect(field(d)).toHaveTextContent('GPT-5'), SOON);
  expectWhen(d, 'Every day', '07:00');
  expect(isOn(d)).toBe(true);
  expect(asked).toHaveLength(1);
}, 30_000);

it('words written while the computer\'s list still loads wait for it: no word against the AI, then its reading', async () => {
  const slow = rules.map((r, i) => (i ? r : reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: ready },
  ] }, 2500))));
  await renderPage(page, { path: '/schedules?edit=new', rules: slow });
  act(() => choseModel(GPT, '', 'GPT-5'));
  const d = await newWindow();
  await write(d, 'Every morning at 7, check the certificates');
  expect(within(d).queryByText(strings['nw.when.cannot'].replace('{{ai}}', 'GPT-5'))).toBeNull();
  expect(within(d).queryByRole('button', { name: strings['nw.when.right'] })).toBeNull();
  expect(isOn(d)).toBe(false);
  await waitFor(() => expectWhen(d, 'Every day', '07:00'), SOON);
  expect(asked).toHaveLength(1);
}, 30_000);
