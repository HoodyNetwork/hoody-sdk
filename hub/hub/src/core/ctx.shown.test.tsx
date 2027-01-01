// ctx.shown.test.tsx: opening another page draws no reader of useCore again; every real change still does, and who follows the view
// itself (subscribe, snapshot, vgen) still hears of it.
// drawn: how often React draws a reader of useCore is what is counted.
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bump, setIdentity, setSwitching, setTarget, setView, snapshot, subscribe, vgen, type Target } from './ctx';
import { useCore } from './query';
import { boot, R1 } from './test/env';

function probe() {
  const seen: ReturnType<typeof useCore>[] = [];
  function Probe() { seen.push(useCore()); return null; }
  render(<Probe />);
  return seen;
}

describe('useCore and the view', () => {
  it('is not drawn again for a view change, which subscribers still hear', () => {
    boot({ realm: R1 });
    const seen = probe();
    const drawn = seen.length, before = vgen();
    const heard: number[] = [];
    const off = subscribe(() => { heard.push(snapshot().vgen); });
    act(() => { setView('/bots'); });
    act(() => { setView('/computers'); });
    off();
    expect(seen.length).toBe(drawn);
    expect(heard).toEqual([before + 1, before + 2]);
    expect(vgen()).toBe(before + 2);
  });

  it('is drawn again for every other change, also right after a view change', () => {
    boot({ realm: R1 });
    const seen = probe();
    const last = () => seen[seen.length - 1]!;
    const target = { project: { id: 'p1' }, container: { id: 'c1' } } as unknown as Target;
    act(() => { setView('/bots'); setTarget(target); });
    expect(last().target).toBe(target);
    const gen = last().gen;
    act(() => { setView('/files'); bump('switch'); });
    expect(last().gen).toBe(gen + 1);
    act(() => { setSwitching('all'); setView('/notes'); });
    expect(last().switching).toBe('all');
    act(() => { setIdentity({ id: 'someone-else', banned: true }); setView('/mail'); });
    expect(last().account).toBe('someone-else');
    expect(last().identity?.banned).toBe(true);
  });
});
