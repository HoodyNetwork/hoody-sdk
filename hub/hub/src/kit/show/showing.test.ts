// Vitest: the plain parts under Show.tsx, each without a page: the steps (showing.ts), the pixels of a black box and of a cut
// (pixels.ts), a picture made to fit (fit.ts), what the browser's answers mean and what it is asked (screen.ts), the list of ways.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PICTURE_BYTES, fit, type Paint } from './fit';
import { applyEdits, blackOut, cutOut, wholeBox, type Pixels } from './pixels';
import { firstBox, nudged } from './PictureEditor';
import { abilityOf, browserFacts, browserScreen, pickOptions, refusedOf, screenError, systemOf, whyOf, type Shot } from './screen';
import { Showing, stamp } from './showing';
import { WAYS, waysFor } from './ways';
import strings from './Show.strings.en.json';

/** A picture in which every pixel says where it was: red is its column, green its row. */
const map = (width: number, height: number): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([i % width, Math.floor(i / width), 200, 255], i * 4);
  return { width, height, data };
};
const at = (p: Pixels, x: number, y: number): number[] => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
/** A browser whose files weigh what the test says for each picture and quality (none: PNG). */
const painter = (weigh: (p: Pixels, q?: number) => number) => {
  const made: { p: Pixels; q: number | undefined }[] = [];
  const paint: Paint = {
    encode: async (p, q) => { made.push({ p, q }); return { size: weigh(p, q), type: q === undefined ? 'image/png' : 'image/jpeg' } as Blob; },
    scale: (_p, width, height) => ({ width, height, data: new Uint8ClampedArray(0) }),
  };
  return { made, paint };
};

describe('the steps of one picture', () => {
  type Answer = { ok: (s: Shot) => void; no: (e: unknown) => void; signal: AbortSignal };
  function world(weigh: (p: Pixels, q?: number) => number = () => 1000) {
    const asked: Answer[] = [], added: File[][] = [];
    const { made, paint } = painter(weigh);
    const back = vi.fn();
    const show = new Showing({
      port: { paint, takePicture: (signal) => new Promise((ok, no) => { asked.push({ ok, no, signal }); }) },
      now: () => new Date(2026, 11, 25, 9, 4, 5).getTime(), add: (f) => { added.push([...f]); }, back,
    });
    /** Asks, and the browser answers with this picture. */
    const take = async (px = map(40, 30)) => { const p = show.picture(); asked.at(-1)?.ok({ px, whole: false }); await p; };
    return { show, asked, added, made, back, take };
  }

  it('nothing is added, and no file is made, before the press', async () => {
    const w = world();
    await w.take();
    expect(w.show.read()).toMatchObject({ step: { k: 'picture', edits: [], busy: false }, said: null });
    expect([w.added.length, w.made.length]).toEqual([0, 0]);
    await w.show.use();
    expect(w.added.map((f) => f.map((x) => [x.name, x.type]))).toEqual([[['screen 2026-12-25 09-04-05.png', 'image/png']]]);
    expect(w.show.read().step.k).toBe('none');
  });

  it('the file is made from the pixels with the black box in them, and undo takes the last box back', async () => {
    const w = world();
    await w.take();
    w.show.edit({ do: 'black', box: { x: 5, y: 6, w: 10, h: 4 } });
    w.show.edit({ do: 'black', box: { x: 30, y: 20, w: 5, h: 5 } });
    w.show.undo();
    await w.show.use();
    const p = w.made[0]?.p as Pixels;
    expect([at(p, 5, 6), at(p, 14, 9)]).toEqual([[0, 0, 0, 255], [0, 0, 0, 255]]);
    expect([at(p, 4, 6), at(p, 15, 9), at(p, 31, 21)]).toEqual([[4, 6, 200, 255], [15, 9, 200, 255], [31, 21, 200, 255]]);
  });

  it("the person's no closes without a word and gives the message box back; the system's no and a failure are said", async () => {
    for (const [why, said] of [['closed', null], ['system', 'system'], ['failed', 'failed']] as const) {
      const w = world();
      const p = w.show.picture();
      expect(w.show.read().step.k).toBe('asking');
      w.asked[0]?.no(screenError(why));
      await p;
      expect(w.show.read()).toEqual({ step: { k: 'none' }, said });
      expect(w.back).toHaveBeenCalledTimes(1);
    }
  });

  it('take again keeps the old picture and its boxes until the new one is there, also when it is refused', async () => {
    const w = world();
    await w.take();
    w.show.edit({ do: 'black', box: { x: 0, y: 0, w: 9, h: 9 } });
    const p = w.show.picture();
    expect(w.show.read().step).toMatchObject({ k: 'picture', busy: true, edits: [{}] });
    w.asked[1]?.no(screenError('closed'));
    await p;
    expect(w.show.read()).toMatchObject({ step: { k: 'picture', busy: false, edits: [{}] }, said: null });
    await w.take(map(20, 20));
    expect(w.show.read().step).toMatchObject({ k: 'picture', edits: [], px: { width: 20 } });
  });

  it('another chat, or a second press, ends the first one: its sharing is told to stop and its picture is dropped', async () => {
    const w = world();
    const first = w.show.picture();
    w.show.end();
    expect(w.asked[0]?.signal.aborted).toBe(true);
    w.asked[0]?.ok({ px: map(5, 5), whole: false });
    await first;
    expect(w.show.read().step.k).toBe('none');
    const one = w.show.picture(), two = w.show.picture();
    expect([w.asked[1]?.signal.aborted, w.asked[2]?.signal.aborted]).toEqual([true, false]);
    w.asked[1]?.no(screenError('failed'));
    w.asked[2]?.ok({ px: map(7, 7), whole: true });
    await Promise.all([one, two]);
    expect(w.show.read()).toMatchObject({ step: { k: 'picture', whole: true, px: { width: 7 } }, said: null });
  });

  it('closed while the file is made: nothing is added', async () => {
    const w = world();
    await w.take();
    const p = w.show.use();
    w.show.end();
    await p;
    expect(w.added).toEqual([]);
  });

  it('a picture that is too large even at its smallest stays, and says so; made smaller by a crop it goes', async () => {
    const w = world((p) => p.width * p.height * 10_000);
    await w.take(map(100, 100));
    await w.show.use();
    expect(w.show.read()).toMatchObject({ step: { k: 'picture', busy: false }, said: 'large' });
    expect(w.added).toEqual([]);
    w.show.edit({ do: 'cut', box: { x: 0, y: 0, w: 16, h: 16 } });
    expect(w.show.read().said).toBeNull();
    // 16 x 16 at half its size is 64 pixels: under the limit.
    await w.show.use();
    expect(w.added[0]?.[0]?.name).toBe('screen 2026-12-25 09-04-05.jpg');
  });
});

describe('a black box is in the pixels', () => {
  it('every pixel it touches is solid black, the ones beside it are as they were, and the original is not changed', () => {
    const p = map(50, 40), q = blackOut(p, { x: 10.6, y: 5.2, w: 9.6, h: 3.1 });
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 50; x++) expect(at(q, x, y)).toEqual(x >= 10 && x < 21 && y >= 5 && y < 9 ? [0, 0, 0, 255] : at(p, x, y));
    }
    expect(at(p, 12, 6)).toEqual([12, 6, 200, 255]);
  });
  it('a box drawn backwards or over the edge counts as it looks; one outside the picture is nothing', () => {
    expect(wholeBox({ x: 20, y: 20, w: -10, h: -5 }, 50, 40)).toEqual({ x: 10, y: 15, w: 10, h: 5 });
    expect(wholeBox({ x: 45, y: -5, w: 20, h: 10 }, 50, 40)).toEqual({ x: 45, y: 0, w: 5, h: 5 });
    expect(wholeBox({ x: 60, y: 0, w: 5, h: 5 }, 50, 40)).toBeNull();
  });
  it('a crop keeps only the part, and a black box drawn before it is still black in it; a very small part is still only that part', () => {
    const p = map(60, 60);
    expect(at(cutOut(p, { x: 20, y: 10, w: 30, h: 20 }), 0, 0)).toEqual([20, 10, 200, 255]);
    const both = applyEdits(p, [{ do: 'black', box: { x: 20, y: 10, w: 5, h: 5 } }, { do: 'cut', box: { x: 18, y: 8, w: 20, h: 20 } }]);
    expect([both.width, both.height, at(both, 2, 2), at(both, 0, 0)]).toEqual([20, 20, [0, 0, 0, 255], [18, 8, 200, 255]]);
    expect(cutOut(p, { x: 5, y: 5, w: 3, h: 40 })).toMatchObject({ width: 3, height: 40 });
  });
  it('the keyboard moves and sizes a box, never past the edge', () => {
    let b = firstBox(100, 100);
    for (let i = 0; i < 80; i++) b = nudged(b, 'ArrowRight', false, 100, 100);
    expect(b.x + b.w).toBe(100);
    for (let i = 0; i < 80; i++) b = nudged(b, 'ArrowUp', true, 100, 100);
    expect(b.h).toBe(2);
  });
});

describe('a picture made to fit', () => {
  const big: Pixels = { width: 3840, height: 2160, data: new Uint8ClampedArray(0) };
  const tries = async (weigh: (p: Pixels, q?: number) => number) => { const x = painter(weigh); const blob = await fit(big, x.paint); return { blob, last: x.made.at(-1), tries: x.made.length }; };
  it('small enough stays exactly as it is, as PNG', async () => { expect(await tries(() => PICTURE_BYTES)).toMatchObject({ tries: 1, last: { p: { width: 3840 }, q: undefined } }); });
  it('too large gives up no pixel while JPEG still fits', async () => { expect(await tries((_p, q) => (q === undefined ? 9e6 : q > 0.9 ? 2e6 : 1e6))).toMatchObject({ last: { p: { width: 3840 }, q: 0.82 } }); });
  it('then it gets smaller by steps, never under half; past that it is refused', async () => {
    expect(await tries((p) => p.width * 700)).toMatchObject({ last: { p: { width: 1920 } } });
    expect(await tries(() => 9e6)).toMatchObject({ blob: null, tries: 7, last: { p: { width: 1920 } } });
  });
});

describe('what the browser answers', () => {
  const no = (name: string, message = '') => Object.assign(new Error(message), { name });
  it("the person's no is not an error; the system's no is told apart; a page whose rules forbid it is a failure, not a no", () => {
    expect(refusedOf(no('NotAllowedError', 'Permission denied'), 'mac')).toBe('closed');
    expect(refusedOf(no('NotAllowedError', 'Permission denied by user'), 'windows')).toBe('closed');
    expect(refusedOf(no('NotAllowedError', 'Permission denied by system'), 'mac')).toBe('system');
    expect(refusedOf(no('NotAllowedError', 'Access to the feature "display-capture" is disallowed by permissions policy.'), 'linux')).toBe('failed');
    expect(refusedOf(no('AbortError'), 'linux')).toBe('closed');
    expect(refusedOf(no('NotReadableError'), 'mac')).toBe('system');
    expect(refusedOf(no('NotReadableError'), 'windows')).toBe('failed');
    expect([whyOf(screenError('system')), whyOf(new Error('x'))]).toEqual(['system', 'failed']);
  });
});

describe('what this browser can do', () => {
  const ids = (share: boolean, touch: boolean) => waysFor(abilityOf({ share, touch, platform: '' })).map((x) => x.id);
  it('a computer gets the screen, a phone its camera and photos (also one that has the function and refuses it), any other the way to paste', () => {
    expect([ids(true, false), ids(false, true), ids(true, true), ids(false, false)]).toEqual([['picture'], ['photo', 'choose'], ['photo', 'choose'], ['picture']]);
    expect(abilityOf({ share: false, touch: false, platform: '' })).toBe('paste');
  });
  it('names the system for its own keys, every system and every way has its words, and a file its time', () => {
    const all = ['MacIntel', 'macOS', 'Win32', 'Linux x86_64', 'FreeBSD'].map(systemOf);
    expect(all).toEqual(['mac', 'mac', 'windows', 'linux', 'other']);
    for (const x of all) expect(strings[`paste.${x}`]).toBeTruthy();
    for (const w of WAYS) expect(strings[w.label]).toBeTruthy();
    expect(stamp(new Date(2026, 0, 2, 3, 4, 5).getTime())).toBe('2026-01-02 03-04-05');
  });
});

describe('asking the browser itself', () => {
  type Track = { readyState: string; stops: number; stop(): void; getSettings(): { displaySurface: string } };
  let track: Track, asked: unknown[], video: { videoWidth: number; videoHeight: number; readyState: number; srcObject: unknown; play(): Promise<void> };
  const realCreate = document.createElement.bind(document);
  beforeEach(() => {
    vi.useFakeTimers();
    asked = [];
    track = { readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended'; }, getSettings: () => ({ displaySurface: 'monitor' }) };
    video = { videoWidth: 40, videoHeight: 30, readyState: 4, srcObject: null, play: async () => undefined };
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async (o: unknown) => { asked.push(o); return { getVideoTracks: () => [track], getTracks: () => [track] }; } } });
    vi.spyOn(document, 'createElement').mockImplementation(((name: string) => {
      if (name === 'video') return video;
      if (name !== 'canvas') return realCreate(name);
      return { width: 0, height: 0, getContext: () => ({ drawImage: () => undefined, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) }) };
    }) as typeof document.createElement);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'mediaDevices'); });
  const ended = async (p: Promise<unknown>) => { const got = p.then((x) => ({ x }), (e: unknown) => ({ why: whyOf(e) })); await vi.advanceTimersByTimeAsync(8000); return got; };

  it('asks once, inside the call itself, takes one picture and ends the sharing', async () => {
    const p = browserScreen.takePicture(new AbortController().signal);
    expect(asked).toHaveLength(1);
    expect(await ended(p)).toMatchObject({ x: { whole: true, px: { width: 40, height: 30 } } });
    expect([track.stops, video.srcObject]).toEqual([1, null]);
  });
  it('a sharing that shows nothing is ended after a while', async () => {
    video.videoWidth = 0;
    expect(await ended(browserScreen.takePicture(new AbortController().signal))).toEqual({ why: 'failed' });
    expect(track.stops).toBe(1);
  });
  it('ended by the browser while the picture is taken: no picture, and it does not wait for one', async () => {
    const p = browserScreen.takePicture(new AbortController().signal).then(() => 'picture', whyOf);
    await vi.advanceTimersByTimeAsync(100);
    track.readyState = 'ended';
    await vi.advanceTimersByTimeAsync(400);
    expect(await Promise.race([p, Promise.resolve('waits')])).toBe('failed');
  });
  it('called off by the person here: the sharing ends at that moment', async () => {
    const run = new AbortController();
    const p = browserScreen.takePicture(run.signal).then(() => 'picture', whyOf);
    await vi.advanceTimersByTimeAsync(50);
    expect(track.stops).toBe(0);
    run.abort();
    expect(track.stops).toBe(1);
    expect(await ended(p)).toEqual({ x: 'failed' });
  });
  it('asks for a window first, never offers this very tab, asks for no sound, and stays in this page', () => {
    const stay = vi.fn();
    vi.stubGlobal('CaptureController', class { setFocusBehavior = stay; });
    expect(pickOptions()).toMatchObject({ video: { displaySurface: 'window' }, audio: false, selfBrowserSurface: 'exclude' });
    expect(stay).toHaveBeenCalledWith('no-focus-change');
  });
  it('a page whose rules forbid it, one that is not secure and a browser without the function cannot share', () => {
    expect(browserFacts().share).toBe(true);
    Object.assign(document, { featurePolicy: { allowsFeature: () => false } });
    expect(browserFacts().share).toBe(false);
    Reflect.deleteProperty(document, 'featurePolicy');
    vi.stubGlobal('isSecureContext', false);
    expect(browserFacts().share).toBe(false);
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {} });
    expect(browserFacts().share).toBe(false);
  });
});
