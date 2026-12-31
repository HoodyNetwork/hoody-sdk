import structured from './hide.structured.samples.json';
import { expect, it } from 'vitest';
import { checkHide, readExport, writeExport, type Step } from './index.js';
import { reads, source, transcript, writing } from './fixtures.testdata.js';
import w from './export.strings.en.json';

async function example(blocks: Step[]) {
  const d = await readExport(source, reads(blocks));
  if (!d) throw new Error();
  return d;
}

it('counts a key in a tool result once and keeps the original with hiding off', async () => {
  const key = 'sk-live0123456789abcdef';
  const d = await example([
    { kind: 'tool_use', tool_id: 'c', tool_name: 'read', input: { a: '[REDACTED#2]' } },
    { kind: 'tool_result', tool_id: 'c', output: key },
  ]);
  for (const format of ['md', 'json'] as const) {
    const hidden = writeExport(d, format, writing);
    expect(hidden.hidden).toBe(1);
    expect(hidden.text).toContain(w.hidden + ' 1');
    expect(hidden.text).toContain(w.masked);
    expect(hidden.agentMasked).toBe(true);
    expect(hidden.text).not.toContain(key);
    expect(hidden.text).toContain('[hidden]');
    expect(writeExport(d, format, { ...writing, hideKeys: false }).text).toContain(key);
  }
});

it('hides encoded keys in names and nested input without losing colliding properties', async () => {
  const key = 'sk%2Dlive0123456789abcdef';
  const d = await example([{ kind: 'tool_use', input: { [key]: [key], '[hidden]': 5 } }]);
  const saved = writeExport({ ...d, title: key }, 'json', writing);
  expect(saved.name + saved.text).not.toContain(key);
  expect(JSON.parse(saved.text).messages[0].steps[0].input).toEqual({ '[hidden] #2': ['[hidden]'], '[hidden]': 5 });
});

it('keeps fences in the quote and cannot close a fold or open an image or link', async () => {
  const attack = '```js\ncode()\n```\r\n# new\n</details>\n<script>\n\\![img](url)\n[x]: url';
  const d = await example([{ kind: 'text', text: attack }]);
  const text = writeExport(d, 'md', writing).text;
  expect(text).toContain('> ```js\n> code()\n> ```');
  expect(text).not.toMatch(/\n# new|<script>|!\[|\][(:]/);
  expect(text).toContain('&lt;/details>');
});

it('reads JSON back with odd characters, ordered steps, original ids and no invented times', async () => {
  const d = await example([{ kind: 'thinking', text: '☃' }, { kind: 'text', text: '\u0000\ud800"\n\\' }]);
  const saved = JSON.parse(writeExport(d, 'json', { ...writing, hideKeys: false, hide() { throw new Error(); } }).text);
  expect(saved).toMatchObject({ format: 'hoody-chat', version: 1, notice: w.unsafe,
    missing: [{ code: 'approvals', text: w.approvals }, { code: 'times', text: w.times }], metadata: d.metadata });
  expect(saved.messages[0].text).toBe(d.messages[0]!.text.slice(1));
  expect(saved.messages[0].steps.map((b: Step) => b.kind)).toEqual(['thinking', 'text']);
  expect(d.messages[0]?.at).toBeNull();
  expect(d.metadata.session_id).toBe(source.id);
});

it('names the image, missing contents and unfinished answer', async () => {
  const api = reads();
  api.transcript = async id => ({ ...transcript(id, [{ role: 'user', blocks: [
    { kind: 'image', bytes: 12, media_type: 'image/png' }, { kind: 'text', text: '[Image: 猫.png]' },
  ] }]), turn_boundaries: [-1] });
  const d = await readExport(source, api);
  expect(d?.messages[0]?.files[0]).toMatchObject({ name: '猫.png', type: 'image/png', size: 12 });
  expect(d?.missing).toEqual(expect.arrayContaining([{ code: 'unfinished' }, { code: 'files' }]));
});

it('keeps a million characters and all ten thousand messages', async () => {
  const long = 'word '.repeat(200000);
  const api = reads();
  api.transcript = async id => transcript(id, Array.from({ length: 10000 }, (_, i) => ({
    role: 'assistant', blocks: [{ kind: 'text', text: i ? String(i) : long }],
  })));
  const d = await readExport(source, api);
  if (!d) throw new Error();
  const md = writeExport(d, 'md', { ...writing, hideKeys: false }).text;
  expect(md).toContain(long);
  expect(md).toContain('> 9999');
  expect(JSON.parse(writeExport(d, 'json', { ...writing, hideKeys: false }).text).messages).toHaveLength(10000);
});

it('preserves code and escapes the same HTML and image outside it', async () => {
  const raw = '<div> ![x](y)';
  const text = [raw, '```html', raw, '```', '`' + raw + '`'].join('\n');
  const md = writeExport(await example([{ kind: 'text', text }]), 'md', writing).text;
  expect(md).toContain('> &lt;div> &#33;[x&#93;(y)\n> ```html\n> ' + raw + '\n> ```\n> `' + raw + '`');
});

it('escapes everything for nested fences and unmatched marks', async () => {
  for (const text of ['- ```\n<div>\n```', '- item\n  ~~~\n<div>\n  ~~~', '> ```\n<div>\n> ```', '`<div>` `', '```\n<div>']) {
    expect(writeExport(await example([{ kind: 'text', text }]), 'md', writing).text).toContain('&lt;div>');
  }
});

it('keeps closing tags and five backticks inside the folded result', async () => {
  const output = '`````\n</details>\n' + 'x'.repeat(501);
  const md = writeExport(await example([
    { kind: 'tool_use', input: { command: 'echo <div>' } },
    { kind: 'tool_use', input: { a: 1 } }, { kind: 'tool_result', output },
  ]), 'md', writing).text;
  expect(md).toContain('```\necho <div>\n```');
  expect(md).toContain('```\n{\n  "a": 1\n}\n```');
  expect(md).toContain('``````\n' + output + '\n``````\n\n</details>');
});

it('writes the selected language for gaps and names after reading', async () => {
  const d = await example([{ kind: 'text', text: 'ok' }]);
  const options = { ...writing, words: { ...w, chat: 'Unterhaltung', started: 'Beginn', exported: 'Exportiert',
    utc: 'Weltzeit', missing: 'Fehlt', times: 'Keine Zeiten.', approvals: 'Was erlaubt wurde.', hidden: 'Verborgene Stellen', agent: 'Assistent' } };
  const md = writeExport({ ...d, exportedAt: d.started! }, 'md', options).text;
  expect(md).toBe('# 猫\n\nUnterhaltung · example · Beginn 2026-12-28 01:23:45 Weltzeit · Exportiert 2026-12-28 01:23:45 Weltzeit' +
    '\n\n## Fehlt\n\n- Was erlaubt wurde.\n- Keine Zeiten.\n\nVerborgene Stellen 0\n\n## Assistent\n\n> ok\n');
  expect(JSON.parse(writeExport(d, 'json', options).text).missing).toEqual([{ code: 'approvals', text: 'Was erlaubt wurde.' }, { code: 'times', text: 'Keine Zeiten.' }]);
});

it('names the omitted archive only for Bots and mentions excluded helpers', async () => {
  const d = await readExport({ ...source, kind: 'bot' }, reads(), { helpers: false });
  if (!d) throw new Error();
  expect(writeExport(d, 'md', writing).text).toContain('- ' + w.noArchive + '\n- ' + w.noHelpers);
  expect((await readExport(source, reads()))?.missing).toEqual([{ code: 'approvals' }, { code: 'times' }]);
});

it('draws no empty quote for a step without a word', async () => {
  const md = writeExport(await example([{ kind: 'text', text: '' }, { kind: 'note', text: 'It failed.' }]), 'md', writing).text;
  expect(md).toContain('> It failed.');
  expect(md).not.toMatch(/^>\s*$/m);
});

it('returns only the names of failing masking samples', () => {
  expect(checkHide(writing.hide, [
    { name: 'plain', in: 'hello', out: 'hello' },
    { name: 'missed', in: 'example', out: '[hidden]' },
  ])).toEqual(['missed']);
});

it('keeps known computer and realm names in Markdown and the original ids in JSON', async () => {
  const d = await example([{ kind: 'text', text: 'hello' }]);
  d.computerName = 'atlas';
  d.realmName = 'Personal';
  d.realm = 'a'.repeat(24);
  d.helpers.push({ ...d, helpers: [], computer: 'b'.repeat(24), computerName: undefined });
  const md = writeExport(d, 'md', writing).text;
  expect(md).toContain('atlas · Personal');
  expect(md).not.toContain(d.computer);
  expect(md).not.toContain(d.realm);
  expect(md).not.toContain(d.helpers[0]!.computer);
  expect(JSON.parse(writeExport(d, 'json', writing).text)).toMatchObject({
    computerName: 'atlas', computer: d.computer, realmName: 'Personal', realm: d.realm,
  });
});

it('hides secret fields at any depth in both the steps and the paired tools', async () => {
  for (const sample of structured) {
    const doc = await example([{ kind: 'tool_use', input: sample.in }]);
    const message = JSON.parse(writeExport(doc, 'json', writing).text).messages[0];
    expect(message.steps[0].input, sample.name).toEqual(sample.out);
    expect(message.tools[0].input, sample.name).toEqual(sample.out);
  }
});

it('hides passwords even when the supplied key reader only knows key shapes', async () => {
  const doc = await example([{ kind: 'text', text: 'password=rainy-example' }]);
  expect(writeExport(doc, 'md', writing).text).toContain('password=[hidden]');
});
