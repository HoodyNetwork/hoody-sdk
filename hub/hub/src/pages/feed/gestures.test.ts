import { describe, expect, it } from 'vitest';
import { swipeMove, WHEEL_START, wheelMove, type Move, type WheelInput } from './gestures';
import { createNews } from './news';
import { Clock, rig } from './testRig';

/** The cards a run of wheel events moves. */
function roll(events: WheelInput[]): Move[] {
  let state = WHEEL_START;
  const out: Move[] = [];
  for (const e of events) {
    const r = wheelMove(state, e);
    state = r.state;
    if (r.move) out.push(r.move);
  }
  return out;
}
const px = (deltaY: number, t: number): WheelInput => ({ deltaY, deltaMode: 0, t });
/** A touchpad push: it grows for a moment and then rolls on for about 1.4 s, always smaller. */
const push = (from: number, top = 120): WheelInput[] => Array.from({ length: 90 }, (_, i) => px(i < 6 ? (top * (i + 1)) / 6 : Math.max(1, top * 0.94 ** (i - 5)), from + i * 16));

describe('a swipe', () => {
  it('50 flicks move 50 cards, and decide nothing', async () => {
    const r = rig();
    let moved = 0;
    for (let i = 0; i < 50; i++) {
      if (swipeMove({ dx: 4, dy: -60, ms: 90, height: 700 }) === 'on') {
        r.deck.next();
        moved++;
      }
      await r.clock.pass(300);
      r.news();
    }
    expect(moved).toBe(50);
    expect(r.deck.state().seen).toHaveLength(50);
    expect(r.deck.state().feed?.counts.decided).toBe(0);
  });

  it('counts from a quarter of the height, or quick from 48 px', () => {
    expect(swipeMove({ dx: 0, dy: -175, ms: 2000, height: 700 })).toBe('on');
    expect(swipeMove({ dx: 0, dy: -170, ms: 2000, height: 700 })).toBeNull();
    expect(swipeMove({ dx: 0, dy: 48, ms: 100, height: 700 })).toBe('back');
    expect(swipeMove({ dx: 0, dy: -47, ms: 100, height: 700 })).toBeNull();
    expect(swipeMove({ dx: 0, dy: -47, ms: 900, height: 700 })).toBeNull();
  });

  it('sideways is not ours', () => {
    expect(swipeMove({ dx: 200, dy: -100, ms: 100, height: 300 })).toBeNull();
  });
});

describe('the wheel', () => {
  it('one notch of 100 or 300 px, or three lines, moves one card', () => {
    expect(roll([px(100, 0)])).toEqual(['on']);
    expect(roll([px(300, 0)])).toEqual(['on']);
    expect(roll([px(-100, 0)])).toEqual(['back']);
    expect(roll([{ deltaY: 3, deltaMode: 1, t: 0 }])).toEqual(['on']);
  });

  it('is deaf for 450 ms, then takes the next notch', () => {
    expect(roll([px(100, 0), px(100, 200), px(100, 440)])).toHaveLength(1);
    expect(roll([px(100, 0), px(100, 460)])).toHaveLength(2);
  });

  it('a long roll of a touchpad moves one card', () => {
    expect(roll(push(0))).toEqual(['on']);
    expect(roll(push(0, 40))).toEqual(['on']);
  });

  it('a second push into the roll moves a second card', () => {
    expect(roll([...push(0).slice(0, 50), ...push(800)])).toHaveLength(2);
  });

  it('a touch of the pad moves nothing', () => {
    expect(roll([px(4, 0), px(6, 16), px(3, 32)])).toEqual([]);
  });
});

describe('waiting for news', () => {
  it('asks one question at a time, first at once and then for 25 seconds', async () => {
    const clock = new Clock();
    const asked: number[] = [];
    let open = 0;
    let most = 0;
    const news = createNews({
      now: clock.now, later: clock.later, onLost: () => undefined,
      ask: (wait) => new Promise((done) => {
        asked.push(wait);
        most = Math.max(most, ++open);
        clock.later(wait * 1000, () => { open--; done(false); });
      }),
    });
    news.run(true);
    news.run(true);
    await clock.pass(60_000);
    expect(asked).toEqual([0, 25, 25, 25]);
    expect(most).toBe(1);
    news.run(false);
    await clock.pass(60_000);
    expect(asked).toHaveLength(4);
  });

  it('waits longer after each lost answer, and an agent that never waits is not asked in a circle', async () => {
    const clock = new Clock();
    let n = 0;
    const lost = createNews({ now: clock.now, later: clock.later, onLost: () => undefined, ask: () => { n++; return Promise.reject(new Error('down')); } });
    lost.run(true);
    await clock.pass(23_500);
    expect(n).toBe(5);
    lost.stop();
    n = 0;
    const eager = createNews({ now: clock.now, later: clock.later, onLost: () => undefined, ask: () => { n++; return Promise.resolve(false); } });
    eager.run(true);
    await clock.pass(30_000);
    expect(n).toBeLessThanOrEqual(12);
    eager.stop();
  });

  it('asks without waiting after a lost answer, so that "No connection" goes as soon as the agent is there again', async () => {
    const clock = new Clock();
    const asked: number[] = [];
    let down = false;
    const news = createNews({
      now: clock.now, later: clock.later, onLost: () => undefined,
      ask: (wait) => {
        asked.push(wait);
        return down ? Promise.reject(new Error('down')) : new Promise((done) => { clock.later(wait * 1000, () => done(false)); });
      },
    });
    news.run(true);
    await clock.pass(20_000);
    down = true;
    await clock.pass(7_000);
    down = false;
    await clock.pass(3_000);
    expect(asked).toEqual([0, 25, 25, 0, 0, 25]);
    // Lost, and the person looks at another tab of the browser meanwhile.
    down = true;
    await clock.pass(25_500);
    news.run(false);
    down = false;
    news.run(true);
    expect(asked.at(-1)).toBe(0);
    news.stop();
  });

  it('keeps its longer pauses where only the question that does not wait is answered', async () => {
    const clock = new Clock();
    let n = 0;
    const news = createNews({
      now: clock.now, later: clock.later, onLost: () => undefined,
      ask: (wait) => { n++; return wait === 0 ? Promise.resolve(false) : Promise.reject(new Error('cut')); },
    });
    news.run(true);
    await clock.pass(23_500);
    expect(n).toBe(10);
    news.stop();
  });
});
