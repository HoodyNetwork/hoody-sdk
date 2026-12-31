// A program kept on the computer needs a name; "Run a program" makes one from its folder or its command, so that only the
// command has to be typed. The daemon's rule: starts with a letter or digit, then letters, digits, '.', '-', '_'.

/** Programs that run something else: what they run names the program. */
const RUNNERS = new Set(['sudo', 'env', 'exec', 'nohup', 'time', 'bash', 'sh', 'zsh', 'node', 'nodejs', 'bun', 'bunx', 'deno', 'npm', 'npx', 'pnpm', 'yarn', 'python', 'python3', 'uv', 'uvx', 'pipx', 'ruby', 'perl', 'php', 'java', 'go', 'cargo', 'dotnet']);
/** Words of those that say how, not what. */
const HOW = new Set(['run', 'exec', 'start', 'serve', 'dev', 'x', 'tool']);

const base = (word: string): string => word.replace(/^["']|["']$/g, '').replace(/\/+$/, '').split('/').pop() ?? '';
const clean = (word: string): string => word.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').replace(/[-._]+$/, '').slice(0, 60);

export function nameFor(command: string, directory = ''): string {
  const folder = clean(base(directory.trim()));
  if (folder) return folder;
  const words = command.trim().split(/\s+/).filter((w) => w && !w.startsWith('-') && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w));
  const first = clean(base(words[0] ?? ''));
  if (!RUNNERS.has(first)) return first || 'program';
  const what = words.slice(1).map(base).find((w) => !RUNNERS.has(w) && !HOW.has(w));
  const named = what ? clean(what.replace(/\.(m?[jt]sx?|cjs|py|rb|php|sh|jar|pl|go)$/, '')) : '';
  return named || clean([first, ...words.slice(1, 2).map(base)].join('-')) || 'program';
}
