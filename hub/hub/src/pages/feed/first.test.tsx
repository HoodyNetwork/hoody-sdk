// The first screen of a new Feed: the person's own Bot asks, what is really on the computer is offered, and a draft beside it
// grows with every tap. The sample engine (fixtures.ts) answers. What is offered is topics.test.ts's, the words are story.test.ts's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, botsListRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { interpolate } from '@kit';
import { HOODY_SIGN_PATH, HUB_MARK_PATH } from '@kit/hubMark.pure';
import type * as ToastModule from '@kit/states/Toast';
import { botUrlsRoute } from './bots';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import first from './parts/First.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';
import { cardStands, onScreen } from './testRig';

interface Shown { title: string; action?: { label: string; onAction: () => void } }
const toasts = vi.hoisted(() => ({ shown: [] as Shown[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: Shown) => { toasts.shown.push(c); return `t${toasts.shown.length}`; },
}));

const SLOW = { timeout: 5000 };
const open = async (state: string, path = '/feed', rules: FixtureRule[] = []) => {
  const { id, name } = fixtureWorld.current;
  await renderPage(page, { state, path, rules, shell: { realms: [], realmId: 'all', computers: [{ id, name, running: true }] } });
  await screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
  if (state === 'firstEmpty') await screen.findByText('Hoody', undefined, SLOW);
  else await expect.poll(() => choices().length, SLOW).toBeGreaterThan(0);
};
const choices = (): HTMLElement[] => { const list = document.querySelector<HTMLElement>('[data-feed-answers]'); return list ? within(list).queryAllByRole('button') : []; };
const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};
const sheet = (): HTMLElement => screen.getByRole('region', { name: first.sheet });
/** What is written, and what stands there faint because no answer has written it yet. */
const written = (): string[] => [...sheet().querySelectorAll('p:not([aria-hidden])')].map((p) => p.textContent);
const faint = (): string[] => [...sheet().querySelectorAll('p[aria-hidden]')].map((p) => p.textContent);
const asker = (): string => document.querySelector('[data-feed-who]')!.textContent;
const made = (state: string) => engineOf(state)!.feeds.map((f) => f.wire);

const builder = '/feed?begin=1&bot=website-builder';
const wide = () => vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);

/** The line at the foot, below the answers. */
const note = () => document.querySelector('[data-feed-note]');

beforeEach(() => { dropDecks(); resetFixtureServer(); toasts.shown.length = 0; });
afterEach(() => { vi.restoreAllMocks(); dropDecks(); resetFixtureServer(); });

describe('who asks, and what is offered', () => {
  it('the first Bot asks and offers only eligible folders', async () => {
    await open('none');
    expect(asker()).toMatch(/^Support desk/);
    expect(choices().map((c) => c.textContent)).toEqual([expect.stringMatching(/^my-cli/), expect.stringMatching(/^acme-api/)]);
    expect(note()).toHaveTextContent(`${first.long} ${interpolate(first.free, { name: fixtureWorld.current.name })}`);
  });
  it('nothing hidden, private, of another realm or of a Bot’s own chats is named anywhere on the page', async () => {
    await open('none');
    for (const name of ['.config', 'api-keys', 'other-client', 'bots/scout', 'desk.hoody.link']) expect(document.body.textContent).not.toContain(name);
  });
  it('an empty computer has just the field, with no general examples', async () => {
    await open('firstEmpty');
    expect(asker()).toMatch(/^Hoody/);
    expect(screen.getByText(first.aboutNobody)).toBeVisible();
    expect(choices()).toEqual([]);
    expect(screen.queryByText(first.or)).toBeNull();
    expect(note()).toHaveTextContent(`${first.long} ${first.freeNobody}`);
  });
  it('where no Bot is there yet Hoody asks, with its own H and not the mark of the Hub', async () => {
    await open('firstEmpty');
    expect(document.querySelector(`[data-feed-who] path[d="${HOODY_SIGN_PATH}"]`)).not.toBeNull();
    expect(document.querySelector(`path[d="${HUB_MARK_PATH}"]`)).toBeNull();
  });
  it('begun beside a Bot, that Bot asks', async () => {
    await open('besideNone', '/feed?begin=1&bot=scout');
    expect(asker()).toMatch(/^Scout/);
  });
  it('a Bot that others can write to does not ask: a Feed cannot take it', async () => {
    await open('besideNone', '/feed?begin=1&bot=front-desk');
    expect(asker()).toMatch(/^Support desk/);
  });
  it('Website Builder offers its examples instead of blog, the address or Chief', async () => {
    await open('blog', builder);
    expect(screen.getByText('What should Website Builder work on?')).toBeVisible();
    expect(screen.getByText(first.choose)).toBeVisible();
    expect(screen.getByText(first.or)).toBeVisible();
    expect(choices().map((c) => c.textContent)).toEqual([first.tool, first.docs, first.launch]);
    expect(document.querySelector('[data-feed-place]')).not.toHaveTextContent(/blog|cloud-notebook|Chief/);
    await press(strings['made.close']);
    await expect.poll(() => document.querySelector('[data-feed-cards]'), SLOW).not.toBeNull();
    expect(made('blog')).toHaveLength(1);
  });
  it('the field is ready while the Bots load, and the suggestions wait for the asking Bot', async () => {
    let release = (): void => undefined;
    const ready = new Promise<void>((resolve) => { release = resolve; });
    const rule = reply(botsListRoute, async () => {
      await ready;
      const realm = fixtureWorld.realms[0]!.id;
      return answers.ok({ items: [{ id: 'chief', name: 'Chief', realm, pending_gate: null }, { id: 'website-builder', name: 'Website Builder', realm, pending_gate: null }] });
    });
    await renderPage(page, { state: 'blogAsked', path: builder, rules: [rule] });
    const field = await screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
    try {
      await userEvent.type(field, 'Something else');
      expect(choices()).toEqual([]);
    } finally {
      release();
    }
    await screen.findByRole('button', { name: /^Docs page for my CLI/ }, SLOW);
    expect(field).toHaveValue('Something else');
    expect(screen.queryByRole('button', { name: /^Sort the inbox/ })).toBeNull();
  });
  it('Website Builder offers two recent requests before its first example, even with a folder in common', async () => {
    await open('blogAsked', builder);
    expect(choices().map((c) => c.textContent)).toEqual([
      expect.stringMatching(/^Docs page for my CLIAsked /), expect.stringMatching(/^Dark mode on the landing pageAsked /), first.tool,
    ]);
    await press(/^Docs page for my CLI/);
    expect(await screen.findByText(first.needOwn, undefined, SLOW)).toBeVisible();
    expect(written()).toEqual(['Docs page for my CLI']);
  });
  it('the field comes first and accepts Enter', async () => {
    await open('blog', builder);
    const field = () => screen.getByRole('textbox', { name: strings['begin.words'] });
    expect(field()).toBeVisible();
    expect(field()).toHaveAttribute('rows', '2');
    expect(field()).not.toHaveFocus();
    expect(field().compareDocumentPosition(choices()[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['card.own'] })).toBeNull();
    await cardStands();
    await userEvent.type(field(), 'Launch notes{Enter}');
    expect(await screen.findByText(first.needOwn, undefined, SLOW)).toBeVisible();
    expect(written()).toEqual(['Launch notes']);
  });
});

describe('the draft', () => {
  it('on a wide page the example stands there until words are typed, and the draft previews them', async () => {
    wide();
    await open('blog', builder);
    expect(screen.queryByRole('region', { name: first.sheet })).toBeNull();
    expect(document.querySelector('[data-start-page]')).not.toBeNull();
    await cardStands();
    await userEvent.type(screen.getByRole('textbox', { name: strings['begin.words'] }), 'Launch notes');
    expect(faint()[0]).toMatch(/Launch notes$/);
    expect(written()).toEqual([]);
    expect(document.querySelector('[data-start-page]')).toBeNull();
  });
  it('nothing on it looks like a button: it cannot be pressed', async () => {
    wide();
    await open('none');
    await press(/^my-cli/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    expect(sheet().querySelector('button, [inert]')).toBeNull();
    expect(sheet().textContent).not.toContain(strings['made.put']);
  });
  it('a phone shows the sheet only after the first answer', async () => {
    await open('none');
    expect(screen.queryByRole('region', { name: first.sheet })).toBeNull();
    expect(note()).toHaveTextContent(`${first.long} ${interpolate(first.free, { name: fixtureWorld.current.name })}`);
    await press(/^my-cli/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    expect(sheet()).toBeVisible();
    expect(document.body.textContent).not.toContain(first.long);
  });
  it('the answer under the mouse shows what it would write', async () => {
    wide();
    await open('none');
    await press(/^my-cli/);
    const plan = await screen.findByRole('button', { name: first['need.plan'] }, SLOW);
    await cardStands();
    const before = faint();
    // A mouse that moved: one that only rests while the answers glide under it says nothing (FeedCard.tsx).
    fireEvent.pointerMove(plan, { pointerType: 'mouse', movementX: 4 });
    await expect.poll(() => faint()[0]).toContain(first['need.plan']);
    fireEvent.pointerLeave(plan.parentElement!);
    await expect.poll(faint).toEqual(before);
  });
  it('every tap writes one line, Back takes it away, and nothing is made before the third', async () => {
    await open('none');
    await press(/^my-cli/);
    await expect.poll(written).toEqual(['my-cli']);
    await press(first['need.page']);
    await expect.poll(written).toEqual(['my-cli', first['need.page']]);
    // The kind of the draft is known now, so what comes next is said to everybody.
    expect(within(sheet()).getByText(first['page.a'])).toBeVisible();
    await press('Back');
    await expect.poll(written).toEqual(['my-cli']);
    expect(made('none')).toEqual([]);
    await press(first['need.plan']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    // The same draft stands beside Start, still an example, and nothing is started.
    expect(written()).toEqual(['my-cli', first['need.plan'], first['when.never']]);
    expect(within(sheet()).getByText(first.example)).toBeVisible();
    expect(made('none')).toMatchObject([{ state: 'new' }]);
  });
  it('an example goes on with its own questions', async () => {
    await open('blog', builder);
    await press(new RegExp(`^${first.tool}`));
    await screen.findByText(first['tool.need'], undefined, SLOW);
    await press(first['tool.need.b']);
    await screen.findByText(first['tool.last'], undefined, SLOW);
    await press(first['tool.last.b']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made('blog').at(-1)).toMatchObject({ name: first.tool, goal: [first.tool, first['tool.need.b'], first['tool.last.b']].join('\n'), bots: ['website-builder'], folder: '' });
    // In one column the example keeps its next questions behind its label.
    expect(sheet()).not.toHaveTextContent(first['tool.a']);
    await userEvent.click(within(sheet()).getByRole('button', { name: first.example }));
    const tip = await screen.findByRole('dialog');
    for (const topic of [first['tool.a'], first['tool.b'], first['tool.c']]) expect(tip).toHaveTextContent(topic);
  });
});

describe('another new Feed, begun and left', () => {
  // Wrong once: before the first answer nothing led out of it, and the way to another new Feed was gone.
  it('from the first question on it can be closed, and begun anew', async () => {
    wide();
    await open('blog', builder);
    expect(screen.getByRole('region', { name: first.choose })).toBeInTheDocument();
    await press(strings['made.close']);
    // The Feed that runs, and beside its menu the way to a new one.
    await expect.poll(onScreen, SLOW).not.toBeNull();
    expect(screen.queryByRole('region', { name: first.choose })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: first.choose }, SLOW));
    expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW)).toBeVisible();
  });
  it('Start over takes the answers, and one press brings them back', async () => {
    await open('blog', builder);
    await press(new RegExp(`^${first.tool}`));
    await press(first['tool.need.b']);
    await press(strings['set.over']);
    await screen.findByText('What should Website Builder work on?', undefined, SLOW);
    expect(toasts.shown).toMatchObject([{ title: `${first.tool}: the answers are gone.`, action: { label: strings['card.undo'] } }]);
    act(() => toasts.shown[0]!.action!.onAction());
    await screen.findByText(first['tool.last'], undefined, SLOW);
    expect(written()).toEqual([first.tool, first['tool.need.b']]);
    expect(made('blog')).toHaveLength(1);
  });
  it.each(['answered', 'written'])('Undo that comes after something new was %s leaves the new alone', async (how) => {
    await open('blog', builder);
    await press(new RegExp(`^${first.tool}`));
    await press(strings['set.over']);
    const field = await screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
    await cardStands();
    await userEvent.type(field, `Launch notes${how === 'answered' ? '{Enter}' : ''}`);
    if (how === 'answered') await screen.findByText(first.needOwn, undefined, SLOW);
    act(() => toasts.shown[0]!.action!.onAction());
    if (how === 'answered') expect(written()).toEqual(['Launch notes']);
    else expect(screen.getByRole('textbox', { name: strings['begin.words'] })).toHaveValue('Launch notes');
  });
  it('words written for one Bot do not stand in the field of another', async () => {
    const { router } = await renderPage(page, { state: 'blog', path: builder });
    const field = () => screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
    await userEvent.type(await field(), 'A page for the docs');
    await act(async () => { router.history.push('/feed?begin=1&bot=chief'); await router.load(); });
    await screen.findByText('What should Chief work on?', undefined, SLOW);
    expect(await field()).toHaveValue('');
    await act(async () => { router.history.push(builder); await router.load(); });
    await screen.findByText('What should Website Builder work on?', undefined, SLOW);
    expect(await field()).toHaveValue('A page for the docs');
  });
  // Wrong once: the words were gone as soon as a suggestion below them was pressed.
  it('words in the open field stay when a suggestion is pressed instead: Back shows them, and Undo after Start over too', async () => {
    const field = () => screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
    await open('blog', builder);
    await userEvent.type(await field(), 'A page for the docs');
    await press(new RegExp(`^${first.tool}`));
    await screen.findByText(first['tool.need'], undefined, SLOW);
    // The suggestion is the answer, not the words.
    expect(written()).toEqual([first.tool]);
    await press(strings['keys.back']);
    expect(await field()).toHaveValue('A page for the docs');
    await press(new RegExp(`^${first.tool}`));
    await press(strings['set.over']);
    expect(await field()).toHaveValue('');
    act(() => toasts.shown[0]!.action!.onAction());
    await screen.findByText(first['tool.need'], undefined, SLOW);
    expect(written()).toEqual([first.tool]);
    await press(strings['keys.back']);
    expect(await field()).toHaveValue('A page for the docs');
  });
  it('once the Feed is made they are gone: the next new Feed of that Bot begins with an empty field', async () => {
    const { router } = await renderPage(page, { state: 'blog', path: builder });
    const field = () => screen.findByRole('textbox', { name: strings['begin.words'] }, SLOW);
    await userEvent.type(await field(), 'A page for the docs');
    await press(new RegExp(`^${first.tool}`));
    await press(first['tool.need.b']);
    await press(first['tool.last.b']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made('blog').at(-1)).toMatchObject({ goal: [first.tool, first['tool.need.b'], first['tool.last.b']].join('\n') });
    await act(async () => { router.history.push(builder); await router.load(); });
    expect(await field()).toHaveValue('');
  });
  it('one with nothing in it is thrown away without a word, and only where that leads somewhere', async () => {
    wide();
    const menu = async () => {
      await userEvent.click(await screen.findByRole('button', { name: strings['set.more'] }, SLOW));
      return screen.findByRole('menuitem', { name: first.drop }, SLOW);
    };
    await open('blog', builder);
    const field = screen.getByRole('textbox', { name: strings['begin.words'] });
    await userEvent.type(field, 'A page');
    await userEvent.clear(field);
    await userEvent.click(await menu());
    // The Feed that runs is back, and nothing says that answers are gone: there were none.
    await expect.poll(onScreen, SLOW).not.toBeNull();
    expect(toasts.shown).toEqual([]);
  });
  it('the only new Feed with nothing in it cannot be thrown away; with words in it it can, and one press brings them back', async () => {
    wide();
    const menu = async () => {
      await userEvent.click(await screen.findByRole('button', { name: strings['set.more'] }, SLOW));
      return screen.findByRole('menuitem', { name: first.drop }, SLOW);
    };
    await open('none');
    // Nothing in its menu could be pressed yet, so there is none.
    expect(screen.queryByRole('button', { name: strings['set.more'] })).toBeNull();
    const field = () => screen.getByRole('textbox', { name: strings['begin.words'] });
    await userEvent.type(field(), 'A page for the docs');
    await userEvent.click(await menu());
    await expect.poll(field, SLOW).toHaveValue('');
    expect(toasts.shown).toHaveLength(1);
    act(() => toasts.shown[0]!.action!.onAction());
    await expect.poll(field, SLOW).toHaveValue('A page for the docs');
  });
});

it('the Bot that asks turns out to be open to visitors while its suggestions stand there: the next one asks, with its own', async () => {
  let say = (): void => undefined;
  const asked = new Promise<void>((resolve) => { say = resolve; });
  const realm = fixtureWorld.realms[0]!.id;
  const late = reply(botUrlsRoute, async (req) => {
    await asked;
    return answers.ok({ bot_urls: [{ computer_id: req.query.computer_id, visitors_enabled: true, bot: { realm, id: 'website-builder' } }], next_cursor: null });
  });
  await open('blogAsked', builder, [late]);
  expect(choices()[0]).toHaveTextContent(/^Docs page for my CLI/);
  say();
  await screen.findByText('What should Chief work on?', undefined, SLOW);
  expect(choices().map((c) => c.textContent)).toEqual([expect.stringMatching(/^Sort the inboxAsked /)]);
});

it('the agent refuses the Bot that asks, for others can write to it: said, the next Bot asks, and the same answer makes the Feed', async () => {
  await open('none');
  // Opened since the page read who is open.
  engineOf('none')!.open.add('support-desk');
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(/^Support desk is open to visitors/, undefined, SLOW)).toBeVisible();
  expect(made('none')).toEqual([]);
  await expect.poll(asker).toMatch(/^Release notes/);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'my-cli', bots: ['release-notes'] }]);
});

it('going back after Website Builder was refused offers only the new asking Bot’s chats', async () => {
  await open('blogAsked', builder);
  engineOf('blogAsked')!.open.add('website-builder');
  await press(/^Docs page for my CLI/);
  await press(first['need.page']);
  await press(first['when.never']);
  await expect.poll(asker, SLOW).toMatch(/^Chief/);
  await press(strings['keys.back']);
  await press(strings['keys.back']);
  expect(screen.getByText('What should Chief work on?')).toBeVisible();
  expect(choices().map((c) => c.textContent)).toEqual([expect.stringMatching(/^Sort the inboxAsked /)]);
});

it('no model is ready: words typed as the third answer are kept, also over a look back', async () => {
  await open('noModel');
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(strings['card.own']);
  await userEvent.type(await screen.findByRole('textbox', { name: strings['card.ownLabel'] }), 'Friday before noon');
  await press(strings['card.next']);
  // On a phone the reason stood there before the press, maybe out of sight: the press goes to it.
  await expect.poll(() => document.activeElement?.firstElementChild?.textContent, SLOW).toBe(strings['stand.signedOut']);
  expect(document.querySelector('[data-feed-card]')).toContainElement(document.activeElement as HTMLElement);
  expect(made('noModel')).toEqual([]);
  await press(strings['keys.back']);
  await press(first['need.page']);
  expect(await screen.findByRole('textbox', { name: strings['card.ownLabel'] }, SLOW)).toHaveValue('Friday before noon');
});

it('begun beside a Bot while the Bots cannot be read: that Bot is in the Feed all the same', async () => {
  await open('besideNone', '/feed?begin=1&bot=scout', [reply(botsListRoute, answers.refused(403, 'FORBIDDEN'))]);
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('besideNone').at(-1)).toMatchObject({ name: 'my-cli', bots: ['scout'] });
});

it('the agent refuses the folder, for it is gone: said, and the same answer makes the Feed without a folder', async () => {
  // Once: the folder was deleted since a chat worked in it. What is asked after that, the sample agent answers.
  await open('none', '/feed', [{ ...reply(routes.create, answers.refused(400, 'bad_request', { field: 'folder' })), times: 1 }]);
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(first.noFolder, undefined, SLOW)).toBeVisible();
  expect(screen.queryByText(strings['start.folderRefused'])).toBeNull();
  expect(made('none')).toEqual([]);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'my-cli', folder: '' }]);
});

it('after a folder that is gone another one is chosen: nobody refused that one, so it is in the Feed', async () => {
  await open('none', '/feed', [{ ...reply(routes.create, answers.refused(400, 'bad_request', { field: 'folder' })), times: 1 }]);
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(first.noFolder, undefined, SLOW)).toBeVisible();
  await press('Back');
  await press('Back');
  // What was refused is not said beside another choice.
  await expect.poll(() => screen.queryByText(first.noFolder), SLOW).toBeNull();
  await press(/^acme-api/);
  await press(first['need.page']);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'acme-api', folder: '/home/user/acme-api' }]);
});

it('words written for one thing never stand in the field for another, and are there again with the first', async () => {
  const words = 'Before the market opens';
  const field = () => screen.queryByRole('textbox');
  await open('none');
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(strings['card.own']);
  await userEvent.type(await screen.findByRole('textbox', undefined, SLOW), words);
  await press('Back');
  await press('Back');
  await press(/^acme-api/);
  await press(first['need.page']);
  await screen.findByText(first.when, undefined, SLOW);
  expect(field()).toBeNull();
  await press('Back');
  await press('Back');
  await press(/^my-cli/);
  await press(first['need.page']);
  await screen.findByText(first.when, undefined, SLOW);
  expect(field()).toHaveValue(words);
});
