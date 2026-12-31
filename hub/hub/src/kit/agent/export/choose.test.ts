import { expect, it } from 'vitest';
import { agentRows, choose } from './choose.js';
import { readExport, writeExport, type ExportDoc } from './index.js';
import { reads, source, transcript, writing } from './fixtures.testdata.js';
import w from './export.strings.en.json';

const step = { kind: 'tool_use', tool_id: 't', tool_name: 'bash', input: { command: 'bun test' } };
async function doc(id: string, helpers: ExportDoc[] = []): Promise<ExportDoc> {
  const api = reads();
  api.transcript = async sid => transcript(sid, [
    { role: 'user', blocks: [{ kind: 'text', text: 'asked ' + id }] },
    { role: 'assistant', blocks: [step, { kind: 'text', text: 'said ' + id }] },
  ]);
  const d = await readExport({ ...source, id, title: id }, api);
  if (!d) throw new Error();
  return { ...d, helpers };
}
const family = async () => doc('chat', [await doc('one', [await doc('below')]), await doc('two')]);
const md = (d: ExportDoc) => writeExport(d, 'md', writing).text;

it('lists every agent once, each under the one that started it', async () => {
  const d = await family();
  expect(agentRows([d, d]).map(a => [a.id, a.depth, a.parents])).toEqual([['one', 0, []], ['below', 1, ['one']], ['two', 0, []]]);
});

it('leaves an agent out with what it started, and names it in the file', async () => {
  const [d] = choose([await family()], { helpers: true, skip: ['one'] });
  expect(d!.helpers.map(h => h.id)).toEqual(['two']);
  expect(md(d!)).toContain(w.skipped + ' one');
});

it('without the agents says so once; with everything it changes nothing', async () => {
  const d = await family();
  expect(choose([d], { helpers: false })[0]!.missing.at(-1)).toEqual({ code: 'noHelpers' });
  expect(choose([d], { helpers: true })[0]).toBe(d);
});

it('without steps keeps what was said and drops commands and outputs', async () => {
  const text = md(choose([await family()], { helpers: true, steps: false })[0]!);
  expect(text).toContain('said chat');
  expect(text).toContain('asked one');
  expect(text).not.toContain('bun test');
  expect(text).toContain(w.noSteps);
});

it('from a day on: earlier ones go and are counted, one without a time stays unless a later one is too early', async () => {
  const d = await doc('chat');
  const m = d.messages[0]!;
  const at = (time: string | null, text: string) => ({ ...m, at: time, text });
  d.messages = [at(null, 'a'), at('2026-12-01T10:00:00Z', 'b'), at(null, 'c'), at('2026-12-03T10:00:00Z', 'd')];
  const [cut] = choose([d], { helpers: true, from: '2026-12-02T00:00:00.000Z' });
  expect(cut!.messages.map(x => x.text)).toEqual(['c', 'd']);
  expect(cut!.missing).toContainEqual({ code: 'before', since: '2026-12-02T00:00:00.000Z', count: 2 });
  expect(cut!.missing).toContainEqual({ code: 'untimed', count: 1 });
});
