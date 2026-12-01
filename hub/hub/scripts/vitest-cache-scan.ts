// Which modules the Hub's vitest module cache never stores (vite.config.mts, vitestCacheKeys). Vitest keys a stored
// transform on the module's own text, so a module that Vite expands from other files must be transformed every run:
// a stored copy would keep the file list of the run that wrote it. Vite expands three things:
//   - `import.meta.glob(...)`, which lists files;
//   - `import(` of a template with a placeholder, which Vite turns into a glob;
//   - `new URL('./x', import.meta.url)` (an asset or a worker), which is resolved against the files on disk.
// Vitest's own check is a plain text search for the usual spellings. This one reads the module with a small lexer, so
// it also sees spaces or comments between the tokens (`import.meta . glob(`, which the TypeScript transform prints as a
// plain call before Vite's glob transform reads it), `?.` and `[...]` access, and an escaped identifier. Words inside
// strings, comments and regular expressions are not code and refuse nothing, so a dash written as an escape in a
// string costs no cache entry.
//   - The lexer refuses a module with a backslash in code (outside strings, comments, template text and regular
//     expressions): that is an escaped identifier, which can spell glob.
//   - It refuses `import.meta` followed by anything but `.` (`!`, `)`, `as`, `?.`, `[`: TypeScript strips a non-null
//     assertion or a cast, and Vite then reads a plain `import.meta.glob`), and `import.meta.glob...`; an `import(`
//     whose argument is a template with a placeholder; and `new URL` in a module that reads `import.meta.url`.
//   - A file that does not lex to its end (an open comment, template or regular expression) is refused.
// A lexer can misread JSX text (an apostrophe opens a string up to the end of the line), so a plain text check backs
// it up for the same three expansions (RAW_*), with the lexer's rule for `import.meta` (anything but a plain `.` and a
// known name is refused): it refuses what a misread could hide, at the price of a cache miss for prose that spells one
// of them.

const GAP = String.raw`(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n\r]*)*`;
// `import.meta` not followed by a plain `.` and one of the names Vite and the runtimes read without expanding anything.
const RAW_META = new RegExp(String.raw`\bimport${GAP}\.${GAP}meta\b(?!${GAP}\.${GAP}(?:env|url|hot|dirname|filename|resolve|dir|main|path|vitest)\b)`);
const RAW_TEMPLATE_IMPORT = new RegExp(String.raw`\bimport${GAP}(?:\(${GAP})+\``);
const RAW_NEW_URL = new RegExp(String.raw`\bnew${GAP}URL\b`);
const RAW_META_URL = new RegExp(String.raw`\bimport${GAP}\.${GAP}meta${GAP}\.${GAP}url\b`);

/** Keywords after which a `/` starts a regular expression, not a division. */
const BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'export', 'default']);

type Tok = { k: 'id' | 'p' | 'v'; s: string };

const isIdStart = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 36 || c === 95 || c >= 128;
const isIdPart = (c: number): boolean => isIdStart(c) || (c >= 48 && c <= 57);
const isNewline = (c: number): boolean => c === 10 || c === 13 || c === 0x2028 || c === 0x2029;

/** Whether Vite may expand this module from other files (see the header): then it is never cached. */
export function expandsFromDisk(code: string): boolean {
  if (code.includes('${') && RAW_TEMPLATE_IMPORT.test(code)) return true;
  if (RAW_META.test(code)) return true;
  if (RAW_NEW_URL.test(code) && RAW_META_URL.test(code)) return true;
  return lexRefuses(code);
}

/** The lexer's verdict alone (exported for the tests). */
export function lexRefuses(code: string): boolean {
  const n = code.length;
  const toks: Tok[] = [];
  // One entry per open `${`: the brace depth inside that placeholder.
  const holes: number[] = [];
  let newUrl = false;
  let metaUrl = false;
  let i = code.startsWith('#!') ? code.indexOf('\n') : 0;
  if (i < 0) return false;
  const last = (k = 1): Tok | undefined => toks[toks.length - k];
  // Set by push on a refusal, whichever token kind it was (a string, a brace...); the loop stops at the next step.
  let hit = false;
  const push = (t: Tok): boolean => hit || (hit = refuses(t));
  const refuses = (t: Tok): boolean => {
    toks.push(t);
    if (toks.length > 8) toks.splice(0, toks.length - 8);
    if (t.k === 'id') {
      if (t.s === 'URL' && last(2)?.s === 'new') newUrl = true;
      // `import . meta . <name>`
      if (last(2)?.s === '.' && last(3)?.s === 'meta' && last(4)?.s === '.' && last(5)?.s === 'import') {
        if (t.s.startsWith('glob')) return true;
        if (t.s === 'url') metaUrl = true;
      }
    }
    // `import . meta` followed by anything but `.` (`!`, `)`, `as`, `?.`, `[`, a comma...): a spelling the checks above
    // do not read, so the module is refused (fails closed). The plain `.` path is read token by token above.
    if (t.s !== '.' && last(2)?.s === 'meta' && last(3)?.s === '.' && last(4)?.s === 'import') return true;
    return false;
  };
  // Reads template text from i (just after a backtick or a closing `}` of a placeholder). Returns 'end' at the closing
  // backtick, 'hole' at `${`, 'open' at the end of the file.
  const templateText = (): 'end' | 'hole' | 'open' => {
    while (i < n) {
      const c = code.charCodeAt(i);
      if (c === 92) i += 2;
      else if (c === 96) { i++; return 'end'; }
      else if (c === 36 && code.charCodeAt(i + 1) === 123) { i += 2; return 'hole'; }
      else i++;
    }
    return 'open';
  };
  const regexAllowed = (): boolean => {
    const t = last();
    if (!t) return true;
    if (t.k === 'v') return false;
    if (t.k === 'id') return BEFORE_REGEX.has(t.s);
    return !(t.s === ')' || t.s === ']' || t.s === '}' || t.s === '<' || t.s === '>' || t.s === '++' || t.s === '--');
  };
  while (i < n) {
    if (hit) return true;
    const c = code.charCodeAt(i);
    if (c === 32 || c === 9 || c === 11 || c === 12 || isNewline(c) || c === 0xa0 || c === 0xfeff || (c >= 0x2000 && c <= 0x200a) || c === 0x3000) { i++; continue; }
    if (c === 47) {
      const d = code.charCodeAt(i + 1);
      if (d === 47) { while (i < n && !isNewline(code.charCodeAt(i))) i++; continue; }
      if (d === 42) {
        const e = code.indexOf('*/', i + 2);
        if (e < 0) return true;
        i = e + 2;
        continue;
      }
      if (regexAllowed()) {
        // A regular expression ends at an unescaped `/` outside a class, on the same line. None there: a division.
        let j = i + 1;
        let cls = false;
        let ok = false;
        while (j < n) {
          const r = code.charCodeAt(j);
          if (isNewline(r)) break;
          if (r === 92) { j += 2; continue; }
          if (r === 91) cls = true;
          else if (r === 93) cls = false;
          else if (r === 47 && !cls) { ok = true; break; }
          j++;
        }
        if (ok) {
          i = j + 1;
          while (i < n && isIdPart(code.charCodeAt(i))) i++;
          push({ k: 'v', s: 're' });
          continue;
        }
      }
      if (push({ k: 'p', s: '/' })) return true;
      i++;
      continue;
    }
    if (c === 39 || c === 34) {
      // A string ends at its quote or at an unescaped line end (JSX text: an apostrophe is not a string).
      let j = i + 1;
      while (j < n) {
        const r = code.charCodeAt(j);
        if (r === 92) { j += 2; continue; }
        if (r === c || isNewline(r)) break;
        j++;
      }
      i = j + 1;
      push({ k: 'v', s: 'str' });
      continue;
    }
    if (c === 96) {
      // `import(` then any run of `(` (`import((\`...\`))` is expanded too).
      let k = 1;
      while (last(k)?.s === '(') k++;
      const fromImport = k > 1 && last(k)?.s === 'import';
      i++;
      const r = templateText();
      if (r === 'open') return true;
      if (r === 'hole') {
        if (fromImport) return true;
        holes.push(0);
        push({ k: 'p', s: '${' });
        continue;
      }
      push({ k: 'v', s: 'tpl' });
      continue;
    }
    if (c === 123 || c === 125) {
      if (holes.length) {
        if (c === 123) holes[holes.length - 1]! += 1;
        else if (holes[holes.length - 1] === 0) {
          // The placeholder closes: back to the template's text.
          holes.pop();
          i++;
          const r = templateText();
          if (r === 'open') return true;
          if (r === 'hole') { holes.push(0); push({ k: 'p', s: '${' }); continue; }
          push({ k: 'v', s: 'tpl' });
          continue;
        } else holes[holes.length - 1]! -= 1;
      }
      push({ k: 'p', s: c === 123 ? '{' : '}' });
      i++;
      continue;
    }
    if (c === 92) return true; // a backslash in code: an escaped identifier
    if (isIdStart(c)) {
      let j = i + 1;
      while (j < n && isIdPart(code.charCodeAt(j))) j++;
      if (code.charCodeAt(j) === 92) return true;
      if (push({ k: 'id', s: code.slice(i, j) })) return true;
      i = j;
      continue;
    }
    if (c >= 48 && c <= 57) {
      let j = i + 1;
      while (j < n && (isIdPart(code.charCodeAt(j)) || code.charCodeAt(j) === 46)) j++;
      i = j;
      push({ k: 'v', s: 'num' });
      continue;
    }
    const two = code.slice(i, i + 2);
    if (two === '?.' && !(code.charCodeAt(i + 2) >= 48 && code.charCodeAt(i + 2) <= 57)) { if (push({ k: 'p', s: '?.' })) return true; i += 2; continue; }
    if (two === '=>' || two === '++' || two === '--') { push({ k: 'p', s: two }); i += 2; continue; }
    if (push({ k: 'p', s: code[i]! })) return true;
    i++;
  }
  if (hit || holes.length) return true;
  // The file ends on `import . meta`.
  if (last()?.s === 'meta' && last(2)?.s === '.' && last(3)?.s === 'import') return true;
  return newUrl && metaUrl;
}
