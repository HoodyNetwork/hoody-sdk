// Which file on an approval card is looked at before it is allowed: one that runs by itself, or decides what runs: a script, a shell's start
// file, a key folder, a timer or service, a build, package or CI file, the instructions and settings of an agent. There the first press on a
// choice that allows opens the lines, as for a command. An ordinary source file, a text, a page, a style or a table of data is allowed at
// the first press: asked for every file, a person would press without reading.
// The card sees a path and the text of the call, never the file on the disk. It asks for an unknown ending and for none. It can't see that a
// source file it changes has the right to run, unless the call says so.
import { clean, type InputPart } from './code';

const WORDS: ReadonlySet<string> = new Set(['md', 'mdx', 'markdown', 'txt', 'rst', 'adoc', 'text']);
/** Other files that nothing runs by itself. */
const PLAIN: ReadonlySet<string> = new Set(['log', 'csv', 'tsv', 'html', 'htm', 'css', 'scss', 'sass', 'less', 'svg', 'srt', 'vtt', 'po', 'tex', 'bib', 'jsx', 'tsx', 'vue', 'svelte', 'astro']);
/** Source files, and tables of data: a tool runs them only by their name, or by a first line that says so. */
const SOURCE: ReadonlySet<string> = new Set([
  'js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'py', 'rb', 'php', 'pl', 'lua', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'dart', 'ex', 'exs', 'clj', 'scala',
  'sql', 'graphql', 'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'xml',
]);
/** Data files that say what is fetched, built or started: packages, CI, containers, an agent's servers. */
const DATA_READ = /^(package|composer|deno|bun|cargo|pyproject|pnpm-workspace|lerna|nx|turbo|pom|taskfile|(docker-)?compose|(azure|bitbucket)-pipelines|cloudbuild|buildspec|appveyor|ci|pipeline|workflows?|playbook|launch|vercel|netlify|wrangler|fly|mcp|manifest)([._-][^/]*)?\.(json[c5]?|ya?ml|toml|xml)$/;
/** Texts that a tool or an agent reads by their name: an agent's instructions, packages to fetch, a build. */
const TEXT_READ = /^(agents?|claude|gemini|copilot-instructions|skills?|memory|rules|soul|identity|bootstrap|heartbeat|tools|cmakelists|(requirements|constraints|crontab)[^.]*)\./;
/** Source files that a tool runs by their name: set-up, build and test files. */
const SOURCE_READ = /(^|[._-])(config|conf|setup|settings|hooks?|plugins?|tasks?|worker)\.|rc\.|^(gulpfile|gruntfile|jakefile|rakefile|noxfile|fabfile|conftest|manage|build|sitecustomize|usercustomize|__init__|__main__|sw)\./;
/** Folders of the system and of the agent. */
const SYSTEM = /^\/(etc|usr|bin|sbin|lib\w*|boot|dev|proc|sys|run|hoody|var\/spool)(\/|$)/;

/** Whether the lines of this file have to be opened before a press allows it. `text`: what the call writes, or puts in place of the old.
 *  `mode`: the rights the call gives the file, if it names any. */
export function fileRuns(path: string, text: string, mode?: unknown): boolean {
  const at = path.trim().replace(/^file:\/\//, '').replace(/\\/g, '/').toLowerCase();
  const steps = at.split('/').filter((x) => x !== '' && x !== '.');
  const name = steps.at(-1) ?? '';
  // A name that starts with a dot is a set-up file or a folder of them; `..` leads somewhere the card can't follow.
  if (!name || at.endsWith('/') || steps.some((x) => x.startsWith('.'))) return true;
  if (at.startsWith('/') && SYSTEM.test(`/${steps.join('/')}`)) return true;
  // Rights that let it run (0755), or that the card can't read.
  if (mode !== undefined && mode !== null && !(typeof mode === 'string' && /^0?[0246]{3}$/.test(mode))) return true;
  // `#![` opens an attribute of a Rust file, and names no program.
  if (/^\uFEFF?#!(?!\[)/m.test(text)) return true;
  const end = /\.([a-z0-9]+)$/.exec(name)?.[1] ?? '';
  if (WORDS.has(end)) return TEXT_READ.test(name);
  if (PLAIN.has(end)) return false;
  return !SOURCE.has(end) || SOURCE_READ.test(name) || DATA_READ.test(name);
}

/** The same for a part of the card: the text of a file, of which the first line tells, or the change to one, of which any line may be the
 *  first of the file. False for every other part, and for text that is never closed. */
export function partRuns(p: InputPart, mode?: unknown): boolean {
  if (p.k === 'code') return p.key === 'content' && !p.marked && fileRuns(p.path ?? '', clean(p.src, undefined, { code: true }).text.split('\n', 1)[0] ?? '', mode);
  if (p.k === 'diff') return p.key === 'edit' && !p.marked && fileRuns(p.path, p.parts.rows.flatMap((r) => (r.t === '-' ? [] : [r.s])).join('\n'), mode);
  return false;
}
