// Folding the list of Bots away for what stands beside the conversation. The address answers a moment after it was asked, and
// the pane draws in between: its setters are new ones for every new location of the page. Coming back from the Feed's page to
// the Bot with the Feed beside it, that in-between draw was taken for somebody opening the list, and the Feed closed.
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useFoldedList, type FoldList } from './foldList';

const make = (over: Partial<FoldList> = {}) => {
  const setList = vi.fn();
  const close = vi.fn();
  /** Every draw brings new functions, as a new location does. */
  const at = (more: Partial<FoldList>): FoldList => ({ on: true, besides: true, ready: true, list: undefined, tight: () => true, ...over, ...more, setList: (v) => setList(v), close: () => close() });
  const { rerender, unmount } = renderHook((p: FoldList) => useFoldedList(p), { initialProps: at({}) });
  return { setList, close, draw: (more: Partial<FoldList>) => rerender(at(more)), unmount };
};

describe('the list folded away for the panel', () => {
  it('a draw before the address says it is folded closes nothing', () => {
    const { setList, close, draw } = make();
    expect(setList).toHaveBeenLastCalledWith('0');
    draw({});
    draw({});
    expect(close).not.toHaveBeenCalled();
    draw({ list: '0' });
    expect(close).not.toHaveBeenCalled();
  });

  it('somebody who opens the list again closes the panel, once', () => {
    const { close, draw } = make();
    draw({ list: '0' });
    draw({ list: undefined });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('gives back the list it folded when the panel goes, also when the address was late', () => {
    const a = make();
    a.draw({ list: '0' });
    a.draw({ list: '0', besides: false });
    expect(a.setList).toHaveBeenLastCalledWith(undefined);

    const late = make();
    late.draw({ besides: false });
    expect(late.setList).toHaveBeenCalledTimes(1);
    late.draw({ besides: false, list: '0' });
    expect(late.setList).toHaveBeenLastCalledWith(undefined);
    expect(late.close).not.toHaveBeenCalled();
  });

  it('a list the person folded stays folded when the panel goes', () => {
    const { setList, draw } = make({ list: '0' });
    draw({ besides: false });
    expect(setList).not.toHaveBeenCalled();
  });

  it('a wide pane, a Bot not read yet and the terminal fold nothing', () => {
    for (const over of [{ tight: () => false }, { ready: false }, { on: false }]) expect(make(over).setList).not.toHaveBeenCalled();
  });
});
