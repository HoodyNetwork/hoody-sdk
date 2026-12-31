import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { installLanguage } from '../lang';
import { packExports, readExport, writeExport, type Words } from './export';
import { reads, source, time, transcript, writing } from './export/fixtures.testdata';
import { localWriter, run } from './exportJob';
import { overview, output } from './exportOutput';
import { exportWords } from './exportWords';
import en from './export/export.strings.en.json';
import de from './export/export.strings.de.json';
import ar from './export/export.strings.ar.json';
import ja from './export/export.strings.ja.json';

const path = 'kit/agent/export/export.strings.en.json';
const choice = { format: 'md', helpers: true, hideKeys: true, bulk: true } as const;

async function conversation(words?: Words) {
  const api = reads();
  api.transcript = async id => transcript(id, [
    { role: 'user', blocks: [{ kind: 'text', text: 'Person and Agent 猫' }] },
    { role: 'assistant', blocks: [{ kind: 'text', text: 'Not in this file' }] },
  ]);
  const doc = await readExport({ ...source, title: '' }, api, { exportedAt: time, words });
  if (!doc) throw new Error();
  doc.missing.push({ code: 'summary' }, { code: 'failed', part: 'usage', after: 42 });
  return doc;
}

it('writes the same bytes with SDK defaults and with the English table', async () => {
  const [plain, table] = await Promise.all([undefined, en].map(async words => {
    const doc = await conversation(words);
    const options = { ...writing, words };
    return (['md', 'json'] as const).flatMap(format => [
      writeExport(doc, format, options).text,
      createHash('sha256').update(packExports([doc], format, options, [{ title: 'Offline', reason: en.unreadChat }])).digest('hex'),
    ]);
  }));
  expect(plain).toEqual(table);
  expect(plain![0]).toContain('## ' + en.missing + '\n\n- ' + en.approvals + '\n');
});

for (const words of [de, ar]) {
  it('keeps the conversation intact in ' + words.untitled, async () => {
    const doc = await conversation(words);
    const batch = { docs: [doc], unread: [], words };
    const md = output(batch, choice, true).data;
    for (const heading of [words.missing, words.person, words.agent]) expect(md).toContain('## ' + heading + '\n');
    for (const line of [words.summary, words.hidden + ' 0', '> Person and Agent 猫', '> Not in this file',
      [words.failed, words.usage, words.after, 42].join(' ')]) expect(md).toContain(line);
    const json = JSON.parse(writeExport(doc, 'json', { ...writing, words }).text);
    expect(json).toMatchObject({ format: 'hoody-chat', exportedAt: time, title: words.untitled });
    expect(json.messages[0]).toMatchObject({ who: 'person', name: words.person, text: 'Person and Agent 猫' });
    expect(json.missing).toContainEqual({ code: 'summary', text: words.summary });
    expect(json.missing[0]).toEqual({ code: 'approvals', text: words.approvals });
  });
}

it('keeps the German batch through a language switch, worker cloning and page fallback', async () => {
  const built = ['en', 'de', 'ar'];
  try {
    installLanguage('de', { [path]: de }, built);
    const words = exportWords();
    const reading = conversation(words);
    installLanguage('ar', { [path]: ar }, built);
    expect(exportWords()).toEqual(ar);
    const batch = { docs: [await reading], words, unread: [{ title: en.untitled, reason: words.unreadChat }] };
    expect(overview(batch, key => String(key)).failures).toEqual([en.untitled + ' · ' + de.unreadChat]);
    expect(overview(batch).gaps).toContain(de.summary);
    const local = localWriter(batch, new AbortController().signal);
    const workerBatch = structuredClone(batch);
    expect(await local({ count: { helpers: true } })).toBe(run(workerBatch, { count: { helpers: true } }));
    for (const format of ['md', 'json'] as const) for (const copy of [true, false]) {
      const job = { choice: { ...choice, format }, copy };
      const result = await local(job);
      expect(result).toEqual(run(workerBatch, job));
      if (typeof result === 'number') throw new Error();
      const text = typeof result.data === 'string' ? result.data : new TextDecoder().decode(result.data);
      expect(text).toContain(de.summary);
      expect(text).toContain(de.unreadChat);
      if (format === 'md') expect(text).toContain(de.unread);
    }
    installLanguage('de', {}, built);
    expect(exportWords()).toEqual(en);
    installLanguage('de', null, built);
    expect(exportWords()).toEqual(en);
  } finally {
    installLanguage('en', null, ['en']);
  }
});

it('lists the unread chat and the Japanese fallback filename in the stored ZIP index', async () => {
  const docs = [await conversation(ja)];
  const unread = [{ title: '別の会話', reason: ja.unreadChat }];
  const result = output({ docs, unread, words: ja }, choice, false);
  const zip = new TextDecoder().decode(result.data as Uint8Array);
  expect(zip).toContain('index.md# チャット一覧\n\n## 読み込めなかったチャット\n\n- 別の会話 · このチャットを読み込めませんでした。');
  expect(zip).toContain('- 2026-12-28 無題のチャット.md\n');
  expect(zip).toContain('2026-12-28 無題のチャット.md# 無題のチャット');
});
