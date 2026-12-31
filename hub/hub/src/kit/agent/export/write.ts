import { hideForExport } from './credentials.js';
import type { ExportDoc, Missing, Unread, Words, Writing } from './types.js';
import { finishWork } from './work.js';
import { prepareSteps } from './secrets.js';
import { gaps, inline, markdownSteps, notices, reason } from './markdown.js';
import { names, safeName } from './names.js';
import { zipSteps, type ZipFile } from './zip.js';
import english from './export.strings.en.json';

export type Format = 'md' | 'json';
// Reserve space for a duplicate suffix when zipOf checks the path again.
const base = (d: ExportDoc, w: Words) => safeName((d.started || d.exportedAt).slice(0, 10) + ' ' + d.title, 80, w);

function* render(d: ExportDoc, format: Format, { words: w = english, hideKeys = true }: Writing,
  paths?: Map<ExportDoc, string>) {
  const helperFiles = paths && d.helpers.map(child => paths.get(child)!);
  if (format === 'md') {
    const body = yield* markdownSteps(d, w, hideKeys, paths);
    if (!helperFiles?.length) return body;
    return body + '\n## ' + w.helpers + '\n\n' + helperFiles.map(path => '- ' + inline(path)).join('\n') + '\n';
  }
  return yield* pretty(projection(d, w, hideKeys, paths));
}

function projection(d: ExportDoc, w: Words, hideKeys: boolean, paths?: Map<ExportDoc, string>) {
  const helperFiles = paths && d.helpers.map(child => paths.get(child)!);
  const describe = (r: Missing) => ({ ...r, text: reason(r, w) });
  function json(doc: ExportDoc): object {
    const { title, missing, helpers, ...rest } = doc;
    const helperMissing = gaps(doc, paths).map(g => ({ name: g.name, missing: g.missing.map(describe) }));
    return { title, missing: missing.map(describe), helperMissing, notice: notices(doc, hideKeys, w),
      ...rest, helpers: paths ? [] : helpers.map(json) };
  }
  return { format: 'hoody-chat', version: 1, ...json(d), helperFiles };
}

export function* writeSteps(doc: ExportDoc, format: Format, options: Writing) {
  const d = yield* prepareSteps(doc, options);
  return { name: base(d, options.words ?? english) + '.' + format, text: yield* render(d, format, options),
    hidden: d.hidden, agentMasked: d.agentMasked };
}

function* fileSteps(docs: readonly ExportDoc[], format: Format, options: Writing, unread: readonly Unread[] = []): Generator<void, ZipFile[]> {
  const w = options.words ?? english;
  const files: ZipFile[] = [];
  const folders = names(true, w), index = ['# ' + w.index, ''];
  let hidden = 0;
  if (unread.length) {
    const show = (s: string) => {
      if (options.hideKeys === false) return inline(options.clean(s));
      const shown = hideForExport(s, options.hide);
      hidden += shown.count;
      return inline(options.clean(shown.text));
    };
    index.push('## ' + w.unread, '');
    for (const chat of unread) index.push('- ' + show(chat.title) + ' · ' + show(chat.reason));
    if (docs.length) index.push('', '## ' + w.index, '');
  }
  for (const doc of docs) {
    const d = yield* prepareSteps(doc, options);
    hidden += d.hidden;
    const root = docs.length > 1 ? folders(base(d, w)) + '/' : '';
    const name = root + base(d, w) + '.' + format;
    index.push('- ' + inline(name));
    const unique = names(false, w);
    const paths = new Map<ExportDoc, string>();
    function collect(parent: ExportDoc) {
      for (const child of parent.helpers) {
        paths.set(child, unique(base(child, w) + '.' + format));
        collect(child);
      }
    }
    collect(d);
    const main = new Map(Array.from(paths, ([child, file]) => [child, 'agents/' + file] as const));
    files.push({ name, data: yield* render(d, format, options, main) });
    for (const [child, file] of paths) {
      files.push({ name: root + 'agents/' + file, data: yield* render(child, format, options, paths) });
    }
  }
  if (options.hideKeys !== false) index.push('', w.hidden + ' ' + hidden);
  if (docs.length > 1 || unread.length) files.unshift({ name: 'index.md', data: index.join('\n') + '\n' });
  return files;
}

export function* packSteps(docs: readonly ExportDoc[], format: Format, options: Writing, unread: readonly Unread[] = []) {
  return yield* zipSteps(yield* fileSteps(docs, format, options, unread), options.words);
}

export const writeExport = (...args: Parameters<typeof writeSteps>) => finishWork(writeSteps(...args));
export const exportFiles = (...args: Parameters<typeof fileSteps>) => finishWork(fileSteps(...args));
export const packExports = (...args: Parameters<typeof packSteps>) => finishWork(packSteps(...args));

// Match JSON.stringify(value, null, 2) for the export projection, yielding between
// messages and usage rows. Leave the contents of each row to the native writer.
function* pretty(value: object, depth = 0): Generator<void, string> {
  const pad = '  '.repeat(depth), prefix = pad + '  ';
  const lines: string[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;
    let body: string;
    if (Array.isArray(item) && item.length) {
      const rows: string[] = [];
      for (const row of item) {
        const indent = prefix + '  ';
        const encoded = key === 'helpers' || key === 'chats' ? yield* pretty(row, depth + 2)
          : JSON.stringify(row, null, 2).replaceAll('\n', '\n' + indent); // reason: one message or usage row of the saved JSON file, never drawn on a page
        rows.push(indent + encoded);
        yield;
      }
      body = '[\n' + rows.join(',\n') + '\n' + prefix + ']';
    } else if (key === 'usage' && item) body = yield* pretty(item, depth + 1);
    else body = JSON.stringify(item, null, 2).replaceAll('\n', '\n' + prefix); // reason: a single field of the saved JSON file (title, dates, places hidden), never drawn on a page
    lines.push(prefix + JSON.stringify(key) + ': ' + body);
  }
  return lines.length ? '{\n' + lines.join(',\n') + '\n' + pad + '}' : '{}';
}

export function* batchJson(docs: ExportDoc[], options: Writing, unread: string[]) {
  const chats = [];
  for (const doc of docs) {
    const d = yield* prepareSteps(doc, options);
    chats.push(projection(d, options.words ?? english, options.hideKeys !== false));
  }
  return yield* pretty({ chats, unread });
}
