// Code read line by line in every language of the kit, for what draws lines of its own: a diff (CodeBlock lang="diff") and
// the chat's changed files (kit/chat/side/CodeLines.tsx). Colour only: a line's tokens join back to exactly that line.
import { codeLangOfPath, type ColouredLang } from './codeLang';
import { HL_LANGS, HL_MAX, highlightLines, type HlKind, type HlLang, type HlToken } from './highlight';
import { shellLineTokens, type CodeLang, type ShellToken } from './Ids.pure';

/** Whether the highlighter reads `lang`, a CodeLang or any other word (the shell and terminal output have readings of their own). */
export const isHlLang = (lang: string | undefined): lang is HlLang => (HL_LANGS as readonly string[]).includes(lang ?? '');

/** A block in a language with colours whose text is too long to be read for them: it shows plain and says so. One newline
 *  at the end is not counted, as a block does not draw it. */
export const tooLongForColours = (text: string, lang: string | undefined): boolean =>
  text.length - (text.endsWith('\n') ? 1 : 0) > HL_MAX && (isHlLang(lang) || lang === 'shell' || lang === 'bash' || lang === 'sh');

// The shell's colours (Ids.module.css .sh_*) by the kinds of the other languages. Its strings, comments and operators stay
// plain here too: Ids.tsx says why.
const SHELL_KIND: Partial<Record<ShellToken['kind'], HlKind>> = { cmd: 'fn', flag: 'kw', var: 'lit' };

/** The tokens of each line of `text`, or null for a language that has no colours. */
export function codeLines(text: string, lang: string): HlToken[][] | null {
  if (isHlLang(lang)) return highlightLines(text, lang);
  if ((lang !== 'shell' && lang !== 'bash' && lang !== 'sh') || text.length > HL_MAX) return null;
  return shellLineTokens(text.split('\n')).map((line) => line.map((t): HlToken => ({ kind: SHELL_KIND[t.kind] ?? 'text', text: t.text })));
}

/** A line of a change: '+' put in, '-' taken out, anything else is there on both sides. */
export interface SidedLine {
  text: string;
  t?: string;
}

/** The tokens of each line of a change. Each side is read by itself, so a line taken out never colours the one put in its
 *  place; a line of both sides has the colours of the new one. */
export function sidedLines(lines: readonly SidedLine[], lang: string): (HlToken[] | undefined)[] | null {
  const out: (HlToken[] | undefined)[] = lines.map(() => undefined);
  for (const side of ['-', '+']) {
    const mine: number[] = [];
    lines.forEach((l, i) => {
      if (l.t === side || (l.t !== '-' && l.t !== '+')) mine.push(i);
    });
    // Nothing was taken out: the old side holds no line of its own.
    if (side === '-' && !lines.some((l) => l.t === '-')) continue;
    const read = codeLines(mine.map((i) => lines[i]!.text).join('\n'), lang);
    if (!read) return null;
    mine.forEach((i, k) => (out[i] = read[k]));
  }
  return out;
}

export interface DiffLine {
  /** An added or removed line; undefined for context, a header or a hunk line. */
  t?: '+' | '-';
  tokens: readonly HlToken[];
}

/** A unified diff's lines, the code in them in the colours of its own language: of the file each part names (`+++ b/x.ts`),
 *  else `of`. The sign keeps the added or removed colour; so does the whole line where the language is not known. */
export function diffLines(src: string, of?: CodeLang): DiffLine[] {
  const read = highlightLines(src, 'diff');
  const out: DiffLine[] = read.map((tokens) => ({ ...(tokens[0]?.kind === 'ins' ? { t: '+' as const } : tokens[0]?.kind === 'del' ? { t: '-' as const } : {}), tokens }));
  if (src.length > HL_MAX) return out;
  const known = of === 'plain' || of === 'ansi' || of === 'diff' ? undefined : of;
  let lang: CodeLang | undefined = known;
  let old: ColouredLang | undefined;
  let hunk: number[] = [];
  const flush = () => {
    const rows = hunk;
    hunk = [];
    if (!lang || !rows.length) return;
    const code = rows.map((i) => ({ i, line: read[i]!.map((t) => t.text).join('') }));
    // A change may be written with a blank after each sign (`+ all: a.o`): that blank is not the code's.
    const sign = code.every((x) => x.line.length < 2 || x.line[1] === ' ') ? 2 : 1;
    const lines = sidedLines(code.map((x) => ({ text: x.line.slice(sign), t: out[x.i]!.t })), lang);
    lines?.forEach((tokens, k) => {
      const { i, line } = code[k]!;
      const t = out[i]!.t;
      if (tokens && line) out[i] = { ...(t ? { t } : {}), tokens: [{ kind: t === '+' ? 'ins' : t === '-' ? 'del' : 'text', text: line.slice(0, sign) }, ...tokens] };
    });
  };
  read.forEach((tokens, i) => {
    const first = tokens[0];
    if (first?.kind !== 'com' && first?.kind !== 'meta') {
      hunk.push(i);
      return;
    }
    if (first.text.startsWith('\\')) return; // "\ No newline at end of file" stands inside a hunk
    flush();
    const path = /^(?:---|\+\+\+) (?:[ab]\/)?([^\t\r]+)/.exec(first.text)?.[1];
    if (first.text.startsWith('diff ')) lang = known;
    else if (path && first.text[0] === '-') old = codeLangOfPath(path);
    // A deleted file has its name on the old side only.
    else if (path) lang = (path === '/dev/null' ? old : codeLangOfPath(path)) ?? known;
  });
  flush();
  return out;
}
