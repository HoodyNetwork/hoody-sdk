// realms.test.ts: realmsView keeps its rows until something they are made of was replaced, and then shows it at once: a new, a
// changed and a removed realm, a colour, a count, the realm shown, a pin, and another account.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bump, setRealm } from './ctx';
import { displayName, endAccount, pin, resetRealm, seedForFixtures, setTint, tint } from './realm';
import { realmsView } from './realms';
import { boot } from './test/env';

const A = 'a'.repeat(24), B = 'b'.repeat(24), C = 'c'.repeat(24);
const ids = () => realmsView().rows?.map((r) => r.id) ?? null;
const row = (id: string) => realmsView().rows!.find((r) => r.id === id)!;

beforeEach(() => {
  boot();
  seedForFixtures({ list: [A, B], usage: { [A]: { computers: 2 }, [B]: { computers: 0 } }, aliases: { [A]: 'Work' } });
});

describe('realmsView', () => {
  it('makes nothing again while nothing changed, however often it is read', () => {
    const first = realmsView();
    const text = vi.spyOn(JSON, 'stringify');
    try {
      for (let i = 0; i < 50; i++) expect(realmsView()).toBe(first);
      expect(text).not.toHaveBeenCalled();
    } finally { text.mockRestore(); }
  });

  it('the same answer again (new objects, same content) keeps the same view', () => {
    const first = realmsView();
    seedForFixtures({ list: [A, B], usage: { [A]: { computers: 2 }, [B]: { computers: 0 } }, aliases: { [A]: 'Work' } });
    expect(realmsView()).toBe(first);
  });

  it('a new, a renamed and a removed realm, and a new count, show at the next read', () => {
    expect(ids()).toEqual([A, B]);
    seedForFixtures({ list: [A, B, C], usage: { [A]: { computers: 2 } }, aliases: { [A]: 'Work' } });
    expect(ids()).toEqual([A, B, C]);
    seedForFixtures({ list: [A, B, C], usage: { [A]: { computers: 3 } }, aliases: { [A]: 'Play' } });
    expect(row(A)).toMatchObject({ name: { kind: 'alias', text: 'Play' }, computers: 3 });
    seedForFixtures({ list: [B, C], aliases: {} });
    expect(ids()).toEqual([B, C]);
    expect(row(B)).toMatchObject({ name: displayName(B), computers: null });
  });

  it('a colour shows at the next read, and the view before keeps its own', () => {
    const before = realmsView();
    const other = tint(A) === 'pink' ? 'red' : 'pink';
    expect(setTint(A, other)).toBe(true);
    expect(row(A).tint).toBe(other);
    expect(realmsView()).not.toBe(before);
    expect(before.rows!.find((r) => r.id === A)!.tint).not.toBe(other);
    const third = other === 'red' ? 'blue' : 'red';
    expect(setTint(A, third)).toBe(true);
    expect(row(A).tint).toBe(third);
  });

  it('the realm shown follows the selection', () => {
    expect(realmsView().selected).toBe('all');
    setRealm(B);
    expect(realmsView().selected).toBe(B);
    setRealm('all');
    expect(realmsView().selected).toBe('all');
  });

  it('another account: nothing of the one before is left', () => {
    expect(ids()).toEqual([A, B]);
    endAccount('signout');
    resetRealm();
    bump('account');
    expect(realmsView()).toMatchObject({ rows: null, pinned: null });
    seedForFixtures({ list: [C], usage: { [C]: { computers: 7 } }, aliases: { [C]: 'Theirs' } });
    expect(realmsView().rows).toEqual([{ id: C, name: { kind: 'alias', text: 'Theirs' }, tint: tint(C), computers: 7 }]);
  });

  it('a session pinned to one realm shows that one only', () => {
    expect(ids()).toEqual([A, B]);
    expect(pin(C)).toBe(true);
    expect(realmsView()).toMatchObject({ pinned: C, selected: C });
    expect(ids()).toEqual([C]);
  });
});
