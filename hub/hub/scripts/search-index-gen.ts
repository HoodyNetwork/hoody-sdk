// The Jump to deep index: hub/src/pages sources → the virtual module
// virtual:hub-search-index (the web: vite.config.mts searchIndexPlugin; the built terminal Hub:
// scripts/term/build/plugin.ts), which the palette loads on its first open.
// The palette holds the page titles and manifest commands from the manifests; this adds what only the views render:
// settings sections (SettingsPage, or a page's own `<Sec id>`), their setting rows (SettingRow, SettingSwitch, Reading, and
// ItemList rows titled by a text key or a row list), the page tabs, and the FAQ questions (faq.ts). Each
// entry names its page and the tail the palette appends to the page path (?section=, ?tab=, #faq-, a sub-path).
//
// Read from the shared sources, never a hand list: the section objects, rows, tab items and FAQ items are read where the
// views define them, their text from the strings tables the views translate with, at each build, dev load and test
// run: there is no committed copy to go stale. searchIndex is pure (files come through `read`; shell/search tests).
// The one hand-kept part is HOSTS and TAB_HOSTS: where a file is drawn (a view can sit below its page's path, as the AI
// settings view does at /ai/models). Every file that draws a SettingsPage, a Sec, a whole FAQ or Tabs must be listed.
//
// Fails closed: a SettingsPage, Sec, FAQ list or Tabs in a file not listed, a section, row, tab or question whose text is
// not a literal string key, a call that looks like a translator this script cannot resolve, a key its table lacks, an object
// that looks like a section but was not read, a kit setting tag it does not read, a name a section draws that it cannot
// follow, a file listed with tabs that draws none, a listed file or state label that is gone: throws, and nothing is served.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DeepEntry, DeepRef } from '../src/shell/search/types.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SRC_DIR = path.join(HERE, '../src');

/**
 * Where a file that draws a SettingsPage or a page's whole FAQ is shown: the tail after its page's path. null: the file
 * is drawn only for one item (its path carries the item's id, as one mailbox's settings do), or draws the page FAQ in the
 * browser alone, so it is no place in Jump to; its sections are left out, and a page FAQ drawn there still needs a real host.
 */
export const HOSTS: Readonly<Record<string, string | null>> = {
  'pages/account/view.tsx': '',
  // Settings → Models & keys: the AI tab's tab.tsx routes view.tsx at /ai/models.
  'pages/ai/view.tsx': '/models',
  // The AI tab's other screens draw their own questions (faq.ts `on`); tab.tsx itself draws Connections.
  'pages/ai/tab.tsx': '/connections',
  'pages/ai/safety.tsx': '/rules',
  'pages/ai/agents/AgentsView.tsx': '/agents',
  'pages/ai/knowledge/skills/List.tsx': '/knowledge/skills',
  'pages/ai/knowledge/instructions/InstructionsView.tsx': '/knowledge/instructions',
  'pages/ai/auto/workflows/List.tsx': '/auto/workflows',
  'pages/ai/auto/loops/List.tsx': '/auto/loops',
  'pages/ai/auto/todos/List.tsx': '/auto/todos',
  'pages/apps/view.tsx': '',
  'pages/billing/frame.tsx': '',
  'pages/board/parts/BoardView.tsx': '',
  'pages/bots/view.tsx': '',
  'pages/feed/view.tsx': '',
  'pages/computers/view.tsx': '',
  // Domains: the list (the page path) draws the page FAQ.
  'pages/domains/parts/List.tsx': '',
  'pages/files/view.tsx': '',
  'pages/files/Screen.tsx': '',
  'pages/files/places/PlacesPage.tsx': '',
  // Home: its one FAQ (the free-server check's phone step) is drawn only while that step is on screen.
  'pages/home/view.tsx': '',
  // The API keys tab (the page path); Frame draws the same FAQ on the SSH and Shared tabs too.
  'pages/keys/parts/KeysTab.tsx': '',
  'pages/keys/parts/Frame.tsx': '',
  'pages/logs/view.tsx': '',
  // One mailbox's settings, drawn at /mail/mailbox/<its id> only.
  'pages/mail/parts/MailboxSettings.tsx': null,
  'pages/notes/view.tsx': '',
  'pages/notifications/parts/Learn.tsx': '/learn',
  'pages/programs/view.tsx': '',
  // New realm (/realms/new) draws its page FAQ under the wizard, at the page path.
  'pages/realms/view.tsx': '',
  'pages/referrals/view.tsx': '',
  'pages/schedules/view.tsx': '',
  'pages/scripts/view.tsx': '',
  'pages/support/view.tsx': '',
  'pages/tunnels/view.tsx': '',
  'pages/vault/view.tsx': '',
  'pages/vms/view.tsx': '',
  'pages/api/Overview.tsx': '',
  'pages/browsers/view.tsx': '',
  'pages/mail/parts/Inbox.tsx': '',
  'pages/mail/view.tsx': '',
  // The browser's Inbox draws the questions too, the terminal's does not: Get notified (Learn.tsx) has them on both.
  'pages/notifications/parts/Inbox.tsx': null,
};

/** A file's tails per tab id; null: that tab is another page's place, which Jump to lists as that page. */
type TabTails = Readonly<Record<string, string | null>>;

/** Every file that draws Tabs: a tail per tab id (the first tab's is the page itself), or null when the tabs are no place
 *  to jump to (they belong to one item, or sit in a drawer or a card). */
export const TAB_HOSTS: Readonly<Record<string, TabTails | null>> = {
  'pages/files/view.tsx': { browse: '', storage: '?tab=storage', transfers: '?tab=transfers', pc: '?tab=pc' },
  // No tab bar: the lead's title names the screen `?tab=` opens. `ports` is a terminal's screen, and leads a browser to the
  // computer's Programs & addresses (portsMoved.ts); `apps` leads to the Apps page (appsMoved.ts).
  'pages/programs/view.tsx': { apps: null, ports: '?tab=ports' },
  'pages/notifications/parts/PageTabs.tsx': { inbox: '', notices: '/notices', learn: '/learn' },
  'pages/keys/parts/Frame.tsx': { keys: '', ssh: '/ssh', shared: '/shared' },
  'pages/account/parts/AccountTabs.tsx': null, // its views are found as the settings sections of view.tsx
  'pages/notifications/parts/PlaceLinks.tsx': null, // the web's strip of the views PageTabs.tsx names
  'pages/bots/parts/BotPane.tsx': null, // one Bot's tabs
  'pages/bots/parts/Team.tsx': null, // the list of Bots by what they do now: filters of one page, no places
  'pages/board/parts/Strip.tsx': null, // the Board's own strip of boards
  'pages/board/options/Panel.tsx': null, // the sections of one tile's options, in a window
  'pages/computers/parts/ProjectPerms.tsx': null, // one project's tabs, in a drawer
  'pages/computers/parts/wall/Opened.tsx': null, // one computer's tabs
  'pages/domains/parts/Frame.tsx': null, // the same strip on the other screens
  'pages/ai/new/start/KindStrip.term.tsx': null, // an agent or a Bot, on the page New
  'pages/ai/folders/FolderPage.tsx': null, // one folder's tabs
  'pages/scripts/parts/Bench.tsx': null, // one script's tabs
  'pages/vms/parts/VmPage.tsx': null, // one VM's tabs
};

/** Row text a translator reads from a value (a state's key), so no word of it can be indexed: listed, never skipped
 *  silently. `<file>|<call as written>`. */
export const VALUE_TEXT: ReadonlySet<string> = new Set([
  'pages/ai/parts/Claude.tsx|tk(card.state)', // the Claude Code status words (installed, needs an update, …)
  'pages/ai/parts/Claude.tsx|tk(card.sel)', // the Use Claude Code choice's words
]);

/** The names of the parts under a settings section (SettingsSection.more, or a Sec's `parts={{ id: <Part /> }}`: each opens
 *  with its own `?section=<id>` and is drawn without a title): `<file>|<part id>` → its text key. A part not named here
 *  fails. */
export const PART_TITLES: Readonly<Record<string, string>> = {
  // The person's own accounts under Accounts.
  'pages/ai/view.tsx|claude': 'claude.title',
  'pages/ai/view.tsx|antigravity': 'agy.title',
  'pages/ai/view.tsx|chatgpt': 'gpt.status',
  'pages/account/view.tsx|delete': 'p.delete',
  'pages/account/view.tsx|wipe': 'w.title',
};

/** The rows of one body that several places share (ClaudeBody draws Claude's and Google's): per file, the start of a row's
 *  text key → the one place, section or part, it is listed at. A row no entry names is listed at each that draws it; a place
 *  named here that does not draw the row fails. */
export const ROW_PLACES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // `files.`: a settings copy is Claude's alone (models/claude/Transfer.tsx); a sign-in copy (`login.`) is both's.
  // `live.`, `credit.`: Allowance.tsx draws both under the allowance only while there is no computer (searchHide.ts then
  // leaves every place of the view out).
  'pages/ai/view.tsx': { 'claude.': 'claude', 'agy.': 'antigravity', 'gpt.': 'chatgpt', 'files.': 'claude', 'live.': 'advanced', 'credit.': 'spending' },
};

export type Read = (rel: string) => string | undefined;

/** The two host tables (tests pass their own). */
export interface Hosts {
  hosts: Readonly<Record<string, string | null>>;
  tabHosts: Readonly<Record<string, TabTails | null>>;
}

const LISTED: Hosts = { hosts: HOSTS, tabHosts: TAB_HOSTS };

/** The build flags a section may sit under, as `...(__HUB_X__ ? [{ id: …, title: … }] : [])`. A section under a flag
 *  that is off is not drawn, so it is no place in Jump to: it is left out. The plugin passes the build's own values
 *  (vite.config.mts, the same as its `define`); the default is every flag off. */
export const SECTION_FLAGS = ['__HUB_DESIGNER__'] as const;
export type SectionFlag = (typeof SECTION_FLAGS)[number];
export type SectionFlags = Readonly<Record<SectionFlag, boolean>>;
export const FLAGS_OFF: SectionFlags = { __HUB_DESIGNER__: false };

const STOP = new Set(
  ('the a an and or of to in on for with by is are be it its this that you your can at as from not no if when then ' +
    'than so do does any all one each what which who how there here will was has have more only also into out up').split(' '),
);

/** NFKD, marks dropped, lowercase: the same fold the palette applies to what is typed (shell/search/match.ts). */
export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
}

/** Folded words worth matching: placeholders out, short and common words out, each once. */
export function wordsOf(...texts: string[]): string {
  const out = new Set<string>();
  for (const text of texts) {
    const folded = fold(text.replace(/\{\{[^}]*\}\}/g, ' '));
    for (const w of folded.split(/[^\p{L}\p{N}]+/u)) if (w.length >= 3 && !STOP.has(w)) out.add(w);
    // A hyphenated word also as one word (sign-in → signin), so the palette's joined forms find it.
    for (const m of folded.matchAll(/(\p{L}+)-(\p{L}+)/gu)) out.add(m[1]! + m[2]!);
  }
  return [...out].join(' ');
}

const fail = (msg: string): never => {
  throw new Error(`search-index-gen: ${msg}`);
};

/** A string literal, either quote. */
const Q = String.raw`['"]([^'"]+)['"]`;
/** A translator call with a literal key: T('key') → [T, key]. */
const CALL = String.raw`(\w+)\(\s*${Q}`;
/** Names that read as a translator (t, tp, tk, tKeys): a call of one this script cannot resolve fails. */
const TRANSLATOR = /^t(?:[a-z]|[A-Z]\w*)?$/;

/** The end of the brace group that opens at `open` (src[open] === '{'). Counts braces only. */
function groupEnd(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return i + 1;
  }
  return fail(`unbalanced braces from offset ${open}`);
}

function resolveImport(from: string, spec: string): string | undefined {
  if (spec.startsWith('@kit/')) return path.posix.join('kit', spec.slice(5));
  if (!spec.startsWith('.')) return undefined;
  return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
}

function moduleFile(base: string, read: Read): string | undefined {
  for (const ext of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) if (/\.tsx?$/.test(base + ext) && read(base + ext) !== undefined) return base + ext;
  return undefined;
}

interface Source {
  rel: string;
  src: string;
  /** translator name → its strings table */
  tables: Map<string, Record<string, string>>;
  /** translator name → its table's file (relative to src) */
  files: Map<string, string>;
  /** imported name → module path (relative to src, no extension) */
  imports: Map<string, string>;
}

function loadSource(rel: string, read: Read, cache: Map<string, Source>): Source {
  const hit = cache.get(rel);
  if (hit) return hit;
  const src = read(rel) ?? fail(`cannot read ${rel}`);
  const jsons = new Map<string, Record<string, string>>();
  const jsonFiles = new Map<string, string>();
  const imports = new Map<string, string>();
  for (const m of src.matchAll(/import\s+(?:type\s+)?(\w+)\s+from\s+['"]([^'"]+\.json)['"]/g)) {
    const file = resolveImport(rel, m[2]!);
    if (!file || !file.endsWith('strings.en.json')) continue;
    jsons.set(m[1]!, JSON.parse(read(file) ?? fail(`${rel}: cannot read ${file}`)) as Record<string, string>);
    jsonFiles.set(m[1]!, file);
  }
  for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"](\.[^'"]+)['"]/g)) {
    const file = resolveImport(rel, m[2]!)!;
    for (const name of m[1]!.split(',')) {
      const local = name.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()!.trim();
      if (local) imports.set(local, file);
    }
  }
  const tables = new Map<string, Record<string, string>>();
  const files = new Map<string, string>();
  for (const m of src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*(?:useStrings|makeT)\s*(?:<[^>]*>)?\s*\(\s*(\w+)\s*\)/g)) {
    const table = jsons.get(m[2]!);
    if (table) {
      tables.set(m[1]!, table);
      files.set(m[1]!, jsonFiles.get(m[2]!)!);
    }
  }
  // A file handed its translator (faq.ts: pageFaq(t: T)) reads with its one table.
  if (!tables.has('t') && jsons.size === 1) {
    tables.set('t', [...jsons.values()][0]!);
    files.set('t', [...jsonFiles.values()][0]!);
  }
  const out: Source = { rel, src, tables, files, imports };
  cache.set(rel, out);
  // A translator another module exports (ai's logic.ts: `export const tk = (key, vars) => t(key, vars)`): its table.
  for (const [name, base] of imports) {
    if (tables.has(name) || !TRANSLATOR.test(name)) continue;
    const file = moduleFile(base, read);
    if (!file || file === rel) continue;
    const mod = loadSource(file, read, cache);
    const def = new RegExp(String.raw`export\s+const\s+${name}\s*=\s*\([^)]*\)\s*(?::\s*\w+\s*)?=>\s*(\w+)\(`).exec(mod.src);
    const table = def ? mod.tables.get(def[1]!) : undefined;
    if (table) {
      tables.set(name, table);
      files.set(name, mod.files.get(def![1]!)!);
    }
  }
  return out;
}

function keyText(s: Source, tr: string, key: string, where: string): string {
  const table = s.tables.get(tr) ?? fail(`${s.rel}: ${where}: translator ${tr} reads no strings table this script can find`);
  // A counted key is read as its plural form (the words are the same for every count).
  const value = table[key] ?? table[`${key}_other`];
  if (typeof value !== 'string') fail(`${s.rel}: ${where}: key "${key}" is not in its strings table`);
  // Where the text came from, so the palette can read it in the language in use (refOf).
  if (!refs.has(value as string)) refs.set(value as string, [s.files.get(tr)!, table[key] === undefined ? `${key}_other` : key]);
  return value as string;
}

/** Each text keyText gave while the page in hand was read → its strings file and key (the first that gave it). */
let refs = new Map<string, DeepRef>();
const refOf = (text: string): DeepRef => refs.get(text) ?? fail(`"${text}" came from no strings table`);
const refsOf = (texts: readonly string[]): { words?: DeepRef[] } => (texts.length > 0 ? { words: [...new Set(texts)].map(refOf) } : {});

/** The end of the parenthesised group that opens at `open` (src[open] === '('). Counts parentheses only. */
function parenEnd(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return i + 1;
  }
  return fail(`unbalanced parentheses from offset ${open}`);
}

/** The first argument of a call's argument text (top-level comma). */
function firstArg(args: string): string {
  let depth = 0;
  for (let i = 0; i < args.length; i++) {
    const c = args[i];
    if ('([{'.includes(c!)) depth++;
    else if (')]}'.includes(c!)) depth--;
    else if (c === ',' && depth === 0) return args.slice(0, i);
  }
  return args;
}

/** The keys a translator argument can take: a literal, or every branch of a (nested) `cond ? A : B` whose branches are
 *  keys; undefined when some branch is a value. */
function keysOf(arg: string): string[] | undefined {
  const a = arg.trim();
  const lit = /^['"]([^'"]+)['"]$/.exec(a);
  if (lit) return [lit[1]!];
  let depth = 0;
  let quote = '';
  let q = -1;
  let nested = 0;
  for (let i = 0; i < a.length; i++) {
    const c = a[i]!;
    if (quote) {
      if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && c === '?' && a[i + 1] !== '.' && a[i + 1] !== '?' && a[i - 1] !== '?') {
      if (q < 0) q = i;
      else nested++;
    } else if (depth === 0 && c === ':' && q >= 0) {
      if (nested > 0) nested--;
      else {
        const yes = keysOf(a.slice(q + 1, i));
        const no = keysOf(a.slice(i + 1));
        return yes && no ? [...yes, ...no] : undefined;
      }
    }
  }
  return undefined;
}

/** The texts of every translator call inside an expression: T('key'), T(cond ? 'a' : 'b'), the plural form of a counted
 *  key. A call of a translator-like name it cannot resolve, a key its table lacks, or a key read from a value (unless
 *  VALUE_TEXT lists the call) fails. */
function literalTexts(s: Source, expr: string): string[] {
  const out: string[] = [];
  for (const m of expr.matchAll(/\b(\w+)\(/g)) {
    const name = m[1]!;
    if (!s.tables.has(name) && !TRANSLATOR.test(name)) continue;
    const open = m.index + m[0].length - 1;
    const arg = firstArg(expr.slice(open + 1, parenEnd(expr, open) - 1)).trim();
    // Every branch must be a key: t(on ? 'a' : 'b') reads both; t(on ? 'a' : state) is a value.
    const keys = keysOf(arg);
    if (!keys) {
      if (VALUE_TEXT.has(`${s.rel}|${name}(${arg})`)) continue;
      return fail(`${s.rel}: ${name}(${arg}) reads its key from a value: list it in VALUE_TEXT, or name the key`);
    }
    for (const k of keys) out.push(keyText(s, name, k, 'row text'));
  }
  return out;
}

/** The props of the JSX tag that starts at `at` (src[at] === '<'): its text up to the tag's own '>'. */
function tagText(src: string, at: number): string {
  let depth = 0;
  for (let i = at + 1; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return src.slice(at, i + 1);
  }
  return fail(`unclosed tag at offset ${at}`);
}

/** The expression of prop `name` in a tag's text, without its braces, or undefined. */
function propExpr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}=\\{`).exec(tag);
  if (!m) return undefined;
  const open = m.index + m[0].length - 1;
  return tag.slice(open + 1, groupEnd(tag, open) - 1);
}

interface Row {
  label: string;
  words: string[];
}

/** Kit setting tags: the rows rowsOf reads (SettingRow, SettingSwitch) and the frames around them that name no row. */
const KIT_SETTING_TAGS: ReadonlySet<string> = new Set(['SettingRow', 'SettingSwitch', 'SettingGroup', 'SettingGroupFilter', 'SettingsPage']);

/** The names a source imports from the kit barrel or a kit module. */
function kitNames(src: string): Set<string> {
  const out = new Set<string>();
  for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]@kit(?:\/[^'"]*)?['"]/g)) {
    for (const name of m[1]!.split(',')) {
      const local = name.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()!.trim();
      if (local) out.add(local);
    }
  }
  return out;
}

/** Row labels that name the section's one row by its state ("Password set" for the Password row): read as the section
 *  itself, like a row named as its section, so Jump to holds one place for it. `<file>|<key>`; a listed label that no
 *  row draws fails. None today: a row's name stays the same and its state has its own column. */
export const STATE_LABELS: ReadonlySet<string> = new Set<string>([]);

/** The files whose rows may bear the name a person gave the item (`label={x.name}`: their own themes): such a row is one
 *  item, not a place, as an ItemList's title is, and is left out. In any other file it fails, so no row drops out unseen.
 *  The three AI plans' readings too: each plan is found through its own section, which its row opens. */
export const NAMED_ROWS: ReadonlySet<string> = new Set(['pages/account/parts/MyThemes.tsx', 'pages/ai/models/PlanReadings.tsx']);

/** The STATE_LABELS entries read while the index in hand was built. */
let statesSeen = new Set<string>();

/** The setting rows a section's content draws: in its own text and in the page's components it uses, three deep. A
 *  STATE_LABELS row is not a row: its label and words come back as `state`, the section's own words. */
function rowsOf(host: Source, span: string, read: Read, cache: Map<string, Source>, pageDir: string): { rows: Row[]; state: string[] } {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const stateWords: string[] = [];
  const add = (value: string, words: string[]) => {
    // A label with a placeholder names one item ("Model of {{agent}}"): no place of its own.
    if (value.includes('{{')) return;
    const prev = rows.find((r) => r.label === value);
    if (prev) prev.words.push(...words);
    else rows.push({ label: value, words });
  };
  // Rows drawn from a list (label={r.label}, title: kinds[id].label): the file's own row objects, each
  // { label: t('…'), name/help/hint/info: … }.
  const rowList = (s: Source, tagName: string, label: string) => {
    let n = 0;
    for (const o of s.src.matchAll(new RegExp(String.raw`\blabel:\s*${CALL}\s*\)`, 'g'))) {
      const open = s.src.lastIndexOf('{', o.index);
      const obj = s.src.slice(open, groupEnd(s.src, open));
      const words = [...obj.matchAll(/\b(?:name|help|hint|info):\s*([^\n]*?)(?=,\s*\w+:|\s*\}$)/g)].flatMap((e) => literalTexts(s, e[1]!));
      add(keyText(s, o[1]!, o[2]!, 'row list label'), words);
      n++;
    }
    if (n === 0) fail(`${s.rel}: ${tagName} label {${label.trim()}} names a row list this script cannot read`);
  };
  const visit = (s: Source, text: string, depth: number) => {
    // A kit setting tag this script does not read (a new row kind) fails, so its rows never drop out unseen.
    const kit = kitNames(s.src);
    for (const m of text.matchAll(/<((?:Setting|GroupRow)\w*)\b/g)) {
      if (kit.has(m[1]!) && !KIT_SETTING_TAGS.has(m[1]!)) fail(`${s.rel}: <${m[1]}> is a kit setting tag this script does not read: teach rowsOf its label`);
    }
    for (const m of text.matchAll(/<(SettingRow|SettingSwitch)\b/g)) {
      const tagName = m[1]!;
      const tag = tagText(text, m.index);
      const label = propExpr(tag, 'label') ?? fail(`${s.rel}: a ${tagName} without a label`);
      const lit = new RegExp(String.raw`^\s*${CALL}\s*(,[\s\S]*)?\)\s*$`).exec(label);
      if (lit) {
        const value = keyText(s, lit[1]!, lit[2]!, `${tagName} label`);
        const words = ['help', 'hint', 'info'].flatMap((p) => {
          const e = propExpr(tag, p);
          return e ? literalTexts(s, constExpr(s.src, e)) : [];
        });
        const state = `${s.rel}|${lit[2]!}`;
        if (STATE_LABELS.has(state)) {
          statesSeen.add(state);
          stateWords.push(value, ...words);
        } else add(value, words);
        continue;
      }
      if (NAMED_ROWS.has(s.rel) && /^\s*\w+\.name\s*$/.test(label)) continue;
      // `r.label`, or `<condition> ? r.label : ''` (a row that has no name in one state).
      if (!/^\s*(?:[^?:]+\?\s*)?\w+\.label\s*$/.test(label.replace(/^([^?:]+\?[^?:]+):\s*''\s*$/, '$1'))) fail(`${s.rel}: ${tagName} label {${label.trim()}} is neither a literal string key nor a row list's label`);
      rowList(s, tagName, label);
    }
    // A figure with its name (Reading, @kit/look): the name is a row, what it means its words.
    if (kit.has('Reading')) {
      for (const m of text.matchAll(/<Reading\b/g)) {
        const tag = tagText(text, m.index);
        const label = propExpr(tag, 'label') ?? '';
        const lit = new RegExp(String.raw`^\s*${CALL}\s*\)\s*$`).exec(label) ?? fail(`${s.rel}: Reading label {${label.trim()}} is not a literal string key`);
        const means = propExpr(tag, 'means');
        add(keyText(s, lit[1]!, lit[2]!, 'Reading label'), means ? literalTexts(s, means) : []);
      }
    }
    // A list of rows (ItemList) whose titles are text keys or a row list's labels: each title is a row. A title read
    // from data (a session's device, a key's name) names one item, not a place, and is left out.
    for (const m of text.matchAll(/<ItemList\b/g)) {
      const items = propExpr(tagText(text, m.index), 'items') ?? fail(`${s.rel}: an ItemList without items`);
      for (const t of constExpr(s.src, items).matchAll(/\btitle:\s*([^,\n]+?)\s*(?=,|\n|\}|$)/g)) {
        const expr = t[1]!;
        const lit = new RegExp(String.raw`^${CALL}\s*\)$`).exec(expr);
        if (lit) add(keyText(s, lit[1]!, lit[2]!, 'ItemList title'), []);
        else if (/^[\w.]+(?:\[\w+\])?\.label$/.test(expr)) rowList(s, 'ItemList', expr);
      }
    }
    // The kinds of notice (Notifications › Get notified) stand in the page's own list: its rows take their labels from a
    // row list, as an ItemList's titles do.
    for (const m of text.matchAll(/<KindLines\b/g)) {
      const rows = propExpr(tagText(text, m.index), 'rows') ?? fail(`${s.rel}: a KindLines without rows`);
      const labels = [...constExpr(s.src, rows).matchAll(/\blabel:\s*([^,}]+?)\s*(?=[,}]|$)/g)].map((l) => l[1]!);
      if (labels.length !== 1 || !/^[\w.]+(?:\[\w+\])?\.label$/.test(labels[0]!)) fail(`${s.rel}: KindLines rows need one label, taken from a row list`);
      rowList(s, 'KindLines', labels[0]!);
    }
    if (depth === 3) return;
    for (const m of text.matchAll(/<([A-Z]\w*)\b/g)) {
      const base = s.imports.get(m[1]!);
      if (!base || !base.startsWith(pageDir)) continue;
      const file = moduleFile(base, read);
      if (!file || seen.has(`${file}:${m[1]}`)) continue;
      seen.add(`${file}:${m[1]}`);
      const next = loadSource(file, read, cache);
      visit(next, next.src, depth + 1);
    }
  };
  visit(host, span, 0);
  return { rows, state: stateWords };
}

/** `span` and the text of every constant it draws by name as a child (`<Stack>{groups}</Stack>`, `const groups = …`). A
 *  name that is no constant of the file (a prop, a parameter) is only a text or a child; one that is several constants is
 *  read only when none of them draws a row, else it fails: which one is meant cannot be told. */
function withNamed(s: Source, span: string): string {
  let out = span;
  const seen = new Set<string>();
  for (let from = 0; from < out.length; ) {
    const text = out.slice(from);
    from = out.length;
    for (const m of text.matchAll(/(?<=[>}]\s*)\{\s*([A-Za-z_]\w*)\s*\}/g)) {
      const name = m[1]!;
      if (seen.has(name)) continue;
      seen.add(name);
      const defs = [...s.src.matchAll(new RegExp(String.raw`\bconst\s+${name}\b[^=]*=`, 'g'))].map((d) => s.src.slice(d.index, statementEnd(s.src, d.index)));
      if (defs.length === 1) out += `\n${constExpr(s.src, name)}`;
      else if (defs.some((d) => ROW_TAG.test(d))) fail(`${s.rel}: a section draws {${name}}, which is not one constant of the file`);
    }
  }
  return out;
}

const ROW_TAG = /<(?:SettingRow|SettingSwitch|ItemList|KindLines)\b/;

/** A prop's expression, or, when it is one name (help={emailHelp}, items={items}), the text the file assigns that name
 *  with `const`: what the tag draws. */
function constExpr(src: string, expr: string): string {
  const named = /^\s*(\w+)\s*$/.exec(expr)?.[1];
  const def = named ? new RegExp(String.raw`\bconst\s+${named}\b[^=]*=\s*`).exec(src) : null;
  return def ? src.slice(def.index + def[0].length, statementEnd(src, def.index + def[0].length)) : expr;
}

/** The end of the expression statement that starts at `at`: its brackets balanced, up to the first `;` or blank-line
 *  break outside them. */
function statementEnd(src: string, at: number): number {
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    const c = src[i]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && (c === ';' || (c === '\n' && src[i + 1] === '\n'))) return i;
  }
  return src.length;
}

const hostOf = (h: Hosts, rel: string, what: string): string => h.hosts[rel] ?? fail(`${rel} draws ${what}: add where it is shown to HOSTS`);

/** `s` with its comments blanked (same length), strings and template text left as they are: a `//` inside a string
 *  ('https://…') is not a comment. */
export function blankComments(s: string): string {
  let out = '';
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) {
      out += c;
      if (c === '\\') { out += s[i + 1] ?? ''; i++; } else if (c === q) q = null;
    } else if (c === '"' || c === "'" || c === '`') { q = c; out += c; }
    else if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); const end = e < 0 ? s.length : e; out += ' '.repeat(end - i); i = end - 1; }
    else if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); const end = e < 0 ? s.length : e + 2; out += s.slice(i, end).replace(/[^\n]/g, ' '); i = end - 1; }
    else out += c;
  }
  return out;
}

/** The build flag the section object at `at` (ending at `end`) sits under (`...(__HUB_X__ ? [` right before it), or
 *  null. A build flag in any other shape between the previous element and the section (negated, combined, a flag not
 *  in SECTION_FLAGS) fails, and so does a flagged spread holding more than this one section (the next one's text
 *  after this one's `}` holds no flag, so it would be indexed while the flag keeps it from being drawn). */
function flagOf(src: string, at: number, end: number, id: string, rel: string): SectionFlag | null {
  // The whole text before the section, comments blanked: no fixed look-behind, so a long comment between the flag and
  // the section cannot hide the flag.
  const before = blankComments(src.slice(0, at));
  const tail = before.slice(Math.max(before.lastIndexOf('}'), before.lastIndexOf(']')) + 1);
  if (!/__HUB_[A-Z_]+__/.test(tail)) return null;
  const m = /\(\s*(__HUB_[A-Z_]+__)\s*\?\s*\[\s*$/.exec(tail);
  if (!m) return fail(`${rel}: section "${id}" sits under a build flag in a shape this script does not read (write \`...(__HUB_X__ ? [{ … }] : [])\`)`);
  const after = blankComments(src.slice(end, end + 200));
  if (!/^\s*,?\s*\]/.test(after)) return fail(`${rel}: section "${id}" shares its build-flag spread with another element (one section per \`...(__HUB_X__ ? [{ … }] : [])\`)`);
  const flag = m[1]!;
  return (SECTION_FLAGS as readonly string[]).includes(flag) ? (flag as SectionFlag) : fail(`${rel}: section "${id}" sits under ${flag}, which is not in SECTION_FLAGS`);
}

/** The parts under a section (`more: [{ id: '…', content: … }]`), each with its name from PART_TITLES and its own text. */
function partsOf(s: Source, section: string): { id: string; title: string; span: string }[] {
  const list = /\bmore:\s*/.exec(section);
  if (!list) return [];
  const from = list.index + list[0].length;
  const parts = [...section.slice(from).matchAll(/\{\s*id:\s*['"]([a-z0-9-]+)['"],\s*content:/g)].map((m) => {
    const key = PART_TITLES[`${s.rel}|${m[1]}`] ?? fail(`${s.rel}: part "${m[1]}" of a section has no name: add its text key to PART_TITLES`);
    return { id: m[1]!, title: keyText(s, 't', key, `part ${m[1]}`), span: section.slice(from + m.index, groupEnd(section, from + m.index)) };
  });
  return section[from] === '[' && parts.length > 0 ? parts : fail(`${s.rel}: the parts of a section this script cannot read (each as { id: '…', content: … })`);
}

/** One place of a settings view as its source draws it: its name, what it says of itself, its own text (without its parts). */
interface Card {
  id: string;
  title: string;
  told: string[];
  span: string;
  parts: { id: string; title: string; span: string }[];
}

/** The body of the function component `name` in a source. */
function componentBody(s: Source, name: string): string {
  const m = new RegExp(String.raw`\bfunction\s+${name}\s*\(`).exec(s.src) ?? fail(`${s.rel}: no function ${name} this script can read`);
  const open = s.src.indexOf('{', parenEnd(s.src, m.index + m[0].length - 1));
  return s.src.slice(open, groupEnd(s.src, open));
}

/** The title of a Sec: of the first Area or Disclosure in its own text, else of the one Area its component draws. */
function secTitle(s: Source, id: string, span: string, read: Read, cache: Map<string, Source>): string {
  const titleAt = (from: Source, text: string, at: number): string => {
    const lit = new RegExp(String.raw`^\s*${CALL}\s*\)\s*$`).exec(propExpr(tagText(text, at), 'title') ?? '');
    return lit ? keyText(from, lit[1]!, lit[2]!, `section ${id}`) : fail(`${s.rel}: section "${id}" has a title that is not a literal string key`);
  };
  const own = /<(?:Area|Disclosure)\b/.exec(span);
  if (own) return titleAt(s, span, own.index);
  const titles = new Set<string>();
  for (const m of span.matchAll(/<([A-Z]\w*)\b/g)) {
    const base = s.imports.get(m[1]!);
    const file = base === undefined ? undefined : moduleFile(base, read);
    if (!file) continue;
    const from = loadSource(file, read, cache);
    const body = componentBody(from, m[1]!);
    for (const a of body.matchAll(/<Area\b/g)) titles.add(titleAt(from, body, a.index));
  }
  return titles.size === 1 ? [...titles][0]! : fail(`${s.rel}: section "${id}" has ${titles.size} titles this script can read, not one`);
}

/** The parts a Sec hands its component (`parts={{ claude: <ClaudeSection />, … }}`), each with its name from PART_TITLES. */
function secParts(s: Source, id: string, span: string): Card['parts'] {
  const at = /\bparts=\{\{/.exec(span);
  if (!at) return [];
  const open = at.index + at[0].length - 1;
  const list = span.slice(open + 1, groupEnd(span, open) - 1);
  const rx = /(\w+):\s*(<[A-Z]\w*\b[^<>]*\/>)\s*(?:,|$)/g;
  if (list.replace(rx, '').trim() !== '') fail(`${s.rel}: the parts of section "${id}" this script cannot read (each as id: <Part />)`);
  return [...list.matchAll(rx)].map((m) => {
    const key = PART_TITLES[`${s.rel}|${m[1]}`] ?? fail(`${s.rel}: part "${m[1]}" of a section has no name: add its text key to PART_TITLES`);
    return { id: m[1]!, title: keyText(s, 't', key, `part ${m[1]}`), span: m[2]! };
  });
}

/** The sections a view draws itself, as `<Sec id="…">…</Sec>` (the element `?section=<id>` leads to). One behind a condition
 *  of its own (`… && (<Sec`) is not always there, so it is no place. */
function secCards(s: Source, read: Read, cache: Map<string, Source>): Card[] {
  const out: Card[] = [];
  const src = blankComments(s.src);
  for (const m of src.matchAll(/<Sec\b/g)) {
    const tag = tagText(src, m.index);
    const id = /^<Sec\s+id="([a-z0-9-]+)"\s*>$/.exec(tag)?.[1] ?? fail(`${s.rel}: ${tag} is a section this script cannot read (write \`<Sec id="…">\`)`);
    const from = m.index + tag.length;
    const end = src.indexOf('</Sec>', from);
    const span = src.slice(from, end);
    if (end < 0 || /<Sec\b/.test(span)) fail(`${s.rel}: section "${id}" has no end of its own`);
    const before = src.slice(0, m.index);
    const condition = before.slice(before.lastIndexOf('{'));
    if (/(?:&&|[?:|])\s*\(?\s*$/.test(before)) {
      if (!/&&\s*\(?\s*$/.test(before) || /__HUB_[A-Z_]+__/.test(condition)) fail(`${s.rel}: section "${id}" sits under a condition this script does not read`);
      continue;
    }
    const parts = secParts(s, id, span);
    out.push({ id, title: secTitle(s, id, span, read, cache), told: [], span: parts.reduce((text, p) => text.replace(p.span, ''), span), parts });
  }
  return out;
}

function sections(h: Hosts, rel: string, read: Read, cache: Map<string, Source>, page: string, out: DeepEntry[], flags: SectionFlags): void {
  if (h.hosts[rel] === null) return;
  const tail = hostOf(h, rel, 'a SettingsPage');
  const s = loadSource(rel, read, cache);
  const cards: Card[] = [];
  if (/<SettingsPage\b[^>]*\ssectionParam=/.test(s.src)) fail(`${rel}: a SettingsPage with its own sectionParam`);
  const spans: Array<[number, number]> = [];
  const rx = new RegExp(String.raw`\{\s*id:\s*['"]([a-z0-9-]+)['"],\s*(?:wide:\s*true,\s*)?title:\s*${CALL}\s*\)`, 'g');
  for (const m of s.src.matchAll(rx)) {
    const end = groupEnd(s.src, m.index);
    spans.push([m.index, end]);
    const flag = flagOf(s.src, m.index, end, m[1]!, rel);
    if (flag !== null && !flags[flag]) continue;
    const title = keyText(s, m[2]!, m[3]!, `section ${m[1]}`);
    const whole = s.src.slice(m.index, end);
    const parts = partsOf(s, whole);
    const description = new RegExp(String.raw`description:\s*${CALL}\s*\)`).exec(whole);
    const told = description ? [keyText(s, description[1]!, description[2]!, 'section description')] : [];
    cards.push({ id: m[1]!, title, told, span: parts.reduce((text, p) => text.replace(p.span, ''), whole), parts });
  }
  const drawn = secCards(s, read, cache);
  cards.push(...drawn);
  /** `<place>|<row label>`: the rows listed at each place, and those left to the place ROW_PLACES gives them. */
  const listed = new Set<string>();
  const left = new Set<string>();
  /** The text of the file each place was read from. */
  const texts: string[] = [];
  for (const c of cards) {
    place(c.title, c.told, c.span, c.id);
    for (const p of c.parts) place(p.title, [], p.span, p.id);
  }
  for (const row of left) if (!listed.has(row)) fail(`${rel}: ROW_PLACES lists a row at a place that does not draw it (${row})`);
  /** The one place a row belongs to (ROW_PLACES), or undefined: each that draws it. */
  function ownPlace(label: string): string | undefined {
    const key = refOf(label)[1];
    return Object.entries(ROW_PLACES[rel] ?? {}).find(([start]) => key.startsWith(start))?.[1];
  }
  /** One place with its rows, less those that belong to another place. */
  function place(title: string, told: string[], span: string, id: string): void {
    const to = `${tail}${tail.includes('?') ? '&' : '?'}section=${id}`;
    const section: DeepEntry = { page, kind: 'section', label: title, to, words: wordsOf(...told), refs: { label: refOf(title), ...refsOf(told) } };
    out.push(section);
    const text = withNamed(s, span);
    texts.push(text);
    const { rows, state } = rowsOf(s, text, read,cache, path.posix.join('pages', page));
    if (state.length > 0) {
      section.words = wordsOf(section.words, ...state);
      told.push(...state);
      section.refs = { label: refOf(title), ...refsOf(told) };
    }
    for (const r of rows) {
      const own = ownPlace(r.label) ?? id;
      (own === id ? listed : left).add(`${own}|${r.label}`);
      if (own !== id) continue;
      // A row named as its section (Password in Password) is the section: its words join the section's.
      if (fold(r.label) === fold(title)) {
        section.words = wordsOf(section.words, ...r.words);
        told.push(...r.words);
        section.refs = { label: refOf(title), ...refsOf(told) };
      } else out.push({ page, kind: 'setting', label: r.label, to, under: title, words: wordsOf(...r.words), refs: { label: refOf(r.label), under: refOf(title), ...refsOf(r.words) } });
    }
  }
  // A row the file draws outside every text read above (handed on in a way withNamed does not follow): fail, never drop it.
  // A tag named in a comment is no row, and a comment inside a tag does not make it another one.
  const plain = blankComments(s.src);
  for (const m of plain.matchAll(new RegExp(ROW_TAG, 'g'))) {
    if (spans.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const tag = tagText(plain, m.index);
    if (!texts.some((text) => text.includes(tag) || blankComments(text).includes(tag))) fail(`${rel}: ${tag.split('\n')[0]} stands in no section this script reads`);
  }
  if (spans.length === 0 && /<SettingsPage\b/.test(s.src)) fail(`${rel}: a SettingsPage whose sections this script cannot read`);
  if (drawn.length === 0 && /<Sec\b/.test(s.src)) fail(`${rel}: draws no Sec that is always there`);
  // An object with an id and content that was not read as a section (its title not a literal key): fail, never skip.
  for (const m of s.src.matchAll(/\{\s*id:\s*['"]([^'"]+)['"]/g)) {
    if (spans.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const obj = s.src.slice(m.index, groupEnd(s.src, m.index));
    if (/^\{[^{]*\bcontent:/.test(obj) && /\btitle:/.test(obj)) fail(`${rel}: section "${m[1]}" has a title that is not a literal string key`);
  }
}

/** The screens a view names in its lead's title, `title={t(place === 'x' ? 'k.x' : place === 'y' ? 'k.y' : 'title')}`, as
 *  tab items; the last text is the page's own. Undefined when the view has no such title. */
function titledScreens(s: Source): string | undefined {
  const found: string[] = [];
  for (const m of s.src.matchAll(/\btitle=\{\s*(\w+)\(\s*(\w+) === '/g)) {
    const open = s.src.indexOf('{', m.index);
    const expr = s.src.slice(open + 1, groupEnd(s.src, open) - 1).trim();
    const rx = new RegExp(String.raw`\b${m[2]} === '([a-z0-9-]+)' \? '([^']+)' : `, 'g');
    if (!/^'[^']+'$/.test(expr.slice(m[1]!.length + 1, -1).replace(rx, '').trim())) fail(`${s.rel}: title {${expr}} names screens this script cannot read`);
    found.push([...expr.matchAll(rx)].map((x) => `{ id: '${x[1]}', label: ${m[1]}('${x[2]}') }`).join(', '));
  }
  return found.length > 1 ? fail(`${s.rel}: more than one title names its screens`) : found[0];
}

// URL-backed PageViews use either inline items or one id list shared by
// several layouts. Feed both, and the screens of a lead's title, through the same literal item checks as Tabs.
function viewItems(s: Source): string {
  if (!/\bPageViews\b/.test(s.src)) return titledScreens(s) ?? fail(`${s.rel}: is listed with tabs in TAB_HOSTS, but draws none this script can read`);
  const inline = /\bitems:\s*\[([^\]]+)\]/.exec(s.src);
  if (inline && !s.src.includes('TAB_IDS.map')) return inline[1]!;
  const ids = /\bconst TAB_IDS\b[^=]*=\s*\[([^\]]+)\]/.exec(s.src)?.[1];
  if (!ids || !/\bitems:\s*TAB_IDS\.map\(\(id\) => \(\{ id, label: t\(`tab\.\$\{id\}`\)/.test(s.src)) {
    return fail(`${s.rel}: cannot read the PageViews tab labels`);
  }
  return ids.split(',').map((value) => {
    const id = /^\s*['"]([a-z0-9-]+)['"]\s*$/.exec(value)?.[1] ?? fail(`${s.rel}: expected a literal tab id`);
    return `{ id: '${id}', label: t('tab.${id}') }`;
  }).join(',');
}

function tabs(h: Hosts, rel: string, read: Read, cache: Map<string, Source>, page: string, out: DeepEntry[]): void {
  if (!(rel in h.tabHosts)) fail(`${rel} draws Tabs: add it to TAB_HOSTS (its tabs' tails, or null when they are no place)`);
  const tails = h.tabHosts[rel];
  if (!tails) return;
  const s = loadSource(rel, read, cache);
  const tags = [...s.src.matchAll(/<Tabs\b/g)];
  const items = tags.length ? tags.map((m) => propExpr(tagText(s.src, m.index), 'items') ?? '').join('\n') : viewItems(s);
  const found = new Set<string>();
  // `{ id: 'x', label: t('…') }`, or a local helper `item('x', t('…'))`.
  const rx = new RegExp(String.raw`(?:\{\s*id:\s*|\b\w+\s*\(\s*)['"]([a-z0-9-]+)['"],\s*(?:label:\s*)?${CALL}\s*\)`, 'g');
  for (const m of items.matchAll(rx)) {
    const tail = tails[m[1]!];
    if (tail === undefined) return fail(`${rel}: tab "${m[1]}" has no tail in TAB_HOSTS`);
    found.add(m[1]!);
    if (tail === null) continue;
    const label = keyText(s, m[2]!, m[3]!, `tab ${m[1]}`);
    out.push({ page, kind: 'tab', label, to: tail, words: '', refs: { label: refOf(label) } });
  }
  for (const id of Object.keys(tails)) if (!found.has(id)) fail(`${rel}: TAB_HOSTS names tab "${id}", which the file does not draw as a literal item`);
  // An item left after the read ones are taken out is one this script could not read: fail, never skip.
  const rest = items.replace(rx, '');
  // A helper read once (item('ssh', t('…'))) called again with an id that is not a literal is unread too.
  const helpers = [...new Set([...items.matchAll(/\b(\w+)\s*\(\s*['"][a-z0-9-]+['"]\s*,/g)].map((m) => m[1]!))];
  const again = helpers.length > 0 && new RegExp(String.raw`\b(?:${helpers.join('|')})\s*\(`).test(rest);
  if (again || /\bid:|\b\w+\(\s*['"][a-z0-9-]+['"]\s*,/.test(rest)) fail(`${rel}: a tab this script cannot read (each as { id: '…', label: t('…') })`);
}

/** A page supplies the whole list inline or passes the complete result of pageFaq. */
function drawsFaq(src: string): boolean {
  if (/\bfaq=\{[^}]*?\{\s*items\b/.test(src)) return true;
  for (const [, name] of src.matchAll(/\bconst\s+(\w+)\s*=\s*pageFaq\(\w+\)\s*;/g)) {
    const prop = new RegExp(String.raw`\bfaq=\{\s*(?:\w+\s*\?\s*${name}\s*:\s*undefined|${name})\s*\}`);
    if (prop.test(src)) return true;
  }
  return false;
}

function faq(h: Hosts, page: string, files: readonly string[], read: Read, cache: Map<string, Source>, out: DeepEntry[]): void {
  const rel = `pages/${page}/faq.ts`;
  if (read(rel) === undefined) return;
  const s = loadSource(rel, read, cache);
  // A host of null is no place (HOSTS); a file that is not listed still fails (hostOf).
  const drawn = files.filter((f) => f.startsWith(`pages/${page}/`) && f.endsWith('.tsx') && h.hosts[f] !== null && drawsFaq(read(f) ?? ''));
  if (drawn.length === 0) fail(`${rel}: no file of the page draws its questions as a list (faq={{ items }}) at a place of its own`);
  // One list for several screens (each item's `on`, FaqItem.on): a question is where its own screen draws it
  // (faq={{ items, on: '<screen>' }}); one on 'link' stands on no page, so Jump to has no place for it.
  const screens = new Map<string, string>();
  for (const f of drawn) for (const m of (read(f) ?? '').matchAll(/\bfaq=\{[^}]*?\{\s*items\b[^{}]*?\bon:\s*['"](\w+)['"]/g)) screens.set(m[1]!, hostOf(h, f, 'the page FAQ'));
  const tails = [...new Set(drawn.map((f) => hostOf(h, f, 'the page FAQ')))];
  // The page path when one of them is shown there, else the one place they are shown.
  const whole = () => (tails.includes('') ? '' : tails.length === 1 ? tails[0]! : fail(`${rel}: its questions are drawn at ${tails.join(', ')}, none at the page path`));
  let n = 0;
  // An answer is one key, or a condition choosing between two keys (the form the page FAQ contract allows, e.g. a
  // host's own answer: `a: cond ? t('…') : t('…')`); a two-key answer's words are both texts'.
  const rx = new RegExp(String.raw`\{\s*id:\s*['"]([a-zA-Z0-9]+)['"],\s*q:\s*${CALL}\s*\),\s*a:\s*(?:${CALL}\s*\)|[^?{}\n]*\?\s*${CALL}\s*\)\s*:\s*${CALL}\s*\))(?:,\s*on:\s*['"](\w+)['"])?`, 'g');
  for (const m of s.src.matchAll(rx)) {
    n++;
    const where = `faq ${m[1]}`;
    const on = m[10];
    if (on === 'link') continue;
    const tail = on === undefined ? whole() : screens.get(on) ?? fail(`${rel}: question "${m[1]}" is on "${on}", which no file of the page draws (faq={{ items, on: '${on}' }})`);
    const answers = m[4] !== undefined ? [keyText(s, m[4], m[5]!, where)] : [keyText(s, m[6]!, m[7]!, where), keyText(s, m[8]!, m[9]!, where)];
    const label = keyText(s, m[2]!, m[3]!, where);
    out.push({ page, kind: 'faq', label, to: `${tail}#faq-${m[1]}`, words: wordsOf(...answers), refs: { label: refOf(label), ...refsOf(answers) } });
  }
  const questions = [...s.src.matchAll(/\bq:\s/g)].length;
  if (questions !== n) fail(`${rel}: ${questions} questions, ${n} read (each item as { id: '…', q: t('…'), a: t('…') }, or a: cond ? t('…') : t('…'))`);
}

/** Every file under pages/ (sources only, no tests), as paths relative to src. */
export function pageFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(path.join(SRC_DIR, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && !/(^|\/)(shots|fixtures)\.ts$/.test(rel)) out.push(rel);
    }
  };
  walk('pages');
  return out.sort();
}

/** The deep index of the pages in `files` (paths relative to src), read through `read`, for a build whose section
 *  flags are `flags`. */
export function searchIndex(files: readonly string[], read: Read, h: Hosts = LISTED, flags: SectionFlags = FLAGS_OFF): DeepEntry[] {
  const cache = new Map<string, Source>();
  const out: DeepEntry[] = [];
  const pages = [...new Set(files.filter((f) => /^pages\/[^/]+\/page\.ts$/.test(f)).map((f) => f.split('/')[1]!))].sort();
  statesSeen = new Set();
  for (const page of pages) {
    refs = new Map();
    for (const rel of files.filter((f) => f.startsWith(`pages/${page}/`))) {
      const src = read(rel) ?? '';
      if (/<(?:SettingsPage|Sec)\b/.test(src)) sections(h, rel, read, cache, page, out, flags);
      if (/<Tabs\b/.test(src) || h.tabHosts[rel]) tabs(h, rel, read, cache, page, out);
    }
    faq(h, page, files, read, cache, out);
  }
  for (const state of STATE_LABELS) {
    if (files.includes(state.split('|')[0]!) && !statesSeen.has(state)) fail(`STATE_LABELS names ${state}, which no section row draws as a literal label`);
  }
  return onePerPlace(out);
}

/** One entry per place: a page that draws the same section in two layouts (the AI settings with and without a computer)
 *  lists it, and each of its rows, once, with the search words of both. The same words that lead elsewhere stay. */
function onePerPlace(entries: readonly DeepEntry[]): DeepEntry[] {
  const at = new Map<string, DeepEntry>();
  for (const e of entries) {
    const key = JSON.stringify([e.page, e.kind, e.label, e.to]);
    const first = at.get(key);
    if (!first) {
      at.set(key, e);
      continue;
    }
    const words = [...new Set(`${first.words} ${e.words}`.split(' ').filter(Boolean))].join(' ');
    const from = [...(first.refs?.words ?? [])];
    for (const r of e.refs?.words ?? []) if (!from.some(([file, k]) => file === r[0] && k === r[1])) from.push(r);
    at.set(key, { ...first, words, ...(first.refs && { refs: { ...first.refs, ...(from.length > 0 && { words: from }) } }) });
  }
  return [...at.values()];
}

/** A host named here whose file is gone: the plugin and the command line refuse it, so the tables stay true. */
export function checkHosts(files: readonly string[]): void {
  for (const f of [...Object.keys(HOSTS), ...Object.keys(TAB_HOSTS), ...NAMED_ROWS, ...[...VALUE_TEXT, ...STATE_LABELS].map((x) => x.split('|')[0]!)])
    if (!files.includes(f)) fail(`${f} is named here but is gone`);
}

/** The virtual module's text: plain JavaScript, one frozen array. A strings file is named once (F) and each entry's
 *  refs hold its place in that list until the module is read. */
export function searchIndexModule(entries: readonly DeepEntry[]): string {
  const files: string[] = [];
  const at = ([file, key]: DeepRef): [number, string] => {
    if (!files.includes(file)) files.push(file);
    return [files.indexOf(file), key];
  };
  // Store fixed fields by position so the chunk pays for their names only once.
  // Keep every source reference for localized labels and search words.
  const rows = entries.map(({ page, kind, label, to, words, under, refs }) => [
    page, kind, label, to, words, under, refs && at(refs.label), refs?.under && at(refs.under), refs?.words?.map(at),
  ]);
  return [
    `const F = ${JSON.stringify(files)};`,
    'const ref = ([i, key]) => [F[i], key];',
    `export const DEEP = Object.freeze(${JSON.stringify(rows)}.map(([page, kind, label, to, words, under, l, u, w]) => ({`,
    '  page, kind, label, to, words, ...(under != null && { under }),',
    '  ...(l && { refs: { label: ref(l), ...(u && { under: ref(u) }), ...(w && { words: w.map(ref) }) } }),',
    '})));',
    '',
  ].join('\n');
}

/** Read a source relative to the Hub, returning undefined for a missing module. */
export function readSrc(rel: string): string | undefined {
  try {
    return fs.readFileSync(path.join(SRC_DIR, rel), 'utf8');
  } catch {
    return undefined;
  }
}

/** The name the palette imports the index by. */
export const SEARCH_INDEX = 'virtual:hub-search-index';

/** The index of the pages as they are on disk now, for a build whose section flags are `flags`: what each build serves
 *  (through searchIndexModule). `opened` takes every file read for it, the strings tables included (only files that
 *  exist). `words`: the build's own wording by strings file and key, read in place of the shared text, so a result shows
 *  what its page shows (the terminal's: src/term/app/termWords.json). */
export function pagesIndex(flags: SectionFlags, opened?: Set<string>, words?: Readonly<Record<string, Readonly<Record<string, string>>>>): DeepEntry[] {
  const files = pageFiles();
  checkHosts(files);
  return searchIndex(files, (rel) => {
    const text = readSrc(rel);
    if (text === undefined) return undefined;
    opened?.add(rel);
    const own = words?.[rel];
    return own ? JSON.stringify({ ...(JSON.parse(text) as Record<string, string>), ...own }) : text;
  }, undefined, flags);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // `bun hub/scripts/search-index-gen.ts`: what the palette would hold, one line per entry (a check by eye).
  checkHosts(pageFiles());
  for (const e of searchIndex(pageFiles(), readSrc)) process.stdout.write(`${e.page}\t${e.kind}\t${e.label}\t${e.to}\n`);
}
