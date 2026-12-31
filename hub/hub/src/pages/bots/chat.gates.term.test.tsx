// "Can steer" for a person of a chat app, in the terminal: it says what deciding approvals means, and the question before it stands
// in the dialog's place. No leaves the box empty, yes ticks it (the web's twin: chat.people.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { named, openChatSection, pressNamed } from '../../../scripts/term/chat-section';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const ASK = strings['chan.gates.askTitle'];
/** The question's box as one line of words: from its left border (a sign may stand before the title) to its right one, wrapping dropped. */
const question = (): string => {
  const lines = s!.frame.split('\n');
  const from = lines.filter((line) => line.includes(ASK)).map((line) => line.lastIndexOf('│', line.indexOf(ASK)) + 1)[0] ?? 0;
  return lines.map((line) => line.slice(from).split('│')[0]).join(' ').replace(/\s+/g, ' ');
};

for (const [cols, rows] of [[80, 24], [120, 40]] as const)
  test(`${cols}x${rows}: the question stands in the dialog's place, and only a yes ticks the box`, async () => {
    s = await renderPage({ page: 'bots', fx: 'idle', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps&app=ch-tg', cols, rows, settleMs: 3000 });
    const gates = () => named(s!, 'checkbox', strings['chan.right.gates'])[0]?.states.checked;
    await openChatSection(s, 'people');
    await pressNamed(s, 'button', strings['chan.person.add']);
    await pressNamed(s, 'radio', strings['chan.person.roleSteer']);
    expect(s.frame).toContain(ASK);
    expect(question(), s.frame).toContain(strings['chan.right.gatesHelp']);
    await pressNamed(s, 'button', 'Cancel');
    expect(s.frame).not.toContain(ASK);
    expect(gates() ?? false, s.frame).toBe(false);
    await pressNamed(s, 'checkbox', strings['chan.right.gates']);
    await pressNamed(s, 'button', strings['chan.gates.askGo']);
    expect(gates(), s.frame).toBe(true);
    expect(s.failures).toEqual([]);
  }, 180_000);
