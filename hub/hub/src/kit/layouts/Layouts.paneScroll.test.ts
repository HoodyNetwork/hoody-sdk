// A DetailPage in a ListDetail pane with room scrolls only its body (the pane body, or the tab's panel). Each of those
// scroll boxes must be the containing block of what it holds, as ListDetailPage's .detailScroll and .listBody are. If not,
// an absolute box inside (a visually hidden status line, a checkbox's input) is placed against .detailScroll at its
// unscrolled place far down the body, and the pane scrolls past its footer into blank space (Programs and Scripts detail
// panes did: 150-450 px at 1440x900).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({ sel: (m[1] ?? '').trim(), body: m[2] ?? '' }));
const scrolls = (body: string) => /(?:^|[;\s])overflow(?:-y)?\s*:\s*(?:[a-z]+\s+)?(?:auto|scroll)\s*;/.test(body);

describe('the in-pane detail scroll boxes contain what they hold', () => {
  it('the pane body and the tab panel scroll, each as position: relative', () => {
    const body = rules.find((r) => r.sel === '[data-detail-scroll] > .inPane > .paneBody');
    const panel = rules.find((r) => r.sel === '[data-detail-scroll] > .inPane .paneTabs > .tabPanel');
    expect(body?.body).toMatch(/overflow-y:\s*auto/);
    expect(body?.body).toMatch(/\n\s*position:\s*relative;/);
    expect(panel?.body).toMatch(/overflow-y:\s*auto/);
    expect(panel?.body).toMatch(/\n\s*position:\s*relative;/);
  });

  it('every rule that makes a box inside a detail pane scroll also makes it a containing block', () => {
    const inPane = rules.filter((r) => r.sel.includes('[data-detail-scroll]') && scrolls(r.body));
    expect(inPane.length).toBeGreaterThanOrEqual(2);
    for (const r of inPane) expect(r.body, r.sel).toMatch(/\n\s*position:\s*(relative|absolute|sticky|fixed);/);
  });
});
