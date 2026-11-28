// @vitest-environment node
// Page terminal siblings reach the kit through @kit, never by relative path into src/kit (hub/page-boundaries; the
// TERMINAL_SWEEP makes it a warning in .term files, so it is checked here as a hard zero for the files that were
// migrated). LogList.term.tsx, SecuritySummary.term.tsx and UrlFrame.term.tsx still reach terminal-only modules
// (focus, semantics, tables, the scroll owner, the icon glyph table), which the web @kit barrel cannot re-export.
import fs from 'node:fs';
import path from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { lintMs } from './conformance/budget';

const HUB = path.resolve(__dirname, '..', '..');
const eslint = new ESLint({ cwd: HUB, overrideConfigFile: path.join(HUB, 'eslint.config.js'), ruleFilter: ({ ruleId }) => ruleId === 'hub/page-boundaries' });
const FILES = ['bots/parts/TaskCell.term.tsx', 'programs/parts/NameCell.term.tsx', 'schedules/parts/NameCell.term.tsx'];

describe('terminal page siblings import the kit through @kit', () => {
  it('the migrated files have no page-boundary finding', async () => {
    for (const f of FILES) {
      const file = path.join(HUB, 'src', 'pages', f);
      const [r] = await eslint.lintText(fs.readFileSync(file, 'utf8'), { filePath: file });
      expect(r!.messages.map((m) => m.message), f).toEqual([]);
    }
  }, lintMs(120_000));

  it('a relative import into the kit is still reported in a .term file', async () => {
    const file = path.join(HUB, 'src', 'pages', 'bots', 'parts', 'TaskCell.term.tsx');
    const [r] = await eslint.lintText("import { MarkCell } from '../../../kit/data/cells';\nexport const x = MarkCell;\n", { filePath: file });
    expect(r!.messages.some((m) => m.ruleId === 'hub/page-boundaries')).toBe(true);
  }, lintMs(60_000));
});
