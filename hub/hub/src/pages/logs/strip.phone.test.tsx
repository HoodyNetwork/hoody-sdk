// Vitest: on a phone-sized page the "What keeps going wrong" strip starts collapsed, so its rows do not push the list
// below the fold; its toggle opens it, and a burst of problems stays said (with Around this moment) while it is folded. On a wide page it starts open (unless the person closed it). Size comes from the
// page frame (#hub-main); on a wider page a short viewport (STRIP_FOLD_QUERY) folds it too, so the log rows keep the pane.
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent } from '@app/testing';
import strings from './strings.en.json';

const { default: page } = await import('./page');
const { STRIP_FOLD_QUERY } = await import('./view');
const table = strings as Record<string, string>;

const mainOf = (width: number) => {
  const main = document.createElement('div');
  main.id = 'hub-main';
  Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => width });
  document.body.appendChild(main);
};
const problemRows = () => document.querySelectorAll('[data-hub-item]');
/** The viewport's height queries: only the given query matches (jsdom has no matchMedia of its own). */
const viewportMatches = (matching: string | null) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: query === matching, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
  });
};

const ownMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
const restoreMatchMedia = () => {
  if (ownMatchMedia) Object.defineProperty(window, 'matchMedia', ownMatchMedia);
  else delete (window as { matchMedia?: unknown }).matchMedia;
};

describe('problem strip on a phone', () => {
  afterEach(() => {
    document.getElementById('hub-main')?.remove();
    restoreMatchMedia();
  });

  it('starts collapsed at 390 px and opens from its toggle', async () => {
    mainOf(390);
    await renderPage(page, { path: '/logs' });
    const toggle = await screen.findByRole('button', { expanded: false, name: /kinds? of problem/i }, { timeout: 8000 });
    expect(problemRows()).toHaveLength(0);
    // Folded, the burst is its own band: its sentence and Around this moment stay on the page.
    expect(screen.getByText(/^Problems jumped around/)).toBeTruthy();
    expect(screen.getByRole('button', { name: table['act.around']! })).toBeTruthy();
    await act(async () => {
      await userEvent.setup().click(toggle);
    });
    expect(await screen.findByRole('button', { expanded: true, name: new RegExp(`^${table['g.title']}`) })).toBeTruthy();
    expect(problemRows().length).toBeGreaterThan(0);
  });

  it('starts open on a wide page', async () => {
    viewportMatches(null); // a tall viewport: the short-pane fold (STRIP_FOLD_QUERY) is not in play
    mainOf(1200);
    await renderPage(page, { path: '/logs' });
    await screen.findByRole('button', { expanded: true, name: new RegExp(`^${table['g.title']}`) }, { timeout: 8000 });
    expect(problemRows().length).toBeGreaterThan(0);
  });
});

describe('problem strip on a short desktop pane (the height query)', () => {
  afterEach(() => {
    document.getElementById('hub-main')?.remove();
    restoreMatchMedia();
  });

  it('folds by default when the pane is short (1440x900, 1920x1080), and opening shows the burst, 3 kinds and "N more"', async () => {
    expect(STRIP_FOLD_QUERY).toBe('(max-height: 1249px)');
    viewportMatches(STRIP_FOLD_QUERY);
    mainOf(1200);
    await renderPage(page, { path: '/logs' });
    const toggle = await screen.findByRole('button', { expanded: false, name: /kinds? of problem/i }, { timeout: 8000 });
    expect(problemRows()).toHaveLength(0);
    expect(screen.getByText(/^Problems jumped around/)).toBeTruthy();
    const user = userEvent.setup();
    await act(async () => {
      await user.click(toggle);
    });
    await screen.findByRole('button', { expanded: true, name: new RegExp(`^${table['g.title']}`) });
    expect(problemRows()).toHaveLength(4); // the burst + 3 kinds
    const more = screen.getByRole('button', { name: /^\d+ more kinds?$/ });
    const hidden = Number(/^(\d+)/.exec(more.textContent ?? '')![1]);
    await act(async () => {
      await user.click(more);
    });
    expect(problemRows()).toHaveLength(4 + hidden);
  });

  it('a tall pane (the query does not match) starts open with the burst, 3 kinds and "N more"', async () => {
    viewportMatches(null);
    mainOf(1200);
    await renderPage(page, { path: '/logs' });
    await screen.findByRole('button', { expanded: true, name: new RegExp(`^${table['g.title']}`) }, { timeout: 8000 });
    expect(problemRows()).toHaveLength(4);
    expect(screen.getByRole('button', { name: /^\d+ more kinds?$/ })).toBeTruthy();
  });
});

