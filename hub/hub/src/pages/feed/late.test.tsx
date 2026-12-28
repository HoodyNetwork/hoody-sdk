// A press whose answer comes after its person has gone on: nothing is made for them that was not on its way yet, and nothing
// changes under them, not the page, not the Feed and not the open sheet. Without a connection the press says so at once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { pressOffline } from '@app/testing.offline';
import { answers, reply, type FixtureRequest } from '@core';
import type * as ToastModule from '@kit/states/Toast';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { links } from './links';
import page from './page';
import first from './parts/First.strings.en.json';
import { routes } from './routes';
import { SAMPLE_CHOICES } from './sampleEngine';
import strings from './strings.en.json';
import { cardStands, onScreen } from './testRig';

const toasts = vi.hoisted(() => ({ shown: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: { title: string }) => { toasts.shown.push(c.title); return `t${toasts.shown.length}`; },
}));

const SLOW = { timeout: 5000 };
const NOBODY_IN = { choices: [{ via: 'claude-code', provider: '', ready: false, code: 'not_signed_in', why: 'You are not signed in on this computer.', pays: 'plan', setups: {} }] };
const start = (): void => {
  dropDecks();
  resetFixtureServer();
  toasts.shown.length = 0;
};
beforeEach(start);
afterEach(start);

const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};
const firstTwo = async (): Promise<void> => {
  await press(/^my-cli/);
  await press(first['need.page']);
  await screen.findByText(first.when, undefined, SLOW);
};
/** Time for whatever a late answer would still set off. */
const pass = () => act(async () => { await new Promise((done) => { setTimeout(done, 500); }); });
const feeds = () => engineOf('two')!.feeds.map((f) => f.wire);
const idOf = (n: number): string => String(feeds()[n]!.id);

/** An answer that waits until the test lets it come. */
function held(answer: (req: FixtureRequest) => unknown) {
  let open: () => void = () => undefined;
  const gate = new Promise<void>((done) => { open = done; });
  const seen = { asked: 0 };
  return {
    seen,
    come: async (): Promise<void> => { open(); await pass(); },
    answer: async (req: FixtureRequest) => { seen.asked++; await gate; return answers.ok(answer(req)); },
  };
}

describe('the third answer to a new Feed', () => {
  it('left while the sign-ins are read once more: no Feed is made', async () => {
    const late = held(() => SAMPLE_CHOICES);
    let asked = 0;
    const { router } = await renderPage(page, { state: 'two', path: links.begin, rules: [reply(routes.modelChoices, (req) => (++asked === 1 ? answers.ok(NOBODY_IN) : late.answer(req)))] });
    await firstTwo();
    await press(first['when.never']);
    await expect.poll(() => late.seen.asked, SLOW).toBe(1);
    await act(() => router.navigate({ href: links.list }));
    await expect.poll(onScreen, SLOW).not.toBeNull();
    await late.come();
    expect(feeds()).toHaveLength(2);
    expect(router.history.location.href).toBe(links.list);
  });

  it('left while the Feed is being made: it is made, and the page that is open now stays', async () => {
    const late = held((req) => engineOf('two')!.create(req.body as never));
    const { router } = await renderPage(page, { state: 'two', path: links.begin, rules: [reply(routes.create, late.answer)] });
    await firstTwo();
    await press(first['when.never']);
    await expect.poll(() => late.seen.asked, SLOW).toBe(1);
    const other = links.item(idOf(1));
    await act(() => router.navigate({ href: other }));
    await late.come();
    expect(feeds()).toHaveLength(3);
    expect(router.history.location.href).toBe(other);
  });

  it('without a connection: said at once, the question stays, and nothing is made when the connection is back', async () => {
    let asked = 0;
    await renderPage(page, { state: 'two', path: links.begin, rules: [reply(routes.modelChoices, () => answers.ok(++asked === 1 ? NOBODY_IN : SAMPLE_CHOICES))] });
    await firstTwo();
    const card = () => within(document.querySelector<HTMLElement>('[data-feed-card]')!);
    const said = await pressOffline(() => press(first['when.never']), () => card().queryAllByText(strings['stand.signedOut']).length);
    expect(said).toBe(1);
    expect(screen.getByText(first.when)).toBeVisible();
    expect(feeds()).toHaveLength(2);
  });
});

it('a wish that is taken after its sheet was closed: the sheet that is open now stays', async () => {
  const late = held((req) => engineOf('two')!.addWish(idOf(0), String((req.body as { text: string }).text)));
  const { router } = await renderPage(page, { state: 'two', path: '/feed?sheet=improve', rules: [reply(routes.addWish, late.answer)] });
  await userEvent.click(within(await screen.findByRole('dialog', { name: strings['improve.title'] }, SLOW)).getByRole('button', { name: strings['improve.bigger'] }));
  await expect.poll(() => late.seen.asked, SLOW).toBe(1);
  const map = '/feed?sheet=map';
  await act(() => router.navigate({ href: map }));
  await expect.poll(() => screen.queryByRole('dialog', { name: strings['improve.title'] }), SLOW).toBeNull();
  await late.come();
  expect((feeds()[0]!.settings as { wishes: unknown[] }).wishes).toHaveLength(1);
  expect(router.history.location.href).toBe(map);
});

it('a Feed that is gone after its person went on to another one: said, and the other one stays', async () => {
  const late = held(() => { engineOf('two')!.remove(idOf(0)); return {}; });
  const { router } = await renderPage(page, { state: 'two', path: '/feed?sheet=settings', rules: [reply(routes.remove, late.answer)] });
  const settings = within(await screen.findByRole('dialog', { name: strings['set.title'] }, SLOW));
  const name = String(feeds()[0]!.name);
  await userEvent.click(settings.getByRole('button', { name: /^More/ }));
  await userEvent.click(await settings.findByRole('button', { name: strings['set.deletePress'] }, SLOW));
  const sure = within(await screen.findByRole('alertdialog', undefined, SLOW));
  await userEvent.type(sure.getByRole('textbox'), name);
  await userEvent.click(sure.getByRole('button', { name: strings['set.deleteDo'] }));
  await expect.poll(() => late.seen.asked, SLOW).toBe(1);
  const other = links.item(idOf(1));
  await act(() => router.navigate({ href: other }));
  await late.come();
  expect(toasts.shown).toEqual([strings['set.deleted'].replace('{{name}}', name)]);
  expect(router.history.location.href).toBe(other);
});
