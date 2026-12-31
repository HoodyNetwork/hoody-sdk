// Tab onto an InfoTip on the AI page must not draw "This page could not be drawn" (Maximum update depth exceeded,
// "In: Pressable < Box < InfoTip < Box < DomBox < Dom"). The glance is a tip layer; the app's focus scope went inactive
// under any layer, so the trigger lost the focus, the glance hid, the scope came back, the glance showed again.
// Fix: only key-taking layers deactivate the page's scope (App.tsx PageRoot, prim/Overlay.ts useLayerCount trapping).
// This drives the real page: AI > Agents, Tab through the whole list (the question at the top and the Tools column's tip,
// under DomBox and in the table's head) and on; every InfoTip trigger shows its tip and keeps the focus, nothing loops.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import agentStrings from './agents/strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

const focused = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; const n = focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })); return n ? { role: n.role, name: n.name } : null; };
const loops = () => s!.errors.filter((e) => e.includes('Maximum update depth'));

test('AI agents: Tab through every InfoTip in the list; each shows its tip, keeps the focus, no update loop', async () => {
  s = await renderPage({ page: 'ai', cols: 120, rows: 40 });
  await s.settle();
  for (let i = 0; i < 160 && !(focused()?.role === 'link' && focused()?.name === 'Agent roles'); i++) await s.keys.press('tab');
  expect(focused()?.name).toBe('Agent roles');
  await s.keys.press('enter');
  await s.settle();
  const tips = new Set<string>();
  // A whole round: the focus starts in the list and comes back to the question over the menu and the page's links.
  for (let i = 0; i < 60; i++) {
    await s.keys.press('tab');
    expect(s.failures).toEqual([]);
    expect(loops()).toEqual([]);
    expect(s.frame).not.toContain('could not be drawn');
    const f = focused();
    // An InfoTip trigger of the page: the question at the top, or a column's own tip ("About <column>").
    if (f && (/^About /.test(f.name) || f.name === agentStrings['notABot.q'])) {
      tips.add(f.name);
      await new Promise((r) => setTimeout(r, 100));
      await s.settle();
      expect(focused()?.name).toBe(f.name);
      expect(s.frame).toMatch(/┌[^\n]*\n[^\n]*│ /);
    }
  }
  // Both were reached: the question, and the Tools column's tip (no agent a person can start has a model of its own here,
  // so there is no Own model column).
  expect([...tips].sort()).toEqual([`About ${agentStrings['col.tools']}`, agentStrings['notABot.q']].sort());
  expect(s.trapsAt).toEqual([]);
}, 240_000);
