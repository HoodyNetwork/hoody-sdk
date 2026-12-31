// The shelf in a terminal: an app a row, its button in the same column in every row.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const cols of [80, 120, 160]) {
  test(`${cols} columns: a row an app, the buttons in one column`, async () => {
    s = await renderPage({ page: 'apps', cols, rows: 60 });
    await s.settle();
    const rows = s.frame.split('\n');
    const apps = ['VSCodium', 'Claude Code', 'JupyterLab', 'Codex CLI', 'Gemini CLI'].map((name) => rows.find((l) => l.includes(name) && l.includes('[')) ?? '');
    expect(apps.every((l) => l !== ''), s.frame).toBe(true);
    const names = apps.map((l) => l.search(/VSCodium|Claude Code|JupyterLab|Codex CLI|Gemini CLI/));
    expect(new Set(names).size, s.frame).toBe(1);
    expect(new Set(apps.map((l) => l.indexOf('['))).size, s.frame).toBe(1);
    expect(s.failures).toEqual([]);
  }, 240_000);
}
