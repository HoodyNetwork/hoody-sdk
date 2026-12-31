import { concealField, hideForExport, secretName } from './credentials.js';
import { finishWork } from './work.js';
import english from './export.strings.en.json';
import { object, str } from './answers.js';
import type { ExportDoc, Hide, Message, Writing } from './types.js';

type Tool = Message['tools'][number];

// Pair before masking. Two different ids might look the same afterwards.
function tools(d: ExportDoc) {
  const calls = new Map<string, Tool>();
  for (const m of d.messages) {
    m.tools = [];
    for (const b of m.steps) {
      const id = str(b.tool_id ?? b.tool_call_id);
      const name = str(b.tool_name ?? b.tool) || undefined;
      if (b.kind === 'tool_use' || b.kind === 'tool_call') {
        const call = { id: id || undefined, name, input: b.input ?? b.command };
        m.tools.push(call);
        if (id) calls.set(id, call);
      } else if (b.kind === 'tool_result') {
        const call = calls.get(id);
        const result = { result: str(b.output ?? b.text), error: b.is_error === true };
        if (call) Object.assign(call, result);
        else m.tools.push({ id: id || undefined, name, ...result });
        calls.delete(id);
      }
    }
  }
}

export function checkHide(hide: Hide | ((text: string) => string), samples: readonly { name: string; in: string; out: string }[]) {
  return samples.filter(sample => {
    const result = hide(sample.in);
    return (typeof result === 'string' ? result : result.text) !== sample.out;
  }).map(sample => sample.name);
}

function* visit(source: ExportDoc, options?: Writing, words = options?.words ?? english): Generator<void, ExportDoc> {
  const { helpers, messages, usage, ...original } = source;
  const d: ExportDoc = options ? { ...structuredClone(original), messages: [], helpers: [] } : source;
  let count = 0, masked = false;
  const visited = new WeakSet<object>();
  function text(s: string, tally: boolean) {
    if (/\[(?:redacted(?:#\d+)?|hidden)\]/i.test(s)) masked = true;
    if (!options) return s;
    if (options.hideKeys === false) return options.clean(s);
    const shown = hideForExport(s, options.hide);
    if (tally) count += shown.count;
    return options.clean(shown.text);
  }
  function walk(x: unknown, tally = true, secret = ''): unknown {
    if (secret && options && options.hideKeys !== false && (typeof x === 'string' || typeof x === 'number')) {
      const value = String(x);
      const shown = concealField(secret, value);
      if (shown === value) return text(value, tally);
      if (tally) count++;
      return options.clean(shown);
    }
    if (typeof x === 'string') return text(x, tally);
    if (!x || typeof x !== 'object' || visited.has(x)) return x;
    visited.add(x);
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        const value = walk(x[i], tally, secret);
        if (options) x[i] = value;
      }
    } else if (object(x)) {
      // Tool parameters can carry secrets in property names too. Never overwrite a sibling.
      const header = Object.hasOwn(x, 'value') ? [str(x.name), str(x.key)].find(secretName) : undefined;
      const suffix = new Map<string, number>();
      for (const [key, value] of Object.entries(x)) {
        const base = text(key, tally);
        let name = base;
        if (base !== key) {
          let n = suffix.get(base) ?? 2;
          while (Object.hasOwn(x, name)) name = base + ' #' + n++;
          suffix.set(base, n);
          delete x[key];
        }
        const field = secret || (key === 'value' && header) || (secretName(key) ? key : '');
        const shown = walk(value, tally, field);
        if (options) Object.defineProperty(x, name, { value: shown, writable: true, configurable: true, enumerable: true });
      }
    }
    return x;
  }

  if (!options) tools(d);
  if (options) d.title ||= words.untitled;
  if (options) walk(d);
  else walk(original);
  if (usage && options) {
    d.usage = { items: [], totals: structuredClone(usage.totals) };
    walk(d.usage.totals);
    for (const item of usage.items) {
      const copy = structuredClone(item);
      walk(copy);
      d.usage.items.push(copy);
      yield;
    }
  } else if (usage) walk(usage);
  yield;
  for (const row of messages) {
    const m = options ? structuredClone(row) : row;
    if (options) d.messages.push(m);
    if (!m.name || m.defaultName) {
      m.name = words[m.who];
      if (options) delete m.defaultName;
      else m.defaultName = true;
    }
    if (options) for (const f of m.files) f.name ||= words.file;
    const { steps, tools, text: joined, thinking, ...rest } = m;
    let shownText: string | undefined, shownThinking: string | undefined;
    for (let i = 0; i < steps.length;) {
      const first = steps[i]!;
      if (!options || options.hideKeys === false || (first.kind !== 'thinking' && first.kind !== 'text') || typeof first.text !== 'string') {
        walk(first);
        i++;
        continue;
      }
      let end = i + 1;
      while (end < steps.length && steps[end]!.kind === first.kind && typeof steps[end]!.text === 'string') end++;
      const run = steps.slice(i, end);
      const raw = run.map(b => b.text).join('');
      let shown = text(raw, true);
      // Prefer the existing boundaries if they already produce the safe text.
      // Joining can also erase the word boundary before a complete key.
      const separate = run.length > 1 ? run.map(step => text(str(step.text), shown === raw)) : [];
      const combined = separate.join('');
      const keep = separate.length > 0 && (shown === raw || combined === shown);
      if (keep) shown = combined;
      if (first.kind === 'text' && raw === joined) shownText = shown;
      if (first.kind === 'thinking' && raw === thinking) shownThinking = shown;
      // Keep unchanged prefixes and suffixes at their original step boundaries.
      let left = 0, right = 0;
      if (!keep && raw !== shown && run.length > 1) {
        while (left < raw.length && raw[left] === shown[left]) left++;
        while (right < Math.min(raw.length, shown.length) - left && raw.at(-1 - right) === shown.at(-1 - right)) right++;
      }
      let offset = 0, written = 0;
      for (const [index, step] of run.entries()) {
        offset += str(step.text).length;
        const boundary = raw === shown || offset <= left ? offset : shown.length - Math.min(right, raw.length - offset);
        step.text = '';
        walk(step);
        step.text = keep ? separate[index] : shown.slice(written, boundary);
        written = boundary;
      }
      i = end;
    }
    // Paired tools and joined strings are views of the same wire steps.
    walk(tools, false);
    walk(rest);
    Object.assign(m, rest);
    m.text = shownText ?? text(joined, !steps.length);
    m.thinking = shownThinking ?? text(thinking, !steps.length);
    yield;
  }
  for (const child of helpers) {
    const h = yield* visit(child, options, words);
    if (options) d.helpers.push(h);
    count += h.hidden;
    masked ||= h.agentMasked;
  }
  d.hidden = count;
  d.agentMasked = masked;
  return d;
}

// The read owns this new projection. Writers take a copy so the switch can be changed without another read.
export const initialize = (doc: ExportDoc, words = english) => finishWork(visit(doc, undefined, words));
export const prepare = (doc: ExportDoc, options: Writing) => finishWork(visit(doc, options));
export const prepareSteps = (doc: ExportDoc, options: Writing) => visit(doc, options);
