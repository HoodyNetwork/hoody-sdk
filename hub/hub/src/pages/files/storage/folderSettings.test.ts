import { describe, expect, it } from 'vitest';
import { SETTINGS, changedOf, choicesOf, settingsOf, settingsProved, spanOf } from './folderSettings';

const WIRE = { cache_mode: 'writes', cache_max_size: 10 * 1024 ** 3, cache_max_age: 3600, read_chunk_size: 128 * 1024 ** 2, write_back: 1, dir_cache_time: 300, poll_interval: 60, read_only: false, allow_other: false, allow_non_empty: false };
const of = (key: string) => SETTINGS.find((s) => s.key === key)!;

describe('the settings of an opened storage', () => {
  it('reads them, says what the program uses where it leaves one out, and never makes one up', () => {
    const s = settingsOf({ id: 'm', vfs_config: WIRE })!;
    expect(s).toMatchObject({ read_only: false, write_back: 1, timeout: 300, contimeout: 60, low_level_retries: 10 });
    expect(s).not.toHaveProperty('allow_other');
    expect(settingsOf({ vfs_config: { ...WIRE, write_back: 'soon' } })).not.toHaveProperty('write_back');
    expect(settingsOf({ id: 'm' })).toBeNull();
  });
  it('every default stands among the choices', () => {
    const s = settingsOf({ vfs_config: WIRE })!;
    for (const x of SETTINGS) if (x.kind !== 'yes') expect(x.options).toContain(s[x.key]);
  });
  it('sends only what differs', () => {
    const s = settingsOf({ vfs_config: WIRE })!;
    expect(changedOf(s, { ...s, read_only: true })).toEqual({ read_only: true });
    expect(changedOf(s, { ...s })).toEqual({});
  });
  it('keeps a value set elsewhere among the choices, in its place', () => {
    expect(choicesOf(of('write_back'), 12)).toEqual([0, 1, 5, 12, 30, 60, 300, 3600]);
    expect(choicesOf(of('cache_max_size'), 1024 ** 3 * 2).at(-1)).toBe(0);
  });
  it('says a length of time in its largest whole unit', () => {
    expect([spanOf(1), spanOf(90), spanOf(300), spanOf(86_400)]).toEqual([{ unit: 'second', count: 1 }, { unit: 'second', count: 90 }, { unit: 'minute', count: 5 }, { unit: 'day', count: 1 }]);
  });
  it('proves a change only by the same folder having every value', () => {
    const id = { computer: 'c', mount: 'm', sent: { read_only: true } };
    const a = (settings: object, mount = 'm') => [[{ computer: 'c', mount, settings }]];
    expect(settingsProved(id, a({ read_only: true }))).toBe('applied');
    expect(settingsProved(id, a({ read_only: false }))).toBeUndefined();
    expect(settingsProved(id, a({ read_only: true }, 'other'))).toBeUndefined();
  });
});
