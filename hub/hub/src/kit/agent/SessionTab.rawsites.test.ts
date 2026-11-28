// Vitest: SessionTab draws its raw elements (div, p) exactly as the terminal graph ratchet recorded them
// (scripts/term/graph/baseline.json rawSites, rule R4 of scripts/term/graph/rules.ts). The ratchet itself runs on the
// real tree only in the central check; this pins the one file here, so a new raw element (a second kept-line wrapper
// beside the one HeldGroup, say) or a removed one fails with the tag and both counts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const HUB = join(import.meta.dirname, '..', '..', '..');
const FILE = 'src/kit/agent/SessionTab.tsx';

/** Raw (lower-case, intrinsic) element sites of a TSX text, counted per tag. */
function rawCounts(text: string): Record<string, number> {
  const sf = ts.createSourceFile(FILE, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Record<string, number> = {};
  const visit = (n: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText(sf);
      if (/^[a-z][a-z0-9]*$/.test(tag)) out[tag] = (out[tag] ?? 0) + 1;
    }
    n.forEachChild(visit);
  };
  visit(sf);
  return out;
}

describe('SessionTab raw element sites', () => {
  it('counts tags as written (the counter itself)', () => {
    expect(rawCounts('const x = <div><p>a</p><Band><p /></Band><span>b</span></div>;')).toEqual({ div: 1, p: 2, span: 1 });
  });

  it('match the terminal graph baseline: 9 div and 9 p, nothing else', () => {
    const baseline = JSON.parse(readFileSync(join(HUB, 'scripts/term/graph/baseline.json'), 'utf8')) as { rawSites: string[] };
    const recorded: Record<string, number> = {};
    for (const site of baseline.rawSites) {
      const [file, tag] = site.split('#');
      if (file === FILE && tag) recorded[tag] = (recorded[tag] ?? 0) + 1;
    }
    const now = rawCounts(readFileSync(join(HUB, FILE), 'utf8'));
    expect(now).toEqual(recorded);
    expect(now).toEqual({ div: 9, p: 9 });
  });
});
