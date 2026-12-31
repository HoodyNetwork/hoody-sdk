// Terminal: a chat that waits for an approval, with the keyboard in its message box. Tab and Shift+Tab both reach the card's
// choices within one round, in the AI page and in a Bot's chat. The order is by drawn row over the list and the chat, so in
// the AI page the box keeps its place when the focus leaves it (kit/agent/Composer.tsx, `keepPlace`).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { focusedNode, semanticsOf } from '../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const at = (): { role: string; name: string } => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const n = focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }));
  return { role: n?.role ?? '', name: n?.name ?? '' };
};
const CHATS = [
  { what: 'a Bot', page: 'bots', fx: 'waitingApprove', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief' },
  { what: 'the AI page', page: 'ai', fx: null, path: '/ai/c/s-wait?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1' },
] as const;

for (const c of CHATS) for (const [cols, rows] of [[140, 42], [100, 30], [80, 24]] as const) for (const shift of [false, true]) {
  test(`${c.what}, ${cols}x${rows}: ${shift ? 'Shift+Tab' : 'Tab'} from the message box reaches the card`, async () => {
    s = await renderPage({ page: c.page, fx: c.fx, path: c.path, cols, rows, settleMs: 5000 });
    await s.settle();
    expect(s.settled, s.pendingText).toBe(true);
    const box = (): boolean => at().role === 'textbox' && /^Message /.test(at().name);
    for (let i = 0; i < 200 && !box(); i++) await s.keys.press('tab');
    expect(box(), s.frame).toBe(true);
    const seen: { role: string; name: string }[] = [];
    let round = false;
    // A whole round over the list, its notes and the chat; the limit only ends a walk that never comes back to the box.
    for (let i = 0; i < 200 && !round; i++) {
      await s.keys.press('tab', { shift });
      round = box();
      if (!round) seen.push(at());
    }
    const walk = seen.map((x) => x.name).join(' > ');
    // Shift+Tab from the empty box goes straight to the first answer, Deny; Tab passes them all.
    if (shift) expect(seen[0]?.name, walk).toStartWith('Deny');
    else expect(seen.some((x) => x.role === 'button' && /^Allow once/.test(x.name)), walk).toBe(true);
    expect(round, `the box again within one round: ${walk}`).toBe(true);
  }, 240_000);
}
