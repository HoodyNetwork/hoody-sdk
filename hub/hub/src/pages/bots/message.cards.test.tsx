// The cards of a message on the Bot's page: what they say, that they say it only while it is true, and that they cost the page
// nothing: no request, no Tab stop.
// drawn: every case needs a made-up pointer and place on the page, which would change the cases of another Bot test file
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import type { BotView, Computer, Delegate } from './data';
import page from './page';
import { links } from './links';
import { BotNameCard, MessageFacts, MessageTimeCard, shownWords } from './parts/MessageCards';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
/** Four in the afternoon of a Saturday wherever this runs: the card says the device's own time. */
const AT = new Date(2026, 11, 26, 16, 0, 42).toISOString();
const LONG_ID = 'a1b2c3d4e5f60718293a4b5c';

const bot = (more: Partial<BotView> = {}) => ({
  key: CHIEF, id: 'chief', name: 'chief', role: 'Looks after the web shop', sessionId: 's1', sessionModel: 'anthropic/claude-sonnet-5-6', routing: 'off',
  lead: { backend: 'llm', delegatedModel: '', sessionBackend: 'llm' }, yolo: true, yoloUnapplied: { pending: 0, refused: 0 },
  gate: null, pausedAtLimit: false, turnRunning: true, queued: 0, tasksBusy: 2, ...more,
}) as unknown as BotView;
const ATLAS = { id: 'c-atlas', name: 'atlas', server: 'sg-2', placement: { display: 'Swift Otter', city: 'Singapore' }, city: 'Singapore', flag: 'SG', state: 'running', shown: 'running' } as unknown as Computer;
const TASKS = [{ title: 'Read the log', state: 'idle' }, { title: 'Fix the menu', state: 'working' }] as unknown as Delegate[];
type Known = Omit<Parameters<typeof MessageFacts>[0], 'children'>;
const known = (more: Partial<Known> = {}): Known => ({ bot: bot(), computer: ATLAS, tasks: TASKS, reached: true, ...more });

// The page's own code is read once for all cases: read inside the one that draws the page it took that case's whole time.
beforeAll(async () => {
  await import('./view');
}, 180_000);

const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const lines = () => [...card()!.querySelectorAll('p, dt, dd')].map((x) => x.textContent);
/** Marks which words the pointer rests on: the test page has no pointer and no layout. */
let under: Element | null = null;
const matches = Element.prototype.matches;
const rest = (el: Element) => {
  under = el;
  fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 10, clientY: 10 });
};
const past = () => act(() => { vi.advanceTimersByTime(500); });

beforeEach(() => {
  under = null;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) {
    return q === ':hover' ? under !== null && this.contains(under) : matches.call(this, q);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("the Bot's name at a message", () => {
  const Drawn = (k: Known) => <MessageFacts {...k}><BotNameCard name="chief"><b>chief</b></BotNameCard></MessageFacts>;
  const draw = (k: Known) => {
    vi.useFakeTimers();
    const r = render(<Drawn {...k} />);
    rest(screen.getByText('chief'));
    past();
    return r;
  };

  it('says its state, what it is for, what it works on and its computer', () => {
    draw(known());
    expect(card()).toHaveTextContent('Working');
    expect(lines()).toEqual(['chief', 'Looks after the web shop', 'Working on: Fix the menu', 'Computer', expect.stringMatching(/atlas.*Swift Otter/)]);
  });

  it('says nothing of the model, of approvals or of how long an answer took; its computer alone is pressed, by the pointer', () => {
    draw(known());
    expect(card()!.textContent).not.toMatch(/model|sonnet|ask|approv|took/i);
    expect([...card()!.querySelectorAll<HTMLElement>('a, button, [tabindex]')].map((x) => [x.tagName, x.textContent, x.tabIndex])).toEqual([['A', expect.stringMatching(/atlas$/), -1]]);
  });

  it('once the Bot cannot be reached, its work is gone from the open card; its state stays as the page head has it', () => {
    const { rerender } = draw(known());
    rerender(<Drawn {...known({ reached: false })} />);
    expect(lines()).toEqual(['chief', 'Looks after the web shop', 'Computer', expect.stringMatching(/atlas/)]);
    expect(card()).toHaveTextContent('chiefWorking');
  });

  it('an idle Bot whose tasks work or wait says so in place of Idle, as the page head does', () => {
    const waits = [{ title: 'Clean up', state: 'waiting', asks: [{ kind: 'approval' }] }, { title: 'Fix the menu', state: 'working' }] as unknown as Delegate[];
    const { rerender } = draw(known({ bot: bot({ turnRunning: false }), tasks: waits }));
    expect(card()).toHaveTextContent('1 task needs approval · 1 working');
    expect(card()).toHaveTextContent('Working on: Fix the menu');
    expect(card()).not.toHaveTextContent('Idle');
    rerender(<Drawn {...known({ bot: bot({ turnRunning: false, tasksBusy: 2 }), tasks: undefined })} />);
    expect(card()).toHaveTextContent('2 active tasks');
    rerender(<Drawn {...known({ bot: bot({ turnRunning: false, tasksBusy: 0 }), tasks: [] })} />);
    expect(card()).toHaveTextContent('Idle');
    expect(card()).not.toHaveTextContent('Working on');
  });

  it("names the server as the page head does, and never by the name addresses use", () => {
    const { rerender } = draw(known({ computer: { ...ATLAS, city: undefined } }));
    expect(lines().at(-1)).toContain('Swift Otter');
    expect(card()!.textContent).not.toContain('sg-2');
    rerender(<Drawn {...known({ computer: { ...ATLAS, city: undefined, placement: undefined } })} />);
    expect(lines().at(-1)).toMatch(/atlas$/);
    expect(card()!.textContent).not.toContain('sg-2');
  });

  it('leaves out what is not known: no role, no tasks read, no computer', () => {
    draw(known({ bot: bot({ role: '' }), tasks: undefined, computer: undefined }));
    expect(lines()).toEqual(['chief']);
  });

  it('shows no whole id and no key that stands in the role or in a task', () => {
    const key = `sk-${'abcdefghijklmnop1234'}`;
    draw(known({ bot: bot({ role: `Watches ${LONG_ID} with ${key}` }), tasks: [{ title: `Look at ${LONG_ID.toUpperCase()}`, state: 'working' }] as unknown as Delegate[] }));
    const said = card()!.textContent;
    expect(said).not.toMatch(/[a-f0-9]{24}/i);
    expect(said).not.toContain(key);
    expect(said).toContain('Watches a1b2…4b5c');
    expect(shownWords(`${LONG_ID}-${LONG_ID}`)).toBe('a1b2…4b5c-a1b2…4b5c');
  });

  it('outside the Bot\'s page (a tile, the archive) the name has no card', () => {
    vi.useFakeTimers();
    render(<BotNameCard name="chief"><b>chief</b></BotNameCard>);
    rest(screen.getByText('chief'));
    past();
    expect(card()).toBeNull();
  });
});

describe('the time at a message', () => {
  it('shows the day, the date, the seconds and the zone; a screen reader reads the full date in the line itself', () => {
    vi.useFakeTimers({ now: Date.parse(AT) + 2 * 3_600_000 });
    const { container } = render(<MessageTimeCard at={AT} />);
    const time = container.querySelector('time')!;
    expect(time.querySelector('[aria-hidden="true"]')).toHaveTextContent('2 hours ago');
    expect(time.querySelector(':scope > :not([aria-hidden])')).toHaveTextContent(/2026/);
    expect(container.querySelector('[title], button, [tabindex]'), 'no second tip and no Tab stop').toBeNull();
    rest(time);
    past();
    expect(lines()).toHaveLength(1);
    expect(card()).toHaveTextContent(/Saturday, December 26, 2026/);
    expect(card()).toHaveTextContent(/4:00:42\sPM\s\S+/); // the zone as its name or its hours: UTC, EST, GMT+5:30
  });

  it('a time that does not read has no card', () => {
    vi.useFakeTimers();
    const { container } = render(<MessageTimeCard at="" />);
    rest(container);
    past();
    expect(card()).toBeNull();
  });
});

describe('on the page itself', () => {
  it('the name and the time of a message have their cards; opening one sends no request, and no message gains a Tab stop', async () => {
    await renderPage(page, { path: links.item(CHIEF) });
    const thread = await screen.findByRole('list', { name: 'Messages' }, { timeout: 12_000 });
    const item = await waitFor(() => { const li = [...thread.querySelectorAll<HTMLElement>('li[data-seq]')].find((x) => x.dataset.chat === 'reply' && [...x.querySelectorAll('time')].some((y) => !y.closest('[data-message-copy]'))); expect(li).toBeDefined(); return li!; });
    const time = [...item.querySelectorAll('time')].find((x) => !x.closest('[data-message-copy]'))!; // in its line, not the foot's
    const byline = time.parentElement!.parentElement!.parentElement!;
    expect(byline.querySelector('bdi button, bdi a, bdi [tabindex], time button, time[tabindex]')).toBeNull();
    const sent = vi.spyOn(globalThis, 'fetch');
    rest(byline.querySelector('bdi')!.firstElementChild!);
    expect(await waitFor(() => { expect(card()).not.toBeNull(); return card()!; }, { timeout: 3000 })).toHaveTextContent(/Computer/);
    fireEvent.pointerDown(document.body, { pointerType: 'mouse' });
    expect(card()).toBeNull();
    rest(time);
    expect(await waitFor(() => { expect(card()).not.toBeNull(); return card()!; }, { timeout: 3000 })).toHaveTextContent(/\d{4}/);
    expect(sent).not.toHaveBeenCalled();
  }, 30_000);
});
