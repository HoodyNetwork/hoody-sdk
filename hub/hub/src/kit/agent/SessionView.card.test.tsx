// Vitest: a waiting approval that is taller than the transcript's visible part (a phone). The transcript stands at the card's start,
// not at its end, so the command is read before "Allow once": as the chat opens, as the card arrives, and by Show. A reader who
// moved down to the buttons, or up the transcript, is left there. A card that fits is followed at the end as before. The sizes are
// given here (jsdom draws none); in a browser: pages/bots/approve.phone.spec.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ActiveSource, ConvSnapshot, GateEntry } from './source';
import { focusCard } from './focusCard';
import { SessionView } from './SessionView';
import { openMore } from './slim/openMore.testing';
import { forgetCards } from './useLatePress';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const gateOf = (key: string): GateEntry => ({
  key, ref: { id: key, generation: 3 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'git push' } }, helper: false, addressing: false, held: null, decision: null,
} as GateEntry);

const ROOM = 300;
let room = ROOM;
/** The words above the card, and the card itself, as tall as these say. */
let above = 500;
let cardTall = 600;
/** What stays free under the last row. */
let under = 0;
const ros: { cb: () => void }[] = [];
class FakeRO { constructor(cb: () => void) { ros.push({ cb }); } observe() {} unobserve() {} disconnect() {} }
const resized = () => act(() => { ros.forEach((r) => r.cb()); });

const isLog = (el: Element) => el.getAttribute('role') === 'log';
const cardsIn = (log: Element) => Array.from(log.querySelectorAll('[data-gate-key]'));
const tops = new WeakMap<Element, number>();

beforeEach(() => {
  room = ROOM;
  above = 500;
  cardTall = 600;
  under = 0;
  ros.length = 0;
  vi.stubGlobal('ResizeObserver', FakeRO);
  // The test before left its card on this same page: here a first one is drawn, which follows none (useNextCard).
  forgetCards();
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return isLog(this) ? room : 0; });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return isLog(this) ? above + cardsIn(this).length * cardTall + (this.querySelector('[data-queued]') ? 80 : 0) + under : 0;
  });
  const max = (el: Element) => Math.max(0, el.scrollHeight - el.clientHeight);
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) { return Math.min(tops.get(this) ?? 0, max(this)); });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, v: number) { tops.set(this, Math.min(Math.max(0, v), max(this))); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (isLog(this)) return new DOMRect(0, 0, 358, room);
    const log = this.closest('[role="log"]');
    if (log && this.matches('[data-queued]')) return new DOMRect(0, log.scrollHeight - under - 80 - log.scrollTop, 358, 80);
    const card = this.closest('[data-gate-key]');
    if (log && card) {
      const top = above + cardsIn(log).indexOf(card) * cardTall - log.scrollTop;
      if (this.matches('h3')) return new DOMRect(0, top, 358, 24);
      if (this.matches('textarea, input:not([type="number"])')) return new DOMRect(0, top + cardTall - 80, 220, 40);
      if (this.matches('button[aria-keyshortcuts="Y"], button[aria-keyshortcuts="N"]')) return new DOMRect(0, top + cardTall - 140, 100, 40);
      if (this.matches('input[type="number"]')) return new DOMRect(0, top + 50, 100, 24);
      return new DOMRect(0, top, 358, this === card ? cardTall : 0);
    }
    return new DOMRect(0, 0, 0, 0);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function open(gates: GateEntry[], typing = true) {
  let s: ConvSnapshot = { facts, title: 'Deploy', gates, blocks: [{ k: 'user', key: 'u1', text: 'Deploy it', at: 1 }] } as ConvSnapshot;
  const subs = new Set<() => void>();
  const src = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, watch: () => {}, can: (a: Action) => can(a, s.facts),
    subscribe: (fn: () => void) => { subs.add(fn); return () => subs.delete(fn); },
    send: vi.fn(), stop: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: vi.fn((): number | false => 3), decide: vi.fn(async () => ({ k: 'done' as const })),
  } as unknown as ActiveSource;
  render(<SessionView source={src} size="l" typing={typing} />);
  const set = (o: Partial<ConvSnapshot>) => act(() => { s = { ...s, ...o }; subs.forEach((f) => f()); });
  return { log: screen.getByRole('log'), set, say: () => set({ blocks: [...s.blocks, { k: 'line', key: `n${s.blocks.length}`, text: 'x', tone: 'muted' }] as ConvSnapshot['blocks'] }) };
}
const start = () => above - 8;
const end = () => above + cardTall - ROOM;
const bar = () => document.querySelector('[data-needs-bar]');
const jump = () => screen.queryByRole('button', { name: 'Jump to newest' });
const queued = { k: 'user', key: 'next', text: 'Wait', at: 2, queued: true } as const;
const step = { k: 'steps', key: 'step', label: 'Read file', state: 'running', rows: [{ id: 's1', state: 'running', verb: 'Read file', summary: 'notes.txt' }] } as const;

function question(key: string, typing = false) {
  const view = open([], typing);
  act(() => view.log.focus());
  view.set({ facts: { ...facts, gate: 'question' }, gates: [{ ...gateOf(key), gate: { kind: 'question', risk: '', question: 'Which branch?' } }] });
  const card = within(view.log.querySelector<HTMLElement>('[data-gate-wrap]')!);
  return { ...view, field: card.getByRole('textbox'), heading: card.getByRole('heading') };
}

describe('the last request is decided', () => {
  const decide = async (fine: boolean) => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: fine && q === '(pointer: fine)', addEventListener() {}, removeEventListener() {} }));
    const { log, set } = open([gateOf('g1')], false);
    const lane = document.createElement('div');
    lane.setAttribute('data-composer-lane', '');
    const box = lane.appendChild(document.createElement('textarea'));
    log.parentElement!.append(lane);
    act(() => log.querySelector<HTMLElement>('[data-gate-key] button')!.focus());
    set({ gates: [] });
    await act(() => new Promise((r) => setTimeout(r, 150)));
    return { log, box };
  };
  it('the keyboard goes on to the message box', async () => {
    const { box } = await decide(true);
    expect(document.activeElement).toBe(box);
  });
  it('after a tap to the log, which opens no keyboard', async () => {
    const { log } = await decide(false);
    expect(document.activeElement).toBe(log);
  });
});

describe('a waiting card taller than the transcript', () => {
  function focusRequest(log: HTMLElement) {
    act(() => focusCard(log.querySelector<HTMLElement>('[data-gate-wrap]')!));
    expect(document.activeElement).toBe(log.querySelector('[data-ask-gate]'));
  }

  it.each([600, 380])('holds the start with focus on the request itself (height %i)', (height) => {
    cardTall = height;
    const { log } = open([gateOf('start')]);
    focusRequest(log);
    fireEvent.scroll(log);
    cardTall += 60;
    above += 48;
    resized();
    expect(log.scrollTop).toBe(start());
  });

  it('with focus on the request itself, Jump and a newly queued message both reach the newest row', () => {
    const { log, set } = open([gateOf('queue')]);
    set({ blocks: [queued] });
    const toButtons = () => {
      focusRequest(log);
      log.scrollTop = end();
      fireEvent.scroll(log);
    };
    toButtons();
    expect(jump()).not.toBeNull();
    fireEvent.click(jump()!);
    expect(log.scrollTop).toBe(log.scrollHeight - room);
    toButtons();
    const was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      if (this.matches('[data-queued]')) log.scrollTop = log.scrollHeight;
    };
    try {
      set({ blocks: [{ ...queued, key: 'another' }] });
      expect(log.scrollTop).toBe(log.scrollHeight - room);
    } finally {
      Element.prototype.scrollIntoView = was;
    }
  });

  it('the chat opens at the card\'s start, and nothing says that something is out of sight', () => {
    const { log } = open([gateOf('g1')]);
    resized();
    expect(log.scrollTop).toBe(start());
    expect(bar()).toBeNull();
    expect(jump()).toBeNull();
  });
  it('one that arrives while the reader is at the end is shown from its start', () => {
    const { log, set } = open([]);
    expect(log.scrollTop).toBe(above - ROOM);
    set({ gates: [gateOf('g1')] });
    expect(log.scrollTop).toBe(start());
  });
  it('one that arrives while the reader is up the transcript moves nothing; Show brings its start', () => {
    const { log, set } = open([]);
    log.scrollTop = 20;
    fireEvent.scroll(log);
    set({ gates: [gateOf('g1')] });
    expect(log.scrollTop).toBe(20);
    expect(bar()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(log.scrollTop).toBe(start());
    expect(bar()).toBeNull();
    expect(document.activeElement?.tagName, 'the card takes the keyboard, no button of it').not.toBe('BUTTON');
  });
  it('what draws above it later moves it along while the reader stands at its start', () => {
    const { log } = open([gateOf('g1')]);
    above = 700;
    resized();
    expect(log.scrollTop).toBe(692);
  });
  it('holds the start after a cut to a nearer end', () => {
    const { log } = open([gateOf('cut')]);
    expect(log.scrollTop).toBe(start());
    above = 20;
    expect(log.scrollTop).toBe(end());
    log.scrollTop = end();
    resized();
    expect(log.scrollTop).toBe(start());
    above = 500;
    resized();
    expect(log.scrollTop).toBe(start());
  });
  it('holds the start when the scroll event of the cut comes before the resize, as in Firefox', () => {
    const { log } = open([gateOf('cut')]);
    above = 20;
    log.scrollTop = end();
    fireEvent.scroll(log);
    above = 60; // Laid out once more before the log is told of the new size.
    resized();
    expect(log.scrollTop).toBe(start());
  });
  describe('at a new width, where browsers cut the place to ends that are gone before the log is told (Safari)', () => {
    let width = 900;
    let now = 0;
    beforeEach(() => {
      width = 900;
      now = 5000;
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return isLog(this) ? width : 0; });
      vi.spyOn(performance, 'now').mockImplementation(() => now);
    });
    it.each(['scroll', 'resize'])('holds both answers through narrower and wider layouts with %s first', (first) => {
      const { log } = open([gateOf('turn')]);
      const allow = within(log).getByRole('button', { name: /^Allow once/ });
      log.scrollTop = end() - 40;
      fireEvent.scroll(log);
      const top = allow.getBoundingClientRect().top;
      for (width of [500, 900]) {
        cardTall = width === 500 ? 760 : 600;
        for (const cut of [30, 20]) {
          log.scrollTop -= cut;
          if (first === 'scroll') fireEvent.scroll(log);
          resized();
          if (first === 'resize') fireEvent.scroll(log);
          expect(allow.getBoundingClientRect().top).toBe(top);
        }
      }
    });
    it.each(['scroll', 'resize'])('with focus on the request itself, holds the answers through steps and a new width with %s first', (first) => {
      const { log, say } = open([gateOf('wheel')]);
      focusRequest(log);
      const allow = within(log).getByRole('button', { name: /^Allow once/ });
      fireEvent.wheel(log, { deltaY: 240 });
      log.scrollTop = end() - 71;
      fireEvent.scroll(log);
      const top = allow.getBoundingClientRect().top;
      for (let i = 0; i < 2; i++) {
        above += 48;
        say();
        expect(allow.getBoundingClientRect().top).toBe(top);
      }
      width = 500;
      cardTall += 120;
      log.scrollTop -= 30;
      if (first === 'scroll') fireEvent.scroll(log);
      resized();
      if (first === 'resize') fireEvent.scroll(log);
      expect(allow.getBoundingClientRect().top).toBe(top);
    });
    it('holds the start until the log has settled, and then leaves the reader their own moves', () => {
      const { log } = open([gateOf('turn')]);
      width = 700;
      for (const off of [140, 90]) {
        log.scrollTop = start() - off; // Neither the request's start nor the log's end.
        resized();
        expect(log.scrollTop).toBe(start());
      }
      now += 400;
      log.scrollTop = start() - 140;
      fireEvent.scroll(log);
      resized();
      expect(log.scrollTop).toBe(start() - 140);
    });
    it.each(['up', 'down'])('leaves a reader who had gone %s before', (way) => {
      const { log } = open([gateOf('turn')]);
      log.scrollTop = way === 'up' ? start() - 140 : end();
      fireEvent.scroll(log);
      const at = log.scrollTop - 30;
      width = 700;
      log.scrollTop = at;
      resized();
      expect(log.scrollTop).toBe(way === 'down' ? end() : at);
    });
  });
  it('holds the start after the rows restore it', () => {
    const { log } = open([gateOf('restore')]);
    expect(log.scrollTop).toBe(start());
    above -= 120;
    log.scrollTop = start(); // The rows move the log before its scroll event.
    resized();
    above += 60;
    resized();
    expect(log.scrollTop).toBe(start());
  });
  it.each(['up', 'down'])('leaves a reader who went %s through a cut and regrowth', (way) => {
    const { log } = open([gateOf('cut')]);
    log.scrollTop = way === 'up' ? start() - 140 : end();
    fireEvent.scroll(log);
    above = 20;
    const cut = end();
    log.scrollTop = cut; // The mock getter alone would undo the cut when the log grows.
    resized();
    expect(log.scrollTop).toBe(cut);
    above = 500;
    resized();
    expect(log.scrollTop).toBe(way === 'down' ? end() : cut);
  });
  it.each(['up', 'down'])('leaves a reader who went %s as rows move', (way) => {
    const { log } = open([gateOf('restore')]);
    log.scrollTop = way === 'up' ? start() - 140 : end();
    fireEvent.scroll(log);
    const at = log.scrollTop - 120;
    above -= 120;
    log.scrollTop = at;
    resized();
    expect(log.scrollTop).toBe(at);
    above += 60;
    resized();
    expect(log.scrollTop).toBe(way === 'down' ? end() : at);
  });
  it('holds the start while both answers fit there, then holds the answers through two steps after scrolling', () => {
    cardTall = 380;
    const { log, say } = open([gateOf('start')]);
    const allow = within(log).getByRole('button', { name: /^Allow once/ });
    fireEvent.scroll(log);
    cardTall += 60;
    resized();
    expect(log.scrollTop).toBe(start());
    log.scrollTop = end();
    fireEvent.scroll(log);
    const top = allow.getBoundingClientRect().top;
    for (const height of [60, 80]) {
      above += height;
      say();
      expect(allow.getBoundingClientRect().top).toBe(top);
    }
  });
  it('counts only the step since the reader reached both answers', () => {
    const { log, say } = open([gateOf('steps')]);
    log.scrollTop = end() - 101;
    fireEvent.scroll(log);
    const before = log.scrollTop;
    for (let i = 0; i < 2; i++) { above += 50; say(); }
    expect(log.scrollTop).toBe(before);
    log.scrollTop = end() - 40;
    fireEvent.scroll(log);
    const at = log.scrollTop;
    above += 60;
    say();
    expect(log.scrollTop).toBe(at + 60);
  });
  it('lets go just above the request when it is answered elsewhere', () => {
    under = 400;
    const { log, set, say } = open([gateOf('away')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    above += 60;
    say();
    const at = start() - 4;
    log.scrollTop = at;
    fireEvent.scroll(log);
    set({ gates: [] });
    expect(log.scrollTop).toBe(at);
  });
  it('hands Deny back to the row on blur without moving it', () => {
    const { log, say } = open([gateOf('blur')]);
    const deny = within(log).getByRole('button', { name: /^Deny/ });
    log.scrollTop = end();
    fireEvent.scroll(log);
    act(() => deny.focus());
    const top = deny.getBoundingClientRect().top;
    act(() => deny.blur());
    expect(deny.getBoundingClientRect().top).toBe(top);
    above += 60;
    say();
    expect(deny.getBoundingClientRect().top).toBe(top);
  });
  it('keeps the question in view when its first field takes focus below the log', () => {
    const { log, field, heading, say } = question('arrival');
    expect(document.activeElement).toBe(field);
    expect(field.getBoundingClientRect().top).toBeGreaterThan(room);
    above += 60;
    say();
    expect(log.scrollTop).toBe(start());
    expect(heading.getBoundingClientRect().top).toBe(8);
    room = 180;
    resized();
    expect(log.scrollTop).toBe(start());
    expect(field.getBoundingClientRect().top).toBeGreaterThan(room);
  });
  it('leaves the reader where they scrolled back to the question after typing', () => {
    const { log, field, say } = question('reread');
    expect(document.activeElement).toBe(field);
    log.scrollTop = end();
    fireEvent.scroll(log);
    fireEvent.change(field, { target: { value: 'main' } });
    expect(field).toHaveValue('main');
    log.scrollTop = start();
    fireEvent.scroll(log);
    expect(field.getBoundingClientRect().top).toBeGreaterThan(room);
    const at = log.scrollTop;
    above += 60;
    say();
    expect(log.scrollTop).toBe(at);
  });
  it('remembers a visible field on focus alone before the first step', () => {
    const { log, field, say } = question('tap', true);
    log.scrollTop = end();
    fireEvent.scroll(log);
    const top = field.getBoundingClientRect().top;
    act(() => field.focus());
    expect(document.activeElement).toBe(field);
    above += 60;
    say();
    expect(field.getBoundingClientRect().top).toBe(top);
    room = 180;
    resized();
    expect(field.getBoundingClientRect().bottom).toBe(room);
  });
  it('leaves a reader who went to the buttons on their own there until another request arrives', async () => {
    const { log, set, say } = open([]);
    log.scrollTop = 20;
    fireEvent.scroll(log);
    set({ gates: [gateOf('first')] });
    const allow = within(log).getByRole('button', { name: /^Allow once/ });
    const text = document.createTextNode('Waiting');
    await act(async () => { allow.append(text); });
    above += 48;
    say();
    expect(log.scrollTop).toBe(20);
    log.scrollTop = end();
    fireEvent.scroll(log);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5_000);
    await act(async () => { text.data = 'Ready'; });
    expect(log.scrollTop).toBe(end());
    await act(async () => {
      text.replaceWith(document.createElement('span'));
      log.scrollTop -= 20;
      cardTall += 22;
    });
    fireEvent.scroll(log);
    resized();
    expect(log.scrollTop).toBe(end());
    for (let i = 0; i < 2; i++) {
      above += 48;
      say();
      expect(log.scrollTop).toBe(end());
    }
    set({ gates: [gateOf('next')] });
    expect(log.scrollTop).toBe(start());
  });
  it('a reader who moved down to the buttons is left there, whatever else changes', () => {
    const { log, say } = open([gateOf('g1')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    resized();
    say();
    expect(log.scrollTop).toBe(end());
    log.scrollTop = start() + 120;
    fireEvent.scroll(log);
    resized();
    say();
    expect(log.scrollTop).toBe(start() + 120);
    expect(jump()).toBeNull();
  });
  it('a finger that trembles on the buttons of a tall card leaves the log where it is', async () => {
    const { log } = open([gateOf('g1')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    fireEvent.touchStart(log, { touches: [{ clientX: 10, clientY: 100 }] });
    fireEvent.touchMove(log, { touches: [{ clientX: 10, clientY: 105 }] });
    await act(() => new Promise((r) => setTimeout(r, 250)));
    expect(end()).toBeGreaterThan(start());
    expect(log.scrollTop).toBe(end());
  });
  it('keeps the clamped place after writing when scroll comes before resize', () => {
    const { log } = open([gateOf('clamp')]);
    openMore();
    fireEvent.click(screen.getByRole('button', { name: 'Add a reason' }));
    const field = within(log).getByRole('textbox');
    expect(document.activeElement).toBe(field);
    log.scrollTop = end();
    fireEvent.scroll(log);
    fireEvent.change(field, { target: { value: 'Wait' } });
    act(() => field.blur());
    expect(log.scrollTop).toBe(end());
    room += 100;
    const cut = log.scrollHeight - room;
    expect(log.scrollTop).toBe(cut);
    fireEvent.scroll(log);
    expect(log.scrollTop).toBe(cut);
    resized();
    expect(log.scrollTop).toBe(cut);
  });
  it('keeps the message reached by Jump when the request arrived while reading earlier turns', () => {
    const { log, set } = open([gateOf('old')]);
    set({ blocks: [queued] });
    log.scrollTop = 20;
    fireEvent.scroll(log);
    // The same message stays below a new request, so it is only Jump that brings it back.
    set({ gates: [gateOf('new')] });
    expect(log.scrollTop).toBe(20);
    fireEvent.click(jump()!);
    const message = log.querySelector('[data-queued]')!;
    expect(message.getBoundingClientRect().bottom).toBe(room);
    set({ blocks: [step, queued] });
    expect(message.getBoundingClientRect().bottom).toBe(room);
  });
  it('keeps the message brought into view when queued while a request waits', () => {
    const { log, set } = open([]);
    log.scrollTop = 20;
    fireEvent.scroll(log);
    set({ gates: [gateOf('queue')] });
    const was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      if (this.matches('[data-queued]')) log.scrollTop = log.scrollHeight;
    };
    try {
      set({ blocks: [queued] });
      const message = log.querySelector('[data-queued]')!;
      expect(message.getBoundingClientRect().bottom).toBe(room);
      set({ blocks: [step, queued] });
      expect(message.getBoundingClientRect().bottom).toBe(room);
    } finally {
      Element.prototype.scrollIntoView = was;
    }
  });
  it('still holds the request at its start when the queued message was in view from there already', () => {
    cardTall = 210;
    under = 20;
    const { log, set } = open([gateOf('fits')]);
    set({ blocks: [queued] });
    const message = log.querySelector('[data-queued]')!;
    expect(message.getBoundingClientRect().bottom).toBeLessThanOrEqual(room);
    expect(log.scrollTop).toBe(start());
    above += 60;
    set({ blocks: [step, queued] });
    expect(log.scrollTop).toBe(start());
  });
  it('brings a clipped Allow once into view on Tab before remembering its place', async () => {
    const { log, say } = open([gateOf('tab')]);
    const allow = within(log).getByRole('button', { name: /^Allow once/ });
    log.scrollTop = end() - 120;
    fireEvent.scroll(log);
    expect(allow.getBoundingClientRect().bottom).toBe(room + 20);
    const matches = allow.matches.bind(allow);
    vi.spyOn(allow, 'matches').mockImplementation(sel => sel === ':focus-visible' || matches(sel));
    allow.scrollIntoView = vi.fn(() => { log.scrollTop += allow.getBoundingClientRect().bottom - room + 8; });
    for (let i = 0; i < 8 && document.activeElement !== allow; i++) await userEvent.tab();
    expect(document.activeElement).toBe(allow);
    expect(allow.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    expect(allow.getBoundingClientRect().bottom).toBe(room - 8);
    above += 60;
    say();
    expect(allow.getBoundingClientRect().bottom).toBe(room - 8);
  });
  it.each([1, 2])('keeps the reason and then Deny on card %i in place as steps arrive above', (count) => {
    cardTall = 120; // Both cards fit at first, so neither has a saved position.
    const { log, say, set } = open(Array.from({ length: count }, (_, i) => gateOf(`reason-${count}-${i}`)));
    const card = within(log.querySelector<HTMLElement>('[data-gate-key]:last-child')!);
    openMore(log.querySelector<HTMLElement>('[data-gate-key]:last-child')!);
    fireEvent.click(card.getByRole('button', { name: 'Add a reason' }));
    const field = card.getByRole('textbox');
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'Wait for the tests' } });
    cardTall = 600;
    const bottom = log.scrollHeight - ROOM;
    log.scrollTop = bottom;
    fireEvent.scroll(log);
    say();
    expect(document.activeElement).toBe(field);
    expect(field.closest('[data-gate-key]')?.matches('[data-gate-wrap] ~ [data-gate-key]')).toBe(count === 2);
    expect(log.scrollTop).toBe(bottom);
    resized();
    expect(log.scrollTop).toBe(bottom);
    expect(jump()).toBeNull();
    const top = field.getBoundingClientRect().top;
    for (let i = 0; i < 2; i++) {
      above += 60;
      say();
      expect(field.getBoundingClientRect().top).toBe(top);
    }
    const deny = card.getByRole('button', { name: /^Deny/ });
    act(() => deny.focus());
    const at = deny.getBoundingClientRect().top;
    above += 60;
    say();
    expect(deny.getBoundingClientRect().top).toBe(at);
    expect(log.scrollTop).toBeGreaterThan(start() + (count - 1) * cardTall);
    set({ gates: [] });
    above += 60;
    say();
    expect(log.scrollTop).toBe(above - ROOM);
  });
  it('moves only enough to show the reason in a shorter log and announces only content after the last card', () => {
    const { log, set } = open([gateOf('short'), gateOf('other')]);
    const first = within(log.querySelector<HTMLElement>('[data-gate-wrap]')!);
    openMore(log.querySelector<HTMLElement>('[data-gate-wrap]')!);
    fireEvent.click(first.getByRole('button', { name: 'Add a reason' }));
    const field = first.getByRole('textbox');
    log.scrollTop = end();
    fireEvent.scroll(log);
    room = 180;
    resized();
    expect(field.getBoundingClientRect().bottom).toBe(room);
    expect(jump()).toBeNull();
    set({ blocks: [{ k: 'user', key: 'next', text: 'Wait', at: 2, queued: true }] });
    fireEvent.scroll(log);
    expect(field.getBoundingClientRect().bottom).toBe(room);
    expect(jump()).not.toBeNull();
    log.scrollTop = log.scrollHeight - room;
    fireEvent.scroll(log);
    expect(jump()).toBeNull();
  });
  it('keeps a number field even at the exact card start and leaves that place alone on blur', () => {
    const { log, say } = open([gateOf('number')]);
    const field = document.createElement('input');
    field.type = 'number';
    log.querySelector('[data-gate-wrap]')!.append(field);
    act(() => field.focus());
    const top = field.getBoundingClientRect().top;
    above += 60;
    say();
    expect(field.getBoundingClientRect().top).toBe(top);
    expect(log.scrollTop).toBe(start());
    field.blur();
    const at = log.scrollTop;
    above += 60;
    say();
    expect(log.scrollTop).toBe(at);
  });
  it('once it is decided the transcript follows its end again', () => {
    const { log, set } = open([gateOf('g1')]);
    set({ gates: [] });
    expect(log.scrollTop).toBe(above - ROOM);
    above = 900;
    resized();
    expect(log.scrollTop).toBe(900 - ROOM);
  });
  it('another card in its place is shown from its own start', () => {
    const { log, set } = open([gateOf('g1')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    set({ gates: [gateOf('g2')] });
    expect(log.scrollTop).toBe(start());
  });
});

describe('a waiting card that fits', () => {
  it('follows the end while writing until the keyboard takes the room', () => {
    cardTall = 200;
    const { log, say } = open([gateOf('fit')]);
    openMore();
    fireEvent.click(screen.getByRole('button', { name: 'Add a reason' }));
    const field = within(log).getByRole('textbox');
    above += 60;
    say();
    expect(log.scrollTop).toBe(end());
    room = 100;
    resized();
    expect(field.getBoundingClientRect().bottom).toBe(room);
  });
  it('is shown whole at the transcript\'s end, as before', () => {
    cardTall = 200;
    const { log } = open([gateOf('g1')]);
    resized();
    expect(log.scrollTop).toBe(end());
    expect(bar()).toBeNull();
  });
});
