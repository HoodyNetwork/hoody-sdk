// Vitest: what a narrow bar draws. With a primary, every secondary folds into the ⋯; with no primary to lead it (a card whose
// actions are all secondary, or a bar whose primary is not drawn) one stays drawn, the first or the one that says it leads, so
// the ⋯ is never alone.
import { describe, expect, it } from 'vitest';
import { actionShape, splitActions } from './actionSplit';

const act = (id: string) => ({ id, label: id, onPress: () => undefined });
const ids = (l: readonly { id: string }[]) => l.map((a) => a.id);

describe('splitActions: a narrow bar with no primary', () => {
  const secondary = [act('manage'), act('export')] as const;
  it('keeps the first secondary drawn and folds the rest', () => {
    const r = splitActions({ secondary }, true);
    expect(ids(r.shown)).toEqual(['manage']);
    expect(r.menu.map((m) => (typeof m === 'string' ? m : 'id' in m ? m.id : ''))).toEqual(['export']);
  });
  it('keeps the first one too when the primary exists but is not drawn', () => {
    expect(ids(splitActions({ primary: act('go'), secondary }, true, true).shown)).toEqual(['manage']);
  });
  it('folds every secondary when a primary leads, and draws every one when wide', () => {
    expect(ids(splitActions({ primary: act('go'), secondary }, true).shown)).toEqual([]);
    expect(ids(splitActions({ secondary }, false).shown)).toEqual(['manage', 'export']);
  });
  it('keeps the one that says it leads, wherever it stands, and folds the one before it; wide, the order stays', () => {
    const run = act('run');
    const pause = { ...act('pause'), leads: true };
    const r = splitActions({ secondary: [run, pause] }, true);
    expect(ids(r.shown)).toEqual(['pause']);
    expect(r.menu.map((m) => (typeof m === 'string' ? m : 'id' in m ? m.id : ''))).toEqual(['run']);
    expect(ids(splitActions({ secondary: [run, pause] }, false).shown)).toEqual(['run', 'pause']);
    // Beside a primary it folds like any other: the primary leads.
    expect(ids(splitActions({ primary: act('go'), secondary: [run, pause] }, true).shown)).toEqual([]);
  });
  it('a bar with a single secondary and no primary shows it, and has no ⋯', () => {
    const r = splitActions({ secondary: [act('manage')] as const }, true);
    expect(ids(r.shown)).toEqual(['manage']);
    expect(r.menu).toEqual([]);
  });
});

describe('actionShape: what the focus follow compares', () => {
  it('a switch that is the primary in one state and the last secondary in the other makes two shapes, so the focus follows it', () => {
    const run = act('run');
    const on = act('switch');
    // As an ActionBar asks: what it draws, then its primary or nothing.
    expect(actionShape([run, on, undefined])).not.toBe(actionShape([run, on]));
    expect(actionShape([on, undefined])).not.toBe(actionShape([on]));
  });
});
