// Terminal: after the person has decided on a Bot's approval, the line that names the decision and says what the Bot does now stays
// once the card is gone, whole at 80 columns, until the thread has its next message (the web's twin: decided.line.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { queryClient } from '@core';
import { withGateArm } from '@kit/agent/gateArm';
import K from '@kit/agent/Conversation.strings.en.json';
import type { LogPage } from './data';
import S from './strings.en.json';

let s: PageSession | null = null;
let unArm: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; unArm?.(); unArm = null; });

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const focused = (): string => { const r = s!.renderer as unknown as { root: never; stdin: never }; return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? ''; };
/** The frame as one text: a wrapped sentence is whole in it. */
const words = (): string => s!.frame.replace(/[│┃]/g, ' ').replace(/\s+/g, ' ');
function next<T>(name: 'view' | 'log', change: (was: T) => T): void {
  const q = queryClient.getQueryCache().getAll().find((x) => x.queryKey[2] === name && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
  if (!q) throw new Error(`no ${name} query`);
  queryClient.setQueryData(q.queryKey, (d: Record<string, T> | undefined) => ({ ...d, [CHIEF]: change((d ?? {})[CHIEF] as T) }));
}
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 40 && !ok(); i++) { await sleep(250); await s!.settle(); }
}

for (const [cols, rows, name, was, now] of [
  [120, 40, 'Allow once', K['agent.d.once'], S['gate.next.once']],
  [80, 24, 'Deny', K['agent.d.deny'], S['gate.next.deny']],
] as const) {
  test(`${name} at ${cols}x${rows}: the line stays once the card is gone, until the Bot's next message`, async () => {
    unArm = withGateArm(600, () => performance.now());
    s = await renderPage({ page: 'bots', fx: 'waitingApprove', path: `/bots?sel=${CHIEF}`, cols, rows, settleMs: 3000 });
    await until(() => s!.frame.includes('Deny'));
    // From the card the first Tab goes to the message box, so this is once round the whole page: 81 steps at 120x40.
    for (let i = 0; i < 90 && !focused().startsWith(name); i++) await s.keys.press('tab');
    expect(focused().startsWith(name), focused()).toBe(true);
    await sleep(800); await s.settle();
    await s.keys.press('return');
    await until(() => words().includes(now));
    expect(words(), s.frame).toContain(`${was} · ${now}`);
    next<Record<string, unknown>>('view', (b) => ({ ...b, gate: null, turnRunning: true, turnId: 'turn-9' }));
    await until(() => !s!.frame.includes('Allow once'));
    expect(words(), s.frame).toContain(`${was} · ${now}`);
    next<LogPage>('log', (p) => ({ ...p, rows: [...p.rows, { seq: Math.max(...p.rows.map((x) => x.seq)) + 1, kind: 'bot', text: 'That is done.', at: new Date().toISOString(), raw: null, delegateTitle: null, sender: null }] }));
    await until(() => words().includes('That is done.'));
    expect(words(), s.frame).toContain('That is done.');
    expect(words(), s.frame).not.toContain(now);
  }, 240_000);
}
