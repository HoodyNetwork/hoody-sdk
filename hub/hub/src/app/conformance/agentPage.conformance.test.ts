// The Hub links to no agent page. A computer's agent is talked to in the Hub's own AI page (a conversation, on the Board
// a conversation tile); the agent's own page (its `agent-<n>` address opened in a browser, a frame or a Board tile) is
// shown nowhere. Its address is still the agent's API host, which core and the terminal call: that use stays.
//
// The scan reads every non-test source file under src/ and fails on what builds a link to that page:
//   1. a call of agentBaseFor( outside the API callers (core/hosts.ts, core/kit.ts, core/index*.ts, term/app/live-wire.ts);
//   2. programUrl(…, 'agent') or kitProgramUrl(…, 'agent'); a `slug: 'agent'` entry;
//   3. a *PROGRAMS list or set holding 'agent' (outside the files that only name a program, listed in NAMES_ONLY, and the
//      access list ACCESS_LISTS names: who may reach a program is not a link to it);
//   4. a Board add of the agent: program="agent" / program={'agent'}, `add=agent-`, and `kind: 'agent'` where it is a tile (ADDS, TILE);
//   5. an agent host in a string: `-agent-<n>.`, `-agent-{…}.` or `-agent-${…}.`, unless that string is an API address
//      (holds `/api/`), and `agent-{index}` / `agent-${index}`.
// Comments are dropped first (a line starting `//`, `/*` or `*`, and a trailing `// ` comment). It also checks the lists
// themselves: the computers page's PROGRAMS (the programs with a page) and their SLUG, KIT_PROGRAMS, core's LINK_PROGRAMS
// and the Board's TILE_PROGRAMS hold no 'agent'; the access list holds it and the agent has no page (hasPage). The scan checks itself first (SELF), so a rule that stopped seeing its target fails here by name.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINK_PROGRAMS } from '../../core/linkRead';
import { TILE_PROGRAMS } from '../../pages/board/embed/catalog';
import { KIT_PROGRAMS } from '../../pages/computers/links';
import { ACCESS_PROGRAMS, hasPage, PROGRAMS, SLUG } from '../../pages/computers/logic';

const SRC = join(import.meta.dirname, '..', '..');

/** The agent's API callers: they build its address to send requests, never to show or open it. */
const API_CALLERS = new Set(['core/hosts.ts', 'core/kit.ts', 'term/app/live-wire.ts']);
const isApiCaller = (rel: string) => API_CALLERS.has(rel) || /^core\/index[^/]*\.ts$/.test(rel);
/** Files whose program list only names a program (a label, a fixture), never builds an address from it. */
const NAMES_ONLY: Record<string, string> = {
  'kit/agent/markLabel.ts': 'names the program of a marked link in a reply',
  'pages/programs/parts/GoesTo.tsx': "names the program an alias opens, from the alias's own address",
  'pages/domains/parts/answers.ts': 'names what a short name opens, as its record says it',
  'pages/computers/fixtures.ts': 'fixture access steps: the programs a key reaches',
};
/** Lists of the programs an access rule names (who may reach them), never a link: file -> the list's name. Links come
 *  only from PROGRAMS (pages/computers/urls.ts programUrl takes a program with a page). */
const ACCESS_LISTS: Record<string, string> = { 'pages/computers/logic.ts': 'ACCESS_PROGRAMS' };

const RULES: readonly { id: string; re: RegExp }[] = [
  { id: 'agentBaseFor', re: /\bagentBaseFor\s*\(/ },
  { id: 'programUrl', re: /\b(?:kitProgramUrl|programUrl)\s*\([^)]*['"`]agent['"`]/ },
  { id: 'slug', re: /\bslug\s*:\s*['"`]agent['"`]/ },
  { id: 'boardAdd', re: /\bprogram\s*=\s*\{?\s*['"`]agent['"`]|add=agent-/ },
  { id: 'agentIndex', re: /\bagent-(?:\{index\}|\$\{index\})/ },
];
/** `kind: 'agent'` is also what a chat with an agent is called where its sign is drawn (kit/chat/Face, kit/thing, shell/way), and that
 *  links nowhere. It is a Board tile in the Board's own files, in a call that adds (add(…), boardAddPath(…)), and beside a tile's
 *  `session` (pages/board/links.pure.ts BoardAddAt). Read over the whole text: a call may span lines. */
const KIND = /\bkind\s*:\s*['"`]agent['"`]/;
const ADDS = /\b(?:add|boardAdd)\w*\s*\((?:[^()]|\([^()]*\))*?\bkind\s*:\s*['"`]agent['"`]/;
const TILE = /\bkind\s*:\s*['"`]agent['"`][^{}]*\bsession\b|\bsession\b[^{}]*\bkind\s*:\s*['"`]agent['"`]/;
/** A *PROGRAMS list or set, one statement (read over the whole text: a list may span lines). */
const LIST = /\b[A-Z_]*PROGRAMS\b[^=;]*?=\s*(?:new\s+Set\s*(?:<[^>]*>)?\(\s*)?\[[^\]]*\]/g;
/** An agent host in a string literal: `-agent-<n>.` and its templated forms. */
const HOST = /-agent-(?:\d+|\{[^}]*\}|\$\{[^}]*\})\./;
const STRINGS = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

/** The text without comments, line by line. A trailing comment needs `// ` (with the space), so `https://` stays. */
function code(text: string): string[] {
  return text.split('\n').map((line) => {
    const t = line.trimStart();
    if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return '';
    return line.replace(/(^|[^:'"`\\])\/\/ .*$/, '$1').replace(/\/\*.*?\*\//g, '');
  });
}

/** The offences of one file: `rule: line` per hit. */
export function scan(text: string, rel: string): string[] {
  if (!text.includes('agent')) return [];
  const out: string[] = [];
  const lines = code(text);
  // A list may span lines: the list rule reads the whole text with line breaks kept as spaces.
  const flat = lines.join(' ');
  lines.forEach((line, i) => {
    for (const r of RULES) {
      if (r.id === 'agentBaseFor' && isApiCaller(rel)) continue;
      if (r.re.test(line)) out.push(`${r.id}: ${rel}:${i + 1}`);
    }
    for (const m of line.matchAll(STRINGS)) if (HOST.test(m[0]) && !m[0].includes('/api/')) out.push(`agentHost: ${rel}:${i + 1}`);
  });
  if (ADDS.test(flat) || TILE.test(flat) || (rel.startsWith('pages/board/') && KIND.test(flat))) out.push(`boardAdd: ${rel}`);
  if (!(rel in NAMES_ONLY)) {
    for (const m of flat.matchAll(LIST)) {
      const name = m[0].split('=')[0]!.trim();
      if (/['"`]agent['"`]/.test(m[0]) && !(ACCESS_LISTS[rel] && new RegExp(`\\b${ACCESS_LISTS[rel]}$`).test(name))) out.push(`programList: ${rel}: ${name}`);
    }
  }
  return out;
}

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'node_modules') out.push(...files(p)); continue; }
    if (/\.(ts|tsx|mts|cts)$/.test(name) && !/\.test\.|\.spec\./.test(name) && !/(^|[\\/])testing\.ts$/.test(p)) out.push(p);
  }
  return out;
}

// Each offending line is caught by its rule, each allowed line passes.
const SELF: readonly [string, string, boolean][] = [
  ["const u = agentBaseFor(project, container);", 'pages/x/a.ts', true],
  ["return agent ? agentBaseFor(tg.project, tg.container) : buildPortUrl(tg.project, tg.container, k, 1);", 'core/kit.ts', false],
  ["export { agentBaseFor, buildPortUrl } from './hosts';", 'core/index.live.ts', false],
  ["// agentBaseFor(project, container) builds it", 'pages/x/a.ts', false],
  ["const u = programUrl(c, 'agent');", 'pages/x/a.ts', true],
  ["const u = kitProgramUrl(c, 'agent');", 'pages/x/a.ts', true],
  ["const u = programUrl(c, 'terminal');", 'pages/x/a.ts', false],
  ["  { key: 'agent', slug: 'agent', use: 'open' },", 'pages/x/a.ts', true],
  ["export const PROGRAMS = ['agent', 'terminal'] as const;", 'pages/x/a.ts', true],
  ["const BOARD_PROGRAMS: ReadonlySet<string> = new Set(['agent', 'terminal']);", 'pages/x/a.ts', true],
  ["export const TILE_PROGRAMS = [\n  'agent',\n  'terminal',\n] as const;", 'pages/x/a.ts', true],
  ["const PROGRAMS = ['agent', 'terminal'];", 'kit/agent/markLabel.ts', false],
  ["export const PROGRAMS = ['terminal', 'screen'] as const;", 'pages/x/a.ts', false],
  ["export const ACCESS_PROGRAMS = ['agent', 'terminal'] as const;", 'pages/computers/logic.ts', false],
  ["export const ACCESS_PROGRAMS = ['agent', 'terminal'] as const;", 'pages/x/a.ts', true],
  ["export const PROGRAMS = ['agent', 'terminal'] as const;", 'pages/computers/logic.ts', true],
  ['<BoardAddButton computer={on} program="agent" what={w} />', 'pages/x/a.tsx', true],
  ["<BoardAddButton computer={on} program={'agent'} what={w} />", 'pages/x/a.tsx', true],
  ["add({ kind: 'agent', computer })", 'pages/x/a.ts', true],
  ["const p = boardAddPath(boardTarget(row), {\n  kind: 'agent',\n  session: 1,\n});", 'pages/x/a.ts', true],
  ["const at = { kind: 'agent', session: 1 };", 'pages/x/a.ts', true],
  ["const tile = { kind: 'agent', w: 6 };", 'pages/board/model/a.ts', true],
  ["const sign = { kind: 'agent', state: 'needs' };", 'shell/bar/a.tsx', false],
  ["export type Mark = { kind: 'bot'; name: string } | { kind: 'agent'; provider: string };", 'kit/chat/a.tsx', false],
  ["const href = `/board?add=agent-1&cid=${id}`;", 'pages/x/a.ts', true],
  ["const name = `agent-${index}`;", 'pages/x/a.ts', true],
  ["const id = `agent-${i}`;", 'pages/x/a.ts', false],
  ["tpl('https://{p}-{c}-agent-1.{node}.{domain}', 'openComputer')", 'pages/x/a.ts', true],
  ["const u = `https://${p}-${c}-agent-${n}.${node}.${d}`;", 'pages/x/a.ts', true],
  ["tpl('https://{p}-{c}-agent-1.{node}.{domain}/api/v1/agent', 'agentApi')", 'pages/x/a.ts', false],
  ["{ computer: 'atlas', program: 'agent', name: 'agent-1', port: 45 },", 'core/world.ts', false],
  ["const icon: IconName = 'agent';", 'pages/x/a.ts', false],
];

describe('the Hub links to no agent page', () => {
  it('the scan sees what it is for (SELF)', () => {
    for (const [line, rel, offends] of SELF) expect(scan(line, rel).length > 0, `${rel}: ${line}`).toBe(offends);
  });

  it('no source builds a link to the agent page', () => {
    const offenders: string[] = [];
    for (const f of files(SRC)) offenders.push(...scan(readFileSync(f, 'utf8'), relative(SRC, f).split(sep).join('/')));
    expect(offenders).toEqual([]);
  });

  it('the program lists hold no agent', () => {
    expect([...PROGRAMS]).not.toContain('agent');
    expect(PROGRAMS.map((p) => SLUG[p])).not.toContain('agent');
    // Access rules still name the agent (who may reach it), but it has no page to link to.
    expect([...ACCESS_PROGRAMS]).toContain('agent');
    expect(hasPage('agent')).toBe(false);
    expect(ACCESS_PROGRAMS.filter(hasPage)).toEqual([...PROGRAMS]);
    expect(KIT_PROGRAMS.map((p) => p.key)).not.toContain('agent');
    expect(KIT_PROGRAMS.map((p) => p.slug)).not.toContain('agent');
    expect(LINK_PROGRAMS).not.toContain('agent');
    expect([...TILE_PROGRAMS] as string[]).not.toContain('agent');
  });

  it('every names-only entry is still a file that names agent in a list', () => {
    for (const rel of Object.keys(NAMES_ONLY)) {
      const text = readFileSync(join(SRC, rel), 'utf8');
      expect([...code(text).join(' ').matchAll(LIST)].some((m) => /['"`]agent['"`]/.test(m[0])), rel).toBe(true);
    }
  });
});
