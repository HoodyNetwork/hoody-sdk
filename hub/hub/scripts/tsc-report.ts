// hub:check's tsc step verdict (check.ts): tsc's diagnostics grouped by where they are, and whether they block.
import { ownerOf } from './lib';

/**
 * Print tsc's diagnostics grouped by where they are and answer the step's exit code. With --page, errors in another
 * page's files (reached through its links.ts) never block: they are counted and left to that page. Errors in
 * app/kit/shell/core block every page and name the area they are in.
 * A non-zero exit passes only when it is explained: tsc's own diagnostics exit (1 or 2) whose every error is
 * positively another page's. A signal, a crash (any other code) or a non-zero exit with no diagnostic fails.
 */
export function reportTsc(code: number, output: string, page: string | undefined, log: (line: string) => void = console.log): number {
  if (code === 0) return 0;
  const groups = new Map<string, string[]>();
  let current: string[] | null = null;
  for (const line of output.split('\n')) {
    const m = /^(hub\/src\/[^(]+)\(\d+,\d+\): error TS/.exec(line);
    if (m) {
      const file = m[1] ?? '';
      const otherPage = page !== undefined && /^hub\/src\/pages\/([^/]+)\//.exec(file)?.[1];
      const key = otherPage && otherPage !== page ? `other:${otherPage}` : file.startsWith('hub/src/pages/') ? 'page' : `shared:${ownerOf(file)}`;
      current = groups.get(key) ?? [];
      groups.set(key, current);
      current.push(line);
    } else if (current && line.startsWith(' ')) current.push(line);
    else if (line.trim()) {
      current = groups.get('other-output') ?? [];
      groups.set('other-output', current);
      current.push(line);
    }
  }
  let blocking = 0;
  let elsewhere = 0;
  for (const [key, lines] of groups) {
    const n = lines.filter((l) => / error TS/.test(l)).length;
    if (key.startsWith('other:')) {
      log(`tsc: ${n} error(s) in pages/${key.slice(6)} (another page, reached through its links.ts): not blocking ${page}`);
      elsewhere += n;
      continue;
    }
    blocking += Math.max(n, key === 'other-output' ? 1 : 0);
    if (key.startsWith('shared:')) log(`tsc: ${n} error(s) in shared code (${key.slice(7)}): fix them there, not in the page.`);
    else if (key === 'page') log(`tsc: ${n} error(s) in ${page ? `pages/${page}` : 'pages'}`);
    for (const l of lines) log(l);
  }
  // tsc ends 1 or 2 when it reported diagnostics; any other code (128 for a signal, a crash) is no verdict at all.
  if (code !== 1 && code !== 2) {
    log(`tsc: exited ${code} without finishing (killed or crashed): failing`);
    return code;
  }
  if (blocking > 0) return 1;
  if (elsewhere === 0) {
    log(`tsc: exited ${code} with no diagnostic it could place: failing`);
    return 1;
  }
  return 0;
}
