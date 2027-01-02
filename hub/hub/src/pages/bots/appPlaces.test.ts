// Vitest: every setting a chat app had under "Main settings" and "All settings" stands on exactly one page of its window, for each app.
import { describe, expect, it } from 'vitest';
import { APP_PLACES, SETTING_PLACES, placeOf, placeRows } from './appPlaces';
import { allSettingRows, settingRows, type SettingsView } from './chatSettings';
import { CHANNEL_KINDS, type ChannelKind } from './data';

/** An agent that has every setting of the registry. */
const newest = (kind: ChannelKind): SettingsView => ({ settings: {}, effective: Object.fromEntries(settingRows('channel', kind).map((r) => [r.name, { value: null, source: 'default' }])) });

describe.each([...CHANNEL_KINDS])('the pages of a %s window', (kind) => {
  const before = [...settingRows('channel', kind, 'main'), ...allSettingRows('channel', kind)].map((r) => r.name).sort();
  const after = SETTING_PLACES.flatMap((p) => Object.values(placeRows(p, kind, newest(kind))).flat()).map((r) => r.name);

  it('hold every setting once: none lost, none twice', () => {
    expect([...after].sort()).toEqual(before);
    expect(new Set(after).size).toBe(after.length);
  });

  it('come after the two lists, its chats and its people', () => {
    expect(APP_PLACES).toEqual(['chats', 'people', ...SETTING_PLACES]);
  });

  it('start with two to four settings, the rest under More', () => {
    for (const p of SETTING_PLACES) {
      const { top, more } = placeRows(p, kind, newest(kind));
      expect(top.length, p).toBeGreaterThanOrEqual(2);
      expect(top.length, p).toBeLessThanOrEqual(4);
      expect(more.length, p).toBeGreaterThan(0);
      expect([...top, ...more].every((r) => placeOf(r) === p)).toBe(true);
    }
  });
});

it('an older agent has no row for showing answers while they are written', () => {
  const old = newest('telegram');
  const { stream_answers: _, ...effective } = old.effective;
  const before = placeRows('answers', 'telegram', old);
  const after = placeRows('answers', 'telegram', { ...old, effective });
  expect(before.more.map((r) => r.name)).toContain('stream_answers');
  expect(after.top).toEqual(before.top);
  expect(after.more).toEqual(before.more.filter((r) => r.name !== 'stream_answers'));
});
