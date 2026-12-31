// AI Memory, the projects table: the Project cell is two stacked lines on the web (the name; its folder) in a taller
// row. Each row takes as many lines as its cell holds: a one-line row would drop the folder line and cut every name ("my-app…",
// "General…") while half the column stays empty. As on
// the web: a name that fits its column is never cut, and its folder is on the line under it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import { awaitText } from '../../../../../scripts/term/wait-text';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// The width is what is tested. The height only has to hold the page's first lines and the card with the switch above the
// table: a session's frame is the visible screen.
for (const [cols, rows] of [[80, 45], [120, 40]] as const) {
  test(`${cols}x${rows}: a project name with room in its column is not cut; its folder is under it`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/knowledge/memory', cols, rows });
    // Memory is a lazy view inside the AI page (tab.tsx) whose import settle does not count: after an earlier file
    // loaded the AI page, settle can return on its Skeleton. Wait for the table, as a shot's wait text does.
    let frame = await s.settle();
    const page = s;
    await awaitText({ settle: async () => { frame = await page.settle(); } }, () => frame.includes('things remembered'), { ms: 20_000 });
    const lines = frame.split('\n');
    expect(lines.some((l) => l.includes('things remembered'))).toBe(true);
    expect(lines.filter((l) => /\b(my-app|General)…/.test(l))).toEqual([]);
    const shop = lines.findIndex((l) => /▪ my-app\b/.test(l));
    expect(shop).toBeGreaterThan(0);
    expect(lines[shop]).toMatch(/my-app +\d+ things remembered/);
    expect(lines[shop + 1]).toContain('/home/ada/projects/my-app');
    const every = lines.findIndex((l) => /▪ General/.test(l));
    expect(lines[every + 1]).toContain('Counts in every project');
    expect(s.failures).toEqual([]);
  }, 180_000);
}
