// The rules of the live signal (signal.ts): what counts, when a step changes, and when nothing is asked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countriesFar } from './countriesFar';
import { NO_SIGNAL, SIGNAL_TIMES, afterSignalRound, readSignalAnswer, signalBars, signalRound, signalSlow, signalWords, watchSignal, type Signal, type SignalSample, type SignalState } from './signal';

describe('an answer', () => {
  const body = (received: unknown, sent: unknown, ip: unknown = '203.0.113.7') => ({ ip, received, sent });
  const read = (figure: number | undefined, b: unknown) => readSignalAnswer(figure, b).sample;
  it('is the figure of the browser, with the address the server saw', () => {
    expect(readSignalAnswer(50, body(1798788345.1, 1798788345.101))).toEqual({ sample: 50, ip: '203.0.113.7' });
  });
  it('a large sent - received does not lower the figure', () => {
    expect([read(50, body(100, 100.03)), read(302, body(100, 100.3)), read(50, body(100, 101)), read(50, body(100.2, 100.1))]).toEqual([50, 302, 50, 50]);
  });
  it('a missing or odd time leaves a good measurement as it is', () => {
    for (const odd of [body(undefined, undefined), body('100', 100), body(100, undefined), body(NaN, 100), { ip: '203.0.113.7' }]) expect(read(50, odd)).toBe(50);
  });
  it('without a figure or without the address it says nothing', () => {
    expect([undefined, 0, NaN, -3].map((x) => read(x, body(100, 100)))).toEqual(['busy', 'busy', 'busy', 'busy']);
    expect(readSignalAnswer(undefined, body(100, 100)).ip).toBe('203.0.113.7');
    for (const odd of [null, 'x', {}, body(100, 100, ''), body(100, 100, 7)]) expect(read(50, odd)).toBe('busy');
  });
});

describe('the words of the card', () => {
  const slow: Signal = { kind: 'step', bars: 1, ms: 230 }, calm: Signal = { kind: 'step', bars: 3, ms: 60 };
  const at = { known: true, free: true, vpn: false, same: false, far: true, buys: true };
  it('a slow free server in another country: it is far, and a plan can be nearer', () => expect(signalWords(slow, at)).toBe('far'));
  it('in the same country distance is not named and nothing is offered, on a free and on a paid server', () => {
    expect([signalWords(slow, { ...at, same: true }), signalWords(slow, { ...at, same: true, free: false })]).toEqual(['same', 'same']);
  });
  it('another country that is not far: the offer without a word about the distance', () => expect(signalWords(slow, { ...at, far: false })).toBe('offer'));
  it('nothing is offered while a country is not known, also when asking for it failed; a VPN is named all the same', () => {
    expect([signalWords(slow, { ...at, known: false }), signalWords(slow, { ...at, known: false, far: false }), signalWords(slow, { ...at, known: false, vpn: true })]).toEqual(['plain', 'plain', 'vpn']);
  });
  it('no offer with a VPN, on a paid server, or to somebody who can buy nothing here', () => {
    expect([signalWords(slow, { ...at, vpn: true, same: true }), signalWords(slow, { ...at, free: false }), signalWords(slow, { ...at, buys: false })]).toEqual(['vpn', 'plain', 'plain']);
  });
  it('says only what the figure is while it is calm', () => {
    expect([signalWords(calm, at), signalWords(calm, { ...at, same: true })]).toEqual(['plain', 'plain']);
  });
});

describe('two countries far apart', () => {
  const far = (pairs: string) => pairs.split(' ').map((p) => countriesFar(p.slice(0, 2), p.slice(2)));
  it('neighbours and countries near each other are not, also where one is vast', () => {
    const near = 'BEFR FRBE FRDE DEPL SCTZ JPHK RUNL FIRU RUCN USCA USMX INID SGMY SGID SGTH NOSE ESFR GBFR CHFR FIDE';
    expect(far(near)).toEqual(near.split(' ').map(() => false));
  });
  it('across an ocean or a continent they are', () => {
    const wide = 'SGFR FRSG SGDE USFR USSG CAFR BRFR INFR JPFR AUFR SGJP ZAFR USGB SGFI';
    expect(far(wide)).toEqual(wide.split(' ').map(() => true));
  });
  it('the same one, or one that is not known, is never far', () => {
    expect([countriesFar('FR', 'FR'), countriesFar(undefined, 'FR'), countriesFar('FR', ''), countriesFar('ZZ', 'FR')]).toEqual([false, false, false, false]);
  });
});

describe('a round', () => {
  it('is the smallest of its times', () => expect(signalRound([190, 42.4, 88])).toBe(42));
  it('is no answer where none came, and says nothing where the server asked to wait', () => {
    expect([signalRound([null, null, null]), signalRound([null, 'busy']), signalRound([null, 51, 'busy'])]).toEqual([null, 'busy', 51]);
  });
});

describe('the steps', () => {
  it.each([[30, 5], [31, 4], [50, 4], [51, 3], [80, 3], [81, 2], [180, 2], [181, 1]])('a free server at %i ms has %i bars', (ms, bars) => expect(signalBars(ms, null, true)).toBe(bars));
  it.each([[30, 5], [50, 4], [81, 3], [100, 3], [101, 2], [180, 2], [181, 1]])('a paid server at %i ms has %i bars', (ms, bars) => expect(signalBars(ms, null, false)).toBe(bars));
  it('comes back to the better only 10 ms lower, 5 ms up to 50', () => {
    expect([26, 25].map((ms) => signalBars(ms, 4, true))).toEqual([4, 5]);
    expect([46, 45].map((ms) => signalBars(ms, 3, true))).toEqual([3, 4]);
    expect([71, 70].map((ms) => signalBars(ms, 2, true))).toEqual([2, 3]);
    expect([91, 90].map((ms) => signalBars(ms, 2, false))).toEqual([2, 3]);
    expect([171, 170].map((ms) => signalBars(ms, 1, true))).toEqual([1, 2]);
  });
  it('slow is two bars and one', () => {
    expect(([5, 4, 3, 2, 1] as const).map((bars) => signalSlow({ kind: 'step', bars, ms: 1 }))).toEqual([false, false, false, true, true]);
    expect(signalSlow({ kind: 'lost' })).toBe(false);
  });
});

describe('the rounds together', () => {
  const after = (...rounds: SignalSample[]): Signal => rounds.reduce<SignalState>((s, r) => afterSignalRound(s, r, true), NO_SIGNAL).shown;
  const good = (ms: number) => ({ kind: 'step', bars: 4, ms });
  const slow = (ms: number) => ({ kind: 'step', bars: 1, ms });
  it('the first answer stands at once, a change only when the second round agrees', () => {
    expect([after(40), after(40, 44), after(40, 200), after(40, 200, 210)]).toEqual([good(40), good(44), good(40), slow(210)]);
    expect([after(40, 200, 45, 200), after(40, 200, 120)]).toEqual([good(45), good(40)]);
  });
  it('a server that never answered shows nothing, however often it fails', () => expect(after(null, null, null, null)).toEqual({ kind: 'none' }));
  it('after an answer three failed rounds are needed, and the next answer stands at once', () => {
    expect([after(40, null, null), after(40, null, null, null), after(40, null, null, 41, null), after(40, null, null, null, 200)]).toEqual([good(40), { kind: 'lost' }, good(41), slow(200)]);
  });
  it('"too many" changes nothing and counts as no failure', () => expect(after(40, null, 'busy', null, 'busy')).toEqual(good(40)));
});

describe('when it asks', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const start = (answer: () => SignalSample) => {
    const at = { seen: true };
    const shown: Signal[] = [];
    const ask = vi.fn(() => Promise.resolve(answer()));
    return { at, shown, ask, watch: watchSignal({ ask, free: true, onChange: (x) => shown.push(x), inSight: () => at.seen }) };
  };
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('one request opens the line and is not counted, three count', async () => {
    const times = [5, 90, 85, 88];
    const { ask, shown } = start(() => times.shift() ?? 85);
    await pass(0);
    expect(ask).toHaveBeenCalledTimes(4);
    expect(shown).toEqual([{ kind: 'step', bars: 2, ms: 85 }]);
  });
  it('again after five minutes, and ten seconds after a change', async () => {
    let ms = 40;
    const { ask, shown } = start(() => ms);
    await pass(0);
    ms = 200;
    await pass(SIGNAL_TIMES.every - 1);
    expect(ask).toHaveBeenCalledTimes(4);
    await pass(1);
    expect(ask).toHaveBeenCalledTimes(8);
    expect(shown).toHaveLength(1);
    await pass(SIGNAL_TIMES.again);
    expect(shown.at(-1)).toEqual({ kind: 'step', bars: 1, ms: 200 });
  });
  it('nothing while the tab is hidden; a return measures after five minutes, not before', async () => {
    const { at, ask, watch } = start(() => 40);
    await pass(0);
    at.seen = false;
    watch.sight();
    await pass(SIGNAL_TIMES.away - 1000);
    at.seen = true;
    watch.sight();
    await pass(0);
    expect(ask).toHaveBeenCalledTimes(4);
    at.seen = false;
    watch.sight();
    await pass(SIGNAL_TIMES.away * 3);
    expect(ask).toHaveBeenCalledTimes(4);
    at.seen = true;
    watch.sight();
    await pass(0);
    expect(ask).toHaveBeenCalledTimes(8);
  });
  it('a line that does not open ends the round', async () => {
    const { ask, shown } = start(() => null);
    await pass(0);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([]);
  });
  it('"too many" ends the round: no more requests until the next one is due', async () => {
    const { ask, shown } = start(() => 'busy');
    await pass(SIGNAL_TIMES.every - 1);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([]);
  });
  it('on another network the old figure goes at once, and the new line has to answer first', async () => {
    let ms: number | null = 40;
    const { ask, shown, watch } = start(() => ms);
    await pass(0);
    ms = null;
    watch.network();
    expect(shown.at(-1)).toEqual({ kind: 'none' });
    await pass(0);
    expect(ask).toHaveBeenCalledTimes(5);
    expect(shown).toHaveLength(2);
    ms = 200;
    await pass(SIGNAL_TIMES.every);
    expect(shown.at(-1)).toEqual({ kind: 'step', bars: 1, ms: 200 });
  });
  it('from another address the old figure goes at once; where it changes again within half a minute the next round waits', async () => {
    let ms = 190;
    const { at, ask, shown, watch } = start(() => ms);
    await pass(0);
    ms = 40;
    watch.moved();
    expect(shown.at(-1)).toEqual({ kind: 'none' });
    await pass(0);
    expect(shown.at(-1)).toEqual({ kind: 'step', bars: 4, ms: 40 });
    expect(ask).toHaveBeenCalledTimes(8);
    await pass(10_000);
    watch.moved();
    expect(shown.at(-1)).toEqual({ kind: 'none' });
    await pass(SIGNAL_TIMES.every / 2);
    at.seen = false;
    watch.sight();
    at.seen = true;
    watch.sight();
    await pass(SIGNAL_TIMES.every / 2 - 1);
    expect(ask).toHaveBeenCalledTimes(8);
    await pass(1);
    expect(ask).toHaveBeenCalledTimes(12);
  });
  it('after the end nothing is asked and nothing is said', async () => {
    const { ask, shown, watch } = start(() => 40);
    watch.stop();
    watch.moved();
    watch.network();
    watch.sight();
    await pass(SIGNAL_TIMES.every * 2);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([]);
  });
});
