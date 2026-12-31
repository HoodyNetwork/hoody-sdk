// What an agent does in a browser, in plain words. The agent works in a browser by commands (browser part of its skill hoody-cli), such as
// `hoody browser act --action click …`, or through its web address: `curl … $KIT/action -d '{"action":"click",…}'`. Such a step is named as a person would: "Opened github.com",
// "Pressed Sign in". Only what stands in the command is said; a command that is cut or that this file does not know stays as it is, and
// the exact command is always in the opened step.
// Text typed into a field is never repeated: it may be a password.
import type { ConvBlock, StepView } from '@kit/agent/source';

/** One thing done in a browser. `what`: the site, or the name of the button, field or key. */
export interface BrowserDeed { k: DeedKind; what?: string }
export type DeedKind =
  | 'start' | 'stop' | 'open' | 'press' | 'fill' | 'type' | 'key' | 'choose' | 'tick' | 'point' | 'scroll' | 'drag' | 'upload'
  | 'look' | 'read' | 'picture' | 'pdf' | 'wait' | 'hand' | 'handLook' | 'file' | 'script' | 'newTab' | 'move' | 'signins';

const CALL = /(?:\$\{?KIT\}?|\/api\/v1\/browser)\/([a-z-]+(?:\/[a-z]+)?)([^\s"'|]*)/gu;
/** The same work as a command: `hoody --computer "$C" browser tabs open --url …`, up to the end of that command. */
const CLI = /(?<![\w./-])hoody\s+(?:--?[a-z][\w-]*(?:(?:=|\s+)(?:"[^"]*"|'[^']*'|[^\s"'-]\S*))?\s+)*browser\s+([a-z]+(?:\s+[a-z]+){0,2})((?:"[^"]*"|'[^']*'|\\\n|[^"'|;&\n])*)/gu;
/** Its names, each with the web call that does the same: from there on both read alike. */
const SAME: Readonly<Record<string, string>> = {
  start: 'start', launch: 'start', stop: 'stop', shutdown: 'stop', navigate: 'browse', traverse: 'navigate', act: 'action', 'actions run': 'actions',
  'snapshot get': 'snapshot', 'snapshot scoped': 'snapshot', get: 'snapshot', 'tabs list': 'snapshot', 'frames list': 'snapshot', 'tabs activate': 'snapshot',
  'tabs open': 'tab/new', 'text get': 'text', 'markdown get': 'markdown', 'html get': 'html', extract: 'extract', evaluate: 'eval', wait: 'wait',
  'screenshots capture': 'screenshot', 'screenshots save': 'screenshot', 'pdf export': 'pdf', 'artifacts create': 'artifacts', 'artifacts download': 'artifacts',
  'handoff start': 'handoff', 'handoff get': 'handoff', 'cookies list': 'cookies', 'cookies batch set': 'cookies', 'cookies clear': 'cookies',
};
const PLAIN: Readonly<Record<string, DeedKind>> = {
  start: 'start', stop: 'stop', snapshot: 'look', text: 'read', markdown: 'read', html: 'read', extract: 'read', screenshot: 'picture', pdf: 'pdf', wait: 'wait',
  artifacts: 'file', eval: 'script', 'tab/new': 'newTab', navigate: 'move', 'storage-state': 'signins', cookies: 'signins',
};
const ACTIONS: Readonly<Record<string, DeedKind>> = {
  click: 'press', fill: 'fill', type: 'type', press: 'key', select: 'choose', check: 'tick', hover: 'point', scroll: 'scroll', drag: 'drag', upload: 'upload', drop: 'upload',
};
/** Around a deed the agent looks and waits; the deed is what the person wants to know. */
const AROUND: ReadonlySet<DeedKind> = new Set(['start', 'look', 'wait', 'handLook']);
const NAME_MAX = 60;

function siteOf(raw: string): string | undefined {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
    const path = u.pathname.replace(/\/$/u, '');
    return u.host + (path.length > 40 ? '' : path);
  } catch { return undefined; }
}

/** A field's text. The JSON may be spliced with shell variables or written for jq (keys without quotes), so it is not parsed. */
function field(text: string, key: string): string | undefined {
  const v = new RegExp(`(?<![\\w-])"?${key}"?\\s*:\\s*"([^"$\\\\]+)"`, 'u').exec(text)?.[1]?.trim();
  return v && v.length <= 2000 ? v : undefined;
}

function actionsIn(text: string): BrowserDeed[] {
  const found = [...text.matchAll(/(?<![\w-])"?action"?\s*:\s*"([a-z]+)"/gu)];
  return found.flatMap((m, i): BrowserDeed[] => {
    const k = ACTIONS[m[1] ?? ''];
    if (!k) return [];
    const own = text.slice(m.index, found[i + 1]?.index ?? text.length);
    // The name a person sees on the thing. A selector or a reference says nothing to a person.
    const target = /(?<![\w-])"?target"?\s*:\s*\{([^}]*)\}/u.exec(own)?.[1] ?? '';
    const what = k === 'key' ? field(own, 'key') : field(target, 'name') ?? field(target, 'label') ?? field(target, 'text') ?? field(target, 'placeholder');
    return [what ? { k, what: what.slice(0, NAME_MAX) } : { k }];
  });
}

/** A flag's value in a `hoody browser` command; one that is only a shell variable says nothing. */
function flag(args: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)--${name}(?:=|\\s+)(?:"([^"$\\\\]+)"|'([^']+)'|([^\\s"'$\\\\][^\\s"'\\\\]*))(?=\\s|$)`, 'u').exec(args);
  return (m?.[1] ?? m?.[2] ?? m?.[3])?.trim() || undefined;
}

/** `rest`: what stands behind the path, for a web call its address. `args`: only of a `hoody browser` command. */
interface Call { at: number; end: number; path: string; rest: string; args?: string }
function callsIn(command: string): Call[] {
  const web = [...command.matchAll(CALL)].map((m): Call => ({ at: m.index, end: m.index + m[0].length, path: m[1] ?? '', rest: m[2] ?? '' }));
  const cli = [...command.matchAll(CLI)].flatMap((m): Call[] => {
    const said = (m[1] ?? '').split(/\s+/u);
    // The longest name counts: "network rules add" is not "network".
    for (let n = said.length; n > 0; n--) {
      const path = SAME[said.slice(0, n).join(' ')];
      if (path) return [{ at: m.index, end: m.index + m[0].length, path, rest: '', args: m[2] ?? '' }];
    }
    return [];
  });
  return [...web, ...cli].sort((a, b) => a.at - b.at);
}

/** What a command did in a browser, in order; null: it is not one for a browser. */
export function browserDeeds(command: string): BrowserDeed[] | null {
  const calls = callsIn(command);
  const out: BrowserDeed[] = [];
  calls.forEach(({ at, end, path, rest, args }, i) => {
    const before = command.slice(calls[i - 1]?.end ?? 0, at);
    const after = args ?? command.slice(end, calls[i + 1]?.at ?? command.length);
    if (path === 'browse') {
      const q = /[?&]url=([^&\s]+)/u.exec(rest)?.[1];
      let url = '';
      try { url = args !== undefined ? flag(args, 'url') ?? '' : q ? decodeURIComponent(q) : field(after, 'url') ?? ''; } catch { url = ''; }
      const what = siteOf(url);
      out.push(what ? { k: 'open', what } : { k: 'open' });
    } else if (path === 'action' && args !== undefined) {
      const k = ACTIONS[flag(args, 'action') ?? ''];
      const what = k === 'key' ? flag(args, 'key') : flag(args, 'target-name') ?? flag(args, 'target-label') ?? flag(args, 'target-text') ?? flag(args, 'target-placeholder');
      if (k) out.push(what ? { k, what: what.slice(0, NAME_MAX) } : { k });
    } else if (path === 'action' || path === 'actions') {
      // The body stands after the address, or is piped into it.
      const own = actionsIn(after);
      out.push(...(own.length ? own : actionsIn(before)));
    } else if (path === 'handoff') out.push({ k: (args !== undefined ? flag(args, 'reason') : field(after, 'reason')) ? 'hand' : 'handLook' });
    else if (PLAIN[path]) out.push({ k: PLAIN[path] });
  });
  if (out.length === 0) return null;
  const deeds = out.filter((d) => !AROUND.has(d.k));
  const kept = deeds.length ? deeds : out.slice(-1);
  return kept.filter((d, i) => i === 0 || d.k !== kept[i - 1]?.k || d.what !== kept[i - 1]?.what);
}

/** The words of a deed: "Pressed", "Sign in"; while it still runs (`now`) "Pressing". */
export interface DeedWords { did: (d: BrowserDeed, now: boolean) => string; what: (d: BrowserDeed) => string }
const SHOWN = 3;

/** A step in a browser in plain words; any other step is given back as it is. */
export function plainStep(r: StepView, words: DeedWords): StepView {
  if (r.kind === 'note' || r.cut || !r.summary || !/^(?:\[bg\] )?\$ /u.test(r.summary)) return r;
  const command = r.text ?? r.summary;
  const deeds = browserDeeds(command);
  const [first, ...more] = deeds ?? [];
  if (!first) return r;
  const now = r.state === 'running';
  const summary = [words.what(first), ...more.slice(0, SHOWN - 1).map((d) => words.did(d, now) + ' ' + words.what(d)), ...(more.length >= SHOWN ? ['…'] : [])].join(' · ');
  return { ...r, verb: words.did(first, now), summary, text: summary + '\n' + command };
}

/** The blocks with their browser steps in plain words; the same list when there are none. */
export function plainBlocks(blocks: readonly ConvBlock[], words: DeedWords): readonly ConvBlock[] {
  let changed = false;
  const next = blocks.map((b): ConvBlock => {
    if (b.k !== 'steps') return b;
    const rows = b.rows.map((r) => plainStep(r, words));
    if (rows.every((r, i) => r === b.rows[i])) return b;
    changed = true;
    // While it works the trail's own line is its live step.
    const live = b.state === 'running' ? rows.findLast((r) => r.state === 'running') : undefined;
    return { ...b, rows, ...(live?.summary && !b.rows.includes(live) ? { label: live.verb + ' ' + live.summary } : {}) };
  });
  return changed ? next : blocks;
}
