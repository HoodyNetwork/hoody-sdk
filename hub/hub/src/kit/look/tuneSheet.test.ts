// The colors of the look Objects as a device keeps them (tuneSheet.ts): the default's, or a person's own.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registryEntry } from '@core/registry';
import { DEFAULTS, made, TEAL, tuneCss, tuneFirst, tuneHex, tuneTokens, type Tune } from '../theme/tune';
import { READY_TUNES } from './readyTunes';
import { GROUND_KEY, startTune, setTune, showTune, TUNE_KEY, tuneOfText, tuneText } from './tuneSheet';

const GRAY: Tune = { ...TEAL, tint: 0, day: 0 };
const ground = () => document.documentElement.style.getPropertyValue('--hx-bg');
const grounds = (t: Tune) => [...tuneFirst(t, 'light'), ...tuneFirst(t, 'dark')].join(' ');
const stored = (key: string) => window.localStorage.getItem(key);

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
  startTune();
});

describe('the default', () => {
  it('is the designer\'s own set for each mode, and nothing is stored for it', () => {
    expect(DEFAULTS.light).toMatchObject({ ground: 302, tint: 0, main: 124, strength: 0, contrast: 38, day: 51 });
    expect(DEFAULTS.dark).toMatchObject({ ground: 0, tint: 0, main: 0, strength: 60, contrast: 0, night: 15, day: 50 });
    // The brightness of the other mode draws nothing.
    expect([...made({ ...DEFAULTS.light, night: 50 }, 'light')]).toEqual([...made(DEFAULTS.light, 'light')]);
    expect([...made({ ...DEFAULTS.dark, day: 51 }, 'dark')]).toEqual([...made(DEFAULTS.dark, 'dark')]);
    expect([stored(TUNE_KEY), stored(GROUND_KEY)]).toEqual([null, null]);
  });
  it('with little color or none a chosen place and a link have the words\' own color, or one near it, and a link its line', () => {
    const light = made(DEFAULTS.light, 'light');
    for (const n of ['--here-ink', '--nav-pick-ink', '--hx-blue-text']) expect(light.get(n), n).toMatch(/^#1[0-9a-f]1[0-9a-f]1[0-9a-f]$/);
    for (const mode of ['light', 'dark'] as const) {
      expect(made(DEFAULTS[mode], mode).get('--link-line')).toMatch(/^underline/);
      expect(tuneTokens({ ...TEAL, contrast: 40 }, mode).get('--link-line')).toBe('none');
    }
  });
  it('the look\'s first colors stand first among the ready ones, and are kept when chosen', () => {
    expect(READY_TUNES[0]).toEqual({ id: 'teal', tune: TEAL });
    setTune(TEAL);
    expect(JSON.parse(stored(TUNE_KEY)!)).toEqual(TEAL);
    expect(stored(GROUND_KEY)).toBe('#f4f7f8 #e4ebed #e7edef #24272c #1e2125 #292d32');
  });
});

describe('a person\'s own colors on this device', () => {
  it('keeps the values and the grounds of the first paint; a reset leaves nothing', () => {
    setTune(GRAY);
    expect(JSON.parse(stored(TUNE_KEY)!)).toEqual(GRAY);
    expect(stored(GROUND_KEY)).toBe(grounds(GRAY));
    expect(stored(GROUND_KEY)!.split(' ')[3]).toBe(tuneHex(GRAY, 'dark').ground);
    expect(stored(GROUND_KEY)).toMatch(/^#[0-9a-f]{6}( #[0-9a-f]{6}){5}$/); // what public/auth/fouc.js reads
    setTune(null);
    expect([stored(TUNE_KEY), stored(GROUND_KEY)]).toEqual([null, null]);
  });
  it('a start takes the first paint\'s ground off <html> and writes the ground of an older save', () => {
    const { day: _, ...older } = GRAY;
    window.localStorage.setItem(TUNE_KEY, JSON.stringify(older));
    document.documentElement.style.setProperty('--hx-bg', '#dfdfdf');
    startTune();
    expect(ground()).toBe('');
    expect(stored(GROUND_KEY)).toBe(grounds({ ...older, day: TEAL.day }));
  });
  it('colors only shown at a start change nothing that is kept', () => {
    setTune(GRAY);
    const was = [stored(TUNE_KEY), stored(GROUND_KEY)];
    for (const shown of [TEAL, 'default'] as const) {
      startTune(shown);
      expect([stored(TUNE_KEY), stored(GROUND_KEY)]).toEqual(was);
    }
  });
  it('a held slider draws on <html> and keeps nothing until it is let go', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      showTune(GRAY, 'light');
      vi.advanceTimersToNextFrame();
      expect(ground()).toBe(tuneHex(GRAY, 'light').ground);
      expect(stored(TUNE_KEY)).toBeNull();
      setTune(GRAY);
      expect(ground()).toBe('');
      expect(stored(TUNE_KEY)).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('performance mode has no shadows of a person\'s own colors either, saved or while a slider is held', () => {
    // Each rule of the sheet that names a shadow leaves performance mode out; the other colors stay in it.
    const rules = tuneCss(GRAY).split('}\n').filter(Boolean);
    expect(rules.filter((r) => r.includes('--sh-control')).length).toBeGreaterThan(0);
    for (const r of rules) expect(r.includes(':not([data-hx-perf="on"])'), r).toBe(/^ {2}--sh-/m.test(r));
    for (const r of rules.filter((x) => x.includes(':not('))) expect(r).not.toMatch(/^ {2}--(?!sh-)/m);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    const { style } = document.documentElement;
    try {
      for (const [perf, shadow] of [['on', ''], [null, tuneTokens(GRAY, 'light').get('--sh-control')]] as const) {
        if (perf) document.documentElement.setAttribute('data-hx-perf', perf);
        else document.documentElement.removeAttribute('data-hx-perf');
        showTune(GRAY, 'light');
        vi.advanceTimersToNextFrame();
        expect(style.getPropertyValue('--sh-control')).toBe(shadow);
        expect(ground()).toBe(tuneHex(GRAY, 'light').ground);
      }
    } finally {
      setTune(null);
      document.documentElement.removeAttribute('data-hx-perf');
      vi.useRealTimers();
    }
  });
  it('sign-out keeps both, like the look', () => {
    for (const key of [TUNE_KEY, GROUND_KEY]) expect(registryEntry('local', key)?.purge).toBe(false);
  });
  it('reads an address with all numbers, and an older one with six', () => {
    expect(tuneOfText(tuneText(GRAY))).toEqual(GRAY);
    expect(tuneOfText('218.0.214.96.50.50')).toEqual({ ...GRAY, day: TEAL.day });
    for (const bad of [null, '', 'open', '1.2.3', '218.0.214.96.50.50.0.1', '218.0.214.96.50.50.x']) expect(tuneOfText(bad)).toBeNull();
  });
});
