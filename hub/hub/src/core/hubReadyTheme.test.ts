// hubReadyTheme.test.ts: reading the ready-made theme out of /auth/me, the seen-revision keeper, and the projection
// both boot paths call.
import { afterEach, describe, expect, it } from 'vitest';
import {
  READY_THEME_DEFAULT, createSeenRevKeeper, forgetReadyThemes, onReadyTheme, parseReadyTheme, projectReadyTheme,
  seenReadyThemeRev, type ReadyThemeEvent, type SeenRevKeeper,
} from './hubReadyTheme';

const me = (data: unknown) => ({ statusCode: 200, message: 'ok', data });
const user = { id: 'a'.repeat(24), username: 'ann' };

afterEach(() => { forgetReadyThemes(); });

describe('parseReadyTheme', () => {
  it('both fields well formed: value', () => {
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: 'simple', hub_ready_theme_rev: 3 }))).toEqual({ kind: 'value', ready: 'simple', rev: 3 });
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: 'full', hub_ready_theme_rev: 0 }))).toEqual({ kind: 'value', ready: 'full', rev: 0 });
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: 'later', hub_ready_theme_rev: 7 }))).toEqual({ kind: 'value', ready: 'full', rev: 7, unknown: true });
  });

  it('both missing (a token without account read): absent', () => {
    expect(parseReadyTheme(me({ ...user }))).toEqual({ kind: 'absent' });
  });

  it('a present field holding undefined is malformed, not missing: invalid', () => {
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: undefined, hub_ready_theme_rev: undefined }))).toEqual({ kind: 'invalid' });
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: 'simple', hub_ready_theme_rev: undefined }))).toEqual({ kind: 'invalid' });
    expect(parseReadyTheme(me({ ...user, hub_ready_theme: undefined, hub_ready_theme_rev: 1 }))).toEqual({ kind: 'invalid' });
  });

  it('a property read that throws (getter or proxy trap) is invalid, never a throw', () => {
    const boom = () => { throw new Error('boom'); };
    const throwingField = (field: string) => {
      const data: Record<string, unknown> = { hub_ready_theme: 'simple', hub_ready_theme_rev: 1 };
      Object.defineProperty(data, field, { get: boom, enumerable: true, configurable: true });
      return me(data);
    };
    const throwingData = { statusCode: 200 } as Record<string, unknown>;
    Object.defineProperty(throwingData, 'data', { get: boom, enumerable: true });
    const trapAll = new Proxy({}, { get: boom, getOwnPropertyDescriptor: boom, has: boom, ownKeys: boom, getPrototypeOf: boom });
    const trapData = me(new Proxy({ hub_ready_theme: 'simple', hub_ready_theme_rev: 1 }, { getOwnPropertyDescriptor: boom }));
    for (const body of [throwingField('hub_ready_theme'), throwingField('hub_ready_theme_rev'), throwingData, trapAll, me(trapAll), trapData]) {
      expect(() => parseReadyTheme(body)).not.toThrow();
      expect(parseReadyTheme(body)).toEqual({ kind: 'invalid' });
    }
  });

  it('a theme this Hub does not know reads as Full, keeps its rev and is marked unknown', () => {
    expect(parseReadyTheme(me({ hub_ready_theme: 'compact', hub_ready_theme_rev: 9 }))).toEqual({ kind: 'value', ready: READY_THEME_DEFAULT, rev: 9, unknown: true });
  });

  it.each([
    ['no body', undefined],
    ['a string body', 'nope'],
    ['an array body', []],
    ['no data', { statusCode: 200 }],
    ['data is an array', me([])],
    ['data is null', me(null)],
    ['ready without rev', me({ hub_ready_theme: 'simple' })],
    ['rev without ready', me({ hub_ready_theme_rev: 1 })],
    ['ready null', me({ hub_ready_theme: null, hub_ready_theme_rev: 1 })],
    ['ready a number', me({ hub_ready_theme: 1, hub_ready_theme_rev: 1 })],
    ['rev a string', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: '1' })],
    ['rev fractional', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 1.5 })],
    ['rev negative', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: -1 })],
    ['rev not finite', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: Number.POSITIVE_INFINITY })],
    ['rev past safe integers', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 2 ** 53 })],
    ['rev null', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: null })],
  ])('%s: invalid', (_name, body) => {
    expect(parseReadyTheme(body)).toEqual({ kind: 'invalid' });
  });

  it('reads only the two fields, and an inherited field does not count', () => {
    const data = Object.create({ hub_ready_theme: 'simple', hub_ready_theme_rev: 2 }) as Record<string, unknown>;
    expect(parseReadyTheme(me(data))).toEqual({ kind: 'absent' }); // own fields only
    expect(parseReadyTheme(me({ hub_ready_theme_source: 'admin', hub_ready_theme_at: 'x' }))).toEqual({ kind: 'absent' });
  });
});

describe('seen-revision keeper', () => {
  it('accepts a first rev, an equal and a higher one; refuses a lower one; per account', () => {
    const k = createSeenRevKeeper();
    expect(k.seen('a')).toBeNull();
    expect(k.offer('a', 2)).toBe(true);
    expect(k.offer('a', 2)).toBe(true);
    expect(k.offer('a', 1)).toBe(false);
    expect(k.seen('a')).toBe(2);
    expect(k.offer('b', 0)).toBe(true);
    expect(k.offer('a', 5)).toBe(true);
    expect([k.seen('a'), k.seen('b')]).toEqual([5, 0]);
    k.forget('a');
    expect([k.seen('a'), k.seen('b')]).toEqual([null, 0]);
    k.forget();
    expect(k.seen('b')).toBeNull();
  });
});

describe('projectReadyTheme', () => {
  it('records an accepted rev, tells the listeners, and returns the value', () => {
    const events: ReadyThemeEvent[] = [];
    const off = onReadyTheme((e) => events.push(e));
    try {
      expect(projectReadyTheme('acc1', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 4 }))).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
      expect(seenReadyThemeRev('acc1')).toBe(4);
      expect(events).toEqual([{ account: 'acc1', read: { kind: 'value', ready: 'simple', rev: 4 } }]);
    } finally { off(); }
  });

  it('a lower rev is stale: nothing recorded, nobody told', () => {
    const events: ReadyThemeEvent[] = [];
    projectReadyTheme('acc1', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 4 }));
    const off = onReadyTheme((e) => events.push(e));
    try {
      expect(projectReadyTheme('acc1', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 3 }))).toEqual({ kind: 'stale', rev: 3, seenRev: 4 });
      expect(seenReadyThemeRev('acc1')).toBe(4);
      expect(events).toEqual([]);
      // Another account has its own revisions.
      expect(projectReadyTheme('acc2', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 0 })).kind).toBe('value');
    } finally { off(); }
  });

  it('absent is told (the page then shows Full or its page-only pick) and records nothing', () => {
    const events: ReadyThemeEvent[] = [];
    const off = onReadyTheme((e) => events.push(e));
    try {
      expect(projectReadyTheme('acc1', me({ id: 'acc1' }))).toEqual({ kind: 'absent' });
      expect(seenReadyThemeRev('acc1')).toBeNull();
      expect(events).toEqual([{ account: 'acc1', read: { kind: 'absent' } }]);
    } finally { off(); }
  });

  it('invalid, or no account id: nothing recorded, nobody told', () => {
    const events: ReadyThemeEvent[] = [];
    const off = onReadyTheme((e) => events.push(e));
    try {
      expect(projectReadyTheme('acc1', me({ hub_ready_theme: 'simple' }))).toEqual({ kind: 'invalid' });
      for (const id of [null, undefined, '']) {
        expect(projectReadyTheme(id, me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 1 }))).toEqual({ kind: 'invalid' });
      }
      expect(events).toEqual([]);
      expect(seenReadyThemeRev('acc1')).toBeNull();
    } finally { off(); }
  });

  it('a throwing listener never fails the projection; later listeners still run; unsubscribe stops it', () => {
    const seen: string[] = [];
    const off1 = onReadyTheme(() => { throw new Error('boom'); });
    const off2 = onReadyTheme((e) => seen.push(e.account));
    try {
      expect(() => projectReadyTheme('acc1', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 1 }))).not.toThrow();
      expect(seen).toEqual(['acc1']);
    } finally { off1(); off2(); }
    projectReadyTheme('acc1', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 2 }));
    expect(seen).toEqual(['acc1']);
  });

  it('forgetReadyThemes drops every seen rev (a sign-out)', () => {
    projectReadyTheme('acc1', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 7 }));
    forgetReadyThemes();
    expect(seenReadyThemeRev('acc1')).toBeNull();
    expect(projectReadyTheme('acc1', me({ hub_ready_theme: 'full', hub_ready_theme_rev: 1 })).kind).toBe('value');
  });

  it('a throwing body or a throwing keeper never fails the projection: invalid, nothing recorded, nobody told', () => {
    const events: ReadyThemeEvent[] = [];
    const off = onReadyTheme((e) => events.push(e));
    const boom = () => { throw new Error('boom'); };
    try {
      const data = { hub_ready_theme: 'simple' } as Record<string, unknown>;
      Object.defineProperty(data, 'hub_ready_theme_rev', { get: boom, enumerable: true });
      expect(() => projectReadyTheme('acc1', me(data))).not.toThrow();
      expect(projectReadyTheme('acc1', me(data))).toEqual({ kind: 'invalid' });
      const bad: SeenRevKeeper = { seen: boom, offer: boom, forget: boom };
      expect(projectReadyTheme('acc1', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 1 }), bad)).toEqual({ kind: 'invalid' });
      expect(events).toEqual([]);
      expect(seenReadyThemeRev('acc1')).toBeNull();
    } finally { off(); }
  });

  it('a separate keeper (tests) leaves the module keeper alone', () => {
    const k = createSeenRevKeeper();
    projectReadyTheme('acc1', me({ hub_ready_theme: 'simple', hub_ready_theme_rev: 2 }), k);
    expect(k.seen('acc1')).toBe(2);
    expect(seenReadyThemeRev('acc1')).toBeNull();
  });
});
