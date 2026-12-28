// Which scrollbar base.css gives each engine, in normal colours and in high contrast (forced colours). Every scroller gets
// the standard thin bar; where the engine draws ::-webkit-scrollbar that is taken back, so the kit's own bar shows; high
// contrast keeps the system's own bar, its width and its colours. The question that parts the engines must be one an engine
// answers "yes" to only when it draws those parts: Firefox (read in 153) says yes to ::-webkit-scrollbar and draws none of
// it, so a block asked by that name alone leaves it with neither: the desktop's own 12 px bar on a grey band.
// This reads the text of base.css against a table of answers: it proves which rules win, not what a browser paints. What a
// browser draws: scrollbar.engines.spec.ts, and scrollthumb.spec.ts for the kit's own bar in Chromium.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type Node, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

const base = postcss.parse(readFileSync(join(import.meta.dirname, 'base.css'), 'utf8'));

/** What each engine answers to the parts of the question. `draws`: it paints the ::-webkit-scrollbar parts. Firefox: read from
 *  the browser (153). Chromium and Safari: from what they are known to support, not read from one. `firefox later` is a
 *  Firefox that has learned the thumb's name too and still draws nothing of it. */
const ENGINES = {
  firefox: { draws: false, yes: ['selector(::-webkit-scrollbar)', '-moz-appearance: none'] },
  'firefox later': { draws: false, yes: ['selector(::-webkit-scrollbar)', 'selector(::-webkit-scrollbar-thumb)', '-moz-appearance: none'] },
  chromium: { draws: true, yes: ['selector(::-webkit-scrollbar)', 'selector(::-webkit-scrollbar-thumb)'] },
  safari: { draws: true, yes: ['selector(::-webkit-scrollbar)', 'selector(::-webkit-scrollbar-thumb)'] },
} as const;
type Engine = keyof typeof ENGINES;
const ASKED = ['selector(::-webkit-scrollbar)', 'selector(::-webkit-scrollbar-thumb)', '-moz-appearance: none'];

/** `a and (not (b))`, the one shape used. A part this test does not know is an error, never a silent "no". */
function supports(question: string, engine: Engine): boolean {
  const yes: readonly string[] = ENGINES[engine].yes;
  return question.split(/\s+and\s+/).every((part) => {
    const not = /^\(not \((.+)\)\)$/.exec(part);
    const asked = not ? not[1]! : part;
    expect(ASKED, 'a part this test knows').toContain(asked);
    return yes.includes(asked) !== !!not;
  });
}

/** Every block the rule stands in applies to this engine and these colours. */
function applies(rule: Rule, engine: Engine, highContrast: boolean): boolean {
  for (let up: Node | undefined = rule.parent; up && up.type !== 'root'; up = up.parent) {
    expect(up.type, 'a scrollbar rule stands in at-rules only').toBe('atrule');
    const { name, params } = up as AtRule;
    if (name === 'supports') {
      if (!supports(params, engine)) return false;
    } else {
      expect(`@${name} ${params}`, 'a block this test knows').toMatch(/^@media \(forced-colors: (active|none)\)$/);
      if (params.includes('active') !== highContrast) return false;
    }
  }
  return true;
}

/** The standard properties that win on every scroller (`*`, so the last one that applies), and whether the kit's bar shows. */
function bar(engine: Engine, highContrast: boolean): { width: string; color: string; kit: boolean } {
  const won = { width: 'auto', color: 'auto' };
  let painted = false;
  base.walkRules((rule) => {
    const parts = /::-webkit-scrollbar/.test(rule.selector);
    const standard = rule.selector === '*' && rule.some((d) => d.type === 'decl' && d.prop.startsWith('scrollbar-'));
    if ((!parts && !standard) || !applies(rule, engine, highContrast)) return;
    if (parts) painted = true;
    else rule.walkDecls(/^scrollbar-(width|color)$/, (d) => { won[d.prop === 'scrollbar-width' ? 'width' : 'color'] = d.value; });
  });
  // An engine that draws the parts ignores them while either standard property is set.
  return { ...won, kit: painted && ENGINES[engine].draws && won.width === 'auto' && won.color === 'auto' };
}

describe('the scrollbar each engine draws', () => {
  it.each(['firefox', 'firefox later'] as const)('%s keeps the thin bar in the token colour', (engine) => {
    expect(bar(engine, false)).toEqual({ width: 'thin', color: 'var(--hx-scroll-thumb) transparent', kit: false });
  });

  it.each(['chromium', 'safari'] as const)('%s draws the kit bar', (engine) => {
    expect(bar(engine, false)).toEqual({ width: 'auto', color: 'auto', kit: true });
  });

  it.each(['firefox', 'firefox later', 'chromium', 'safari'] as const)('%s in high contrast draws the system bar: nothing of the kit is set or painted on it', (engine) => {
    expect(bar(engine, true)).toEqual({ width: 'auto', color: 'auto', kit: false });
  });
});
