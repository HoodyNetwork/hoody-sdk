// The page "New" in the terminal: an agent or a Bot in the kit's strip, and the form of a new Bot on the page itself.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import botWords from '../../../bots/parts/newbot2/strings.en.json';
import botStrings from '../../../bots/strings.en.json';
import newStrings from '../NewChat.strings.en.json';
import strings from './start.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 40], [120, 60]] as const) {
  test(`${cols}x${rows}: both are named, and the one of the address is there`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/new?make=agent', cols, rows, settleMs: 3000 });
    const agent = await s.settle();
    expect(agent).toContain(strings['kind.agent']);
    expect(agent).toContain(newStrings.title);
    // The row of AI's places is as high as its words: the page's own title stands right under it, not below the screen.
    const lines = agent.split('\n');
    const row = lines.findIndex((x) => x.includes('Agent roles'));
    expect(row).toBeGreaterThanOrEqual(0);
    expect(lines.slice(row, row + 6).join('\n')).toContain(` ${strings.title} `);
    expect(agent).not.toContain(botWords['job.here']);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
    s.close();
    s = await renderPage({ page: 'ai', path: '/ai/new?make=bot', cols, rows, settleMs: 3000 });
    const bot = await s.settle();
    expect(bot, bot).toContain(botWords['job.here']);
    expect(bot, bot).toContain(botStrings['newBot.create']);
    expect(bot).not.toContain(newStrings.title);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
