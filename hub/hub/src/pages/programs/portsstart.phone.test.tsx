// Start a port on a phone: the open program's Ports section keeps its Start a port button in sight, where the
// narrow content folds a section's other actions into More actions. Beside it the header's Launch an app is still
// there, drawn quiet.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import runStrings from './run/strings.en.json';
import strings from './strings.en.json';

// Every observer reports a phone's content width, like a real layout at 390 px.
const WIDTH = 390;

beforeEach(() => {
  // The page region a bar measures when no nearer content container is marked, as the kit's fold tests set it up.
  const main = document.createElement('main');
  main.id = 'hub-main';
  Object.defineProperty(main, 'clientWidth', { configurable: true, value: WIDTH });
  document.body.appendChild(main);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: WIDTH, height: 800 }, contentBoxSize: [{ inlineSize: WIDTH, blockSize: 800 }] }], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  document.getElementById('hub-main')?.remove();
  vi.unstubAllGlobals();
});

describe('programs on a phone: Start a port', () => {
  it('is a button of the Ports section, not an item behind More actions', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A2' });
    const pane = await screen.findByRole('region', { name: 'Details' }, { timeout: 8000 });
    const start = await within(pane).findByRole('button', { name: strings['port.startA'] }, { timeout: 8000 });
    expect(start.closest('[role="menu"]')).toBeNull();
    // The page keeps its own field to start something new beside it.
    expect(screen.getByRole('region', { name: runStrings['run.label'] })).toBeInTheDocument();
  }, 40000);
});
