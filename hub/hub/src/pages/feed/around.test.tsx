// What stands around the cards: "1 needs you" in every state, one's own words, questions a day, Bots with visitors, a file
// that is there already. The sample engine (fixtures.ts) answers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime, formatTime } from '@kit';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import first from './parts/First.strings.en.json';
import { cardStands } from './testRig';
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
const FIRST = 'January is empty. Shall we start with refills?';

const start = () => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(start);

describe('an Undo the agent refuses', () => {
  it.each([
    ['needsIdea', 'idea', 'Good', 'This can no longer be taken back here.'],
    ['running', 'question', 'Refills three people asked', 'This can no longer be taken back here. You can change it on the Map.'],
  ])('in the state %s, on the card of kind "%s": only an answer sends to the Map', async (state, kind, press, says) => {
    await open(state);
    await userEvent.click(await button(press));
    await expect.poll(() => cardsOf(state).find((c) => c.kind === kind)?.state).toBe('answered');
    feedOf(state).last = null;
    await userEvent.click(await button('Undo'));
    expect(await screen.findByText(says, undefined, { timeout: 5000 })).toBeVisible();
  });
  it('a first answer makes the draft out of date that was written while its question was open', async () => {
    await open('draftCard');
    await text(/^Ready to look at: /);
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
  it('the card’s place shows its outline and says so, and nothing in it can be pressed', async () => {
    await open('needsNoCard');
    const words = await screen.findByText('Getting your cards', undefined, { timeout: 5000 });
    expect(words).toBeVisible();
    const place = document.querySelector<HTMLElement>('[data-feed-place]')!;
    expect(place).toContainElement(words);
    expect(within(place).queryAllByRole('button')).toHaveLength(0);
    expect(document.querySelector('[data-feed-card]')).toBeNull();
  });
  it('gone when the card is there, and never there without a connection', async () => {
    const r = await open('running');
    await text(FIRST);
    expect(screen.queryByText('Getting your cards')).toBeNull();
    r.unmount();
    start();
    await open('needsOffline');
    await button('1 needs you');
    expect(screen.queryByText('Getting your cards')).toBeNull();
  });
});

describe('"1 needs you"', () => {
  it.each(['needs', 'needsIdea', 'needsDraft', 'needsNotice', 'needsWriting', 'needsPaused', 'needsLimit', 'needsUsedUp', 'needsSignedOut', 'needsOffline', 'needsNoCard', 'needsNew'])('is there in the state %s', async (state) => {
    await open(state);
    expect(await button('1 needs you')).toBeVisible();
  });
  it.each(['map', 'made', 'learned', 'settings', 'improve'])('stays while %s covers the card', async (sheet) => {
    await open('needs', `/feed?sheet=${sheet}`);
    const over = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(await within(over).findByRole('button', { name: '1 needs you' })).toBeVisible();
  });
  it('stays while going back, and on the page’s own cards', async () => {
    await open('needs');
    await text(FIRST);
    await userEvent.keyboard('1{ArrowUp}');
    expect(await button('Back to the cards')).toBeVisible();
    expect(await button('1 needs you')).toBeVisible();
  });
  it('several: a menu with each name; none: no button; not readable: no number', async () => {
    const r = await open('needsMany');
    await userEvent.click(await button('4 need you'));
    expect(await screen.findByRole('menuitem', { name: /^Support desk/ })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: /^Release notes/ })).toBeVisible();
    r.unmount();
    start();
    const s = await open('running');
    await text(FIRST);
    expect(screen.queryByRole('button', { name: /needs? you|See your Bots/ })).toBeNull();
    s.unmount();
    start();
    await open('needsUnread');
    expect(await button('See your Bots')).toBeVisible();
    expect(screen.queryByRole('button', { name: /needs? you/ })).toBeNull();
  });
  it('leaving and coming back: the same card, and the words one began to type', async () => {
    const r = await open('needs');
    await text(FIRST);
    await userEvent.keyboard('1');
    await text('Which scent gets the first refill?');
    await userEvent.click(await button('In my words'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'The one from');
    r.unmount();
    await open('needs');
    expect(await text('Which scent gets the first refill?')).toBeVisible();
    expect(await screen.findByRole('textbox', { name: 'Your answer' })).toHaveValue('The one from');
  });
});

describe('in my words', () => {
  const say = async (words: string): Promise<void> => {
    await open('running');
    await text(FIRST);
    await userEvent.click(await button('In my words'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), words);
  };
  it('the exact words of the first answer are still one’s own', async () => {
    await say('Refills');
    await userEvent.click(await button('Use my words'));
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: 'Refills', choice: '' });
    // Going back shows it as said, and no answer as chosen.
    await userEvent.keyboard('{ArrowUp}');
    expect(await button('Back to the cards')).toBeVisible();
    expect(document.querySelector('[data-feed-note]')).toHaveTextContent('Refills');
    expect(document.querySelector('[data-picked]')).toBeNull();
  });
  it('a "2" in the field is text: it presses no answer, and is sent as it is', async () => {
    await say('2');
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('2');
    expect(screen.getByText(FIRST)).toBeVisible();
    expect(cardsOf('running').every((c) => c.answer === null)).toBe(true);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: '2', choice: '' });
  });
  it('spaces and signs stay as they were typed', async () => {
    await say(' Refills,  but later ');
    await userEvent.click(await button('Use my words'));
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own', text: ' Refills,  but later ' });
  });
  it('Undo brings the card back with the words in the field', async () => {
    await say('Only the twelve small ones');
    await userEvent.click(await button('Use my words'));
    await expect.poll(() => cardsOf('running')[0]?.answer).toMatchObject({ kind: 'own' });
    await userEvent.click(await button('Undo'));
    expect(await text(FIRST)).toBeVisible();
    expect(await screen.findByRole('textbox', { name: 'Your answer' })).toHaveValue('Only the twelve small ones');
  });
});

describe('writing on the Map of a wide page', () => {
  let wide: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200); });
  afterEach(() => { wide.mockRestore(); });
  const field = () => screen.findByRole('textbox', { name: 'Your answer to: Price' }, { timeout: 5000 });
  const price = () => feedOf('played').places.find((p) => p.id === 'price')?.value;
  /** Its row on the Map, not the line about the last answer beside the cards. */
  const change = async () => {
    await expect.poll(() => document.querySelector('[data-feed-right]')).not.toBeNull();
    return there(within(document.querySelector<HTMLElement>('[data-feed-right]')!).findByRole('button', { name: 'Change Price' }, { timeout: 5000 }));
  };
  const tab = async (name: RegExp) => { await userEvent.click(screen.getByRole('tab', { name })); await cardStands(); };
  const write = async (words: string): Promise<void> => {
    await open('played', '/feed?sheet=map');
    await userEvent.click(await change());
    await field();
    await userEvent.keyboard(words);
    expect(await field()).toHaveValue(words);
  };
  it('a look at another tab takes nothing: the words are in the field again, and one goes on at their end', async () => {
    await write('12 € for the small');
    await tab(/^Made/);
    expect(screen.queryByDisplayValue('12 € for the small')).toBeNull();
    await tab(/^Map/);
    expect(await field()).toHaveValue('12 € for the small');
    // The press left the keyboard on the tab; in the field again, it writes on where the words end.
    act(() => { screen.getByRole('textbox', { name: 'Your answer to: Price' }).focus(); });
    await userEvent.keyboard(' one');
    expect(await field()).toHaveValue('12 € for the small one');
    await userEvent.click(await button('Use this'));
    await expect.poll(price).toBe('12 € for the small one');
    // Saved: the Map is a list again, also after another tab.
    await expect.poll(() => screen.queryByRole('textbox', { name: 'Your answer to: Price' })).toBeNull();
    await tab(/^Made/);
    await tab(/^Map/);
    expect(await change()).toBeVisible();
  });
  it('saved while another tab is open: the Map does not ask for it again', async () => {
    await write('12 €');
    await userEvent.click(await button('Use this'));
    await tab(/^Made/);
    await expect.poll(price).toBe('12 €');
    await tab(/^Map/);
    expect(await change()).toBeVisible();
  });
  it('gone back from the question: what was written there is let go', async () => {
    await write('12 €');
    await userEvent.click(await button('Back'));
    await tab(/^Made/);
    await tab(/^Map/);
    await userEvent.click(await change());
    expect(await field()).not.toHaveValue('12 €');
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
    await text(/^Your AI service is used up until /);
    const until = Date.now() + 3 * 86_400_000;
    engineOf('usedUp')!.problem(feedOf('usedUp'), 'used_up', until);
    expect(await text(`Your AI service is used up until ${formatDateTime(until)}.`)).toBeVisible();
  });
});

describe('going back to a card that was skipped', () => {
  const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
  const answersOf = () => cardsOf('running').flatMap((c) => (c.answer ? [`${c.title}: ${c.answer.kind}`] : []));
  it('skipped last: it can be answered like the first time, and the skip is taken back', async () => {
    await open('running');
    await text(FIRST);
    await userEvent.keyboard('{ArrowDown}');
    await wait(20);
    await userEvent.keyboard('{ArrowUp}');
    expect(await text('Still open. You skipped this.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Back to the cards' })).toBeNull();
    expect(await button('Not sure')).toBeVisible();
    expect(await button('In my words')).toBeVisible();
    await userEvent.click(await button('Refills three people asked'));
    expect(await text(/^Refills\./)).toBeVisible();
    await expect.poll(answersOf).toEqual([`${FIRST}: choice`]);
  });
  it('Skip there only goes on again and sends nothing', async () => {
    await open('running');
    await text(FIRST);
    await userEvent.keyboard('{ArrowDown}{ArrowUp}');
    await text('Still open. You skipped this.');
    await userEvent.click(await button('Skip'));
    expect(await text('Which scent gets the first refill?')).toBeVisible();
    await expect.poll(answersOf).toEqual([`${FIRST}: skip`]);
  });
  it('Not sure there takes the skip back and brings a suggested answer', async () => {
    await open('running');
    await text(FIRST);
    await userEvent.keyboard('{ArrowDown}');
    await text('Skipped, still open on the Map.');
    await userEvent.keyboard('1');
    await text(/^Vanilla\./);
    await userEvent.keyboard('u');
    await text('Which scent gets the first refill?');
    await userEvent.keyboard('{ArrowDown}{ArrowUp}');
    await text('Still open. You skipped this.');
    await userEvent.click(await button('Not sure'));
    expect(await text('Looking for a suggested answer.')).toBeVisible();
    expect(await text(/^Suggested/)).toBeVisible();
    expect(screen.getByText('Which scent gets the first refill?')).toBeVisible();
  });
  it('skipped longer ago: the line, and one button that opens its place on the Map', async () => {
    await open('running');
    await text(FIRST);
    await userEvent.keyboard('{ArrowDown}');
    await cardStands();
    await userEvent.keyboard('1{ArrowUp}{ArrowUp}');
    expect(await text('Still open. You skipped this.')).toBeVisible();
    expect(await button('Back to the cards')).toBeVisible();
    await userEvent.click(await button('Answer it now'));
    expect(await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 })).toBeVisible();
    expect(await screen.findByRole('textbox', { name: /^Your answer to: / })).toBeVisible();
  });
});

describe('Take all three', () => {
  it('names and takes only what is still open, and Undo brings back exactly what stood there', async () => {
    await open('take');
    await button('Take all three');
    const e = engineOf('take')!;
    const f = feedOf('take');
    const [first, ...rest] = f.cards.find((c) => c.kind === 'take')!.items as { place: string; value: string }[];
    e.decide(f.wire.id as string, first!.place, 'My own answer');
    expect(await text('2 small questions are still open. Take the suggested answers?')).toBeVisible();
    await userEvent.click(await button('Take all'));
    const line = (): string => document.querySelector('[data-feed-note]')?.textContent ?? '';
    await expect.poll(line).toContain(`${rest.map((r) => r.value).join('; ')}.`);
    expect(line()).not.toContain(first!.value);
    const value = (id: string) => f.places.find((p) => p.id === id)!;
    await expect.poll(() => value(rest[0]!.place).state).toBe('decided');
    expect(value(first!.place).value).toBe('My own answer');
    // Every title that stands on the card from the press on: never "0 small questions", while the Undo is on its way.
    const titles = new Set<string>();
    // (A heading ties its number to the next word: no plain space stands between them.)
    const look = new MutationObserver(() => titles.add(document.querySelector('[data-feed-card="take"]')?.textContent?.match(/(\d+|Three)\ssmall questions/)?.[1] ?? ''));
    look.observe(document.body, { subtree: true, childList: true, characterData: true });
    await userEvent.click(await button('Undo'));
    await expect.poll(() => value(rest[0]!.place).state).toBe('open');
    expect(await button('Take all')).toBeVisible();
    look.disconnect();
    titles.delete('');
    expect([...titles]).toEqual(['2']);
    expect(value(first!.place)).toMatchObject({ state: 'decided', value: 'My own answer' });
    expect(await text('Taken back.')).toBeVisible();
    expect(await text('2 questions are open again.')).toBeVisible();
  });
});

describe('going back to a card whose place says something else by now', () => {
  const pressed = (): string | null => document.querySelector('[data-picked]')?.textContent ?? null;
  it('says what is decided now, and that answer stands pressed', async () => {
    await open('running');
    await text(FIRST);
    await userEvent.keyboard('1');
    await text('Which scent gets the first refill?');
    await userEvent.keyboard('1');
    await text(/^Vanilla\./);
    // Changed on another device.
    const e = engineOf('running')!;
    e.decide(feedOf('running').wire.id as string, 'start', 'A new scent');
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(await text('Decided: A new scent')).toBeVisible();
    expect(pressed()).toMatch(/^A new scent/);
    await userEvent.click(await button('Change'));
    expect(await screen.findByRole('textbox', { name: 'Your answer to: Where we start' })).toBeVisible();
  });
});

describe('a question that is answered on another device while it stands here', () => {
  it.each(['on its card', 'on the Map'])('%s: says by itself what was decided, asks no more, and Next goes on', async (where) => {
    await open('running');
    await text(FIRST);
    const [e, f] = [engineOf('running')!, feedOf('running')];
    const start_ = () => f.places.find((p) => p.id === 'start')!;
    if (where === 'on the Map') e.decide(f.wire.id as string, 'start', 'A new scent');
    else e.answer(f.wire.id as string, cardsOf('running').find((c) => c.title === FIRST)!.id, 'other-device', { kind: 'own', text: 'A new scent' });
    expect(start_()).toMatchObject({ state: 'decided', value: 'A new scent' });
    expect(await screen.findByText('Decided: A new scent', undefined, { timeout: 10_000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Not sure' })).toBeNull();
    await userEvent.click(await button('Next'));
    expect(await text('Which scent gets the first refill?')).toBeVisible();
    expect(start_()).toMatchObject({ value: 'A new scent' });
  });
});

describe('answers the agent refuses for a while',() => {
  it('the page says that they wait and go out again, and the cards go on', async () => {
    await open('refusing');
    await text(FIRST);
    await userEvent.keyboard('1');
    expect(await text('1 answer waits. It is sent again by itself.')).toBeVisible();
    expect(await text('Which scent gets the first refill?')).toBeVisible();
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
    await text(first.about);
    await userEvent.click(await button('In my words'));
    // The field stands in the place of the answers.
    expect(screen.queryByRole('button', { name: /^candle-shop/ })).toBeNull();
    const words = 'The summer party of our rowing club, with a hundred guests and a band on the lawn';
    await userEvent.type(await field(), words);
    await userEvent.click(await button('Next'));
    await rest();
    expect(made()).toEqual({ name: 'The summer party of our rowing club, with a hundred guests', goal: `${words}\nA plan for the week\nNo hurry` });
  });
  it('an empty field does not go on; Cancel brings the answers back', async () => {
    await open('none');
    await userEvent.click(await button('In my words'));
    expect(await button('Next')).toBeDisabled();
    await userEvent.type(await field(), '{Enter}');
    expect(screen.getByText('Question 1 of 3')).toBeVisible();
    await userEvent.click(await button('Cancel'));
    expect(await button(/^candle-shop/)).toBeVisible();
  });
  it('Back brings the question with what was written to it', async () => {
    await open('none');
    await userEvent.click(await button('In my words'));
    await userEvent.type(await field(), 'Our garden, before sumer');
    await userEvent.click(await button('Next'));
    await text(first.needOwn);
    await userEvent.click(await button('Back'));
    await text(first.about);
    expect(await field()).toHaveValue('Our garden, before sumer');
    await userEvent.type(await field(), '{Backspace}{Backspace}mer');
    await userEvent.click(await button('Next'));
    await rest();
    expect(made()).toEqual({ name: 'Our garden, before summer', goal: 'Our garden, before summer\nA plan for the week\nNo hurry' });
  });
  it('a second press right after the first does not answer the next question', async () => {
    await open('none');
    await button(/^candle-shop/);
    await cardStands();
    const top = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('[data-feed-answers] button')!;
    act(() => { top().click(); });
    // At once, before the next question has stood still for a moment (still.ts): nothing is waited for or looked up in between.
    act(() => { top().click(); });
    expect(screen.getByText('What do you need for candle-shop?')).toBeVisible();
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
    expect(feedOf('running').wire.name).toBe('Candle shop');
    await userEvent.tab();
    expect(await within(dialog).findByText('Saved', undefined, { timeout: 5000 })).toBeVisible();
    expect(feedOf('running').wire.name).toBe('Candles and soap');
  });
  it('an empty name comes back', async () => {
    const name = within(await sheet()).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.tab();
    expect(name).toHaveValue('Candle shop');
    expect(feedOf('running').wire.name).toBe('Candle shop');
  });
  /** Another device gives the Feed another name, and this page has read it. */
  const renamed = async (): Promise<void> => {
    act(() => { engineOf('running')!.patch(feedOf('running').wire.id, { name: 'Renamed on the phone' }); });
    await expect.poll(() => document.body.textContent?.includes('Renamed on the phone'), { timeout: 15_000 }).toBe(true);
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
    const field = within(await sheet()).getByRole('combobox', { name: 'Folder' });
    await userEvent.clear(field);
    await userEvent.type(field, '/home/user');
    await userEvent.tab();
    expect(await screen.findByText(/^“\/home\/user” was not taken\. This folder cannot be used\./, undefined, { timeout: 5000 })).toBeVisible();
    expect(field).toHaveValue('/home/user/candle-shop');
    expect(feedOf('running').wire.folder).toBe('/home/user/candle-shop');
  });
  it('a choice the agent refuses: says why at its control, and the old one is back', async () => {
    await sheet('suggested');
    // Fewer were alike by the time it is pressed.
    feedOf('suggested').match = { same: 5, of: 8 };
    await userEvent.click(within(await menu('Suggested answers')).getByRole('option', { name: 'Answer by itself' }));
    expect(await screen.findByText(/So far 5 of 8 were like yours\. It opens at 7 of 10\./, undefined, { timeout: 5000 })).toBeVisible();
    expect(await screen.findByRole('button', { name: /^On every card.*Suggested answers$/ })).toBeVisible();
    expect(feedOf('suggested').wire.settings.suggestions).toBe('every_card');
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
    const free = within(within(await menu('Small model')).getByRole('group', { name: 'Hoody AI' })).getAllByRole('option').at(-1)!;
    await userEvent.click(free);
    await expect.poll(() => models().setup, { timeout: 5000 }).toBe('own');
    expect([models().questions.via, models().work.via, models().repair, models().checks]).toEqual(['hoody-ai', 'claude-code', null, true]);
    expect(await screen.findByText('Small model: Free, by Hoody AI.', undefined, { timeout: 5000 })).toBeVisible();
    expect(screen.getByText('Model: Your Claude plan pays it.')).toBeVisible();
    expect(screen.getByText('Your notes go to two providers: Hoody AI and Claude.')).toBeVisible();
  });
  it('Automatic of another sign-in moves both rows, and one that is not signed in says so', async () => {
    await sheet();
    const list = await menu('Model');
    expect(within(within(list).getByRole('group', { name: 'ChatGPT' })).getByRole('option', { name: 'Sign in to choose its models' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(within(list).getByRole('group', { name: 'Hoody AI' })).getByRole('option', { name: /^Automatic: / }));
    await expect.poll(() => [models().setup, models().questions.via, models().work.via], { timeout: 5000 }).toEqual(['auto', 'hoody-ai', 'hoody-ai']);
  });
});

describe('questions a day', () => {
  const row = async (bot: string) => screen.findByRole('radiogroup', { name: `Questions a day from ${bot}` }, { timeout: 5000 });
  it('0, another number and no limit are shown as they are', async () => {
    await open('days', '/feed?sheet=settings');
    expect(within(await row('Support desk')).getByRole('radio', { name: 'Off' })).toBeChecked();
    // The Feed signs its own questions with its first Bot, also when that one asks none.
    expect(screen.getByText('It adds no questions of its own. The Feed\'s questions can still carry its name. It can still read this Feed.')).toBeVisible();
    expect(within(await row('Release notes')).getAllByRole('radio').map((x) => x.textContent)).toEqual(['Off', '3', '5', '10', 'No limit']);
    expect(within(await row('Release notes')).getByRole('radio', { name: '5' })).toBeChecked();
    expect(screen.getByText('1 of 5 today.')).toBeVisible();
    expect(within(await row('Scout')).getByRole('radio', { name: 'No limit' })).toBeChecked();
    // A problem a Bot notices is no card of the Feed: the line sends the reader to that Bot's conversation.
    expect(screen.getByText('Approvals always come. Problems a Bot notices are in its own conversation.')).toBeVisible();
  });
  it('No limit is sent as null', async () => {
    await open('days', '/feed?sheet=settings');
    await userEvent.click(within(await row('Support desk')).getByRole('radio', { name: 'No limit' }));
    await expect.poll(() => feedOf('days').days.get('support-desk')).toBeNull();
  });
  it('a Bot that was taken out elsewhere: says so, and the old choice is back', async () => {
    await open('days', '/feed?sheet=settings');
    const scout = await row('Scout');
    feedOf('days').wire.bots = ['support-desk', 'release-notes'];
    await userEvent.click(within(scout).getByRole('radio', { name: '3' }));
    await expect.poll(() => screen.queryByText('Scout is no longer in this Feed.') !== null || screen.queryByRole('radiogroup', { name: 'Questions a day from Scout' }) === null).toBe(true);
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
    await userEvent.click(await button('Open Your refill page'));
    await userEvent.click(await button('Put in'));
    expect(await text('The file in the folder')).toBeVisible();
    expect(screen.getByText('This draft')).toBeVisible();
    expect(screen.getByText(/Written by hand in September/)).toBeVisible();
    expect(feedOf('clash').made.every((m) => m.put_in === null)).toBe(true);
  });
  it('something was decided after the draft was ordered: one calm line, two equal buttons, and only what was listed is agreed to', async () => {
    await open('since', '/feed?sheet=made');
    const draft = () => feedOf('since').made.find((m) => m.file === 'refills.html')!;
    await userEvent.click(await button('Open Your refill page'));
    // Counted, folded, and no warning.
    const line = await button('4 more things were decided since this draft.');
    expect(line).toHaveAttribute('aria-expanded', 'false');
    const sheet = within(screen.getByRole('dialog', { name: 'Your refill page' }));
    expect(sheet.queryByRole('alert')).toBeNull();
    // Put in and Make it again look the same: neither is the main one.
    expect(sheet.getByRole('button', { name: 'Make it again' })).toBeEnabled();
    expect(sheet.getByRole('button', { name: 'Put in' }).className).toBe(sheet.getByRole('button', { name: 'Make it again' }).className);
    // All of them, whole and in the agent's order.
    await userEvent.click(line);
    const named =['Monday and Thursday', 'Leave the polish out of the parcel for now', 'Yes, in brown paper', 'Only inside the EU'].map((x) => screen.getByText(x));
    expect(named.every((x, i) => i === 0 || (named[i - 1]!.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)).toBe(true);
    expect(screen.getByText('Which packing days send refill orders?')).toBeVisible();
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
  it('the Map is full: one line, no button; an unknown reason: the agent’s sentence', async () => {
    const r = await open('tooMany');
    expect(await text('The Map is full.')).toBeVisible();
    expect(screen.getByText('No new questions are written. Your answers still count.')).toBeVisible();
    expect(await button('Skip')).toBeEnabled();
    r.unmount();
    start();
    await open('strange');
    expect(await text('The agent stopped writing.')).toBeVisible();
  });
});

describe('Not sure', () => {
  const answersOn = () => within(screen.getByRole('group', { name: 'Answers' })).getAllByRole('button');
  it('says that it looks, with every answer to press, then shows what came', async () => {
    await open('suggesting');
    await userEvent.click(await button('Not sure'));
    expect(await text('Looking for a suggested answer.')).toBeVisible();
    await expect.poll(() => cardsOf('suggesting')[0]?.suggesting).toBe(true);
    // The agent has taken it, and still looks.
    expect(screen.getByText('Looking for a suggested answer.')).toBeVisible();
    expect(screen.queryByText('No suggestion right now.')).toBeNull();
    for (const b of answersOn()) expect(b).toBeEnabled();
    // The button stays and stands pressed, before and after the answer came.
    expect(screen.getByRole('button', { name: 'Not sure' })).toHaveAttribute('aria-pressed', 'true');
    expect(await text('Suggested by Hoody AI')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Not sure' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Looking for a suggested answer.')).toBeNull();
  });
  it('a search without a result: one plain line and the same answers', async () => {
    await open('noSuggestion');
    await userEvent.click(await button('Not sure'));
    expect(await text('Looking for a suggested answer.')).toBeVisible();
    expect(await text('No suggestion right now.')).toBeVisible();
    expect(answersOn()).toHaveLength(3);
    for (const b of answersOn()) expect(b).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('nothing the person said points anywhere: one answer to start with, which says so and decides nothing', async () => {
    await open('proposed');
    await userEvent.click(await button('Not sure'));
    const choice = cardsOf('proposed')[0]!.choices[1]!.text;
    expect(await text(`Nothing you wrote points to one. You could start with “${choice}”. You can change it after the first week.`)).toBeVisible();
    expect(screen.queryByText('No suggestion right now.')).toBeNull();
    expect(answersOn().filter((b) => /Suggested by Claude Haiku 5\.5/.test(b.textContent ?? ''))).toHaveLength(1);
    for (const b of answersOn()) expect(b).toBeEnabled();
    expect(feedOf('proposed').places.find((p) => p.id === 'start')?.state).toBe('open');
  });
  it('an answer pressed meanwhile counts, and the next card has no suggestion of it', async () => {
    await open('suggesting');
    await userEvent.click(await button('Not sure'));
    await text('Looking for a suggested answer.');
    await userEvent.click(await button(/^Refills/));
    expect(await text('Which scent gets the first refill?')).toBeVisible();
    await expect.poll(() => cardsOf('suggesting')[0]?.answer).toMatchObject({ kind: 'choice', choice: 'a' });
    expect(screen.queryByText(/^Suggested|suggested answer/)).toBeNull();
  });
});

describe('the quick checks of the day are used up', () => {
  const said = /The AI checks for today are used up\. They work again at .*\. If your answers already settle a question, skip it\./;
  it('is said once, and the Feed goes on', async () => {
    await open('checksOut');
    expect(await text(said)).toBeVisible();
    const asked = (): string | null => document.querySelector('[data-feed-question]')?.textContent ?? null;
    const card = asked();
    await userEvent.click(await button('OK'));
    expect(screen.queryByText(said)).toBeNull();
    expect(asked()).toBe(card);
    await userEvent.click(await button('Skip'));
    await expect.poll(asked).not.toBe(card);
    expect(screen.queryByText(said)).toBeNull();
  });
  it('stands in Settings beside the switch', async () => {
    await open('checksOut', '/feed?sheet=settings');
    const sheet = await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
    await userEvent.click(within(sheet).getByRole('button', { name: /^More/ }));
    expect(await within(sheet).findByText(/^Free\. Where it finds no answer to suggest, .+ looks for one\. The AI checks for today are used up\. They work again at/)).toBeVisible();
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
  const toWriting = async (): Promise<void> => {
    await button('Next');
    for (let i = 0; i < 6 && !document.querySelector('[data-feed-card="own-writing"]'); i++) await userEvent.click(await button('Next'));
    expect(document.querySelector('[data-feed-card="own-writing"]')).not.toBeNull();
  };
  it('busy: the Feed asks again by itself, no button, and writing has not stopped', async () => {
    await open('busy');
    const line = await text('No new question came back. The Feed asks again by itself.');
    expect(line).toBeVisible();
    expect(line.textContent).not.toMatch(stay);
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    await toWriting();
    expect(screen.queryByText('Nothing new is written right now')).toBeNull();
    expect(screen.getByText('New ones are being written')).toBeVisible();
  });
  it('ask_failed: Start stands in the line and on the page’s own card, and asks again', async () => {
    await open('askFailed');
    const line = await text('No new question came back.');
    expect(line.textContent).not.toMatch(stay);
    await button('Next');
    const card = document.querySelector<HTMLElement>('[data-feed-card]')!;
    expect(within(card).getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(2);
    await userEvent.click(within(card).getByRole('button', { name: 'Start' }));
    await expect.poll(() => feedOf('askFailed').wire.problem).toBeNull();
    await expect.poll(() => screen.queryByText('No new question came back.')).toBeNull();
  });
  it('nothing_new is no failure: its own words, how many are still open, and the way to look again', async () => {
    await open('nothingNew');
    const line = await text(/^Nothing new to ask right now\. \d+ questions/);
    const count = feedOf('nothingNew').places.filter((p) => p.state === 'open').length;
    expect(line).toHaveTextContent(`Nothing new to ask right now. ${count} questions are still open on the Map.`);
    expect(line.textContent).not.toMatch(/fail|wrong|could not|came back/i);
    for (let i = 0; i < 8 && document.querySelector('[data-feed-question]')?.textContent !== 'Nothing new to ask right now'; i++) await userEvent.click(await button('Next'));
    const card = document.querySelector<HTMLElement>('[data-feed-card]')!;
    expect(card).toHaveTextContent('Nothing new to ask right now');
    await cardStands();
    await userEvent.click(within(card).getByRole('button', { name: 'Look for new questions' }));
    await expect.poll(() => feedOf('nothingNew').wire.problem).toBeNull();
    await expect.poll(() => screen.queryByText(/^Nothing new to ask right now/)).toBeNull();
  });
  it('a card that waits again takes the line away', async () => {
    await open('askFailed');
    await text('No new question came back.');
    const f = feedOf('askFailed');
    f.cards.find((c) => c.kind === 'question')!.state = 'waiting';
    engineOf('askFailed')!.bump(f);
    await expect.poll(() => screen.queryByText('No new question came back.')).toBeNull();
  });
});

describe('a draft that failed', () => {
  it('says why as it comes, and can be made again whatever the sentence says', async () => {
    await open('draftFailed', '/feed?sheet=made');
    expect(await text('It names a delivery day nobody decided. It is tried again by itself.')).toBeVisible();
    expect(screen.getByText('It names a tool that is in none of your notes.')).toBeVisible();
    expect(await button('Make Your refill page again')).toBeEnabled();
    expect(await button('Make How to clean the glass again')).toBeEnabled();
    await userEvent.click(await button('Open Your refill page'));
    await userEvent.click(await button('Make it again'));
    await expect.poll(() => feedOf('draftFailed').jobs.some((j) => j.title === 'Your refill page')).toBe(true);
  });
});

describe('while no card is left', () => {
  it('an open question: nobody has chosen it, and only a draft that really calls it open is named', async () => {
    const toOpen = async (): Promise<void> => {
      for (let i = 0; i < 8 && !screen.queryByText(/^Nobody has chosen this yet\./); i++) await userEvent.click(await button('Next'));
    };
    const r = await open('writing');
    await toOpen();
    // One of the sample's things has this question among the ones it leaves open.
    const f = feedOf('writing');
    const asked = document.querySelector('[data-feed-question]')!.textContent!.replace('Still open: ', '');
    const that = f.made.find((m) => m.open.includes(asked));
    expect(that).toBeDefined();
    expect(await text(/^Nobody has chosen this yet\./)).toHaveTextContent(`Nobody has chosen this yet. “${that!.title}” calls it still open.`);
    // One that does not say so is not named.
    for (const m of f.made) m.open = [];
    engineOf('writing')!.bump(f);
    r.unmount();
    dropDecks();
    await open('writing');
    await toOpen();
    expect(await text(/^Nobody has chosen this yet\./)).toHaveTextContent(/^Nobody has chosen this yet\.$/);
  });
});

describe('while new questions are being written', () => {
  const ASKING = 'New questions are being written.';
  const HOUR = 3_600_000;
  const kindNow = () => document.querySelector('[data-feed-card]')?.getAttribute('data-feed-card') ?? '';
  /** The state `running` with one card left and the next questions in work for an hour. */
  const lastCard = async (): Promise<void> => {
    const r = await open('running');
    await text(FIRST);
    const f = feedOf('running');
    const [first] = f.cards.filter((c) => c.state === 'waiting');
    for (const c of f.cards) if (c !== first && c.state === 'waiting') c.state = 'skipped';
    f.jobs = [{ kind: 'cards', title: 'New questions', made: '', since: Date.now(), until: Date.now() + HOUR }];
    engineOf('running')!.bump(f);
    r.unmount();
    dropDecks();
    await open('running');
    await text(FIRST);
    await cardStands();
  };
  it('the card says so within a second after the press that leaves none, and Undo brings the question back', async () => {
    await lastCard();
    const answer = document.querySelector<HTMLElement>('[data-feed-answers] button')!;
    const at = performance.now();
    await userEvent.click(answer);
    await expect.poll(() => document.querySelector('[data-feed-card]')?.textContent, { timeout: 1000 }).toContain(ASKING);
    expect(performance.now() - at).toBeLessThan(1000);
    expect(kindNow()).toMatch(/^own-(exists|open|whole)$/);
    await userEvent.click(await button('Undo'));
    expect(await text(FIRST)).toBeVisible();
  });
  it('the Map opens from the card meanwhile', async () => {
    await lastCard();
    await userEvent.click(document.querySelector<HTMLElement>('[data-feed-answers] button')!);
    await expect.poll(() => document.querySelector('[data-feed-card]')?.textContent).toContain(ASKING);
    await cardStands();
    await userEvent.click(await button(/^(Open the Map|Answer it on the Map)$/));
    expect(await screen.findByRole('dialog', undefined, { timeout: 5000 })).toHaveTextContent('Map');
  });
  it('every card of the page says it, whichever turn it is', async () => {
    await open('writing');
    const said = new Map<string, boolean>();
    for (let i = 0; i < 8; i++) {
      await button('Next');
      const card = document.querySelector('[data-feed-card]')!;
      said.set(kindNow(), card.textContent!.includes(kindNow() === 'own-writing' ? 'New ones are being written' : ASKING));
      await userEvent.click(await button('Next'));
      await cardStands();
    }
    expect([...said.keys()]).toEqual(expect.arrayContaining(['own-open', 'own-whole', 'own-writing']));
    expect([...said.values()].every(Boolean)).toBe(true);
  });
  it('with no further question but a draft in work, every card names the draft and none speaks of new questions', async () => {
    const r = await open('writing');
    await button('Next');
    const f = feedOf('writing');
    f.jobs = f.jobs.filter((j) => j.kind === 'draft');
    f.script = [];
    const [draft] = f.jobs;
    engineOf('writing')!.bump(f);
    r.unmount();
    dropDecks();
    await open('writing');
    const said = new Map<string, boolean>();
    for (let i = 0; i < 8; i++) {
      await button('Next');
      const card = document.querySelector('[data-feed-card]')!;
      said.set(kindNow(), card.textContent!.includes(`“${draft!.title}” is being written`));
      expect(card).not.toHaveTextContent(ASKING);
      expect(card).not.toHaveTextContent('New ones are being written');
      await userEvent.click(await button('Next'));
      await cardStands();
    }
    expect(said.has('own-writing')).toBe(true);
    expect([...said.values()].every(Boolean)).toBe(true);
  });
  it('and none says it when nothing is in work: then there is a way to look for new ones', async () => {
    const r = await open('writing');
    await button('Next');
    const f = feedOf('writing');
    f.jobs = [];
    f.script = [];
    engineOf('writing')!.bump(f);
    r.unmount();
    dropDecks();
    await open('writing');
    for (let i = 0; i < 6 && kindNow() !== 'own-writing'; i++) {
      await button('Next');
      expect(document.querySelector('[data-feed-card]')).not.toHaveTextContent(ASKING);
      await userEvent.click(await button('Next'));
      await cardStands();
    }
    expect(await text('Nothing new is written right now')).toBeVisible();
    expect(await button('Look for new questions')).toBeEnabled();
    expect(screen.queryByText('New ones are being written')).toBeNull();
    // Cards come while it stands there: it says so and leads to them, and offers no search that costs.
    const engine = engineOf('writing')!;
    engine.finish(feedOf('writing'), { title: 'A label for the box', made: 'idea' });
    engine.bump(feedOf('writing'));
    expect(await text('New cards are here')).toBeVisible();
    expect(screen.queryByText('Nothing new is written right now')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Look for new questions' })).toBeNull();
    await userEvent.click(await button('Next'));
    expect(await text('Ready to look at: A label for the box', '[data-feed-question] h2')).toBeVisible();
  });
});

describe('the line about what was pressed', () => {
  it('says that the draft is ready once it is, not that it is being written', async () => {
    await open('idea');
    await text(/./, '[data-feed-question] h2');
    const idea = feedOf('idea').cards.find((c) => c.kind === 'idea' && c.state === 'waiting')!;
    await text(idea.title, '[data-feed-question] h2');
    // On an idea the button orders nothing, so it says nothing more.
    expect(await button('Not for me')).toBeEnabled();
    await userEvent.click(await button('Good'));
    const note = () => document.querySelector('[data-feed-note]')?.textContent ?? '';
    await expect.poll(note, { timeout: 5000 }).toContain('is being written');
    const f = feedOf('idea');
    const job = f.jobs.find((j) => j.kind === 'draft')!;
    f.jobs = f.jobs.filter((j) => j !== job);
    engineOf('idea')!.finish(f, job);
    engineOf('idea')!.bump(f);
    await expect.poll(note, { timeout: 5000 }).toContain(`Ready to look at: ${job.title}`);
    expect(note()).not.toContain('is being written');
    expect(note()).toContain('Undo');
  });
});

describe('the ways to what is made', () => {
  const madeThere = (state: string) => feedOf(state).made.filter((m) => m.state !== 'writing' && m.state !== 'rejected');
  it('on a phone: how many there are stands beside the name, and opens the list', async () => {
    await open('played');
    await text(/./, '[data-feed-question] h2');
    const list = madeThere('played');
    await userEvent.click(await button(`${list.length} made`));
    const over = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    for (const m of list) expect(await within(over).findByRole('button', { name: `Open ${m.title}` })).toBeVisible();
  });
  it('on a wide page: the line above the work names the page there is, and opens it', async () => {
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
    try {
      await open('played');
      await text(/./, '[data-feed-question] h2');
      const site = madeThere('played').find((m) => m.kind === 'page')!;
      await text(`Ready to look at: ${site.title}`);
      await userEvent.click(await button(`Open ${site.title}`));
      expect(await there(screen.findByRole('heading', { name: site.title }, { timeout: 5000 }))).toBeVisible();
    } finally {
      wide.mockRestore();
    }
  });
});

describe('the card of a finished draft', () => {
  const card = () => document.querySelector<HTMLElement>('[data-feed-card="result"]')!;
  const result = () => cardsOf('draftCard').find((c) => c.kind === 'result')!;
  const READY = 'Ready to look at: Your refill page';
  it('has the agent’s words, its warning with them; the page only adds that it is a draft', async () => {
    await open('draftCard');
    await text(READY);
    expect(result().body).toMatch(/^Made from \d of your decisions: .+\. Not checked against your decisions\.$/);
    // Word for word; only a full stop that stands twice stands once ("Keep your glass. Fill it again.. Still open").
    expect(result().body).toContain('again.. Still open: ');
    expect(card()).toHaveTextContent(result().body.replace('again.. ', 'again. '));
    expect(within(card()).getByText('It stays a draft until you put it in.')).toBeVisible();
    // It orders a new version, which costs again: said on the button.
    expect(await button('Not for me You get a new version, which uses your AI service again.')).toBeEnabled();
  });
  /** What the card is once its thing lies in the folder, whether the agent took the card away already or not. */
  const lies = async (): Promise<void> => {
    await expect.poll(() => card().textContent).toContain('It is in your folder.');
    expect(card()).toHaveTextContent('Not checked against your decisions.');
    expect(card()).not.toHaveTextContent('It stays a draft');
    expect(card()).not.toHaveTextContent('This no longer needs an answer.');
    expect(within(card()).queryByText(/^(Good|Not for me|Skip)$/)).toBeNull();
    expect(within(card()).getByText('Open')).toBeVisible();
    expect(within(card()).getByText('Next')).toBeVisible();
  };
  it('put in: it says where the thing lies, takes no answer, and Take out stands beside Close', async () => {
    await open('draftCard');
    await text(READY);
    await userEvent.click(within(card()).getByRole('button', { name: 'Open' }));
    await button('Put in');
    expect(screen.getByText('Cancel')).toBeVisible();
    await userEvent.click(await button('Put in'));
    await button('Take out');
    expect(screen.queryByText('Cancel')).toBeNull();
    await lies();
    expect(result().state).toBe('withdrawn');
    await userEvent.click(screen.getByText('Close'));
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(within(card()).getByRole('button', { name: 'Next' }));
    await expect.poll(() => document.querySelector('[data-feed-card="result"]')).toBeNull();
    expect(result().answer).toBeNull();
  });
  /** How the thing stands in the list of what is made. */
  const inTheList = async (title = 'Your refill page'): Promise<string> => {
    await userEvent.click(await button(/^\d+ made$/));
    const over = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    const line = (await within(over).findByRole('button', { name: `Open ${title}` })).closest('li')!.textContent ?? '';
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    return line;
  };
  it('gone past: it stays a draft that nobody looked at, until somebody says what they think of it', async () => {
    await open('draftCard');
    await text(READY);
    await cardStands();
    await userEvent.click(within(card()).getByRole('button', { name: 'Next' }));
    await expect.poll(() => document.querySelector('[data-feed-note]')?.textContent).toContain('Skipped, it stays a draft.');
    // It stood there large beside its card; the other one nobody has opened.
    expect(await inTheList()).toContain('draft, waits for your answer');
    const other = feedOf('draftCard').made.find((m) => m.state === 'draft' && !m.seen)!;
    expect(await inTheList(other.title)).toContain('draft, not looked at yet');
    await userEvent.click(await button('Undo'));
    await text(READY);
    await cardStands();
    await userEvent.click(within(card()).getByRole('button', { name: 'Good' }));
    await expect.poll(() => document.querySelector('[data-feed-note]')?.textContent).toContain('Good. It stays a draft until you put it in.');
    expect(await inTheList()).not.toMatch(/draft, /);
  });
  it('gone past: its card comes up once more after five others, and never a third time', async () => {
    await open('draftCard');
    await text(READY);
    const { id } = result();
    const mine = () => cardsOf('draftCard').find((c) => c.id === id)!;
    /** The card of this very draft: another one can be finished meanwhile. */
    const stands = (): boolean => card()?.textContent?.includes(READY) ?? false;
    /** Of each card gone past, whether it was that one. */
    const past: boolean[] = [];
    const next = async (): Promise<void> => {
      await cardStands();
      const now = document.querySelector<HTMLElement>('[data-feed-card]')!;
      past.push(stands());
      const title = now.textContent;
      // New questions are written at once, so that others wait as long as somebody answers.
      for (const j of feedOf('draftCard').jobs) j.until = 0;
      if (now.dataset.feedCard === 'question') await userEvent.keyboard('1');
      else await userEvent.click(within(now).getByRole('button', { name: /^(Next|Skip)$/ }));
      await expect.poll(() => document.querySelector('[data-feed-card]')?.textContent).not.toBe(title);
    };
    await next();
    // The card that stands there when it is due stays: it comes behind that one.
    for (let i = 0; i < 9 && !stands(); i++) await next();
    expect(stands()).toBe(true);
    expect(mine().state).toBe('waiting');
    expect(past.length - 1).toBeGreaterThanOrEqual(5);
    expect(past.length - 1).toBeLessThanOrEqual(7);
    for (let i = 0; i < 8 && !document.querySelector('[data-feed-card^="own"]'); i++) await next();
    expect(past.filter(Boolean)).toHaveLength(2);
    expect(mine().state).toBe('skipped');
  });
  it('put in elsewhere, and its card still waits: no answer to it, by key neither', async () => {
    await open('draftCard');
    await text(READY);
    const m = feedOf('draftCard').made.find((x) => x.id === result().made)!;
    Object.assign(m, { state: 'put_in', put_in: { path: '/home/user/candle-shop/refills.html', at: new Date().toISOString() } });
    await userEvent.click(within(card()).getByRole('button', { name: 'Open' }));
    await button('Take out');
    await userEvent.click(screen.getByText('Close'));
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    await lies();
    await cardStands();
    await userEvent.keyboard('12');
    expect(card()).toHaveTextContent('It is in your folder.');
    expect(result().state).toBe('waiting');
    expect(m.state).toBe('put_in');
  });
});

/** The page as wide as a window: both frames stand there. */
const onWide = async (run: () => Promise<void>): Promise<void> => {
  const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
  try {
    await run();
  } finally {
    wide.mockRestore();
  }
};

describe('how much is decided', () => {
  /** Every "1 of 5 decided" on the page, and the line of a phone, which counts the whole Map. */
  const numbers = (where: ParentNode = document.body): string[] => [...where.textContent!.matchAll(/\d+ of \d+ decided/g)].map((x) => x[0]);
  const line = (): string => document.querySelector('[data-feed-decided]')?.textContent ?? '';
  it('stands once on a phone: in the one line below the card, which opens the Map', async () => {
    await open('running');
    await text(FIRST);
    await expect.poll(line).toMatch(/^0 of \d+ decidedMap$/);
    expect(numbers()).toHaveLength(1);
    // The question comes first, then its answers, then what is decided.
    const at = (q: string): Element => document.querySelector(q)!;
    expect(at('[data-feed-last]').compareDocumentPosition(at('[data-feed-decided]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(await button('All on the Map'));
    expect(await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 })).toBeVisible();
  });
  it('stands once on a wide page: beside the question, not on its card too', async () => {
    await onWide(async () => {
      await open('running');
      await text(FIRST);
      await expect.poll(() => numbers(document.querySelector('[data-feed-part]')!)[0]).toBe('0 of 1 decided');
      expect(numbers(document.querySelector('[data-feed-left]')!)).toEqual([]);
    });
  });
  it('is said on the card where nothing else says it', async () => {
    await open('running', '/feed?view=card');
    await text(FIRST);
    await expect.poll(() => document.querySelector('[data-feed-who]')?.textContent).toMatch(/, 0 of 1 decided$/);
  });
  it('counts every answer at once, although the card was written before it', async () => {
    await open('running');
    await text(FIRST);
    await expect.poll(line).toMatch(/^0 of \d+ decided/);
    await userEvent.click(await button(/^Refills three/));
    await text('Which scent gets the first refill?');
    // The whole Map's number, so it goes on when the next question belongs to another area.
    await expect.poll(line).toMatch(/^1 of \d+ decided/);
    await userEvent.click(await button(/^Lavender/));
    await text('What should it cost?');
    // At once, not only when the Map was read again: the answer on its way counts.
    expect(line()).toMatch(/^2 of \d+ decided/);
    await userEvent.click(await button('9 €'));
    await text('What does the refill come in?');
    // Also after two answers in a quick row.
    expect(line()).toMatch(/^3 of \d+ decided/);
  });
});

describe('a stopped Feed on a wide page', () => {
  it.each([
    ['usedUp', /^Your AI service is used up until /],
    ['noPrice', 'Stopped: no price.'],
  ])('%s: Go on stands there and Pause does not, also after a reload with another model chosen before it', async (state, words) => {
    await onWide(async () => {
      const first = await open(state);
      expect(await text(words)).toBeVisible();
      expect(await button('Go on')).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
      first.unmount();
      dropDecks();
      const f = feedOf(state);
      const { models } = f.wire.settings as { models: { questions: object } };
      engineOf(state)!.patch(f.wire.id, { models: { ...models, questions: { ...models.questions, via: 'hoody-ai' } } });
      await open(state);
      // The page does not know of that change, so the line still asks for a model. The way on is there all the same.
      expect(await text(words)).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
      await userEvent.click(await button('Go on'));
      await expect.poll(() => f.wire.problem ?? null).toBeNull();
      expect(await button('Pause')).toBeEnabled();
    });
  });
  it.each([['paused', 'Go on'], ['strange', 'Go on'], ['dailyLimit', 'Go on today']])('%s: the line itself lets it go on, so that stands there once', async (state, way) => {
    await onWide(async () => {
      await open(state);
      expect(await button(way)).toBeEnabled();
      expect(screen.getAllByRole('button', { name: /^Go on/ })).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    });
  });
});

describe('beside the question on a wide page', () => {
  it('the newest draft shows its own words without a press, and opens from there', async () => {
    await onWide(async () => {
      await open('played');
      await text(/./, '[data-feed-question] h2');
      const newest = [...feedOf('played').made].filter((m) => m.state === 'draft').sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]!;
      await expect.poll(() => document.querySelector('[data-beginning]')?.getAttribute('aria-label'), { timeout: 5000 }).toBe(newest.title);
      const draft = document.querySelector<HTMLElement>('[data-beginning]')!;
      expect(await within(draft).findByText(/This is a short plan/, undefined, { timeout: 5000 })).toBeVisible();
      // What stands on the screen counts as looked at.
      await expect.poll(() => newest.seen).toBe(true);
      await userEvent.click(within(draft).getByRole('button', { name: `Open ${newest.title}` }));
      expect(await button('Back to Made')).toBeVisible();
    });
  });
  it('no draft yet: says once what brings the first one, and shows none', async () => {
    await onWide(async () => {
      await open('running');
      await text(FIRST);
      expect(await text('Nothing is finished yet. The first draft comes after a few answers.')).toBeVisible();
      expect(document.querySelector('[data-draft]')).toBeNull();
      expect(screen.queryByText('Nothing is being made yet. Your answers start the work.')).toBeNull();
    });
  });
  it('a decided place stands once, with its Change', async () => {
    await onWide(async () => {
      await open('played');
      await text(/./, '[data-feed-question] h2');
      const change = await screen.findAllByRole('button', { name: 'Change Where we start' }, { timeout: 5000 });
      expect(change).toHaveLength(1);
      expect(document.querySelector('[data-feed-part] ~ [data-feed-part], [data-feed-right]')).toContainElement(change[0]!);
      await userEvent.click(change[0]!);
      expect(await screen.findByRole('textbox', { name: /Where we start/ }, { timeout: 5000 })).toBeVisible();
    });
  });
});

describe('the line above the card', () => {
  it('has the whole answer: only the width of the line cuts it, not the agent’s short form', async () => {
    await open('draftCard');
    await text('Ready to look at: Your refill page');
    expect(feedOf('draftCard').places.find((p) => p.id === 'line')?.value).toBe('Keep your glass. Fill it again.');
    await expect.poll(() => document.querySelector('[data-feed-note]')?.textContent).toContain('You decided: First lineKeep your glass. Fill it again.');
    expect(document.querySelector('[data-feed-note]')).not.toHaveTextContent('…');
  });
});

describe('where a question comes from', () => {
  it('a phrase stands as it is, a name has "From:" before it', () => {
    expect(['In orders.csv: "Lavender,7"', 'On Tuesday Ana asked', 'Über die Bestellungen'].map(saysWhere)).toEqual([true, true, true]);
    expect(['orders.csv, 140 orders', 'Orders.csv, 140 orders', '订单.csv', ''].map(saysWhere)).toEqual([false, false, false, false]);
  });
  it('on the card: never two words for one', async () => {
    await open('running');
    await text(FIRST);
    const card = document.querySelector('[data-feed-card]')!;
    expect(card).toHaveTextContent(/On Tuesday/);
    expect(card).not.toHaveTextContent('From: On');
  });
});

describe('the line below the card', () => {
  it('says in words that the newest answer was decided, and to which question', async () => {
    await open('played');
    await expect.poll(() => document.querySelector('[data-feed-note]')?.textContent).toMatch(/^You decided: First line\S/);
    // The question normal, the answer bold and on a line of its own.
    const bold = document.querySelector('[data-feed-note] b')!;
    expect(bold.textContent).not.toBe('');
    expect(bold.textContent).not.toContain('First line');
  });
  it('says the whole answer when the agent’s short form is cut: the line itself knows how much room it has', () => {
    expect(saidShort({ short: 'Sell what is left', value: 'Sell what is left, no new batch' })).toBe('Sell what is left');
    expect(saidShort({ short: 'Keep your glass. Fill it ag…', value: 'Keep your glass. Fill it again.' })).toBe('Keep your glass. Fill it again.');
    expect(saidShort({ short: '', value: '8 €' })).toBe('8 €');
  });
});

describe('the line above the card says nothing that is not so', () => {
  afterEach(() => { window.dispatchEvent(new Event('online')); });
  const says = (): string => document.querySelector('[data-feed-note]')?.textContent ?? '';
  const wishes = async (words: string): Promise<void> => {
    await userEvent.click(await button('Improve'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'What should be different?' }), words);
    await userEvent.click(await button('Use this'));
    await expect.poll(says).toContain(`Read: “${words}”.`);
  };
  it.each(['paused', 'dailyLimit', 'usedUp', 'signedOut', 'modelMissing', 'tooMany', 'nothingNew', 'askFailed'])('a wish while nothing new can be written (%s): it is kept, and nothing is promised', async (state) => {
    await open(state);
    await button('Improve');
    await wishes('Ask me about parcels');
    expect(says()).toContain('Your wish is kept.');
    expect(document.body).not.toHaveTextContent('New ones come in a few seconds.');
    expect(document.body).not.toHaveTextContent('New questions follow it.');
  });
  it('"Skip leaves it open" stands over a question, never over an idea: that one is gone with Skip', async () => {
    const r = await open('running');
    await text(FIRST);
    expect(document.querySelector('[data-feed-place]')).toHaveAttribute('aria-label', FIRST);
    r.unmount();
    start();
    await open('needsIdea');
    await expect.poll(() => document.querySelector('[data-feed-card]')?.getAttribute('data-feed-card')).toBe('idea');
    expect(says()).not.toContain('Skip leaves it open');
  });
  it('a wish while all goes on: new ones "in a few seconds" only while they are being written', async () => {
    await open('running');
    await text(FIRST);
    const f = feedOf('running');
    f.jobs = [];
    f.script = [];
    engineOf('running')!.bump(f);
    await wishes('Ask me about parcels');
    await expect.poll(says).toContain('New questions follow it.');
    f.jobs = [{ kind: 'cards', title: '', made: '', since: Date.now(), until: Date.now() + 60_000 }];
    engineOf('running')!.bump(f);
    await expect.poll(says, { timeout: 5000 }).toContain('New ones come in a few seconds.');
  });
  it('"Repair it" without a connection: the message is kept here, and the Bot has it only once the agent took it', async () => {
    await open('notice');
    const repair = await button('Repair it');
    window.dispatchEvent(new Event('offline'));
    await text(/^No connection\./);
    await userEvent.click(repair);
    await expect.poll(says).toContain('Kept here. It goes to the Bot when the connection is back.');
    expect(says()).not.toContain('The Bot has your message.');
    const notice = () => cardsOf('notice').find((c) => c.kind === 'notice')!;
    expect(notice().state).toBe('waiting');
    window.dispatchEvent(new Event('online'));
    await expect.poll(says, { timeout: 5000 }).toContain('The Bot has your message.');
    expect(notice().answer).toMatchObject({ kind: 'repair' });
  });
  it('to go past "Five answers for you" says what follows from it, in the agent’s words', async () => {
    await open('forYou');
    await text('Five answers for you.');
    await userEvent.click(await button('Next'));
    await expect.poll(says).toContain('Skipped. Nothing more is answered for you until you have looked.');
  });
});

describe('a card in a language with longer words, or one that reads from right to left', () => {
  // Nothing is laid out here, so the sizes are played: Skip stands on a second line until the row has asked for less, or always.
  it.each([
    ['fits', () => false, false, true],
    ['wraps until its parts are smaller', (row: Element) => !row.hasAttribute('data-tight'), true, true],
    ['wraps with smaller parts too', () => true, true, false],
  ])('the last row %s: it gives up only what keeps Skip from standing on its line, the small i last', async (_what, wraps, tight, tip) => {
    const high = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(44);
    const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function played(this: HTMLElement) { return this.hasAttribute('data-feed-next') && wraps(this.parentElement!) ? 52 : 0; });
    try {
      await open('running');
      await text(FIRST);
      const row = document.querySelector<HTMLElement>('[data-feed-last]')!;
      expect(row.hasAttribute('data-tight')).toBe(tight);
      expect(within(row).queryByRole('button', { name: /Not sure and Skip/ }) !== null).toBe(tip);
      expect(await button('Skip')).toBeVisible();
      expect(await button('In my words')).toBeVisible();
    } finally {
      high.mockRestore();
      top.mockRestore();
    }
  });
  it('the agent’s words keep their own direction: "22 this month" never becomes "this month 22"', async () => {
    await open('running');
    await text(FIRST);
    const own = [...document.querySelectorAll('[data-feed-answers] bdi')].map((x) => x.textContent);
    expect(own).toContain('22 this month');
    expect(own).toContain('Refills');
  });
});

describe('a Feed without Bots', () => {
  it('its own name stands above the question', async () => {
    await open('noBots');
    await text(FIRST);
    expect(document.querySelector('[data-feed-who]')).toHaveTextContent('Candle shop');
  });
});
