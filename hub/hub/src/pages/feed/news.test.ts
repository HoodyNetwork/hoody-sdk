import { describe, expect, it } from 'vitest';
import { createNews } from './news';
import { Clock } from './testRig';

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
