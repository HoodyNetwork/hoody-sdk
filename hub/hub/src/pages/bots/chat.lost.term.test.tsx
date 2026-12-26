// A result that was not sent to its chat (the app's last_error result_not_sent), in the terminal: said above the app's chats,
// whole on a small screen too, and no home chat is offered for it (the web's twin: home.chat.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { openChatSection } from '../../../scripts/term/chat-section';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
/** The section as one line of words: what stands beside it (the menu, the list of sections) is left out, wrapping dropped. */
const section = (frame: string): string => {
  const lines = frame.split('\n');
  const from = lines.map((line) => line.indexOf(`── ${strings['chan.rail.chats']}`)).find((at) => at >= 0) ?? 0;
  return lines.map((line) => line.slice(from)).join(' ').replace(/[│┃▌▐█░▀]/g, ' ').replace(/\s+/g, ' ');
};

for (const [cols, rows] of [[80, 24], [120, 40]] as const)
  test(`${cols}x${rows}: the result that was not sent is said above the chats`, async () => {
    s = await renderPage({ page: 'bots', fx: 'channelResultLost', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps&app=ch-tg', cols, rows, settleMs: 3000 });
    await openChatSection(s, 'chats');
    const [before, after] = strings['chan.lost.result'].split('{{when}}') as [string, string];
    const said = section(s.frame);
    expect(said, s.frame).toContain(before);
    expect(said, s.frame).toContain(after);
    expect(said, s.frame).not.toContain(strings['chan.home.choose']);
    expect(s.failures).toEqual([]);
  }, 180_000);
