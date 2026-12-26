// "Ask the Agent" in the terminal, typing in the words box: the first keystroke switches the drawer to what Send sends
// (here a longer context), and the box being typed in stays on screen with what was typed. The terminal drawer scrolls
// to a field only when focus moves, so the text that changes sits below the box (AskAgent `readsBelow`).
import { resetCore } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { setStyleTable } from '../../term/jsx/style';
import { installStyleTable } from '../../../scripts/term/style-table';
import { focusedNode, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { AskAgentButton, resetAskAgentForTests, useAskAgent } from './AskAgent';

const C = { id: 'c'.repeat(24), name: 'atlas', status: 'running' };
const LABEL = 'Tell the Agent what you want';
const rules = Array.from({ length: 12 }, (_, i) => `- Allow TCP port ${8000 + i} from 198.51.100.${i}/32`).join('\n');
const EXPLAIN = `Answer only from the rules below.\n\n${rules}`;
// Send's context: a longer guide first, so the reads text grows by several rows on the first keystroke.
const TELL = `${Array.from({ length: 8 }, (_, i) => `Change rules only with your tools, step ${i + 1}: ask me before each change.`).join('\n')}\n\n${rules}`;

function Ask() {
  const a = useAskAgent({
    askKey: 'typed-term', subject: 'the firewall of atlas', source: 'Firewall', computer: C,
    reads: EXPLAIN,
    explain: { run: () => undefined },
    tell: { label: LABEL, check: (text) => ({ q: { text, context: TELL } }) },
  });
  return <><AskAgentButton ask={a} />{a.drawer}</>;
}

let t: TestTerm | null = null;
beforeAll(() => installStyleTable(120), 60_000); // a cold start builds the whole table
afterAll(() => setStyleTable(null));
beforeEach(() => { startFixtureMode(); });
afterEach(() => { t?.renderer.destroy(); t = null; resetAskAgentForTests(); resetCore(); }); // signed out for the next file (one process)
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);

for (const [w, h] of [[80, 24], [120, 40]] as const) {
  test(`${w}x${h}: after the first keystroke the words box and the typed text are on screen`, async () => {
    t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Ask /></PaneSize></OverlayHost></FocusRoot>, { width: w, height: h });
    t.mockInput.pressTab();
    await t.settle();
    t.mockInput.pressEnter();
    await t.settle();
    for (let i = 0; i < 30 && focusedNode(tree())?.role !== 'textbox'; i++) { t.mockInput.pressTab(); await t.settle(); }
    expect(focusedNode(tree())?.role).toBe('textbox');
    const before = await t.settle();
    expect(before).toContain(LABEL);
    t.mockInput.typeText('q');
    await t.settle();
    t.mockInput.typeText('uokka');
    const f = await t.settle();
    // The switch happened: Send's context is in the drawer (maybe below the fold), the box still has the focus.
    expect(focusedNode(tree())?.role).toBe('textbox');
    expect(f).toContain(LABEL);
    expect(f).toContain('quokka');
  });
}
