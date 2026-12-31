// The drawings of the Hub's one hand. How they stand on the page: kit/PixelSign.sets.test.tsx.
import { describe, expect, it } from 'vitest';
import { ICON_NAMES } from '../../icons';
import { hasSign } from '../HandSign';
import { big } from './hand/big';
import { line } from './hand/line';
import { small } from './hand/small';
import { ICON_FOR } from './names';

describe('the drawings of the hand', () => {
  it('every part says its paint and starts with a move', () => {
    const parts = [big, small, line].flatMap((set) => Object.entries(set).flatMap(([name, drawing]) => drawing.split('|').map((part) => `${name} ${part}`)));
    expect(parts.length).toBeGreaterThan(500);
    expect(parts.filter((part) => !/^[\w-]+ (?:[fs][1-6c]|[wo][\d.]+|e| )+:[Mm][-\d.,a-zA-Z ]+$/.test(part))).toEqual([]);
  });
  it('a sign has both sizes', () => {
    expect(Object.keys(big).filter((name) => !Object.hasOwn(small, name))).toEqual([]);
  });
  it('a kit icon that stands for a thing names a drawing', () => {
    expect(Object.entries(ICON_FOR).filter(([icon, name]) => !(ICON_NAMES as readonly string[]).includes(icon) || !hasSign(name))).toEqual([]);
  });
});
