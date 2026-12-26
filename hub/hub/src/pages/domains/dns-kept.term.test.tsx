// A record Hoody keeps by itself says so under its name, with the reason behind a "?": the tab draws in a terminal with it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the DNS records of a domain are drawn, with who keeps a record`, async () => {
    s = await renderPage({ page: 'domains', path: '/domains/ada.dev?tab=dns', cols, rows });
    const frame = await s.settle();
    expect(s.failures).toEqual([]);
    expect(frame).toContain('_dmarc');
    expect(Object.entries(strings).some(([k, v]) => k.startsWith('dns.keptMeta.') && frame.includes(v)), frame).toBe(true);
  }, 180_000);
}
