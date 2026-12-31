// Fixture data only: how the sample tells its Bot, in the shape of the engine's field sheet (`work` on the Feed). An answer waits some
// seconds, quick ones go together in one message, each has a number and a state of its own, the Bot takes one message after the other,
// and its reply is the beginning of a line in its chat. No Bot is asked: the replies are written in the story (chief/fixtures.ts).
import type { Tale, Work } from './story/fixtures';

type Wire = Record<string, unknown>;

/** How long an answer waits, counted anew with each one, and how long the first of them waits at most. */
const WAITS_MS = 4000;
const WAITS_MOST = 12_000;
const SENDING_MS = 300;
/** From the message in the chat to the Bot's turn. */
const TURN_MS = 700;
/** A reply without any work. */
const REPLY_MS = 2000;
const SENT_MOST = 10;

export interface Matter {
  item: { id: string; what: string; question: string; value: string; before: string };
  /** What the Bot does with it; null: it only replies. */
  work: Work | null;
  /** The Bot asks back instead. */
  back?: Tale;
}
interface Point extends Matter { point: number; card: string }
type State = 'sent' | 'working' | 'answered';
interface Message { id: string; message: string; at: number; began: number; ended: number; state: State; turn: string; reply: number; text: string; points: Point[]; until: number }
/** What became of one answer. `reply`: the line of the chat that says it. */
export interface Ended extends Point { reply: number }

const stateOf = (m: Message, { work, back }: Matter): string => (m.state !== 'answered' ? m.state : back ? 'question' : !work ? 'said' : work.needs ? 'not_done' : 'done');
const saysOf = ({ work, back }: Matter): string => (back ? back.title : work ? `${work.done} ${work.body}` : 'Good to know. I keep to it from here on.');

export class SampleDispatch {
  private waiting: Matter[] = [];
  private since = 0;
  private sendsAt = 0;
  private sendingUntil = 0;
  /** The oldest first. */
  private messages: Message[] = [];
  private count = 0;
  private points = 0;
  private seq = 210;

  constructor(private readonly bot: string) {}

  /** Answers from before the story, dealt with in one message then. Their cards come later (`shows`). */
  knew(all: readonly Matter[], at: number): Ended[] {
    const points = all.map((m): Point => ({ ...m, point: ++this.points, card: '' }));
    const reply = (this.seq += 2);
    this.messages.push({ id: 'd0', message: 'msg_80', at, began: at + TURN_MS, ended: at + 40_000, state: 'answered', turn: 'turn_39', reply, text: points.map(saysOf).join(' '), points, until: at });
    return points.map((p) => ({ ...p, reply }));
  }

  /** The number for something the Bot does not hear of as an answer. */
  number(): number {
    return ++this.points;
  }

  tell(m: Matter, now: number): void {
    if (this.waiting.length === 0) this.since = now;
    this.waiting.push(m);
    this.sendsAt = Math.min(now + WAITS_MS, this.since + WAITS_MOST);
  }

  /** Undo. Before it went out nothing is left of it; afterwards the Bot is told that the question is open again. */
  takeBack(id: string, now: number): void {
    if (this.waiting.some((m) => m.item.id === id)) {
      this.waiting = this.waiting.filter((m) => m.item.id !== id);
      return;
    }
    const was = this.messages.findLast((x) => x.points.some((m) => m.item.id === id))?.points.find((m) => m.item.id === id);
    if (was) this.tell({ item: { ...was.item, what: 'open', value: '', before: was.item.value }, work: null }, now);
  }

  /** The card that shows what became of this answer. */
  shows(point: number, card: string): void {
    for (const p of this.messages.flatMap((m) => m.points)) if (p.point === point) p.card = card;
  }

  /** What was due since the last look; `ended`: what became of the answers the Bot has just replied to. */
  tick(now: number, pace: number): { changed: boolean; ended: Ended[] } {
    let changed = false;
    if (this.waiting.length > 0 && this.sendingUntil === 0 && this.sendsAt <= now) {
      this.sendingUntil = now + SENDING_MS;
      changed = true;
    } else if (this.sendingUntil > 0 && this.sendingUntil <= now) {
      const n = ++this.count;
      this.messages.push({ id: `d${n}`, message: `msg_${80 + n}`, at: now, began: 0, ended: 0, state: 'sent', turn: '', reply: 0, text: '', points: this.waiting.map((m) => ({ ...m, point: ++this.points, card: '' })), until: now + TURN_MS });
      this.waiting = [];
      this.sendingUntil = 0;
      changed = true;
    }
    const working = this.messages.find((x) => x.state === 'working');
    if (working && working.until <= now) {
      const reply = (this.seq += 2);
      Object.assign(working, { state: 'answered', ended: now, reply, text: working.points.map(saysOf).join(' ').slice(0, 400) });
      return { changed: true, ended: working.points.map((p) => ({ ...p, reply })) };
    }
    const next = working ? undefined : this.messages.find((x) => x.state === 'sent' && x.until <= now);
    if (next) {
      // Several matters in one message take a little longer than the longest of them, not the sum.
      const ms = Math.max(REPLY_MS, ...next.points.map((m) => m.work?.ms ?? 0)) + 800 * (next.points.length - 1);
      Object.assign(next, { state: 'working', began: now, turn: `turn_${40 + this.messages.indexOf(next)}`, until: now + ms * pace });
      changed = true;
    }
    return { changed, ended: [] };
  }

  /** The switch is off: what has not gone out yet stays here. */
  stop(): void {
    this.waiting = [];
    this.sendingUntil = 0;
  }

  /** `standing`: the word for it while nothing goes out; '' while it does. */
  wire(standing: '' | 'paused' | 'off'): Wire {
    const iso = (t: number): string | null => (t === 0 ? null : new Date(t).toISOString());
    const isSending = this.sendingUntil > 0;
    const state = standing !== '' ? standing : isSending ? 'sending' : this.waiting.length > 0 ? 'waits' : 'idle';
    // Words about what is being made count in no number: their result comes under the number of that thing.
    const open = [...this.waiting, ...this.messages.filter((m) => m.state !== 'answered').flatMap((m) => m.points)].filter((m) => m.item.what !== 'words').length;
    return {
      state, bot: this.bot, sends_at: state === 'waits' ? new Date(this.sendsAt).toISOString() : null, trouble: '', on_the_way: open,
      waiting: this.waiting.map((m) => ({ point: 0, state: 'waits', card: '', ...m.item })),
      // The sample tells every answer to its one Bot. It says so, as an agent of today does: without the field it would be an older one.
      others: [],
      sent: this.messages.slice(-SENT_MOST).reverse().map((m) => ({
        id: m.id, message: m.message, at: iso(m.at), began_at: iso(m.began), ended_at: iso(m.ended), state: m.state, turn: m.turn, reply: m.reply, text: m.text, helps: false, why: '',
        items: m.points.map((p) => ({ point: p.point, state: stateOf(m, p), card: p.card, ...p.item })),
      })),
    };
  }
}
