// Tests only: a clock that is turned by hand, and a device (a deck) on the sample engine over a line that can fail.
import { createDeck, type Deck, type DeckPorts, type Outgoing, type Saved, type Sent } from './deck';
import { EngineError, SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import { answeredOf, madeListOf, pageOf, placesOf, refusedOf } from './parse';
import type { Card } from './types';

export class Clock {
  t = 1_000_000;
  private due: { at: number; run: () => void }[] = [];
  now = (): number => this.t;
  later = (ms: number, run: () => void): (() => void) => {
    const row = { at: this.t + ms, run };
    this.due.push(row);
    return () => { this.due = this.due.filter((d) => d !== row); };
  };
  /** Turns the clock on and runs what is due, letting answers arrive in between. */
  async pass(ms: number): Promise<void> {
    const end = this.t + ms;
    await flush();
    for (;;) {
      const next = [...this.due].sort((a, b) => a.at - b.at)[0];
      if (!next || next.at > end) break;
      this.t = Math.max(this.t, next.at);
      this.due = this.due.filter((d) => d !== next);
      next.run();
      await flush();
    }
    this.t = end;
    await flush();
  }
}
export const flush = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/** Waits until the card on the page, when there is one, takes a press, and a Skip (still.ts). */
export async function cardStands(): Promise<void> {
  for (let i = 0; i < 200 && document.querySelector('[data-early]'); i++) await new Promise((r) => { setTimeout(r, 10); });
}

/** The card on the screen of a Feed that runs; null while there is none. */
export const onScreen = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-now] [data-feed-card]');
/** The action menu, separate from the Feed chooser. */
export const moreButton = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-feed-run] button[aria-haspopup][aria-label="More"]');

/** The one line over the cards, without its buttons; '' while there is none. */
export const lineSays = (): string => document.querySelector('[data-feed-line] [data-literal]')?.textContent ?? '';
/** What can be pressed in it. */
export const lineOffers = (): string[] => [...document.querySelectorAll('[data-feed-line] button')].map((x) => x.textContent ?? '');

/** `refused`: the agent takes nothing for now (Feeds are switched off, say), and books nothing. */
export type LineState = 'ok' | 'down' | 'answer_lost' | 'refused';

export interface Rig {
  clock: Clock;
  engine: SampleEngine;
  feed: string;
  deck: Deck;
  /** What went out, in order: "answer key-1 card_0003 choice". */
  sent: { type: string; key: string; card: string; kind: string }[];
  line: { state: LineState };
  saved: { last: Saved | null };
  news(): void;
  current(): Card;
  /** Another deck on the same engine: a second device, or this one after a reload. */
  again(saved: Saved | null, more?: Pick<DeckPorts, 'mayGo'>): Deck;
}

export function rig(o: { start?: boolean } = {}): Rig {
  const clock = new Clock();
  const engine = new SampleEngine({ now: clock.now });
  const feed = String(engine.create({ name: 'Candle shop', goal: 'Bring January to life', folder: '/home/user/shop', models: SAMPLE_MODELS.auto }).id);
  if (o.start !== false) engine.start(feed);
  const sent: Rig['sent'] = [];
  const line = { state: 'ok' as LineState };
  const saved: Rig['saved'] = { last: null };
  let keys = 0;
  const answer = (run: () => unknown): Sent => {
    try {
      const raw = run();
      if (line.state === 'answer_lost') return { ok: false, lost: true };
      const isPage = 'cards' in (raw as object);
      return isPage ? { ok: true, card: null, page: pageOf(raw) } : { ok: true, ...answeredOf(raw) };
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      return line.state === 'answer_lost' ? { ok: false, lost: true } : { ok: false, lost: false, status: e.status, code: e.code, reason: refusedOf(e).reason || refusedOf(e).state };
    }
  };
  const ports: DeckPorts = {
    now: clock.now,
    later: clock.later,
    newKey: () => `key-${++keys}`,
    send: async (out: Outgoing) => {
      sent.push({ type: out.type, key: out.key, card: out.card.id, kind: out.type === 'answer' ? out.press.kind : '' });
      if (line.state === 'down') return { ok: false, lost: true };
      if (line.state === 'refused') return { ok: false, lost: false, status: 409, code: 'feeds_off' };
      if (out.type === 'undo') return answer(() => engine.undo(feed, out.key));
      return answer(() => engine.answer(feed, out.card.id, out.key, { kind: out.press.kind, choice: out.press.choice, text: out.press.text }));
    },
    ask: async (card, key) => (line.state === 'down' ? { ok: false, lost: true } : answer(() => engine.answer(feed, card.id, key, { kind: 'unsure' }))),
    save: (s) => { saved.last = structuredClone(s); },
  };
  const deck = createDeck(ports);
  const r: Rig = {
    clock, engine, feed, deck, sent, line, saved,
    news() {
      deck.setFacts({ places: placesOf(engine.map(feed)), made: madeListOf(engine.madeList(feed)) });
      deck.receive(pageOf(engine.cards(feed, 8, deck.state().revision)));
    },
    current() {
      const s = deck.state().shown;
      if (s?.type !== 'card') throw new Error(`no card: ${JSON.stringify(s)}`);
      return s.card;
    },
    again: (s, more) => createDeck({ ...ports, ...more }, s),
  };
  if (o.start !== false) r.news();
  return r;
}

/** Presses the first answer a card takes. */
export function pressFirst(r: Rig): boolean {
  const c = r.current();
  if (c.can.includes('choice')) return r.deck.press(c.id, { kind: 'choice', choice: c.choices[0]!.id, value: c.choices[0]!.text });
  const kind = c.can.find((k) => k === 'good' || k === 'take_all' || k === 'all_fine' || k === 'quiet') ?? 'skip';
  return r.deck.press(c.id, { kind });
}
