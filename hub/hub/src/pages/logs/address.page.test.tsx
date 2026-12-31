// Vitest: two places of the page an address goes to. Pressing a kind of failure in the time line puts its path into the search field,
// never the host with the computer's ids; Explain on a program's output reads the lines without the values behind "?" and "#".
// drawn: what a press on a group writes into the search field is seen only on the page that holds both
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { payload } from './explain';
import fixtures from './fixtures';
import type { World } from './world';

const { default: page } = await import('./page');
const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const KEY = 'tok_9f8e7d6c5b4a';

const kit = (fixtures as unknown as { states: { many: { world: { data: World } } } }).states.many.world.data.kit ?? [];
const burst = kit.filter((r) => r.serviceName === 'files' && r.method === 'GET' && r.url === '/download/report.pdf' && r.status === 500);
const before = burst.map((r) => r.url);
afterEach(() => {
  cleanup();
  burst.forEach((r, i) => { r.url = before[i]; });
});

describe('where an address goes', () => {
  it.each([
    ['a plain path', '/download/report.pdf', '/download/report.pdf', '/download/report.pdf'],
    ['a path with a number', '/archive/42/report.pdf', '/archive/:n/report.pdf', '/archive'],
  ])('a kind of failure, %s: the search field gets the path, not the host, and its lines are found', async (_, path, template, wanted) => {
    expect(burst.length).toBeGreaterThan(10);
    for (const r of burst) r.url = `https://${ID}-${ID}.example.test${path}?token=${KEY}`;
    await renderPage(page, { path: '/logs', state: 'many' });
    const kind = await screen.findByRole('button', { name: (n) => n.includes(template) && n.endsWith('Show these lines') }, { timeout: 8000 });
    expect(document.body.textContent).not.toContain(KEY);
    const u = userEvent.setup();
    await act(async () => { await u.click(kind); });
    const field = () => screen.getAllByRole('searchbox')[0] as HTMLInputElement;
    await waitFor(() => expect(field().value).not.toBe(''), { timeout: 4000 });
    expect(field().value).toBe(wanted);
    const rows = () => [...document.querySelectorAll<HTMLElement>('[data-key]')].map((el) => el.textContent ?? '').filter((text) => /(GET|POST|PUT|DELETE|PATCH) \//.test(text));
    await waitFor(() => {
      expect(rows().length).toBeGreaterThan(0);
      expect(rows().filter((text) => !text.includes(path))).toEqual([]);
    }, { timeout: 5000 });
  }, 40_000);

  it('Explain on a program\'s output: names stay, values do not', () => {
    const { text, shown } = payload({ subject: `Output of web, search "/in?code=${KEY}"`, snapshot: `listening on :3000\nGET /api/x?token=${KEY}&page=2 failed, see https://h.test/back#state=${KEY}\n` });
    expect(shown).toBe(2);
    expect(text).toContain('| listening on :3000\n');
    expect(text).toContain('/api/x?token=…&page=… failed, see https://h.test/back#state=…');
    expect(text).not.toContain(KEY);
  });
});
