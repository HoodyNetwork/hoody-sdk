// rowKeys: the letters of a line or tile that is no table row run its actions by the table's own rules.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerJumpWait } from '../jumpWait';
import type { RowActionEntry } from './DataTableActions';
import { rowKeys } from './rowKeys';

let release: (() => void) | null = null;
afterEach(() => { release?.(); release = null; });

function press(init: KeyboardEventInit, { off = false, inside = false } = {}) {
  const run = vi.fn();
  const entries: RowActionEntry[] = [{ id: 'other', label: 'Other', onAction: () => { throw new Error('has no key'); } }, '-', { id: 'open', label: 'Open', key: 't', isDisabled: off, onAction: run }];
  const line = document.createElement('div'), button = line.appendChild(document.createElement('button'));
  const prevent = vi.fn(), goOn = vi.fn(), e = new KeyboardEvent('keydown', init);
  rowKeys(() => entries)({
    key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, repeat: e.repeat,
    target: inside ? button : line, currentTarget: line, preventDefault: prevent, continuePropagation: goOn,
  });
  return { ran: run.mock.calls.length, taken: prevent.mock.calls.length === 1, wentOn: goOn.mock.calls.length === 1 };
}

describe('rowKeys', () => {
  it('runs the action of its key and keeps the key', () => {
    expect(press({ key: 't' })).toEqual({ ran: 1, taken: true, wentOn: false });
  });
  it.each<[string, KeyboardEventInit, boolean]>([
    ['another letter', { key: 'x' }, false], ['Ctrl', { key: 't', ctrlKey: true }, false], ['Alt', { key: 't', altKey: true }, false],
    ['Meta', { key: 't', metaKey: true }, false], ['a button inside the line', { key: 't' }, true],
  ])('%s: runs nothing and lets the key go on', (_n, init, inside) => {
    expect(press(init, { inside })).toEqual({ ran: 0, taken: false, wentOn: true });
  });
  it('the letter after g is the jump\'s', () => {
    release = answerJumpWait(() => true);
    expect(press({ key: 't' })).toEqual({ ran: 0, taken: false, wentOn: true });
  });
  it('an action that is off, and a key held down, run nothing but keep the key from the page', () => {
    expect(press({ key: 't' }, { off: true })).toEqual({ ran: 0, taken: true, wentOn: false });
    expect(press({ key: 't', repeat: true })).toEqual({ ran: 0, taken: true, wentOn: false });
  });
});
