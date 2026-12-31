import { expect, it } from 'vitest';
import { readExport } from './export';
import { reads, source } from './export/fixtures.testdata';
import { hiddenCount, hide, output, overview, type Choice } from './exportOutput';
import { localWriter, run } from './exportJob';

const choice: Choice = { format: 'md', hideKeys: true, helpers: true, bulk: false };
const password = 'PASSWORD=rainy-example';

async function example() {
  const doc = await readExport({ ...source, title: password }, reads([
    { kind: 'text', text: password },
    { kind: 'tool_use', input: { password: 'rainy-example', token: 'sk-abcdefghijklmnop' } },
  ]));
  if (!doc) throw new Error();
  return doc;
}

it('removes passwords from Markdown, JSON, file names, helpers and the ZIP index until switched off', async () => {
  const doc = await example();
  doc.helpers.push(await example());
  const batch = { docs: [doc], unread: [] };
  const bulk = { docs: [doc], unread: [{ title: password, reason: 'offline' }] };
  expect(overview(bulk).failures.join()).not.toContain('rainy-example');
  for (const format of ['md', 'json'] as const) {
    for (const hideKeys of [true, false]) {
      const options = { ...choice, format, hideKeys };
      const file = output(batch, { ...options, helpers: false }, false);
      const copy = output(batch, options, true);
      const archive = output(bulk, { ...options, bulk: true }, false);
      const zip = new TextDecoder().decode(archive.data as Uint8Array);
      expect(zip).toContain('agents/');
      expect(zip).toContain('index.md');
      for (const value of [file.name, String(file.data), String(copy.data), zip]) {
        expect(value.includes('rainy-example')).toBe(!hideKeys);
      }
    }
  }
});

it('counts each password once even in paired tools, joined text and known keys', async () => {
  const batch = { docs: [await example()], unread: [] };
  expect(hiddenCount(batch, { helpers: true })).toBe(4);
  expect(hide('token=sk-abcdefghijklmnop PASSWORD=[hidden]').count).toBe(1);
  expect(JSON.parse(String(output(batch, { ...choice, format: 'json' }, true).data)).hidden).toBe(4);
});

it('hides a split key in both text and thinking steps and keeps the surrounding words', async () => {
  const doc = await readExport(source, reads(['text', 'thinking'].flatMap(kind => [
    { kind, text: 'before sk-abcdef' }, { kind, text: 'ghijklmnop1234 after' },
  ])));
  const batch = { docs: [doc!], unread: [] };
  const md = String(output(batch, choice, true).data);
  const json = JSON.parse(String(output(batch, { ...choice, format: 'json' }, true).data));
  expect(md).not.toMatch(/abcdef|ghijkl/);
  expect(json.hidden).toBe(2);
  expect(json.messages[0]).toMatchObject({ text: 'before [hidden] after', thinking: 'before [hidden] after',
    steps: [{ text: 'before [hidden]' }, { text: ' after' }, { text: 'before [hidden]' }, { text: ' after' }] });
});

it('the page produces the same counts and bytes as the worker for copy and save', async () => {
  const doc = await example();
  doc.helpers.push(await example());
  const batch = { docs: [doc], unread: [{ title: password, reason: 'offline' }] };
  const write = localWriter(batch, new AbortController().signal);
  expect(await write({ count: { helpers: true } })).toBe(run(batch, { count: { helpers: true } }));
  for (const format of ['md', 'json'] as const) {
    for (const copy of [true, false]) {
      const job = { choice: { ...choice, format, bulk: true }, copy };
      const result = await write(job);
      expect(result).toEqual(run(batch, job));
      if (format === 'json' && copy && typeof result !== 'number') {
        expect(result.data).toBe(JSON.stringify(JSON.parse(String(result.data)), null, 2));
      }
    }
  }
});

it('cancelling during a pause stops the page before it finishes the file', async () => {
  const doc = await example();
  doc.messages = Array(2000).fill(doc.messages[0]);
  const controller = new AbortController();
  const write = localWriter({ docs: [doc], unread: [] }, controller.signal);
  const result = write({ choice, copy: true });
  controller.abort();
  await expect(result).rejects.toBe(controller.signal.reason);
});

it('finishes long single lines and still hides the password at the end', () => {
  for (const line of ['x'.repeat(2 * 1024 * 1024), '"'.repeat(100000), ':'.repeat(100000)]) {
    expect(hide(line + ' ' + password).text.endsWith('PASSWORD=[hidden]')).toBe(true);
  }
});
