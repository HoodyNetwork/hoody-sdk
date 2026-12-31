// Vitest: which program answered a request (by Hoody's own name or by the port in a website's address), an address shown without
// the host that opens the computer, and the icons browsers ask for by themselves.
import { describe, expect, it } from 'vitest';
import { pathOnly } from './address';
import { forAgent, leadOf, supportLine, type DataItem } from './logic';
import { answererOf, programOf } from './parts/Wrote';
import { answered, pathTemplate, type Row } from './rules';

const HOST = `https://${'6f1d'.repeat(6)}-${'a27c'.repeat(6)}-http-8001.otter.computers.hoody.com`;
const row = (x: Partial<Row>): Row => ({ id: 1, tsMs: 1, source: 'edge', kind: 'request', method: 'GET', status: 500, ...x }) as Row;

const itemOf = (r: Row): DataItem => ({ kind: 'kit', k: 'k1', id: 1, t: 1, row: r }) as unknown as DataItem;

describe('who answered a request', () => {
  it('a Hoody program by its name, a website by its port, an alias by nothing', () => {
    expect(answererOf(itemOf(row({ serviceName: 'files', url: '/list' })))).toEqual({ service: 'files' });
    expect(answererOf(itemOf(row({ url: `${HOST}/a` })))).toEqual({ port: 8001 });
    expect(answererOf(itemOf(row({ url: 'https://shop-http-8001/a' })))).toBeNull();
    expect(answererOf(itemOf(row({ url: 'https://www.example.test/x-http-8001.html' })))).toBeNull();
  });

  it('exactly one program, or none', () => {
    const list = [{ id: 1, name: 'web', ready_port: 3000 }, { id: 2, name: 'api', port_range: { start: 8000, end: 8003 } }, { id: 9, name: 'hoody-files' }, null];
    expect(programOf(list, { port: 8001 })?.id).toBe(2);
    expect(programOf(list, { port: 3000 })?.id).toBe(1);
    expect(programOf(list, { service: 'files' })?.id).toBe(9);
    expect(programOf(list, { port: 9000 })).toBeNull();
    expect(programOf([...list, { id: 4, name: 'old', ready_port: 8001 }], { port: 8001 })).toBeNull();
  });
});

describe('addresses', () => {
  it('are shown without the host', () => {
    expect(pathOnly(`${HOST}/a/b?x=1`)).toBe('/a/b?x=1');
    expect(pathOnly(HOST)).toBe('/');
    expect(pathOnly('/a')).toBe('/a');
    expect(leadOf(itemOf(row({ url: `${HOST}/a/b?token=1` })))?.path).toBe('/a/b');
  });

  it('neither the ids of the host nor a token in the query reach a line, a group or the agent', () => {
    const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6', TOKEN = 'tok_9f8e7d6c5b4a';
    const t = ((k: string) => k) as never;
    for (const url of [`https://${ID}-${ID}.example.test/files/a.txt`, `https://downloads.example.test/get/a.txt?token=${TOKEN}`]) {
      const it = itemOf(row({ url }));
      for (const shown of [leadOf(it)?.path, pathOnly(pathTemplate(url)), supportLine(forAgent(it), t)]) {
        expect(shown).toContain('/a.txt');
        expect(shown).not.toContain(ID);
        expect(shown).not.toContain(TOKEN);
        expect(shown).not.toContain('example.test');
      }
    }
  });

  it('a missing browser icon is no problem; any other missing file is', () => {
    expect(answered(row({ status: 404, url: `${HOST}/favicon.ico` }))).toBe(true);
    expect(answered(row({ status: 404, url: '/apple-touch-icon-120x120-precomposed.png' }))).toBe(true);
    expect(answered(row({ status: 404, url: '/img/favicon.ico' }))).toBe(false);
    expect(answered(row({ status: 403, url: '/favicon.ico' }))).toBe(false);
    expect(answered(row({ status: 500, url: '/favicon.ico' }))).toBe(false);
  });
});
