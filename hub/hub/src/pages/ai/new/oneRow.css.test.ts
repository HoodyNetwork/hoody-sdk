// The composer's controls are one line, read from source (the pictures show the drawn page): labels are cut with an ellipsis and Send
// stays at the end of the same row; the kit composer gives its start part the width Send leaves whenever it holds chips. The message box
// measures its row instead (kit/chat rowFit.test.tsx).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const kitCss = src('../../../kit/agent/Conversation.module.css');
/** The declarations of the first rule whose selector is exactly `sel`. */
function rule(css: string, sel: string): string {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if ((m[1] as string).trim() === sel) return m[2] as string;
  return '';
}
describe('composer controls on one line', () => {
  it('Allow everything stays visible on the approvals chip as its warning icon (and in its accessible summary), in the neutral chip look', () => {
    const tsx = src('NewChat.tsx');
    expect(tsx).toMatch(/icon=\{approvalsNow === 'everything' \? 'warn' : 'lock'\} literal shrink aria-label=\{t\('options\.chipSummary'/);
    expect(tsx).toMatch(/defaultNow === 'everything' \? tm\('am\.state\.everything'\)/);
    expect(tsx).not.toMatch(/tone: 'danger'/);
  });
  it('the agent chip shows the short agent name (General), and its accessible name says the same word', () => {
    const tsx = src('NewChat.tsx');
    expect(tsx).toMatch(/aria-label=\{t\('agent\.chip', \{ name: choices\.agent\.kind === 'general' \? t\('agent\.generalShort'\) : agentChip \}\)\}>\s*\{choices\.agent\.kind === 'general' \? t\('agent\.generalShort'\) : agentChip\}/);
  });
  it('kit composer: with chips the start part takes only what the end part (Send) leaves, so Send stays on the row', () => {
    expect(rule(kitCss, '.actionFit')).toContain('flex: 1 1 0');
    expect(src('../../../kit/agent/Composer.tsx')).toContain('cx(s.actionStart, p.tools !== undefined && !p.auto && s.actionFit)');
    expect(rule(kitCss, '.actionEnd')).toContain('flex: none');
  });
  it('the conversation approval chip may be cut, its warning icon kept, in the neutral chip look', () => {
    const tsx = src('../../../kit/agent/ApprovalMode.tsx');
    expect(tsx).toMatch(/<ApprovalChip [^>]*warn=\{state === 'everything'\}/);
    const chip = src('../../../kit/agent/ApprovalChip.tsx'); // the one chip of every message box
    expect(chip).toMatch(/icon=\{warn \? 'warn' : 'lock'\} literal shrink nameTooltip/);
    expect(chip).not.toMatch(/danger/);
  });
});
