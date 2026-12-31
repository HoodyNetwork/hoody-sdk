// g then g goes to the place left last. A held-down g does not, and with no such place g begins the jump anew.
import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { useGlobalKeys, type GlobalKeyActions } from './keys';

const pages = [{ id: 'home', path: '/home' }] as unknown as PageManifest[];
const setup = (there: boolean) => {
  const go = vi.fn<(path: string) => void>();
  const lastPlace = vi.fn(() => there);
  const none = () => undefined;
  renderHook(() => useGlobalKeys(pages, { palette: none, shortcuts: none, toggleSidebar: none, toggleAsk: none, go, lastPlace } satisfies GlobalKeyActions));
  return { go, lastPlace };
};
const press = (key: string, more: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key, ...more });

describe('g g', () => {
  it('goes to the place left last, once, and the wait is over', () => {
    const { go, lastPlace } = setup(true);
    press('g');
    expect(lastPlace).not.toHaveBeenCalled();
    press('g');
    expect(lastPlace).toHaveBeenCalledTimes(1);
    press('h');
    expect(go).not.toHaveBeenCalled();
  });
  it('a held-down g only waits on', () => {
    const { go, lastPlace } = setup(true);
    press('g');
    press('g', { repeat: true });
    expect(lastPlace).not.toHaveBeenCalled();
    press('h');
    expect(go).toHaveBeenCalledWith('/home');
  });
  it('with no such place the second g begins the jump anew', () => {
    const { go } = setup(false);
    press('g');
    press('g');
    press('h');
    expect(go).toHaveBeenCalledWith('/home');
  });
  it('is left alone while one types', () => {
    const { lastPlace } = setup(true);
    const field = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(field, { key: 'g' });
    fireEvent.keyDown(field, { key: 'g' });
    field.remove();
    expect(lastPlace).not.toHaveBeenCalled();
  });
});
