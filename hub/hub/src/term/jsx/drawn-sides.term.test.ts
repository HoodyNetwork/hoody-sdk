// tags.ts drawnSides, as its header documents: a four-sided frame only on frame tags and dialog roles (a labelled
// group gets none); a one-sided top/bottom rule only on divider tags or a separator; a left/right rail always.
import { expect, test } from 'bun:test';
import { drawnSides } from './tags';

const four = { sides: ['top', 'right', 'bottom', 'left'] as const, divider: false };

test('four sides: frame tags and dialog roles keep them, a labelled group and a plain div do not, a pressable card does', () => {
  expect(drawnSides('table', {}, four)).toEqual(['top', 'right', 'bottom', 'left']);
  expect(drawnSides('div', { role: 'dialog' }, four)).toEqual(['top', 'right', 'bottom', 'left']);
  expect(drawnSides('div', { role: 'alertdialog' }, four)).toEqual(['top', 'right', 'bottom', 'left']);
  expect(drawnSides('div', { role: 'group', 'aria-label': 'Billing' }, four)).toBeNull();
  expect(drawnSides('div', {}, four)).toBeNull();
  expect(drawnSides('div', {}, four, true)).toEqual(['top', 'right', 'bottom', 'left']);
});

test('one side: a rail is drawn, a top rule only on a divider tag or a separator', () => {
  expect(drawnSides('div', {}, { sides: ['left'], divider: false })).toEqual(['left']);
  expect(drawnSides('div', {}, { sides: ['top'], divider: false })).toBeNull();
  expect(drawnSides('header', {}, { sides: ['bottom'], divider: false })).toEqual(['bottom']);
  expect(drawnSides('div', { role: 'separator' }, { sides: ['top'], divider: false })).toEqual(['top']);
});
