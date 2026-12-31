// A kind of problem with a very long address: the address ends in "…" and how often it failed stays beside it. The address took the
// whole row, and the count was drawn past its end, where nobody saw it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[120, 40], [200, 50]] as const) {
  test(`${cols}x${rows}: the count stands in the row of the address`, async () => {
    s = await renderPage({ page: 'logs', fx: 'failedOne', cols, rows });
    const frame = await s.settle();
    const row = frame.split('\n').find((l) => l.includes('POST /api/v1/agent/sessions')) ?? '';
    expect(row, frame).toMatch(/Agent POST \/api\/v1\/agent\/sessions\S*…\s+Failed\s+1\s+\[⋯\]/);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
