// usePaneWidth keeps each width under its own key and kind: switching the key reads the new key's width and never writes
// the old width under it. PaneSeparator drags only with the primary button.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { PaneSeparator, usePaneWidth } from './PaneSeparator';
import { paneWidthKey } from './paneWidth';

const RANGE = { min: 200, max: 600, def: 300 };

let setKey: (k: string) => void = () => {};
let setWidth: (w: number) => void = () => {};
function Probe({ first }: { first: string }) {
  const [key, setK] = useState(first);
  const [w, setW] = usePaneWidth(key, 'list', RANGE);
  setKey = setK;
  setWidth = setW;
  return <output data-testid="w">{w}</output>;
}

beforeEach(() => {
  boot();
  window.localStorage.clear();
});

describe('usePaneWidth: one width per key', () => {
  it('switching keys reads each key\'s own width and keeps both', () => {
    window.localStorage.setItem(paneWidthKey('alpha', 'list'), '250');
    window.localStorage.setItem(paneWidthKey('beta', 'list'), '480');
    render(<Probe first="alpha" />);
    expect(screen.getByTestId('w')).toHaveTextContent('250');
    act(() => setKey('beta'));
    expect(screen.getByTestId('w')).toHaveTextContent('480');
    expect(window.localStorage.getItem(paneWidthKey('beta', 'list'))).toBe('480');
    expect(window.localStorage.getItem(paneWidthKey('alpha', 'list'))).toBe('250');
    act(() => setWidth(520));
    expect(window.localStorage.getItem(paneWidthKey('beta', 'list'))).toBe('520');
    act(() => setKey('alpha'));
    expect(screen.getByTestId('w')).toHaveTextContent('250');
    expect(window.localStorage.getItem(paneWidthKey('alpha', 'list'))).toBe('250');
  });

  it('a key with nothing stored starts at the default, not the last key\'s width', () => {
    window.localStorage.setItem(paneWidthKey('alpha', 'list'), '450');
    render(<Probe first="alpha" />);
    act(() => setKey('gamma'));
    expect(screen.getByTestId('w')).toHaveTextContent('300');
    expect(window.localStorage.getItem(paneWidthKey('gamma', 'list'))).toBeNull();
  });

  it('writes nothing on mount, and only a width the person sets: a default that changes later still reaches this browser', () => {
    render(<Probe first="alpha" />);
    expect(screen.getByTestId('w')).toHaveTextContent('300');
    expect(window.localStorage.getItem(paneWidthKey('alpha', 'list'))).toBeNull();
    act(() => setWidth(420));
    expect(window.localStorage.getItem(paneWidthKey('alpha', 'list'))).toBe('420');
    expect(screen.getByTestId('w')).toHaveTextContent('420');
  });

  it('a stored width still wins over the default', () => {
    window.localStorage.setItem(paneWidthKey('alpha', 'list'), '450');
    render(<Probe first="alpha" />);
    expect(screen.getByTestId('w')).toHaveTextContent('450');
  });
});

describe('PaneSeparator drag', () => {
  beforeEach(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
  });

  it('a secondary-button press never resizes', () => {
    const onChange = vi.fn();
    render(<PaneSeparator value={300} range={RANGE} onChange={onChange} dir={1} label="Resize" />);
    const handle = screen.getByRole('separator', { name: 'Resize' });
    fireEvent.pointerDown(handle, { button: 2, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 160, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a primary-button drag resizes', () => {
    const onChange = vi.fn();
    render(<PaneSeparator value={300} range={RANGE} onChange={onChange} dir={1} label="Resize" />);
    const handle = screen.getByRole('separator', { name: 'Resize' });
    fireEvent.pointerDown(handle, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 160, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(360);
  });
});
