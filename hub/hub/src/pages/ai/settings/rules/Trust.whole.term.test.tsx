// "Trust these hooks?" in a terminal: the dialog is the only thing that scrolls. Its lists had a scrolling box of their
// own (the web's): at 24 rows it cut the last line of a hook's label ("off", the word that says it does not run now),
// and on a tall screen it left blank rows under a short list.
import { expect, test } from 'bun:test';
import { FocusRoot } from '../../../../term/prim';
import { OverlayHost } from '../../../../term/prim/Overlay';
import { drawTest } from '../../../../term/prim/testing';
import { TrustDialog } from './Trust';
import type { Review } from './trust';

const hook = (command: string, off = false) => ({ event: 'PreToolUse', matcher: 'Bash', command, off, source: '/home/ada/.hoody/settings.json' });
const review = {
  hooks: [hook('/home/ada/.hoody/hooks/check-dangerous-commands-before-they-run.sh --strict --log /home/ada/.hoody/logs/hooks/pre-tool-use.log'), hook('npm run lint -- --quiet', true)],
  targets: ['/home/ada/.hoody/hooks/check.sh', 'https://example.com/hook'],
  unverifiable: ['https://example.com/hook'],
  hash: '0123456789abcdef',
  complete: true,
  hidden: false,
} as unknown as Review;

async function draw(rows: number): Promise<string[]> {
  const t = await drawTest(
    <FocusRoot><OverlayHost>
      <TrustDialog review={review} computer="atlas" busy={false} when={() => 'Before a tool runs · Bash'} onTrust={() => undefined} onClose={() => undefined} />
    </OverlayHost></FocusRoot>,
    { width: 80, height: rows },
  );
  try {
    // The dialog's own rows, without its frame.
    return (await t.settle()).split('\n').map((l) => /│ (.*)│/.exec(l)?.[1]?.replace(/[█▀▄]/g, ' ').trimEnd() ?? '');
  } finally { t.renderer.destroy(); }
}

test('24 rows: the hook that is off says so in the first view', async () => {
  const lines = await draw(24);
  const y = lines.findIndex((l) => l.includes('npm run lint'));
  expect(y, lines.join('\n')).toBeGreaterThan(0);
  expect(lines[y + 1], lines.join('\n')).toMatch(/^Bash · off/);
}, 60_000);

test('70 rows: no run of blank rows between the lists and what follows them', async () => {
  const lines = await draw(70);
  const from = lines.findIndex((l) => l.includes('npm run lint'));
  const to = lines.findIndex((l) => l.includes('Reviewed set'));
  expect(from, lines.join('\n')).toBeGreaterThan(0);
  expect(to, lines.join('\n')).toBeGreaterThan(from);
  let blank = 0;
  let most = 0;
  for (const l of lines.slice(from, to)) { blank = l.trim() === '' ? blank + 1 : 0; most = Math.max(most, blank); }
  expect(most, lines.join('\n')).toBeLessThanOrEqual(1);
}, 60_000);
