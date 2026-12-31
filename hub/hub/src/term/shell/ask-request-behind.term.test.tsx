// A request waits in the Agent pane, and the command search or the New computer window is opened over it: what is typed belongs to
// what stands in front, nothing answers the request, and it still waits when that is closed.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { resetRegistryForTests } from '../../ask/registry';
import { focusedNode, semanticsOf } from '../prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; delete process.env.HUB_ASKFX; resetRegistryForTests(); });

const words = () => s!.frame.replace(/[│┃|█▌]/g, ' ').replace(/\s+/g, ' ');
async function until(ok: () => boolean): Promise<void> {
  const end = performance.now() + 20_000;
  while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 200)); await s!.settle(); }
}
const focused = () => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const f = focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })) as { role: string; name: string } | null;
  return f ? `${f.role} ${f.name}` : 'nothing';
};
// On a small screen the card's buttons may stand below the edge: its head says that it waits.
const waits = () => words().includes('Allow once') || words().includes('Allow this action?');

for (const [cols, rows] of [[80, 24], [120, 40], [200, 60]] as const) {
  test(`${cols}x${rows}: y, n and Enter in the search and in a window over the pane answer nothing`, async () => {
    process.env.HUB_ASKFX = 'approvalStrict';
    s = await renderPage({ page: 'computers', cols, rows, settleMs: 3000 });
    await s.keys.press('j', { meta: true } as never);
    await s.settle();
    await s.keys.type('add a chart');
    await s.keys.press('enter');
    await until(waits);
    expect(waits(), s.frame).toBe(true);
    // In the message box Ctrl+K is the box's own key: the keyboard goes to a button of the request first.
    for (let i = 0; i < 60 && !/^button (Deny|Allow once)/.test(focused()); i++) await s.keys.press('tab', { shift: true });
    const before = focused();
    expect(before).toMatch(/^button (Deny|Allow once)/);

    await s.keys.press('k', { ctrl: true });
    await until(() => words().includes('Command palette'));
    expect(words()).toContain('Command palette');
    await s.keys.type('yny');
    await s.settle();
    expect(words()).toContain('yny');
    await s.keys.press('escape');
    await until(() => !words().includes('Command palette'));
    expect(waits(), s.frame).toBe(true);
    // The rule of docs/focus-keys.md: Deny and Allow never take the keyboard by themselves; the next Tab goes back to it.
    await s.settle();
    expect(focused(), s.frame).toBe('nothing');
    await s.keys.press('tab');
    // Checked at the end, so that a fault here does not hide what the window below does.
    const afterTab = focused();

    await s.keys.press('k', { ctrl: true });
    await until(() => words().includes('Command palette'));
    await s.keys.type('new computer');
    await s.settle();
    await s.keys.press('enter');
    await until(() => words().includes('Create computer'));
    expect(words()).toContain('Create computer');
    await s.keys.press('y');
    await s.keys.press('n');
    await s.settle();
    expect(words()).toContain('Create computer');
    for (let i = 0; i < 3 && words().includes('Create computer'); i++) { await s.keys.press('escape'); await s.settle(); }
    if (!waits()) { await s.keys.press('j', { meta: true } as never); await until(waits); }
    expect(waits(), s.frame).toBe(true);
    expect(words()).not.toContain('Installed chart.js');
    expect(afterTab).toBe(before);
  }, 240_000);
}
