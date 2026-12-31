import { quote, code } from './quote.js';
import { object, str, type Row, type Step } from './answers.js';
import type { ExportDoc, Missing, Words } from './types.js';
import english from './export.strings.en.json';

export const inline = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[\\`*_<[\]~|]/g, c => '\\' + c);

const join = (values: (string | undefined)[]) => values.filter(Boolean).join(' · ');
const date = (s: string, w: Words) => inline(s).replace(/^(\d{4}-\d\d-\d\d)T/, '$1 ').replace(/Z$/, ' ' + w.utc);
function usage(t: Row, w: Words) {
  const values = [t.input_tokens, t.output_tokens, t.cache_read_tokens, t.cache_write_tokens];
  return join([values.every(n => typeof n === 'number') ? values.reduce<number>((a, b) => a + Number(b), 0) + ' ' + w.tokens : '',
    typeof t.cost_usd === 'number' ? '$' + t.cost_usd : '']);
}
function facts(d: ExportDoc, w: Words) {
  const models = new Set([d.model || '']);
  for (const row of d.usage?.items ?? []) models.add(str(row.model));
  const totals = d.usage && usage(d.usage.totals, w);
  return join([w[d.kind], ...[d.computerName, d.realmName, d.folder, d.bot, ...models].map(s => s && inline(s)),
    totals && w.total + ' ' + totals, d.started && w.started + ' ' + date(d.started, w), w.exported + ' ' + date(d.exportedAt, w)]);
}

/** `names`: the tool of each call by the call's id, so a result says "bash" and not an id nobody can read (JSON keeps the ids). */
function step(b: Step, w: Words, names: Map<string, string>) {
  const call = str(b.tool_id ?? b.tool_call_id), own = str(b.tool_name ?? b.tool);
  const name = inline(own || names.get(call) || call);
  if (b.kind === 'tool_use' || b.kind === 'tool_call') {
    if (own && call) names.set(call, own);
    const given = object(b.input) ? b.input : {};
    const plain = typeof given.command === 'string' && Object.keys(given).every(k => k === 'command' || (k === 'reason' && typeof given.reason === 'string'));
    const input = b.input === undefined ? str(b.command ?? b.text)
      : plain ? str(given.command) : JSON.stringify(b.input, null, 2); // reason: a tool's input inside a code fence of the saved Markdown file, never drawn on a page
    return join([w.tool, name, plain ? inline(str(given.reason)) : '']) + (input ? '\n\n' + code(input) : '');
  }
  if (b.kind === 'tool_result') {
    const result = str(b.output ?? b.text);
    const title = join([b.is_error ? w.error : w.result, name, typeof b.exit_code === 'number' ? String(b.exit_code) : '']);
    // Only trusted words go inside the HTML summary. The fence lives outside the HTML block.
    const body = title + '\n\n' + code(result);
    return result.length > 500 || result.split('\n', 9).length > 8
      ? '<details><summary>' + w.result + '</summary>\n\n' + body + '\n\n</details>' : body;
  }
  if (b.kind === 'thinking') return w.thinking + '\n\n' + quote(str(b.text));
  // A step without a word (all of it was the mark of a failure, which its note explains) draws no empty quote.
  if (b.kind === 'image' || (b.kind === 'text' && !str(b.text).trim())) return '';
  return quote(str(b.text) || (b.kind === 'text' ? '' : JSON.stringify(b.outcome ?? b)));
}

export function reason(r: Missing, w = english) {
  const parts: (string | number)[] = [w[r.code]];
  if ('part' in r) parts.push(w[r.part]);
  if ('id' in r) parts.push(r.id);
  if ('after' in r) parts.push(w.after, r.after);
  if ('since' in r) parts.push(r.since.slice(0, 16).replace('T', ' '), w.utc);
  if ('count' in r) parts.push('(' + r.count + ')');
  return parts.join(' ');
}

export function notices(d: ExportDoc, hideKeys: boolean, w = english) {
  return join([!hideKeys ? w.unsafe : w.hidden + ' ' + d.hidden, d.agentMasked ? w.masked : '']);
}

export interface Gap { name: string; missing: Missing[] }
export function gaps(d: ExportDoc, paths?: Map<ExportDoc, string>): Gap[] {
  const result: Gap[] = [];
  function collect(doc: ExportDoc) {
    for (const child of doc.helpers) {
      if (child.missing.length) result.push({ name: paths?.get(child) ?? child.title, missing: child.missing });
      collect(child);
    }
  }
  collect(d);
  return result;
}

export function* markdownSteps(d: ExportDoc, w = english, hideKeys = true, paths?: Map<ExportDoc, string>, depth = 1): Generator<void, string> {
  const h = '#'.repeat(depth);
  const out = [h + ' ' + (inline(d.title) || w.untitled), facts(d, w)];
  const missing = d.missing.map(r => inline(reason(r, w)));
  for (const gap of gaps(d, paths)) missing.push(join([inline(gap.name), ...gap.missing.map(r => inline(reason(r, w)))]));
  if (missing.length) out.push(h + '# ' + w.missing, missing.map(s => '- ' + s).join('\n'));
  const notice = notices(d, hideKeys, w);
  if (notice) out.push(notice);
  const names = new Map<string, string>();
  for (const m of d.messages) {
    const label = w[m.who];
    out.push(h + '# ' + join([label, m.name !== label ? inline(m.name) : '', m.at ? date(m.at, w) : '']));
    if (!m.steps.length) out.push(quote(m.text));
    for (const b of m.steps) {
      const body = step(b, w, names);
      if (body) out.push(body);
    }
    for (const f of m.files) out.push(join([w.attached, inline(f.name), f.type && inline(f.type),
      f.size === undefined ? '' : f.size + ' ' + w.bytes]));
    const end = join([m.model && inline(m.model), m.thinkingLevel && inline(m.thinkingLevel),
      m.tokens === undefined ? '' : m.tokens + ' ' + w.tokens, m.cost === undefined ? '' : '$' + m.cost]);
    if (end) out.push(end);
    yield;
  }
  if (!paths && d.helpers.length) {
    out.push(h + '# ' + w.helpers);
    for (const child of d.helpers) out.push(yield* markdownSteps(child, w, hideKeys, undefined, depth + 2));
  }
  return out.join('\n\n') + '\n';
}
