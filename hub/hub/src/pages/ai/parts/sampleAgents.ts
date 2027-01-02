// Sample data only (?fx=manyAgents): Bots with many agents at once. The samples of the Bots page and of the AI pages both read it, so
// the menu, a Bot's page Tasks and its chat count and name the same ones.

export interface SampleAgent {
  id: string;
  title: string;
  state: 'waiting' | 'working' | 'idle';
  /** Minutes since it started, and since it last did something. */
  started: number;
  last: number;
  /** What a waiting one asks. */
  ask?: string;
  /** What a resting one reported. */
  report?: string;
}

const JOBS = [
  'Fix the login form on small screens', 'Write tests for the payment webhook', 'Update the packages of my-app', 'Find the slow query on the start page',
  'Translate the settings page to French', 'Clean up old preview builds', 'Add a dark theme to the docs', 'Check the nightly backup', 'Sort the new issues on GitHub',
  'Write the changelog for 2.4', 'Move the images to the new bucket', 'Look for dead links in the docs', 'Shorten the build of the web app', 'Add an export to CSV',
  'Review the pull request for the search', 'Rename the old API routes', 'Set up the preview for the new landing page', 'Read the error log of last night',
  'Compare three libraries for charts', 'Write the install guide for Linux', 'Repair the flaky upload test', 'Add keyboard shortcuts to the editor', 'Check the colours for contrast',
  'Make the sync work offline', 'Draft the post about the release', 'Remove the unused styles', 'Add rate limits to the public API',
] as const;
const ASKS = ['bash: npm publish', 'bash: git push origin main', 'bash: ./migrate.sh production', 'bash: rm -r old-previews'] as const;

/** `first`: agents the sample world has already. The newest ones wait, then come those at work, then those that rest. */
function crew(bot: string, waits: number, works: number, rests: number, first: readonly SampleAgent[] = []): SampleAgent[] {
  const made = (state: SampleAgent['state'], n: number, from: number): SampleAgent[] => Array.from({ length: Math.max(0, n - first.filter((x) => x.state === state).length) }, (_, i) => {
    const k = from + i, round = Math.floor(k / JOBS.length);
    const last = state === 'waiting' ? 4 + i * 5 : state === 'working' ? 1 + i : 30 + i * 7;
    return {
      id: `m-${bot}-${k + 1}`, title: JOBS[k % JOBS.length]! + (round ? `, part ${round + 1}` : ''), state, last, started: last + 12 + (k % 5) * 9,
      ...(state === 'waiting' ? { ask: ASKS[i % ASKS.length]! } : state === 'idle' ? { report: 'done: finished without errors' } : {}),
    };
  });
  return [...first, ...made('waiting', waits, 0), ...made('working', works, waits), ...made('idle', rests, waits + works)];
}

/** By the Bot's id. Chief's first three are its agents in the whole Hub's sample. */
export const SAMPLE_CREWS: Readonly<Record<string, readonly SampleAgent[]>> = {
  chief: crew('chief', 4, 14, 12, [
    { id: 's-wait', title: 'Deploy the staging site', state: 'waiting', started: 40, last: 3, ask: 'bash: ./deploy.sh staging' },
    { id: 's-today', title: 'Fix the failing sign-up tests', state: 'working', started: 20, last: 2 },
    { id: 's-old', title: 'Plan the backup job', state: 'idle', started: 100, last: 90, report: 'done: the backup job runs every night at 02:00' },
  ]),
  support: crew('support', 2, 6, 4),
  digest: crew('digest', 0, 0, 3),
  scout: crew('scout', 0, 35, 165),
};

/** What GET /bots says of a Bot's agents. */
export function crewCounts(bot: string): { open_delegates: number; working_delegates: number; waiting_delegates: number } {
  const all = SAMPLE_CREWS[bot] ?? [];
  const waiting = all.filter((x) => x.state === 'waiting').length;
  return { open_delegates: all.length, working_delegates: waiting + all.filter((x) => x.state === 'working').length, waiting_delegates: waiting };
}
