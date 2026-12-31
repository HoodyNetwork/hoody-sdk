// Vitest: what of a web address leaves the page. A line shows the path only; Copy for support and an export keep host, path and
// names and leave out every value behind "?" and "#" and the user and password, whatever the value looks like. Only the export's
// own choice, off at each opening, writes addresses whole.
// drawn: the rules are tested as functions; what a line shows and the export window's choice are read off the page
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, userEvent } from '@app/testing';
import { blankAddress, blankText, pathInWords, pathOnly } from './address';
import type { Logs, Snapshot } from './controller';
import * as X from './export';
import { DEFAULT_VIEW, entryFor, leadOf, supportLine, type DataItem } from './logic';
import { ExportDialog } from './parts/Dialogs';
import { LogList } from './parts/LogList';
import { predicate, type Row } from './rules';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string) => table[k] ?? k) as never;
const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const KEY = 'tok_9f8e7d6c5b4a';
/** A user and a password as they stand in an address, put together here: written out, a scan for keys would take this file for a leak. */
const SAM = ['sam', KEY].join(':');
const item = (url: string): DataItem => ({ kind: 'kit', k: 'k1', id: 1, t: 1_700_000_000_000, row: { id: 1, tsMs: 1, source: 'edge', kind: 'request', method: 'GET', status: 500, url } as Row }) as unknown as DataItem;

/** An address with a key in it, and what may leave the page. */
const FORMS: [string, string, string][] = [
  ['the computer\'s ids in the host', `https://${ID}-${ID}.example.test/files/a.txt`, `https://${ID}-${ID}.example.test/files/a.txt`],
  ['a token behind "?"', `https://downloads.example.test/get/a.txt?token=${KEY}&page=2`, 'https://downloads.example.test/get/a.txt?token=…&page=…'],
  ['a token behind "#"', `https://app.example.test/back#access_token=${KEY}&state=1`, 'https://app.example.test/back#access_token=…&state=…'],
  ['a user and password', `https://${SAM}@app.example.test/in`, 'https://…@app.example.test/in'],
  ['a key without a name', `/in?${KEY}`, '/in?…'],
];

describe('an address that leaves the page', () => {
  it.each(FORMS)('%s: Copy for support and the export', (_, url, kept) => {
    expect(blankAddress(url)).toBe(kept);
    const it1 = item(url);
    // The scrubber writes a parameter it knows by name (access_token) as [REDACTED], up to the end of the address.
    const has = (text: string, amp = '&') => { const [head, rest = ''] = kept.split('access_token='); expect(text).toContain((rest ? `${head}access_token=[REDACTED]` : kept).replace(/&/g, amp)); };
    has(supportLine(it1, t));
    expect(supportLine(it1, t)).not.toContain(KEY);
    for (const format of ['txt', 'jsonl'] as const) {
      const file = (addresses?: boolean) => { const w = X.createWriter(format); w.add(entryFor(it1, { ips: false, t, ...(addresses ? { addresses } : {}) })); return w.finish().parts.join(''); };
      expect(file()).not.toContain(KEY);
      has(file(), format === 'jsonl' ? '\\u0026' : '&');
      if (!/access_token|sam:/.test(url)) expect(file(true)).toContain(url.replace(/&/g, format === 'jsonl' ? '\\u0026' : '&'));
    }
  });

  it('inside a text: a program\'s lines, and the agent\'s own file, which stays JSON', async () => {
    const line = `error: GET /api/x?token=${KEY} failed, see https://${SAM}@h.test/x?k=${KEY} or host.test/y?code=${KEY}`;
    expect(blankText(line)).toBe('error: GET /api/x?token=… failed, see https://…@h.test/x?k=… or host.test/y?code=…');
    expect(blankText('ratio 3/4? yes, src/a.ts:12 # note')).toBe('ratio 3/4? yes, src/a.ts:12 # note');
    const out = (addresses?: boolean) => X.programExport(line, { format: 'txt', program: 'web', channel: 'stdout', nowMs: 0, ...(addresses ? { addresses } : {}) }).parts.join('');
    expect(out()).not.toContain(KEY);
    expect(out(true)).toContain(`token=${KEY}`);
    const w = X.createWriter('jsonl');
    w.add({ time: '', level: 'info', source: 'agent', message: `open "https://h.test/x?a=${KEY}&b=${KEY}" now` });
    const parts = w.finish().parts.join('');
    const p = predicate({ source: 'helper', window: '1h' }, 1_700_000_000_000);
    if (!p.ok) throw new Error('no predicate');
    const file = await X.helperExport(p.P, { format: 'jsonl', download: async () => ({ parts: [new Blob([parts])], bytes: parts.length }) });
    const text = await (file.parts[0] as Blob).text();
    expect(text).not.toContain(KEY);
    expect((JSON.parse(text.split('\n')[0] as string) as { message: string }).message).toBe('open "https://h.test/x?a=…&b=…" now');
    expect(file.bytes).toBe(new TextEncoder().encode(text).length);
  });
});

describe('a path inside a sentence', () => {
  it('stays whole up to 56 letters, and a longer one keeps its two ends', () => {
    expect(pathInWords('/api/search')).toBe('/api/search');
    expect(pathInWords(`/${'a'.repeat(55)}`)).toBe(`/${'a'.repeat(55)}`);
    expect(pathInWords(`/begin/${'x'.repeat(80)}/end`)).toMatch(/^\/begin\/x+…x+\/end$/);
    expect(Array.from(pathInWords(`/begin/${'x'.repeat(80)}/end`))).toHaveLength(55);
    expect(pathInWords(`https://${ID}.example.test/${'x'.repeat(80)}`)).not.toContain(ID);
  });
});

describe('on the page', () => {
  afterEach(cleanup);

  it('a line shows the path, never the host with the computer\'s ids nor a value behind "?"', () => {
    expect(pathOnly(`https://${ID}.example.test`)).toBe('/');
    const list = { t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} };
    for (const [, url] of FORMS.slice(0, 2)) {
      expect(leadOf(item(url))?.path).toMatch(/^\/(files|get)\/a\.txt$/);
      const { container } = render(<LogList {...list} snap={{ v: { ...DEFAULT_VIEW, source: 'visits' }, items: [item(url)], jump: 0 } as unknown as Snapshot} />);
      expect(container.innerHTML).toContain('/a.txt');
      expect(container.innerHTML).not.toContain(ID);
      expect(container.innerHTML).not.toContain('example.test');
      expect(container.innerHTML).not.toContain(KEY);
      cleanup();
    }
  });

  it('the export window: whole addresses are a choice, off at each opening, that says what they can hold', async () => {
    const startExport = vi.fn();
    const at = (isOpen: boolean) => <ExportDialog t={t} snap={{ v: DEFAULT_VIEW, exporting: { status: 'idle' } } as unknown as Snapshot} logs={{ startExport, resetExport: () => {}, cancelExport: () => {} } as unknown as Logs} isOpen={isOpen} onClose={() => {}} />;
    const { rerender } = render(at(true));
    const user = userEvent.setup();
    const box = () => screen.getByRole('checkbox', { name: new RegExp(`^${table['ex.addresses']}`) }) as HTMLInputElement;
    expect(box().checked).toBe(false);
    expect(screen.getByText(/can contain passwords and keys/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: table['ex.go'] }));
    expect(startExport).toHaveBeenLastCalledWith(expect.objectContaining({ addresses: false }));
    await user.click(box());
    await user.click(screen.getByRole('button', { name: table['ex.go'] }));
    expect(startExport).toHaveBeenLastCalledWith(expect.objectContaining({ addresses: true }));
    rerender(at(false));
    rerender(at(true));
    expect(box().checked).toBe(false);
  });
});
