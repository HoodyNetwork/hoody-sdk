// sampleTalk: how a Bot of the sample writes its answer: as a model does, several words at once, then a moment of nothing, once a longer
// pause (it looks something up), with a list, a table and code in it. Fixtures only (fixtures.ts).

/** What it says; the first answer of a visit is the long one. */
const ANSWERS: readonly string[] = [
  [
    'Got it. I start with that now and write here when it is done.',
    '',
    'I looked at the **last three deploys** first. The build itself is fine; it is the health check that gives up too early:',
    '',
    '- the new version needs about *40 seconds* before it answers',
    '- `deploy.yml` waits for 30, then rolls back',
    '- the old version stayed online the whole time',
    '',
    '| Deploy | Ready after | Result |',
    '| --- | ---: | --- |',
    '| 12 December | 28 s | Online |',
    '| 14 December | 41 s | Rolled back |',
    '| 15 December | 39 s | Rolled back |',
    '',
    'This is the change I would make:',
    '',
    '```yaml',
    'healthcheck:',
    '  path: /health',
    '  timeout: 90s',
    '  interval: 5s',
    '```',
    '',
    'Say go and I deploy it again, watch it until it answers, and tell you here.',
  ].join('\n'),
  'Got it. I start with that now and write here when it is done.\n\nIt goes to staging first. If the page answers there within a minute, I bring it online, and you get the address here.',
  'Done. The new version is **online** and answered after 38 seconds. Nothing else changed, and the old one is kept for a day in case you want it back.',
];
export const sampleAnswer = (n: number): string => ANSWERS[n % ANSWERS.length] as string;

/** What the Bot asks for after that answer, and how it goes on once it is allowed or not. */
export interface SampleAsk { readonly command: string; readonly allowed: string; readonly refused: string }
const DEPLOY: SampleAsk = {
  command: 'bash deploy.sh staging',
  allowed: 'Staging runs the new version and answered after 38 seconds. I watch it for a minute before I bring it online.',
  refused: 'Then I leave staging as it is. The change waits on its branch until you want it.',
};
export const sampleAsk = (n: number): SampleAsk | null => (n % ANSWERS.length === 1 ? DEPLOY : null);

/** The pieces it comes in, with the time before each: the same ones each time, so two takes of it can be compared. */
export function piecesOf(text: string): { ms: number; to: number }[] {
  const words = [...text.matchAll(/\S+\s*/g)];
  const out: { ms: number; to: number }[] = [];
  const SIZES = [3, 7, 2, 11, 5, 1, 9, 4], TIMES = [60, 180, 40, 260, 90, 30, 210, 120];
  for (let i = 0, n = 0; i < words.length; n += 1) {
    i = Math.min(words.length, i + (SIZES[n % SIZES.length] as number));
    const last = words[i - 1] as RegExpMatchArray;
    out.push({ ms: n === 0 ? 900 : n === 5 ? 1100 : TIMES[n % TIMES.length] as number, to: (last.index ?? 0) + last[0].length });
  }
  return out;
}
