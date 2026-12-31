// Where a Drawer stands (windowPlace.ts): a window that makes or changes something floats in the middle at a set width,
// with no resizer and no remembered width; only what is read beside the page stands at the side and can be resized.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Drawer } from './Overlays';
import { windowLow, windowPlace, windowRoomy, windowWidth } from './windowPlace';

const box = () => screen.getByRole('dialog').parentElement as HTMLElement;

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '#/computers';
});
afterEach(cleanup);

describe('windowPlace', () => {
  it('a panel nobody listed is a window in the middle; a listed reading panel stays at the side', () => {
    expect(windowPlace('some-new-form')).toBe('middle');
    expect(windowPlace('files-preview')).toBe('side');
    expect(windowPlace('notifications-notice')).toBe('side');
  });

  it('two widths: wide for code and sections, the form width for the rest', () => {
    expect(windowWidth('some-new-form')).toBe('form');
    expect(windowWidth('bots-settings')).toBe('wide');
  });

  it('larger still for the windows with pages of settings beside a menu, and only those', () => {
    expect(['bots-chat-apps', 'bots-settings', 'scripts-ai-drawer', 'some-new-form'].filter(windowRoomy)).toEqual(['bots-chat-apps', 'bots-settings']);
  });

  it("a Bot's settings and a new computer's are as high as their menu needs; a chat app's window keeps the height of the screen", () => {
    expect(['bots-chat-apps', 'bots-settings', 'computers-create', 'scripts-ai-drawer', 'some-new-form'].filter(windowLow)).toEqual(['bots-settings', 'computers-create']);
  });
});

describe('a Drawer in the middle', () => {
  it('has no resizer and leaves a width stored for the old panel unused', () => {
    window.localStorage.setItem('hub.v3.pane.drawer.t-place.width', '900');
    render(<Drawer resizeKey="t-place" isOpen onOpenChange={() => undefined} title="New thing">body</Drawer>);
    expect(screen.queryByRole('separator')).toBeNull();
    expect(box().style.getPropertyValue('--drawer-w')).toBe('');
  });

  it('place="side" keeps the panel at the edge, with its resizer', () => {
    render(<Drawer place="side" resizeKey="t-place-side" isOpen onOpenChange={() => undefined} title="A log">body</Drawer>);
    expect(screen.getByRole('separator', { name: 'Resize panel' })).toBeInTheDocument();
  });
});
