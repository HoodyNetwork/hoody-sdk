// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { beyond, readHit } from './asof';

describe('the record of what the Hub had', () => {
  it('reads what a hit is about and how many it stands for', () => {
    expect(readHit('layout.text  ask/AskPanel.tsx  main: 12 hit(s), row allows 11\n    ask/AskPanel.tsx:435 text')).toEqual({ key: 'layout.text  ask/AskPanel.tsx  main', n: 12 });
    expect(readHit('pages/board/options/Panel.tsx: 3 (allowed 2): pass the rejection')).toEqual({ key: 'pages/board/options/Panel.tsx', n: 3 });
    expect(readHit('kit/thing/computerThing.tsx:90,96,96 (allowed 0)')).toEqual({ key: 'kit/thing/computerThing.tsx', n: 3 });
    expect(readHit('pages/ai/beside/Sample.tsx:12 (raw <pre>)')).toEqual({ key: 'pages/ai/beside/Sample.tsx (raw <pre>)', n: 1 });
    expect(readHit('shell/bar/bar.module.css .window margin (line 404)')).toEqual({ key: 'shell/bar/bar.module.css .window margin', n: 1 });
  });
  it('passes the same hits on other lines and fewer of them', () => {
    const rows = { 'a.tsx': 2, 'b.tsx (raw)': 2 };
    expect(beyond(['a.tsx: 2 (allowed 0)', 'b.tsx:7 (raw)', 'b.tsx:9 (raw)'], rows)).toEqual([]);
    expect(beyond(['a.tsx: 1 (allowed 0)', 'b.tsx:70 (raw)'], rows)).toEqual([]);
  });
  it('fails one more in a file, and a file or a kind of hit it does not name', () => {
    const rows = { 'a.tsx': 2, 'b.tsx (raw)': 1 };
    expect(beyond(['a.tsx: 3 (allowed 0)'], rows)).toEqual(['a.tsx: 3 (allowed 0)']);
    expect(beyond(['b.tsx:7 (raw)', 'b.tsx:9 (raw)'], rows)).toEqual(['b.tsx:7 (raw)', 'b.tsx:9 (raw)']);
    expect(beyond(['c.tsx:1 (raw)', 'b.tsx:7 (other)', 'constructor'], rows)).toEqual(['c.tsx:1 (raw)', 'b.tsx:7 (other)', 'constructor']);
  });
  it('a test without a record gets every hit back', () => {
    expect(beyond(['a.tsx:1 x'])).toEqual(['a.tsx:1 x']);
  });
  it('holds whole counts above zero only', () => {
    const all = JSON.parse(readFileSync(path.join(import.meta.dirname, 'asof.json'), 'utf8')) as Record<string, Record<string, number>>;
    expect(Object.entries(all).flatMap(([t, rows]) => Object.entries(rows).filter(([, n]) => !(Number.isInteger(n) && n > 0)).map(([k]) => `${t}: ${k}`))).toEqual([]);
  });
});
