// Vitest: Explain on a problem group, pressed on the page, hands the AI helper that group's newest request: its time,
// method, path and status are in the text the drawer shows as sent.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import fixtures from './fixtures';
import strings from './strings.en.json';
import type { World } from './world';

const { default: page } = await import('./page');
const table = strings as Record<string, string>;

const ownMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
afterEach(() => {
  cleanup();
  document.getElementById('hub-main')?.remove();
  if (ownMatchMedia) Object.defineProperty(window, 'matchMedia', ownMatchMedia);
  else delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('problem strip: Explain', () => {
  it('the helper input names the group newest request', async () => {
    // A tall viewport: no media query matches, so the short-pane fold (STRIP_FOLD_QUERY) leaves the strip open.
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
    const main = document.createElement('div');
    main.id = 'hub-main';
    Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => 1200 });
    document.body.appendChild(main);
    await renderPage(page, { path: '/logs' });
    await screen.findByRole('button', { expanded: true, name: new RegExp(`^${table['g.title']}`) }, { timeout: 8000 });
    const row = [...document.querySelectorAll<HTMLElement>('[data-hub-item]')].find((el) => el.dataset.hubItem !== 'spike')!;
    const u = userEvent.setup();
    await act(async () => { await u.click(within(row).getByRole('button', { name: table['act.more'] })); });
    await act(async () => { await u.click(await screen.findByRole('menuitem', { name: new RegExp('^' + table['act.explain']) })); });
    const text = (await screen.findByLabelText(strings['explain.exactly'])) as HTMLTextAreaElement;
    // The page fixture's first group is the burst of failed downloads (fixtures.ts visits, burst).
    const line = text.value.split('\n').find((x) => x.startsWith('| ') && /method=/.test(x)) ?? '';
    // Its members differ only in their time (1.2 s apart): the line carries the newest member's own time, to the
    // millisecond, never another member's.
    const kit = (fixtures as unknown as { states: { many: { world: { data: World } } } }).states.many.world.data.kit ?? [];
    const times = kit.filter((r) => r.serviceName === 'files' && r.method === 'GET' && r.url === '/download/report.pdf' && r.status === 500).map((r) => r.tsMs as number);
    expect(times.length).toBeGreaterThan(10);
    const newest = Math.max(...times);
    expect(new Set(times).size).toBe(times.length);
    expect(line.startsWith(`| ${new Date(newest).toISOString()} `)).toBe(true);
    expect(line).toMatch(/\bmethod=GET\b/);
    expect(line).toMatch(/\bpath=\/download\/report\.pdf\b/);
    expect(line).toMatch(/\bstatus=500\b/);
    expect(text.value.split('\n').filter((x) => x.startsWith('| ') && /method=/.test(x))).toHaveLength(1);
  });
});
