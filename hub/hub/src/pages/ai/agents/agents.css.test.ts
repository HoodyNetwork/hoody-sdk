// The Agents view's own CSS. The table and the detail are ListDetailPage's panes (it stacks them on a narrow
// page itself), so this file holds no grid of its own and no size container: a second narrowing rule would fight the layout's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'agents.module.css'), 'utf8');
const view = readFileSync(join(__dirname, 'AgentsView.tsx'), 'utf8');
const rule = (sel: string) => css.match(new RegExp(`^\\${sel} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';

describe('agents.module.css', () => {
  it('has no index grid and no size container: ListDetailPage owns the two panes and their narrowing', () => {
    expect(css).not.toMatch(/container-type/);
    expect(css).not.toMatch(/@container/);
    expect(css).not.toMatch(/grid-template-columns/);
  });
  it('the line under an agent\'s name is a line of its own, starts where the name starts, and may shrink with its column', () => {
    expect(rule('.goodFor')).toMatch(/display:\s*block/);
    expect(rule('.goodFor')).toMatch(/min-inline-size:\s*0/);
    expect(rule('.goodFor')).toMatch(/padding-inline-start:\s*calc\(var\(--icon-md\) \+ var\(--sp-1\)\)/);
  });
  it('the detail is one article that holds the settings, the tools and, in the More settings fold, the file, with room between them', () => {
    expect(rule('.detail')).toBe('');
    expect(rule('.overview')).toMatch(/gap:\s*var\(--sp-5\)/);
    expect(view).toMatch(/<AgentOverview[\s\S]*<AgentTools[\s\S]*<Disclosure[\s\S]*<AgentFacts[\s\S]*<AgentFileSettings[\s\S]*<AgentSource[\s\S]*<\/Disclosure>[\s\S]*<\/AgentOverview>/);
  });
});
