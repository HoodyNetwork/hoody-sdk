// AI › Chats › This computer in the terminal while the top bar's computer is stopped (its proxy answers 503
// COMPUTER_STOPPED): the list says so with Start, never "This didn't load", and the pane's foot does not ask about the pause
// of agents that do not run. Fixture: pages/ai/fixtures.ts `chatsStopped`.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { bootFixtureCore } from '../../core';
import { stoppedRules, type StoppedComputer } from './fixtures';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`a stopped computer's chat list says it is stopped and offers Start (${cols}x${rows})`, async () => {
    const s = await renderPage({ page: 'ai', fx: 'chatsStopped', path: '/ai', cols, rows, settleMs: 30000 });
    close = () => s.close();
    expect(s.failures).toEqual([]);
    const flat = s.frame.replace(/\s+/g, ' ');
    expect(flat).toContain('atlas is stopped.');
    expect(flat).toContain('Start atlas');
    expect(flat).not.toContain("This didn't load");
    expect(flat).not.toContain('Pause state unknown');
  }, 120_000);
}

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`stopped from somewhere else with its chats on the screen: they stay, and the top bar says it is stopped (${cols}x${rows})`, async () => {
    const off: StoppedComputer = { code: null, listed: 'stopped' };
    const s = await renderPage({ page: 'ai', path: '/ai', cols, rows, settleMs: 30000, afterBoot: () => { bootFixtureCore({ rules: stoppedRules(off), keepStorage: true }); } });
    close = () => s.close();
    const until = async (ok: (frame: string) => boolean): Promise<string> => {
      const end = performance.now() + 20_000;
      while (!ok(s.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s.settle(); }
      return s.frame;
    };
    const chat = 'Deploy the staging site';
    const running = await until((f) => f.includes(chat));
    expect(running).toContain(chat);
    expect(running).toContain('● atlas');
    off.code = 'COMPUTER_STOPPED';
    const refresh = async (): Promise<void> => {
      const lines = s.frame.split('\n');
      const y = lines.findIndex((l) => l.includes('↻'));
      await s.click(lines[y]!.indexOf('↻') + 1, y);
    };
    await refresh();
    const after = await until((f) => f.includes('○ atlas'));
    expect(after).toContain('○ atlas');
    expect(after).not.toContain('● atlas');
    expect(after).toContain(chat);
    // Started again from somewhere else.
    off.code = null;
    await refresh();
    const again = await until((f) => f.includes('● atlas'));
    expect(again).toContain('● atlas');
    expect(again).toContain(chat);
    expect(s.failures).toEqual([]);
  }, 120_000);
}
