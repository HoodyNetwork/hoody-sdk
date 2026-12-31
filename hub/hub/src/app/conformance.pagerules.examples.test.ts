import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const hub = join(import.meta.dirname, '../..');
const root = existsSync(join(hub, 'src/pages')) ? hub : process.env.HUB_PAGE_RULES_SOURCE || hub;
const check = require('../../scripts/lint/check-page-examples.cjs') as
  (source: string, tmp: string) => { current: string[]; preview: string[]; pending: string[] };

it('type-checks the printed examples against the scanned Hub and any isolated row exports', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'page-examples-'));
  try {
    const { current, preview, pending } = check(root, tmp);
    expect(current).toContain('Button');
    expect(current).toContain('FieldRow');
    expect(current).toContain('TextField');
    for (const name of ['ListRow', 'GroupHead']) {
      if (existsSync(join(root, 'src/kit/data', name + '.tsx'))) expect([...current, ...preview]).toContain(name);
      else if (!current.includes(name)) expect(pending).toContain(name);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 300000);
