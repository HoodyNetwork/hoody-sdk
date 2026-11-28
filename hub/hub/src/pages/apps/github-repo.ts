// github-repo.ts: the repository address rule of "From GitHub" (parseRepo, described in github.ts). Kept apart, with no
// kit import, so the Apps links (links.ts, which the kit's own module graph reaches) read an address without pulling
// the kit barrel back into the kit.
export interface Repo { owner: string; name: string; ref?: string; path?: string }
export type Parsed = { ok: true; repo: Repo } | { ok: false };

const MAX_INPUT = 600;
const MAX_PATH = 400;
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;
const REF = /^(?![-.])(?!.*\.\.)[A-Za-z0-9._-]{1,100}$/;
const SEGMENT = /^[A-Za-z0-9._-]{1,100}$/;
const HEAD = /^(?:https:\/\/)?github\.com\//i;

const NO: Parsed = { ok: false };

export function parseRepo(input: string): Parsed {
  const s = input.trim();
  if (!s || s.length > MAX_INPUT || !HEAD.test(s)) return NO;
  const rest = s.replace(HEAD, '').replace(/\/$/, '');
  // Only path characters a repository address uses: this refuses sign-ins (@), ports (:), queries, fragments,
  // percent escapes and spaces in one place.
  if (!/^[A-Za-z0-9._/-]+$/.test(rest)) return NO;
  const parts = rest.split('/');
  const [owner, rawName, tree, ref, ...path] = parts;
  if (!owner || !rawName || !OWNER.test(owner)) return NO;
  const name = rawName.endsWith('.git') ? rawName.slice(0, -4) : rawName;
  if (!NAME.test(name) || name === '.' || name === '..') return NO;
  if (parts.length === 2) return { ok: true, repo: { owner, name } };
  if (tree !== 'tree' || !ref || !REF.test(ref) || rawName !== name) return NO;
  if (!path.length) return { ok: true, repo: { owner, name, ref } };
  if (path.some((p) => !SEGMENT.test(p) || p === '.' || p === '..')) return NO;
  const joined = path.join('/');
  if (joined.length > MAX_PATH) return NO;
  return { ok: true, repo: { owner, name, ref, path: joined } };
}
