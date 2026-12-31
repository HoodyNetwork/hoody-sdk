// Where a field's window opens: never over the top bar, and with room for the list wherever the page has it.
import { describe, expect, it } from 'vitest';
import { pickPlace } from './pickRoom';

const view = { width: 1440, height: 900 };
const field = (top: number, left = 1100) => ({ top, bottom: top + 36, left, right: left + 140 });

describe('pickPlace', () => {
  it('opens under the field where the list has its height there, else above it', () => {
    expect(pickPlace(field(100), view, 60, 516)).toMatchObject({ placement: 'bottom start', fixed: true });
    expect(pickPlace(field(820), view, 60, 516)).toMatchObject({ placement: 'top start', fixed: true });
  });

  it('above the field it ends at the top bar, not at the edge of the page', () => {
    expect(820 - 8 - pickPlace(field(820), view, 60, 516).maxHeight).toBeGreaterThanOrEqual(60);
  });

  it('opens beside a field in the middle of the page, on the side with more room, with the height the list wants', () => {
    const at = pickPlace(field(450), view, 60, 516);
    expect(at.placement).toBe('left top');
    expect(at.maxHeight).toBeGreaterThanOrEqual(516);
    const top = 450 + (at.shift ?? 0);
    expect(top).toBeGreaterThan(60);
    expect(top + 516).toBeLessThanOrEqual(900 - 12);
    expect(pickPlace(field(450, 200), view, 60, 516).placement).toBe('right top');
  });

  it('without room beside it either, it takes the larger of the two', () => {
    const narrow = { width: 900, height: 900 };
    expect(pickPlace(field(500, 400), narrow, 60, 516).placement).toBe('top start');
    expect(pickPlace(field(300, 400), narrow, 60, 600).placement).toBe('bottom start');
  });

  it('a window that names no height keeps turning round by itself, and stays below the bar', () => {
    const at = pickPlace(field(700), view, 60, undefined);
    expect(at).toMatchObject({ placement: 'bottom start', fixed: false });
    expect(700 - 8 - at.maxHeight).toBeGreaterThanOrEqual(60);
    // A little more room under the field than between it and the bar: it stays under it.
    expect(pickPlace(field(440), view, 60, undefined)).toMatchObject({ placement: 'bottom start', fixed: true });
  });
});
