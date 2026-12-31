// Vitest: a window with a list of sections keeps one height that does not follow the open section, and `lowHead` leaves the
// picture out of the head while the title, its line and the close button stay.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { Drawer } from './Drawer';

afterEach(cleanup);

const show = (lowHead?: boolean) =>
  render(
    <Drawer isOpen onOpenChange={() => {}} title="Settings" subtitle="atlas" resizeKey="low-head-test" lowHead={lowHead}>
      <p>Body</p>
    </Drawer>,
  );

const head = () => screen.getByRole('dialog', { name: 'Settings' }).querySelector('[data-window-head]')!;

describe('Drawer: a low head', () => {
  it('draws the picture as a rule', () => {
    show();
    expect(head().querySelector('[data-window-art]')).not.toBeNull();
  });

  it('leaves it out with lowHead, and keeps the words and the close button', () => {
    show(true);
    expect(head().querySelector('[data-window-art]')).toBeNull();
    expect(head().textContent).toContain('Settings');
    expect(head().textContent).toContain('atlas');
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });
});

describe('Drawer: a window with a list of sections', () => {
  it('has one height of its own, never the whole screen on a tall one', () => {
    const css = readFileSync(join(import.meta.dirname, 'Drawer.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // At least so many px, then a part of the screen, up to a largest height, and always inside the screen.
    const rule = /\.middle:has\(\[data-panel-sections\]\) \{\s*height: min\(max\((\d+)px, (\d+)dvh\), (\d+)px, calc\(100dvh - [^;]+\)\);/.exec(css);
    expect(rule).not.toBeNull();
    expect(Number(rule![1])).toBeGreaterThanOrEqual(520);
    expect(Number(rule![1])).toBeLessThanOrEqual(720);
    expect(Number(rule![2])).toBeLessThanOrEqual(90);
    expect(Number(rule![3])).toBeLessThanOrEqual(1200);
  });
});
