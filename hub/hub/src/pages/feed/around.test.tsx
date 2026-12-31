// What stands around the cards: "1 needs you" in every state, one's own words, questions a day, Bots with visitors, a file
// that is there already. The sample engine (fixtures.ts) answers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime, formatTime } from '@kit';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { links as fileLinks } from '../files/links';
import { dropDecks, refreshFeeds, refreshMade } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import first from './parts/First.strings.en.json';
import strings from './strings.en.json';
import { cardStands, lineOffers, lineSays, moreButton, onScreen } from './testRig';
import { saidShort, saysWhere, untilWhen } from './words';

const open = (state: string, path = '/feed') => renderPage(page, { state, path });
/** There, and the card takes a press by now. */
const there = async (el: Promise<HTMLElement>): Promise<HTMLElement> => {
  const found = await el;
  await cardStands();
  return found;
};
const button = (name: string | RegExp) => there(screen.findByRole('button', { name }, { timeout: 5000 }));
const text = (words: string | RegExp, selector?: string) => there(screen.findByText(words, selector === undefined ? undefined : { selector }, { timeout: 5000 }));
const cardsOf = (state: string) => engineOf(state)!.feeds[0]!.cards;
const feedOf = (state: string) => engineOf(state)!.feeds[0]!;
const FIRST = 'Installs are flat. Start with a landing page?';
const SOON = { timeout: 8000 };
/** What is on the screen: a card, or the end of the cards. */
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => document.querySelector('[data-now]')?.getAttribute('aria-label') ?? '';
const onCard = async (): Promise<void> => { await expect.poll(onScreen, SOON).not.toBeNull(); };
/** Presses something on the card that is on the screen. */
const press = (name: string | RegExp) => userEvent.click(within(now()).getByRole('button', { name }));
const own = () => within(now()).findByRole('textbox', { name: 'In your words' }, SOON);
/** Opens one of the views from the menu. */
const view = async (name: string | RegExp): Promise<HTMLElement> => {
  await expect.poll(moreButton, SOON).not.toBeNull();
  await userEvent.click(moreButton()!);
  await userEvent.click(await screen.findByRole('menuitem', { name }, SOON));
  return screen.findByRole('dialog', undefined, SOON);
};

const start = () => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(start);

describe('an Undo the agent refuses', () => {
  it.each([
    ['needsIdea', 'idea', 'Good idea, do it'],
    ['running', 'question', /^Landing page/],
  ])('in the state %s, on the card of kind "%s": the card is there again and says that the answer stands', async (state, kind, name) => {
    await open(state);
    await onCard();
    const asked = title();
    await press(name);
    await expect.poll(() => cardsOf(state).find((c) => c.kind === kind)?.state).toBe('answered');
    feedOf(state).last = null;
    await userEvent.click(await button(/^Undo: /));
    await expect.poll(title, SOON).toBe(asked);
    await expect.poll(() => now().querySelector('[data-answered]'), SOON).not.toBeNull();
    expect(cardsOf(state).find((c) => c.kind === kind)?.state).toBe('answered');
  });
  it('a first answer makes the draft out of date that was written while its question was open', async () => {
    await open('draftCard');
    await expect.poll(title, SOON).toBe('Your landing page');
    const f = feedOf('draftCard');
    const open_ =f.places.find((p) => p.state === 'open' && f.made.some((m) => m.open.includes(p.question)));
    expect(open_).toBeDefined();
    const m = f.made.find((x) => x.open.includes(open_!.question))!;
    expect(m.stale).toBe(false);
    engineOf('draftCard')!.decide(f.wire.id as string, open_!.id, 'Now it is said');
    expect(f.made.find((x) => x.id === m.id)).toMatchObject({ stale: true, made_for: 'open' });
  });
});

describe('while the first cards are on their way', () => {
  it('the card’s place says so, and nothing in it can be pressed', async () => {
    await open('needsNoCard');
    expect(await screen.findByText('The next card is coming.', undefined, SOON)).toBeVisible();
    expect(now()).toHaveAttribute('data-feed-end', 'coming');
    expect(within(now()).queryAllByRole('button')).toHaveLength(0);
    expect(document.querySelector('[data-feed-card]')).toBeNull();
  });
  it('gone when the card is there, and never there without a connection', async () => {
    const r = await open('running');
    await onCard();
    expect(now()).not.toHaveTextContent('The next card is coming.');
    r.unmount();
    start();
    await open('needsOffline');
    await expect.poll(lineSays, SOON).toBe('No connection. It goes on by itself.');
    expect(screen.queryByText('The next card is coming.')).toBeNull();
  });
});

describe('"1 needs you"', () => {
  const YES = 'Support desk waits for your yes.';
  it.each(['needs', 'needsIdea', 'needsDraft', 'needsNotice', 'needsWriting', 'needsNoCard'])('%s: the line over the cards says who waits, and leads there', async (state) => {
    const { router } = await open(state);
    await expect.poll(lineSays, SOON).toBe(YES);
    expect(lineOffers()).toEqual(['Open']);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots\?.*support-desk/);
  });
  it.each(['needsPaused', 'needsLimit', 'needsUsedUp', 'needsSignedOut', 'needsOffline'])('%s: the line says what stands still, and who waits stands first in the menu', async (state) => {
    const { router } = await open(state);
    // Without a connection the page knows that only a moment after it opened.
    await expect.poll(() => lineSays() !== '' && lineSays() !== YES, SOON).toBe(true);
    await userEvent.click(moreButton()!);
    const [who] = await screen.findAllByRole('menuitem');
    expect(who).toHaveTextContent(YES);
    await userEvent.click(who!);
    await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots\?.*support-desk/);
  });
  it('needsNew: also before the start', async () => {
    await open('needsNew');
    expect(await button('1 needs you')).toBeVisible();
  });
  it.each(['map', 'made', 'learned', 'settings', 'improve', 'earlier'])('stays while %s covers the card', async (sheet) => {
    await open('needs', `/feed?sheet=${sheet}`);
    const over = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(await within(over).findByRole('button', { name: '1 needs you' })).toBeVisible();
  });
  it('stays while going back to an earlier card', async () => {
    await open('needs');
    await onCard();
    await press('Later');
    await expect.poll(title, SOON).not.toBe(FIRST);
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    // For a few seconds the line says what "Later" means.
    await expect.poll(lineSays, SOON).toBe(YES);
  });
  it('several: a menu with each name; none: nothing; not readable: nothing is claimed, and the menu leads to the Bots', async () => {
    const r = await open('needsMany');
    await userEvent.click(await button('4 need you'));
    expect(await screen.findByRole('menuitem', { name: /^Support desk/ })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: /^Release notes/ })).toBeVisible();
    r.unmount();
    start();
    const s = await open('running');
    await onCard();
    expect(screen.queryByRole('button', { name: /needs? you/ })).toBeNull();
    expect(lineSays()).toBe('Support desk is waiting for your answer.');
    s.unmount();
    start();
    const { router } = await open('needsUnread');
    await onCard();
    expect(screen.queryByRole('button', { name: /needs? you/ })).toBeNull();
    await userEvent.click(moreButton()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'See your Bots' }));
    await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots\?computer=/);
  });
  it('leaving and coming back: the same card, and the words one began to type', async () => {
    const r = await open('needs');
    await onCard();
    await press(/^Landing page/);
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    await press('In my words');
    await userEvent.type(await own(), 'The one from');
    r.unmount();
    await open('needs');
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    expect(await own()).toHaveValue('The one from');
  });
});

describe('in my words', () => {
  const say = async (words: string): Promise<void> => {
    await open('running');
    await onCard();
    await press('In my words');
    await userEvent.type(await own(), words);
  };
  it('the exact words of the first answer are still one’s own', async () => {
    await say('Landing page');
    await press('Send these words');
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: 'Landing page', choice: '' });
    // Going back shows it as said, and no answer as chosen.
    await expect.poll(title, SOON).not.toBe(FIRST);
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    // For a moment "Noted" stands there too.
    await expect.poll(() => [...now().querySelectorAll('[data-picked]')].map((x) => x.textContent), SOON).toEqual(['Landing pageYour answer']);
    expect(now()).not.toHaveTextContent('three people asked');
  });
  it('a "2" in the field is text: it presses no answer, and is sent as it is', async () => {
    await say('2');
    expect(await own()).toHaveValue('2');
    expect(title()).toBe(FIRST);
    expect(cardsOf('running').every((c) => c.answer === null)).toBe(true);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: '2', choice: '' });
  });
  it('spaces and signs stay as they were typed', async () => {
    await say(' Landing page,  but later ');
    await press('Send these words');
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: ' Landing page,  but later ' });
  });
  it('Undo brings the card back with the words in the field', async () => {
    await say('Only the twelve small ones');
    await press('Send these words');
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own' });
    await userEvent.click(await button(/^Undo: /));
    await expect.poll(title, SOON).toBe(FIRST);
    expect(await own()).toHaveValue('Only the twelve small ones');
  });
});

describe('writing on the Map', () => {
  const field = () => screen.findByRole('textbox', { name: 'Your answer to: Price' }, SOON);
  const price = () => feedOf('played').places.find((p) => p.id === 'price')?.value;
  const map = async () => within(await screen.findByRole('dialog', undefined, SOON));
  const change = async () => (await map()).findByRole('button', { name: 'Change Price' }, SOON);
  it('gone back to the list: the words stand there again, one goes on at their end, and saved they are asked for no more', async () => {
    const r = await open('played', '/feed?sheet=map');
    await userEvent.click(await change());
    await field();
    await userEvent.keyboard('12 € for the small');
    await userEvent.click((await map()).getByRole('button', { name: /^Back/ }));
    await userEvent.click(await change());
    expect(await field()).toHaveValue('12 € for the small');
    await userEvent.keyboard(' one');
    expect(await field()).toHaveValue('12 € for the small one');
    await userEvent.click(await button('Use this'));
    await expect.poll(price).toBe('12 € for the small one');
    // Saved: the Map is a list again, also when it is opened anew.
    await expect.poll(() => screen.queryByRole('textbox', { name: 'Your answer to: Price' })).toBeNull();
    r.unmount();
    await open('played', '/feed?sheet=map');
    expect(await change()).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Your answer to: Price' })).toBeNull();
  });
});

describe('until when something is used up', () => {
  it('today: the time; another day: the day with it', () => {
    const now = new Date(2026, 11, 25, 9, 0).getTime();
    const [today, later] = [new Date(2026, 11, 25, 15, 17), new Date(2026, 11, 28, 15, 17)];
    expect(untilWhen(today.getTime(), now)).toBe(formatTime(today));
    expect(untilWhen(later.getTime(), now)).toBe(formatDateTime(later));
  });
  it('the line and the checks say the day', async () => {
    await open('usedUp');
    await expect.poll(lineSays, SOON).toMatch(/^Your AI service is used up until /);
    const until = Date.now() + 3 * 86_400_000;
    engineOf('usedUp')!.problem(feedOf('usedUp'), 'used_up', until);
    await expect.poll(lineSays, SOON).toContain(`Your AI service is used up until ${formatDateTime(until)}.`);
  });
});

describe('going back to a card that was gone past', () => {
  const answersOf = () => cardsOf('running').flatMap((c) => (c.answer ? [`${c.title}: ${c.answer.kind}`] : []));
  /** Goes past the first card, answers `then` others, and goes back to it. */
  const back = async (then = 0): Promise<void> => {
    await open('running');
    await onCard();
    await userEvent.keyboard('{ArrowDown}');
    for (let i = 0; i < then; i++) {
      const was = title();
      await userEvent.click(now().querySelector('[data-feed-answers] button')!);
      await expect.poll(title, SOON).not.toBe(was);
    }
    for (let i = 0; i <= then; i++) await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    await expect.poll(() => now().textContent, SOON).toContain('Left for later');
  };
  it.each([0, 2])('it can be answered like the first time, also after %d others', async (then) => {
    await back(then);
    expect(within(now()).getByRole('button', { name: 'In my words' })).toBeEnabled();
    await press(/^Landing page/);
    await expect.poll(() => cardsOf('running').find((c) => c.title === FIRST)?.answer?.kind, SOON).toBe('choice');
    await expect.poll(() => feedOf('running').places.find((p) => p.id === 'start')?.value, SOON).toBe('Landing page');
  });
  it('Later there only goes on again and sends nothing', async () => {
    await back();
    await press('Later');
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    await expect.poll(answersOf).toEqual([`${FIRST}: skip`]);
  });
});

describe('Take them', () => {
  it('names and takes only what is still open, and Undo brings back exactly what stood there', async () => {
    await open('take');
    await button('Take them');
    const e = engineOf('take')!;
    const f = feedOf('take');
    const [first, ...rest] = f.cards.find((c) => c.kind === 'take')!.items as { place: string; value: string }[];
    e.decide(f.wire.id as string, first!.place, 'My own answer');
    await expect.poll(title, SOON).toBe('2 small questions are still open. Take the suggested answers?');
    for (const r of rest) expect(now()).toHaveTextContent(r.value);
    expect(now()).not.toHaveTextContent(first!.value);
    await press('Take them');
    const value = (id: string) => f.places.find((p) => p.id === id)!;
    await expect.poll(() => rest.map((r) => value(r.place).value), SOON).toEqual(rest.map((r) => r.value));
    expect(value(first!.place).value).toBe('My own answer');
    await userEvent.click(await button(/^Undo: /));
    await expect.poll(() => value(rest[0]!.place).state).toBe('open');
    await expect.poll(title, SOON).toBe('2 small questions are still open. Take the suggested answers?');
    expect(within(now()).getByRole('button', { name: 'Take them' })).toBeEnabled();
    expect(value(first!.place)).toMatchObject({ state: 'decided', value: 'My own answer' });
  });
});

describe('going back to a card whose place says something else by now', () => {
  it('says what is decided now, beside the answer that was given here', async () => {
    await open('running');
    await onCard();
    await press(/^Landing page/);
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    await press(/^npm/);
    await expect.poll(title, SOON).not.toBe('Which install command goes first?');
    // Changed on another device.
    const e = engineOf('running')!;
    e.decide(feedOf('running').wire.id as string, 'start', 'A new command');
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    await expect.poll(() => now().textContent, SOON).toContain('Decided: A new command');
    // The other one still holds, so nothing is said there.
    await userEvent.keyboard('{ArrowDown}');
    expect(now()).not.toHaveTextContent('Decided:');
  });
});

describe('a question that is answered on another device while it stands here', () => {
  it.each(['on its card', 'on the Map'])('%s: the page goes on by itself, and nothing here writes over it', async (where) => {
    await open('running');
    await onCard();
    const [e, f] = [engineOf('running')!, feedOf('running')];
    const start_ = () => f.places.find((p) => p.id === 'start')!;
    if (where === 'on the Map') e.decide(f.wire.id as string, 'start', 'A new command');
    else e.answer(f.wire.id as string, cardsOf('running').find((c) => c.title === FIRST)!.id, 'other-device', { kind: 'own', text: 'A new command' });
    expect(start_()).toMatchObject({ state: 'decided', value: 'A new command' });
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(FIRST);
    expect(now().querySelectorAll('[data-feed-answers] button')).toHaveLength(0);
    expect(start_()).toMatchObject({ value: 'A new command' });
  });
});

describe('answers the agent refuses for a while',() => {
  it('the page says that they wait and go out again, and the cards go on', async () => {
    await open('refusing');
    await onCard();
    await press(/^Landing page/);
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    // Said while it can still be taken back too: it is never "Noted" or "Sent" before the agent has it.
    await expect.poll(lineSays, { timeout: 15_000 }).toContain('1 answer waits. It is sent again by itself.');
    const undo = await button(/^Undo/);
    expect(undo.closest('[data-feed-line]')).not.toBeNull();
    await userEvent.click(undo);
    await expect.poll(title, SOON).toBe(FIRST);
    await expect.poll(lineSays, SOON).not.toContain('answer waits');
  });
});

describe('the first question of a new Feed', () => {
  const made = () => { const w = engineOf('none')!.feeds[0]!.wire; return { name: w.name, goal: w.goal }; };
  const rest = async (): Promise<void> => {
    await text(first.needOwn);
    await userEvent.click(await button(first['need.plan']));
    await text(first.when);
    await userEvent.click(await button(first['when.never']));
    await text(first.ready);
  };
  const field = () => screen.findByRole('textbox', { name: 'Say it in a few words' });
  it('in my words: whole into the goal, and short into the name', async () => {
    await open('none');
    await text('What should Support desk work on?');
    expect(await button(/^my-cli/)).toBeVisible();
    const words = 'The summer party of our rowing club, with a hundred guests and a band on the lawn';
    await userEvent.type(await field(), words);
    await userEvent.click(await button('Next'));
    await rest();
    // "…" says that the name is only the beginning.
    expect(made()).toEqual({ name: 'The summer party of our rowing club, with a hundred guests…', goal: `${words}\nA plan for the week\nNo hurry` });
  });
  it('an empty field does not go on and the suggestions stay available', async () => {
    await open('none');
    expect(await button('Next')).toBeDisabled();
    await userEvent.type(await field(), '{Enter}');
    expect(screen.getByText('Question 1 of 3')).toBeVisible();
    expect(await button(/^my-cli/)).toBeVisible();
  });
  it('Back brings the question with what was written to it', async () => {
    await open('none');
    await button('Next');
    await userEvent.type(await field(), 'Our garden, before sumer');
    await userEvent.click(await button('Next'));
    await text(first.needOwn);
    await userEvent.click(await button('Back'));
    await text('What should Support desk work on?');
    expect(await field()).toHaveValue('Our garden, before sumer');
    await userEvent.type(await field(), '{Backspace}{Backspace}mer');
    await userEvent.click(await button('Next'));
    await rest();
    expect(made()).toEqual({ name: 'Our garden, before summer', goal: 'Our garden, before summer\nA plan for the week\nNo hurry' });
  });
  it('a second press right after the first does not answer the next question', async () => {
    await open('none');
    await button(/^my-cli/);
    await cardStands();
    const top = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('[data-feed-answers] button')!;
    act(() => { top().click(); });
    // At once, before the next question has stood still for a moment (still.ts): nothing is waited for or looked up in between.
    act(() => { top().click(); });
    expect(screen.getByText('What do you need for my-cli?')).toBeVisible();
    expect(screen.getByText('Question 2 of 3')).toBeVisible();
    // It is forgotten, not kept for later: the same press counts once the question stands.
    await cardStands();
    expect(screen.getByText('Question 2 of 3')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: first['need.page'] }));
    await text('Question 3 of 3');
  });
});

describe('Settings save at once', () => {
  const sheet = async (state = 'running') => {
    await open(state, '/feed?sheet=settings');
    return screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
  };
  /** A menu of Settings, opened: it is named by its setting and shows what is chosen. */
  const menu = async (name: string) => {
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`${name}$`) }, { timeout: 5000 }));
    return screen.findByRole('listbox', undefined, { timeout: 5000 });
  };
  const models = (state = 'running') => feedOf(state).wire.settings.models as { setup: string; questions: { via: string }; work: { via: string }; repair: unknown; checks: boolean };

  it('there is no Save and no Cancel, and a name is saved when one leaves its field', async () => {
    const dialog = await sheet();
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    expect(within(dialog).queryByRole('button', { name: /^(Save|Cancel)$/ })).toBeNull();
    await userEvent.clear(name);
    await userEvent.type(name, 'Candles and soap');
    expect(feedOf('running').wire.name).toBe('CLI launch');
    await userEvent.tab();
    expect(await within(dialog).findByText('Saved', undefined, { timeout: 5000 })).toBeVisible();
    expect(feedOf('running').wire.name).toBe('Candles and soap');
  });
  it('an empty name comes back', async () => {
    const name = within(await sheet()).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.tab();
    expect(name).toHaveValue('CLI launch');
    expect(feedOf('running').wire.name).toBe('CLI launch');
  });
  /** Another device gives the Feed another name, and this page has read it: a second later at most, with the next cards. */
  const renamed = async (): Promise<void> => {
    act(() => { engineOf('running')!.patch(feedOf('running').wire.id, { name: 'Renamed on the phone' }); });
    await new Promise((done) => { setTimeout(done, 2500); });
  };
  it('renamed on another device meanwhile: the new name stands there, and closing Settings or saving another field puts no old one back', async () => {
    const dialog = await sheet();
    await renamed();
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Renamed on the phone');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'What should get better?' }), ' soon');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => feedOf('running').wire.goal, { timeout: 5000 }).toMatch(/ soon$/);
    expect(feedOf('running').wire.name).toBe('Renamed on the phone');
  }, 30_000);
  it('a letter typed and taken away again is no change: a name given on another device meanwhile stays', async () => {
    const name = within(await sheet()).getByRole('textbox', { name: 'Name' });
    await userEvent.type(name, 'x{Backspace}');
    await renamed();
    await userEvent.tab();
    await expect.poll(() => (name as HTMLInputElement).value).toBe('Renamed on the phone');
    await cardStands();
    expect(feedOf('running').wire.name).toBe('Renamed on the phone');
  }, 30_000);
  it('what is still being written when Settings close is saved', async () => {
    const dialog = await sheet();
    const goal = within(dialog).getByRole('textbox', { name: 'What should get better?' });
    await userEvent.clear(goal);
    await userEvent.type(goal, 'A calm spring');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => feedOf('running').wire.goal, { timeout: 5000 }).toBe('A calm spring');
  });
  it('a folder the agent does not take: says so at the field with what was written, and the old one is back', async () => {
    const field = () => screen.getByRole('button', { name: /Folder/ });
    await sheet();
    await userEvent.click(field());
    await userEvent.type(await screen.findByRole('combobox', { name: /^Folder/ }, SOON), '/home/user');
    await userEvent.click(await screen.findByRole('button', { name: 'Choose /home/user' }, SOON));
    // The folder window says first that it cannot open it; the person may still insist, and then the agent decides.
    await userEvent.click(await screen.findByRole('button', { name: 'Use it anyway' }, SOON));
    expect(await screen.findByText(/^“\/home\/user” was not taken\. This folder cannot be used\./, undefined, { timeout: 5000 })).toBeVisible();
    expect(field()).toHaveTextContent('/home/user/my-cli');
    expect(feedOf('running').wire.folder).toBe('/home/user/my-cli');
  });
  // The page shows no suggested answer any more, so there is nothing to choose about them.
  it.each(['running', 'rests'])('%s: nothing about suggested answers, neither in Settings nor under Learned', async (state) => {
    const dialog = await sheet(state);
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeVisible();
    expect(dialog.textContent).not.toMatch(/suggested|by itself|resting|seven in ten/i);
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    // Learned stands there once there is a wish to read.
    await userEvent.click(within(await view('Improve this Feed')).getByRole('button', { name: 'Shorter' }));
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await userEvent.click(await within(await view('Improve this Feed')).findByRole('button', { name: 'Learned' }, SOON));
    const learned = await screen.findByRole('dialog', { name: 'Learned' }, SOON);
    expect(learned.textContent).not.toMatch(/suggested|like you|compared/i);
  });
  it('another setting saved on a Feed that answered by itself does not send that old choice along', async () => {
    const dialog = await sheet('rests');
    const patch = vi.spyOn(engineOf('rests')!, 'patch');
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Candles');
    await userEvent.tab();
    await expect.poll(() => feedOf('rests').wire.name, { timeout: 5000 }).toBe('Candles');
    expect(patch.mock.calls.map((c) => c[1])).toEqual([{ name: 'Candles' }]);
  });
  it('a limit a day set twice in a row, and Settings closed at once: the last one counts', async () => {
    const dialog = await sheet();
    await userEvent.click(within(dialog).getByRole('button', { name: /^More/ }));
    await userEvent.click(within(await menu('Limit a day')).getByRole('option', { name: 'Set an amount' }));
    const amount = await screen.findByRole('textbox', { name: 'Dollars a day' }, { timeout: 5000 });
    for (const usd of ['2', '3']) {
      await userEvent.clear(amount);
      await userEvent.type(amount, `${usd}{Enter}`);
    }
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => feedOf('running').wire.settings.limit_usd, { timeout: 5000 }).toBe(3);
  });
  it('a model picked for the small one leaves the other row and who pays it as they were', async () => {
    await sheet();
    await menu('Small model');
    // The short list has only Automatic of Hoody; its models stand under its name.
    await userEvent.click(screen.getByRole('button', { name: /^Hoody Included$/ }));
    await userEvent.click(await screen.findByRole('option', { name: /^Hoody Free Hoody$/ }, SOON));
    await expect.poll(() => models().setup, { timeout: 5000 }).toBe('own');
    expect([models().questions.via, models().work.via, models().repair, models().checks]).toEqual(['hoody-ai', 'claude-code', null, true]);
    expect(await screen.findByText('Small model: Hoody AI, free for you', undefined, { timeout: 5000 })).toBeVisible();
    expect(screen.getByText('Model: Your Claude plan')).toBeVisible();
    expect(screen.getByText('Hoody AI and Claude')).toBeVisible();
  });
  // Who really gets them, as the agent sends them: each step its model, and while the checks are on Hoody AI the goal, the facts, what
  // is decided and the draft.
  const plan = { model: 'claude-code/claude-haiku-5-5', via: 'claude-code' };
  it.each([
    ['one sign-in', plan, plan, 'Your notes go to Claude and Hoody AI.', null],
    ['two sign-ins', plan, { model: 'openai/gpt-6-luna', via: 'chatgpt' }, 'Your notes go to Claude, OpenAI, and Hoody AI.', 'Your notes go to Claude and OpenAI.'],
    ['a plan and a key of the same company', plan, { model: 'anthropic/claude-sonnet-5-6', via: 'key' }, 'Your notes go to Claude and Hoody AI.', null],
    ['two keys', { model: 'google/gemini-4-neon', via: 'key' }, { model: 'openai/gpt-6-luna', via: 'key' }, 'Your notes go to Google, OpenAI, and Hoody AI.', 'Your notes go to Google and OpenAI.'],
  ])('who reads the notes is said with the models and beside the checks, and Hoody AI only while they are on: %s', async (_, questions, work, on, off) => {
    const dialog = await sheet();
    engineOf('running')!.patch(String(feedOf('running').wire.id), { models: { setup: 'own', questions, work, repair: null, checks: true } });
    act(() => { refreshFeeds(); });
    // The table gives the names beside their label; the line beside the checks is the whole sentence.
    const said = () => { const names = within(dialog).queryByText('Your notes go to')?.nextElementSibling?.textContent; return names ? `Your notes go to ${names}.` : null; };
    await expect.poll(said, { timeout: 5000 }).toBe(on);
    await userEvent.click(within(dialog).getByRole('button', { name: /^More/ }));
    const beside = () => within(dialog).getByText(/^Free\. It takes away waiting cards/).textContent;
    expect(beside()).toMatch(new RegExp(`nobody does\\. ${on}$`));
    await userEvent.click(within(dialog).getByRole('switch', { name: 'Checks by Hoody AI' }));
    await expect.poll(said, { timeout: 5000 }).toBe(off);
    expect(beside()).toMatch(new RegExp(`nobody does\\.${off ? ` ${off}` : ''}$`));
  });
  it('Automatic of another sign-in moves both rows, and one that is not signed in says so', async () => {
    await sheet();
    const list = await menu('Model');
    expect(screen.getByRole('button', { name: /^OpenAI Sign in$/ })).toBeVisible();
    await userEvent.click(within(list).getByRole('option', { name: /^Automatic: .* Hoody$/ }));
    await expect.poll(() => [models().setup, models().questions.via, models().work.via], { timeout: 5000 }).toEqual(['auto', 'hoody-ai', 'hoody-ai']);
  });
});

describe('questions a day', () => {
  const field = (bot: string) => ({ name: new RegExp(`Questions a day from ${bot}$`) });
  const row = async (bot: string) => screen.findByRole('button', field(bot), { timeout: 5000 });
  const choices = async (bot: string) => {
    await userEvent.click(await row(bot));
    return within(await screen.findByRole('listbox', undefined, { timeout: 5000 }));
  };
  it('0, another number and no limit are shown as they are', async () => {
    await open('days', '/feed?sheet=settings');
    expect(await row('Support desk')).toHaveTextContent('Off');
    // The Feed signs its own questions with its first Bot, also when that one asks none.
    expect(screen.getByText('It adds no questions of its own. The Feed\'s questions can still carry its name. It can still read this Feed.')).toBeVisible();
    expect(await row('Release notes')).toHaveTextContent('5 a day');
    expect(screen.getByText('1 of 5 today.')).toBeVisible();
    expect(await row('Scout')).toHaveTextContent('No limit');
    // A problem a Bot notices is no card of the Feed: the line sends the reader to that Bot's conversation.
    expect(screen.getByText('Approvals always come. Problems a Bot notices are in its own conversation.')).toBeVisible();
    expect((await choices('Release notes')).getAllByRole('option').map((x) => x.textContent)).toEqual(['Off', '3 a day', '5 a day', '10 a day', 'No limit']);
  });
  it('No limit is sent as null', async () => {
    await open('days', '/feed?sheet=settings');
    await userEvent.click((await choices('Support desk')).getByRole('option', { name: 'No limit' }));
    await expect.poll(() => feedOf('days').days.get('support-desk')).toBeNull();
  });
  it('a Bot that was taken out elsewhere: says so, and the old choice is back', async () => {
    await open('days', '/feed?sheet=settings');
    const scout = await choices('Scout');
    feedOf('days').wire.bots = ['support-desk', 'release-notes'];
    await userEvent.click(scout.getByRole('option', { name: '3 a day' }));
    await expect.poll(() => screen.queryByText('Scout is no longer in this Feed.') !== null || screen.queryByRole('button', field('Scout')) === null).toBe(true);
    expect(feedOf('days').days.get('scout')).toBeNull();
  });
});

describe('Bots with visitors', () => {
  // The Bots of a Feed are chosen in Settings, before the start too.
  const choose = async (state: string): Promise<void> => {
    await open(state, '/feed?sheet=settings');
    await userEvent.click(await button('Choose Bots'));
  };
  it('one that is open is shown and cannot be chosen, with the reason', async () => {
    await choose('visitors');
    await expect.poll(() => screen.getByRole('checkbox', { name: /^Scout/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /^Support desk/ })).toBeEnabled();
  });
  it('not readable: it can be chosen, and the agent’s refusal stands at that Bot', async () => {
    await choose('visitorsUnread');
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Scout/ }));
    expect((await screen.findAllByText(/^Scout is open to visitors/, undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect(feedOf('visitorsUnread').wire).toMatchObject({ state: 'new', bots: ['support-desk', 'release-notes'] });
  });
});

describe('a refusal says what is so', () => {
  it('another file lies there: both versions are shown, and nothing is overwritten', async () => {
    await open('clash', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    await userEvent.click(await button('Put in'));
    expect(await text('The file in the folder')).toBeVisible();
    expect(screen.getByText('This draft')).toBeVisible();
    expect(screen.getByText(/Written by hand in September/)).toBeVisible();
    expect(feedOf('clash').made.every((m) => m.put_in === null)).toBe(true);
    // The list of computers is not here, so there is no address, and no way is shown that leads nowhere.
    expect(screen.queryByRole('link', { name: strings['made.toFiles'] })).toBeNull();
  });
  it('another file lies there: a link leads to its folder in Files, with that file marked', async () => {
    const { id } = fixtureWorld.computers[0]!;
    await renderPage(page, { state: 'clash', path: '/feed?sheet=made', shell: { realms: [], realmId: 'r1', computers: [{ id, name: 'atlas', running: true }] } });
    await userEvent.click(await button('Open Your landing page'));
    await userEvent.click(await button('Put in'));
    const way = await screen.findByRole('link', { name: strings['made.toFiles'] }, SOON);
    expect(way).toHaveAttribute('href', `#${fileLinks.file(`atlas.${id.slice(-4)}`, '/home/user/my-cli/landing.html', id)}`);
  });
  it('something was decided after the draft was ordered: one calm line, Make it again is the main button, and only what was listed is agreed to', async () => {
    await open('since', '/feed?sheet=made');
    const draft = () => feedOf('since').made.find((m) => m.file === 'landing.html')!;
    await userEvent.click(await button('Open Your landing page'));
    // Counted, folded, and no warning.
    const line = await button('4 more things were decided since this draft.');
    expect(line).toHaveAttribute('aria-expanded', 'false');
    const sheet = within(screen.getByRole('dialog', { name: 'Your landing page' }));
    expect(sheet.queryByRole('alert')).toBeNull();
    expect(sheet.getByRole('button', { name: 'Make it again' })).toBeEnabled();
    // It is older than what was decided: making it again is the main button, putting it in the other.
    expect(sheet.getByRole('button', { name: 'Make it again' })).toHaveAttribute('data-variant', 'primary');
    expect(sheet.getByRole('button', { name: 'Put in' })).toHaveAttribute('data-variant', 'secondary');
    // All of them, whole and in the agent's order.
    await userEvent.click(line);
    const named =['Monday and Thursday', 'Leave the config file out of the page for now', 'Yes, beside the name', 'Only for the paid plan'].map((x) => sheet.getByText(x));
    expect(named.every((x, i) => i === 0 || (named[i - 1]!.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)).toBe(true);
    expect(screen.getByText('On which days do you release my-cli?')).toBeVisible();
    await userEvent.click(line);
    // Decided differently in between: refused, the new list opens by itself, and nothing was put in. It is decided while the press
    // is on its way: any earlier, and a page that reads its list again just then would show it before the press.
    const engine = engineOf('since')!;
    const putIn = engine.putIn.bind(engine);
    const decidedMeanwhile = (id: string, value: string) => vi.spyOn(engine, 'putIn').mockImplementationOnce((...sent) => {
      draft().since![3] = { ...draft().since![3]!, id, value, short: value };
      return putIn(...sent);
    });
    decidedMeanwhile('since-1b', 'Everywhere');
    await userEvent.click(await button('Put in'));
    expect(await text('Something was decided since you opened this. Look at it below, then choose again.')).toBeVisible();
    expect(draft().state).toBe('draft');
    expect(await text('Everywhere')).toBeVisible();
    expect(await button('4 more things were decided since this draft.')).toHaveAttribute('aria-expanded', 'true');
    // Folded by hand and refused once more: it opens again.
    await userEvent.click(await button('4 more things were decided since this draft.'));
    expect(await button('4 more things were decided since this draft.')).toHaveAttribute('aria-expanded', 'false');
    decidedMeanwhile('since-1c', 'Only by post');
    await userEvent.click(await button('Put in'));
    // The list is made anew when it opens by itself: looked for again until the new one stands there.
    await expect.poll(() => screen.queryByRole('button', { name: '4 more things were decided since this draft.', expanded: true }), { timeout: 5000 }).not.toBeNull();
    await expect.poll(() => screen.queryByText('Only by post')?.isConnected, { timeout: 5000 }).toBe(true);
    expect(draft().state).toBe('draft');
    await userEvent.click(await button('Put in'));
    await expect.poll(() => draft().state).toBe('put_in');
  });
});

describe('a question of the Feed', () => {
  // Whoever does not know goes past, and the question stays open and comes back; or asks for a suggested answer, which decides nothing.
  it.each(['suggesting', 'noSuggestion', 'proposed', 'suggested'])('%s: every answer can be pressed, and to go past decides nothing', async (state) => {
    await open(state);
    await onCard();
    const { place, choices } = cardsOf(state).find((c) => c.title === title())!;
    for (const c of choices) expect(within(now()).getByRole('button', { name: new RegExp(`^${c.text}`) })).toBeEnabled();
    const card = title();
    await press('Not sure');
    const advice = (): string => now().querySelector('[data-feed-advice]')?.textContent ?? '';
    const marked = (): string => now().querySelector('[data-feed-takes]')?.textContent ?? '';
    if (state === 'noSuggestion') await expect.poll(advice, SOON).toBe('No suggestion right now.');
    else await expect.poll(marked, SOON).toBe('Suggested');
    if (state === 'proposed') expect(advice()).toMatch(/^Nothing you wrote points to one\. You could start with/);
    expect(title()).toBe(card);
    expect(within(now()).queryByRole('button', { name: 'Not sure' })).toBeNull();
    for (const c of choices) expect(within(now()).getByRole('button', { name: new RegExp(`^${c.text}`) })).toBeEnabled();
    expect(feedOf(state).places.find((p) => p.id === place)?.state).toBe('open');
    await press('Later');
    await expect.poll(() => cardsOf(state).find((c) => c.place === place)?.answer?.kind, SOON).toBe('skip');
    expect(feedOf(state).places.find((p) => p.id === place)?.state).toBe('open');
  });
});

describe('the quick checks of the day are used up', () => {
  const said = /The AI checks for today are used up\. They work again at .*\. If your answers already settle a question, ignore it\./;
  it('is said once, and the Feed goes on', async () => {
    await open('checksOut');
    expect(await text(said)).toBeVisible();
    await onCard();
    const card = title();
    await userEvent.click(await button('OK'));
    expect(screen.queryByText(said)).toBeNull();
    expect(title()).toBe(card);
    await press(/^(Later|Next)$/);
    await expect.poll(title, SOON).not.toBe(card);
    expect(screen.queryByText(said)).toBeNull();
  });
  it('stands in Settings beside the switch', async () => {
    await open('checksOut', '/feed?sheet=settings');
    const sheet = await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
    await userEvent.click(within(sheet).getByRole('button', { name: /^More/ }));
    expect(await within(sheet).findByText(/^Free\. It takes away waiting cards .+ nobody does\. The AI checks for today are used up\. They work again at/)).toBeVisible();
  });
  it('is not said once its time is past, or while the Feed stands still', async () => {
    await open('checksOut');
    await text(said);
    const f = feedOf('checksOut');
    f.wire.checks_out = { until: new Date(Date.now() - 1000).toISOString() };
    engineOf('checksOut')!.bump(f);
    await expect.poll(() => screen.queryByText(said), { timeout: 5000 }).toBeNull();
    f.wire.checks_out = { until: null };
    engineOf('checksOut')!.bump(f);
    expect(await text(/^The AI checks for today are used up\. If your answers/)).toBeVisible();
    engineOf('checksOut')!.pause(f.wire.id as string);
    await expect.poll(() => screen.queryByText(/The AI checks for today/), { timeout: 5000 }).toBeNull();
  });
});

describe('no question came back', () => {
  const stay = /cards? (here|is|are)|stay/;
  it('busy: the Feed asks again by itself, no button', async () => {
    await open('busy');
    await expect.poll(lineSays, SOON).toBe('No new question came back. The Feed asks again by itself.');
    expect(lineOffers()).toEqual([]);
    // Until the cards were read, and while it asks again, "The next card is coming." stands there.
    await expect.poll(() => now().textContent, SOON).toContain('The next card comes here by itself');
  });
  it('ask_failed: Try again stands in the line, and asks again', async () => {
    await open('askFailed');
    await expect.poll(lineSays, SOON).toMatch(/^Asking for new questions failed\./);
    expect(lineSays()).not.toMatch(stay);
    // The end of the cards does not promise what nobody writes, nor that all is well.
    expect(now()).toHaveTextContent('New cards wait too, until this goes on.');
    expect(now()).not.toHaveTextContent('Nothing new right now.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await expect.poll(() => feedOf('askFailed').wire.problem).toBeNull();
    await expect.poll(lineSays, SOON).not.toContain('Asking for new questions failed.');
  });
  it('nothing_new is no failure: its own words, how many are still open, and the way to look again', async () => {
    await open('nothingNew');
    await expect.poll(lineSays, SOON).not.toBe('');
    const count = feedOf('nothingNew').places.filter((p) => p.state === 'open').length;
    await expect.poll(lineSays, SOON).toBe(`${count}\u00a0questions are still open on the Map.`);
    const search = await within(now()).findByRole('button', { name: 'Look for new questions' });
    expect(document.querySelector('[data-feed-run]')!.textContent?.match(/Nothing new/g)).toHaveLength(1);
    expect(now()).toHaveTextContent(/Nothing new right now\..*Look for new questions/);
    await userEvent.click(search);
    await expect.poll(() => feedOf('nothingNew').wire.problem).toBeNull();
    await expect.poll(() => search.isConnected, SOON).toBe(false);
  });
  it('nothing new gets a quiet ring and the Map in the sentence opens the questions still on it', async () => {
    await open('nothingNew');
    const map = await screen.findByRole('link', { name: 'Map' }, SOON);
    expect(map.closest('[data-feed-line]')).toHaveAttribute('data-feed-line', 'nothing');
    expect(map.closest('[data-literal]')?.textContent).toMatch(/\d+\u00a0questions are still open on the Map\.$/);
    await userEvent.click(map);
    const sheet = await screen.findByRole('dialog', { name: 'Map' }, SOON);
    expect((await within(sheet).findAllByRole('button', { name: /^Answer / }, SOON)).length).toBeGreaterThan(0);
  });
  it('a card that waits again takes the line away', async () => {
    await open('askFailed');
    await expect.poll(lineSays, SOON).toContain('Asking for new questions failed.');
    const f = feedOf('askFailed');
    f.cards.find((c) => c.kind === 'question')!.state = 'waiting';
    engineOf('askFailed')!.bump(f);
    await expect.poll(lineSays, SOON).toBe('Support desk is waiting for your answer.');
    await onCard();
  });
});
  it('nothing new with an empty Map keeps search and drops the entire line', async () => {
    await open('nothingNew');
    await screen.findByRole('link', { name: 'Map' }, SOON);
    const feed = feedOf('nothingNew');
    feed.places = feed.places.filter((p) => p.state !== 'open');
    engineOf('nothingNew')!.bump(feed);
    await expect.poll(() => document.querySelector('[data-feed-line]'), SOON).toBeNull();
    expect(within(now()).getByRole('button', { name: 'Look for new questions' })).toBeEnabled();
  });

describe('a draft that failed', () => {
  it('says why as it comes, and can be made again whatever the sentence says', async () => {
    await open('draftFailed', '/feed?sheet=made');
    expect(await text('It names a release day nobody decided. It is tried again by itself.')).toBeVisible();
    expect(screen.getByText('It names a command that is in none of your notes.')).toBeVisible();
    expect(await button('Make Your landing page again')).toBeEnabled();
    expect(await button('Make Your quick start again')).toBeEnabled();
    await userEvent.click(await button('Open Your landing page'));
    await userEvent.click(await button('Make it again'));
    await expect.poll(() => feedOf('draftFailed').jobs.some((j) => j.title === 'Your landing page')).toBe(true);
  });
});

describe('while no card is left', () => {
  it('what is open is answered on the Map: each question with its own button, and nothing of it is decided', async () => {
    await open('nothingNew');
    await expect.poll(lineSays, SOON).not.toBe('');
    const f = feedOf('nothingNew');
    await userEvent.click(within(await view('Earlier cards')).getByRole('button', { name: 'Map' }));
    const map = within(await screen.findByRole('dialog', { name: 'Map' }, SOON));
    const stillOpen = f.places.filter((p) => p.state === 'open');
    expect(stillOpen.length).toBeGreaterThan(0);
    for (const p of stillOpen) expect(await map.findByRole('button', { name: `Answer ${p.question}` })).toBeVisible();
  });
});

describe('while new questions are being written', () => {
  const COMING = 'The next card is coming.';
  const HOUR = 3_600_000;
  /** The state `running` with one card left and the next questions in work for an hour. */
  const lastCard = async (): Promise<void> => {
    const r = await open('running');
    await onCard();
    const f = feedOf('running');
    const [first] = f.cards.filter((c) => c.state === 'waiting');
    // Not skipped: small questions that were skipped come back, three on one card.
    for (const c of f.cards) if (c !== first && c.state === 'waiting') c.state = 'withdrawn';
    f.jobs = [{ kind: 'cards', title: 'New questions', made: '', since: Date.now(), until: Date.now() + HOUR }];
    engineOf('running')!.bump(f);
    r.unmount();
    dropDecks();
    await open('running');
    await expect.poll(title, SOON).toBe(FIRST);
  };
  const answer = () => userEvent.click(now().querySelector('[data-feed-answers] button')!);
  it('the page says so within a second after the press that leaves none, and Undo brings the question back', async () => {
    await lastCard();
    const at = performance.now();
    await answer();
    await expect.poll(() => now().textContent, { timeout: 1000 }).toContain(COMING);
    expect(performance.now() - at).toBeLessThan(1000);
    await userEvent.click(await button(/^Undo: /));
    await expect.poll(title, SOON).toBe(FIRST);
  });
  it('the Map opens meanwhile', async () => {
    await lastCard();
    await answer();
    await expect.poll(() => now().textContent, SOON).toContain(COMING);
    await userEvent.click(within(await view('Earlier cards')).getByRole('button', { name: 'Map' }));
    expect(await screen.findByRole('dialog', { name: 'Map' }, SOON)).toBeVisible();
  });
  /** The state `writing` with these jobs alone, and no question left to come. */
  const only = async (kind: 'draft' | 'none'): Promise<void> => {
    const r = await open('writing');
    await expect.poll(() => now().textContent, SOON).toContain(COMING);
    const f = feedOf('writing');
    f.jobs = f.jobs.filter((j) => j.kind === kind);
    f.script = [];
    engineOf('writing')!.bump(f);
    r.unmount();
    dropDecks();
    await open('writing');
  };
  it.each(['draft', 'none'] as const)('no question is being written (in work: %s): no new card is promised for now, and a new one takes the place by itself', async (kind) => {
    await only(kind);
    await expect.poll(() => now().textContent, SOON).toContain('Nothing new right now.');
    expect(screen.queryByText(COMING)).toBeNull();
    const engine = engineOf('writing')!;
    engine.finish(feedOf('writing'), { title: 'A label for the box', made: 'idea' });
    engine.bump(feedOf('writing'));
    await expect.poll(title, SOON).toBe('A label for the box');
  });
});

describe('the ways to what is made', () => {
  const madeThere = (state: string) => feedOf(state).made.filter((m) => m.state !== 'writing' && m.state !== 'rejected');
  it('an idea that was good: its draft is written, and once it is ready it comes as a card and stands under Made', async () => {
    await open('idea');
    await onCard();
    const idea = feedOf('idea').cards.find((c) => c.kind === 'idea' && c.state === 'waiting')!;
    expect(title()).toBe(idea.title);
    await press('Good idea, do it');
    const f = feedOf('idea');
    await expect.poll(() => f.jobs.some((j) => j.kind === 'draft' && j.title === idea.title), SOON).toBe(true);
    const job = f.jobs.find((j) => j.kind === 'draft')!;
    f.jobs = f.jobs.filter((j) => j !== job);
    engineOf('idea')!.finish(f, job);
    engineOf('idea')!.bump(f);
    // The draft has the title of its idea: the kind of the card tells them apart.
    const isDraft = (): boolean => onScreen()?.dataset.feedCard === 'result';
    for (let i = 0; i < 12 && !isDraft(); i++) {
      await userEvent.keyboard('{ArrowDown}');
      await new Promise((r) => { setTimeout(r, 150); });
    }
    expect(isDraft()).toBe(true);
    expect(title()).toBe(job.title);
    expect(await within(await view(/^Made/)).findByRole('button', { name: `Open ${job.title}` }, SOON)).toBeVisible();
  });
  it('the menu leads to the list, and each thing opens from there', async () => {
    await open('played');
    await onCard();
    const list = madeThere('played');
    const over = await view(/^Made/);
    for (const m of list) expect(await within(over).findByRole('button', { name: `Open ${m.title}` })).toBeVisible();
    const site = list.find((m) => m.kind === 'page')!;
    await userEvent.click(within(over).getByRole('button', { name: `Open ${site.title}` }));
    expect(await screen.findByRole('dialog', { name: site.title }, SOON)).toBeVisible();
  });
  it('a Feed that has made nothing has no entry for it', async () => {
    await open('running');
    await onCard();
    await userEvent.click(moreButton()!);
    expect(await screen.findByRole('menuitem', { name: 'Earlier cards' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: /^Made/ })).toBeNull();
  });
});

describe('the card of a finished draft', () => {
  const result = () => cardsOf('draftCard').find((c) => c.kind === 'result')!;
  const READY = 'Your landing page';
  const ready = async (opens = true): Promise<void> => {
    if (opens) await open('draftCard');
    await expect.poll(title, SOON).toBe(READY);
  };
  it('says in one line what it was made from and what is open, and the rest once somebody asks', async () => {
    await ready();
    expect(result().body).toMatch(/^Made from \d of your answers\. Still open: .+\.$/);
    expect(now()).toHaveTextContent(result().body);
    expect(now()).toHaveTextContent('Finished');
    expect(now()).not.toHaveTextContent('Ready to look at');
    const fold = within(now()).getByRole('button', { name: 'What it is made from' });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    // Each answer with its question, and that nobody compared the draft with them.
    const from = feedOf('draftCard').places.filter((p) => thing().rests_on.includes(p.id) && p.state === 'decided');
    expect(result().body).toContain(`Made from ${from.length} of`);
    const rest = now().querySelector('[data-feed-made-of]');
    for (const p of from) {
      expect(rest).toHaveTextContent(p.question);
      expect(rest).toHaveTextContent(p.value);
    }
    expect(rest).toHaveTextContent('Not checked against your decisions.');
    thing().unchecked = false;
    refreshMade();
    await expect.poll(() => rest?.textContent, SOON).not.toContain('Not checked');
    for (const name of ['Look at it', 'Looks good', 'Change it', 'Next, leave it as it is']) expect(within(now()).getByRole('button', { name })).toBeEnabled();
  });
  it('a card made before 28 December, with "Ready to look at:" in its title, shows the title of the draft all the same', async () => {
    await renderPage(page, {
      state: 'draftCard', path: '/feed', rules: [reply(routes.cards, (req) => {
        const e = engineOf('draftCard')!;
        const sent = e.cards(e.feeds[0]!.wire.id, 5, Number(req.query.since ?? 0));
        return answers.ok({ ...sent, cards: (sent.cards as { kind: string; title: string }[]).map((c) => (c.kind === 'result' ? { ...c, title: `Ready to look at: ${c.title}` } : c)) });
      })],
    });
    await ready(false);
    expect(now()).not.toHaveTextContent('Ready to look at');
    await userEvent.click(within(now()).getByRole('button', { name: 'Looks good' }));
    await expect.poll(title, SOON).not.toBe(READY);
    expect(await view('Earlier cards')).not.toHaveTextContent('Ready to look at');
  });
  const PATH = '/home/user/my-cli/landing.html';
  const thing = () => feedOf('draftCard').made.find((m) => m.id === result().made)!;
  const OUT = 'The file is out of the folder. You find the draft under Made.Open the draft';
  /** What the card says about the folder. */
  const folder = (): string => now().querySelector('[data-feed-put]')?.textContent ?? '';
  it('put in, under Made: Take out stands beside Close, and its card says where it is and asks nothing any more', async () => {
    await ready();
    await userEvent.click(await within(await view(/^Made/)).findByRole('button', { name: 'Open Your landing page' }, SOON));
    await userEvent.click(await button('Put in'));
    expect(await button('Take out')).toBeVisible();
    expect(screen.getByRole('dialog')).toHaveTextContent('Take out removes the file from the folder. The draft stays here.');
    await expect.poll(() => result().state).toBe('withdrawn');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await expect.poll(folder, SOON).toBe(`Is in ${PATH}Undo`);
    expect(now().querySelector('[data-feed-answers]')).toBeNull();
    expect(result().answer).toBeNull();
  });
  it('"Put into the folder" on the card itself: says where to before the press, then where it is, waits for the person, and Undo takes it out', async () => {
    await ready();
    await expect.poll(folder, SOON).toBe(`Put into the folderGoes to ${PATH}`);
    await press('Put into the folder');
    await expect.poll(() => thing().put_in, SOON).toMatchObject({ path: PATH });
    await expect.poll(folder, SOON).toBe(`Is in ${PATH}Undo`);
    // It asks nothing now, and does not go away by itself: Undo is on it.
    await new Promise((done) => { setTimeout(done, 2500); });
    expect(title()).toBe(READY);
    expect(now().querySelector('[data-feed-answers]')).toBeNull();
    expect(now()).not.toHaveTextContent('Put away.');
    expect(now().contains(document.activeElement)).toBe(true);
    await press('Undo: Put into the folder');
    await expect.poll(() => thing().put_in, SOON).toBeNull();
    // The agent does not bring its card back, so it takes no answer: it says where the draft is, and nothing else.
    await expect.poll(folder, SOON).toBe(OUT);
    expect(result().state).toBe('withdrawn');
    expect(now().querySelector('[data-feed-answers]')).toBeNull();
    expect(within(now()).queryByRole('button', { name: 'Put into the folder' })).toBeNull();
    expect(now()).not.toHaveTextContent('It needs no answer now.');
    // It waits for the person, longer than a card that was settled elsewhere.
    await new Promise((done) => { setTimeout(done, 2500); });
    expect(title()).toBe(READY);
    expect(folder()).toBe(OUT);
    await press('Open the draft');
    expect(await screen.findByRole('dialog', { name: READY }, SOON)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await press('Next');
    await expect.poll(title, SOON).not.toBe(READY);
  });
  it('taken out under Made: its card says the same', async () => {
    await ready();
    await press('Put into the folder');
    await expect.poll(folder, SOON).toBe(`Is in ${PATH}Undo`);
    await userEvent.click(await within(await view(/^Made/)).findByRole('button', { name: 'Open Your landing page' }, SOON));
    await userEvent.click(await button('Take out'));
    await expect.poll(() => thing().put_in, SOON).toBeNull();
    // The button under the keyboard becomes "Put in": Esc closes the window once the keyboard is on that one.
    await expect.poll(() => document.activeElement?.textContent, SOON).toBe('Put in');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await expect.poll(folder, SOON).toBe(OUT);
    expect(now().querySelector('[data-feed-answers]')).toBeNull();
  });
  it('still there after "Looks good": what one thinks of it and where it lies are two things', async () => {
    await ready();
    await press('Looks good');
    await expect.poll(title, SOON).not.toBe(READY);
    expect(thing().put_in).toBeNull();
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(READY);
    await press('Put into the folder');
    await expect.poll(folder, SOON).toBe(`Is in ${PATH}Undo`);
    // The answer still stands on the card.
    expect(now().querySelector('[data-picked]')).toHaveTextContent('Looks good');
  });
  it('another file lies there: nothing is overwritten, it says so, and leads to both texts', async () => {
    await ready();
    engineOf('draftCard')!.lying.set('landing.html', '<p>mine</p>');
    await press('Put into the folder');
    await expect.poll(() => now().textContent, SOON).toContain('Another file with this name is in the folder. Nothing was overwritten.');
    expect(thing().put_in).toBeNull();
    await userEvent.click(within(within(now()).getByRole('alert')).getByRole('button', { name: 'Look at it' }));
    expect(await screen.findByRole('dialog', { name: 'Your landing page' }, SOON)).toBeVisible();
  });
  it.each([['the page has not read it yet', false], ['the page has read it', true]])('something was decided since that may touch it, and %s: the button leads to where that is listed, and puts nothing in', async (_, isRead) => {
    await ready();
    thing().since = [{ id: 's1', place: '', question: 'Price', value: '12 €', short: '12 €' }];
    if (isRead) {
      refreshMade();
      await new Promise((done) => { setTimeout(done, 1000); });
    }
    await press('Put into the folder');
    const opened = await screen.findByRole('dialog', { name: 'Your landing page' }, SOON);
    expect(await within(opened).findByRole('button', { name: 'Put in' }, SOON)).toBeVisible();
    expect(thing().put_in).toBeNull();
  });
  it('a Feed without a folder: says so, and leads to Settings', async () => {
    await ready();
    feedOf('draftCard').wire.folder = '';
    engineOf('draftCard')!.bump(feedOf('draftCard'));
    await expect.poll(folder, SOON).toBe('This Feed has no folder. Choose one in Settings.Settings');
    expect(within(now()).queryByRole('button', { name: 'Put into the folder' })).toBeNull();
  });
  /** How the thing stands in the list of what is made. */
  const inTheList = async (name = 'Your landing page'): Promise<string> => {
    const line = (await within(await view(/^Made/)).findByRole('button', { name: `Open ${name}` })).closest('li')!.textContent ?? '';
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    return line;
  };
  it('gone past: it stays a draft, until somebody says what they think of it', async () => {
    await ready();
    await press('Next, leave it as it is');
    await expect.poll(title, SOON).not.toBe(READY);
    await expect.poll(() => inTheList(), SOON).toMatch(/draft, (waits for your answer|not looked at yet)/);
    expect(result().state).not.toBe('answered');
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(READY);
    await press('Looks good');
    await expect.poll(() => result().state, SOON).toBe('answered');
    await expect.poll(() => inTheList(), SOON).not.toMatch(/draft, /);
    // It is still a draft: nothing was put anywhere.
    expect(feedOf('draftCard').made.every((m) => m.put_in === null)).toBe(true);
  });
});

/** The page as wide as a window. */
const onWide = async (run: () => Promise<void>): Promise<void> => {
  const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
  try {
    await run();
  } finally {
    wide.mockRestore();
  }
};

describe('what is decided', () => {
  // The page counts nothing any more ("1 of 5 decided"): the Map says it for each question.
  it('stands on the Map, whole and with its question, a moment after the press', async () => {
    await open('running');
    await onCard();
    await press(/^Landing page/);
    await expect.poll(title, SOON).toBe('Which install command goes first?');
    await press(/^Homebrew/);
    await expect.poll(title, SOON).not.toBe('Which install command goes first?');
    await userEvent.click(within(await view('Earlier cards')).getByRole('button', { name: 'Map' }));
    const map = await screen.findByRole('dialog', { name: 'Map' }, SOON);
    const places = feedOf('running').places.filter((p) => p.state === 'decided');
    expect(places.map((p) => p.value)).toEqual(expect.arrayContaining(['Landing page', 'Homebrew']));
    for (const p of places) {
      await expect.poll(() => within(map).queryByRole('button', { name: `Change ${p.question}` })?.closest('li')?.textContent, SOON).toContain(p.value);
    }
    expect(document.querySelector('[data-feed-run]')).not.toHaveTextContent(/\d+ of \d+ decided/);
  });
  it('a long answer stands there whole, not in the agent’s short form', async () => {
    await open('draftCard', '/feed?sheet=map');
    const map = await screen.findByRole('dialog', { name: 'Map' }, SOON);
    const row = (await within(map).findByRole('button', { name: 'Change First line' }, SOON)).closest('li')!;
    expect(row).toHaveTextContent('One command. Your app is online.');
    expect(row).not.toHaveTextContent('…');
  });
});

describe('a stopped Feed on a wide page', () => {
  it.each([
    ['usedUp', /^Your AI service is used up until /],
    ['noPrice', /^Stopped: no price\./],
  ])('%s: Go on stands in the menu and Pause does not, also after a reload with another model chosen before it', async (state, words) => {
    const goOn = async (): Promise<HTMLElement> => {
      await userEvent.click(moreButton()!);
      const found = await screen.findByRole('menuitem', { name: 'Go on' });
      expect(screen.queryByRole('menuitem', { name: 'Pause' })).toBeNull();
      return found;
    };
    await onWide(async () => {
      const first = await open(state);
      await expect.poll(lineSays, SOON).toMatch(words);
      await goOn();
      first.unmount();
      dropDecks();
      const f = feedOf(state);
      const { models } = f.wire.settings as { models: { questions: object } };
      engineOf(state)!.patch(f.wire.id, { models: { ...models, questions: { ...models.questions, via: 'hoody-ai' } } });
      await open(state);
      // The page does not know of that change, so the line still asks for a model. The way on is there all the same.
      await expect.poll(lineSays, SOON).toMatch(words);
      await userEvent.click(await goOn());
      await expect.poll(() => f.wire.problem ?? null).toBeNull();
      await expect.poll(lineSays, SOON).toBe('Support desk is waiting for your answer.');
      await userEvent.click(moreButton()!);
      expect(await screen.findByRole('menuitem', { name: 'Pause' })).toBeVisible();
    });
  });
  it.each([['paused', 'Go on'], ['strange', 'Go on'], ['dailyLimit', 'Go on, up to 50 cents more']])('%s: the line itself lets it go on, so that stands there once', async (state, way) => {
    await onWide(async () => {
      await open(state);
      expect(await button(way)).toBeEnabled();
      expect(screen.getAllByRole('button', { name: /^Go on/ })).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    });
  });
});

describe('on a wide page', () => {
  it('a draft opens with its own words, and counts as looked at from then on; Back leads to the others', async () => {
    await onWide(async () => {
      await open('played');
      await onCard();
      const newest = [...feedOf('played').made].filter((m) => m.state === 'draft').sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]!;
      await userEvent.click(await screen.findByRole('button', { name: /^See all \d+$/ }, SOON));
      const made = await screen.findByRole('dialog', { name: 'Made' }, SOON);
      await userEvent.click(await within(made).findByRole('button', { name: `Open ${newest.title}` }, SOON));
      const draft = within(await screen.findByRole('dialog', { name: newest.title }, SOON));
      expect(await draft.findByText(/This is a short plan/, undefined, SOON)).toBeVisible();
      await expect.poll(() => newest.seen).toBe(true);
      expect(await button('Back to Made')).toBeVisible();
    });
  });
  it('a decided place stands once on the Map, with its Change', async () => {
    await onWide(async () => {
      await open('played', '/feed?sheet=map');
      const change = await screen.findAllByRole('button', { name: 'Change Where we start' }, SOON);
      expect(change).toHaveLength(1);
      await userEvent.click(change[0]!);
      expect(await screen.findByRole('textbox', { name: /Where we start/ }, SOON)).toBeVisible();
    });
  });
});

describe('where a question comes from', () => {
  it('a phrase stands as it is, a name has "From:" before it', () => {
    expect(['In orders.csv: "Lavender,7"', 'On Tuesday Ana asked', 'Über die Bestellungen'].map(saysWhere)).toEqual([true, true, true]);
    expect(['orders.csv, 140 orders', 'Orders.csv, 140 orders', '订单.csv', ''].map(saysWhere)).toEqual([false, false, false, false]);
  });
  it('the short explanation stands under the question without a tip or a second From before a phrase', async () => {
    await open('running');
    await text(FIRST);
    expect(now().querySelector('[data-feed-question] + [data-feed-reason]')).toHaveTextContent('Three people asked for one in December.');
    expect(within(now()).queryByRole('button', { name: `About ${FIRST}` })).toBeNull();
    expect(now()).toHaveTextContent('On Tuesday');
    expect(now()).not.toHaveTextContent('From: On');
  });
});

describe('an answer that is said again', () => {
  it('is the whole answer when the agent’s short form is cut: the line itself knows how much room it has', () => {
    expect(saidShort({ short: 'Sell what is left', value: 'Sell what is left, no new batch' })).toBe('Sell what is left');
    expect(saidShort({ short: 'One command. Your app is on…', value: 'One command. Your app is online.' })).toBe('One command. Your app is online.');
    expect(saidShort({ short: '', value: '8 €' })).toBe('8 €');
  });
});

describe('the line above the card says nothing that is not so', () => {
  afterEach(() => { window.dispatchEvent(new Event('online')); });
  const wishes = async (words: string): Promise<void> => {
    const sheet = within(await view('Improve this Feed'));
    await userEvent.type(await sheet.findByRole('textbox', { name: 'What should be different?' }), words);
    await userEvent.click(sheet.getByRole('button', { name: 'Use this' }));
    await expect.poll(lineSays, SOON).toContain(`Read: “${words}”.`);
  };
  it.each(['paused', 'dailyLimit', 'usedUp', 'signedOut', 'modelMissing', 'tooMany', 'nothingNew', 'askFailed'])('a wish while nothing new can be written (%s): it is kept, and nothing is promised', async (state) => {
    await open(state);
    // "5 cards are still here." is added once the cards have come.
    if (state !== 'nothingNew' && state !== 'askFailed') await onCard();
    await expect.poll(lineSays, SOON).not.toBe('');
    const stood = lineSays();
    await wishes('Ask me about parcels');
    expect(lineSays()).toContain('Your wish is kept.');
    expect(document.body).not.toHaveTextContent('New ones come in a few seconds.');
    expect(document.body).not.toHaveTextContent('New questions follow it.');
    // What stands still is said again after it.
    await expect.poll(lineSays, { timeout: 15_000 }).toBe(stood);
  }, 30_000);
  it('a wish while all goes on: new ones "in a few seconds" only while they are being written', async () => {
    await open('running');
    await onCard();
    const f = feedOf('running');
    f.jobs = [];
    f.script = [];
    engineOf('running')!.bump(f);
    await wishes('Ask me about parcels');
    await expect.poll(lineSays).toContain('New questions follow it.');
    f.jobs = [{ kind: 'cards', title: '', made: '', since: Date.now(), until: Date.now() + 60_000 }];
    engineOf('running')!.bump(f);
    await expect.poll(lineSays, SOON).toContain('New ones come in a few seconds.');
  });
  it('"Repair it" without a connection: the line says that it is kept here, and the Bot has it only once the agent took it', async () => {
    await open('notice');
    await onCard();
    window.dispatchEvent(new Event('offline'));
    await expect.poll(lineSays, SOON).toMatch(/^No connection\./);
    await press(/^Repair it/);
    await expect.poll(lineSays, SOON).toBe('No connection. Your answer is kept here and goes out later.');
    const notice = () => cardsOf('notice').find((c) => c.kind === 'notice')!;
    expect(notice().state).toBe('waiting');
    window.dispatchEvent(new Event('online'));
    await expect.poll(() => notice().answer, SOON).toMatchObject({ kind: 'repair' });
    await expect.poll(lineSays, SOON).not.toContain('No connection.');
  });
  it.each([['Repair it', 'repair'], ['Already done', 'already'], ['Never tell me this', 'never']])('"%s" on a notice: noted for a moment, and no Undo, for the agent takes nothing back there', async (name, kind) => {
    await open('notice');
    await onCard();
    await cardStands();
    // Whatever stands in the line from the press on, also for a moment.
    const said: string[] = [];
    const watch = new MutationObserver(() => { said.push(document.querySelector('[data-feed-line]')?.textContent ?? ''); });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    await press(new RegExp(`^${name}`));
    await expect.poll(() => said, SOON).toContain('Noted.');
    await expect.poll(() => cardsOf('notice').find((c) => c.kind === 'notice')!.answer, SOON).toMatchObject({ kind });
    await expect.poll(lineSays, SOON).not.toBe('Noted.');
    watch.disconnect();
    expect(said.filter((x) => x.includes('Undo'))).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });
  it('to go past "Five answers for you" leaves them on the Map, each with "Take back"', async () => {
    await open('forYou');
    await expect.poll(title, SOON).toBe('Five answers for you.');
    await press('Next');
    await expect.poll(title, SOON).not.toBe('Five answers for you.');
    await userEvent.click(within(await view('Earlier cards')).getByRole('button', { name: 'Map' }));
    const map = within(await screen.findByRole('dialog', { name: 'Map' }, SOON));
    expect((await map.findAllByRole('button', { name: /^Take back / }, SOON)).length).toBeGreaterThan(1);
  });
});

describe('a card in a language that reads from right to left', () => {
  it('the agent’s words keep their own direction: "22 this month" never becomes "this month 22"', async () => {
    await open('running');
    await text(FIRST);
    const own = [...document.querySelectorAll('[data-feed-answers] bdi')].map((x) => x.textContent);
    expect(own).toContain('22 this month');
    expect(own).toContain('Landing page');
  });
});

describe('a Feed without Bots', () => {
  it('its own name stands above the question', async () => {
    await open('noBots');
    await onCard();
    const [name] = within(now()).getAllByText('CLI launch');
    expect(name!.compareDocumentPosition(now().querySelector('[data-feed-question]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
