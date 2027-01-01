// @vitest-environment happy-dom
// The room of the menus: it ends above a phone's keyboard, and it stays the same element when focus mode takes the bar away.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HubRoom } from './HubRoom';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('ends above the keyboard, also while the phone has zoomed into the field, and is whole again after it', () => {
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
  const view = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', view);
  const { container } = render(<HubRoom bar />);
  const room = container.querySelector<HTMLElement>('[data-hub-room]')!;
  const end = () => room.style.getPropertyValue('inset-block-end');
  expect(end()).toBe('');
  const to = (height: number, offsetTop = 0, scale = 1) => act(() => { Object.assign(view, { height, offsetTop, scale }); view.dispatchEvent(new Event('resize')); });
  to(500);
  expect(end()).toBe('300px');
  to(500, 100);
  expect(end()).toBe('200px');
  to(430, 100, 1.15);
  expect(end()).toBe('270px');
  // Zoomed by hand, no keyboard: the room ends where the visible part does. React Aria cuts a menu there anyway, and so it turns upwards.
  to(400, 0, 2);
  expect(end()).toBe('400px');
  to(400, 400, 2);
  expect(end()).toBe('');
  to(800);
  expect(end()).toBe('');
});

it('stays the same element without the bar', () => {
  const { container, rerender } = render(<HubRoom bar />);
  const room = container.querySelector('[data-hub-room]');
  rerender(<HubRoom bar={false} />);
  expect(container.querySelector('[data-hub-room]')).toBe(room);
  expect(room?.getAttribute('data-hub-room')).toBe('whole');
});
