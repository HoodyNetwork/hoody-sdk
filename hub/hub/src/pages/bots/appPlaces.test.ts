// Vitest: every setting a chat app had under "Main settings" and "All settings" stands on exactly one page of its window, for each app.
import { describe, expect, it } from 'vitest';
import { APP_PLACES, placeOf, placeRows } from './appPlaces';
import { allSettingRows, settingRows } from './chatSettings';
import { CHANNEL_KINDS } from './data';

describe.each([...CHANNEL_KINDS])('the pages of a %s window', (kind) => {
  const before = [...settingRows('channel', kind, 'main'), ...allSettingRows('channel', kind)].map((r) => r.name).sort();
  const after = APP_PLACES.flatMap((p) => Object.values(placeRows(p, kind)).flat()).map((r) => r.name);

  it('hold every setting once: none lost, none twice', () => {
    expect([...after].sort()).toEqual(before);
    expect(new Set(after).size).toBe(after.length);
  });

  it('start with two to four settings, the rest under More', () => {
    for (const p of APP_PLACES) {
      const { top, more } = placeRows(p, kind);
      expect(top.length, p).toBeGreaterThanOrEqual(2);
      expect(top.length, p).toBeLessThanOrEqual(4);
      expect(more.length, p).toBeGreaterThan(0);
      expect([...top, ...more].every((r) => placeOf(r) === p)).toBe(true);
    }
  });
});
