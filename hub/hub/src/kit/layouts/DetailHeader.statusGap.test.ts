// DetailHeader status: a count and a pill beside the title (2 emails, +tag) stand apart by the same gap as the page
// header's meta, never touching.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (css: string, sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const gap = (body: string) => /(?:^|;|\n)\s*gap:\s*([^;]+);/.exec(body)?.[1]?.trim();

describe('DetailHeader status gap', () => {
  it('the status slot spaces its items like the page header meta', () => {
    const status = rule(strip('ListDetailPage.module.css'), '.detailStatus');
    const meta = rule(strip('PageHeader.module.css'), '.meta');
    expect(gap(status)).toBeDefined();
    expect(gap(status)).toBe(gap(meta));
    expect(status).toMatch(/align-items:\s*center/);
  });
});
