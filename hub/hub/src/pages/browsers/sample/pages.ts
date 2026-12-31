// What the sample's browsers show. Sample data only, as the names of its computers are: there is no computer behind it.
export type SamplePage =
  | { kind: 'repo'; top: string; name: string; tabs: readonly string[]; rows: readonly (readonly [string, string, string])[]; note: string; about: string; side: readonly (readonly [string, string])[] }
  | { kind: 'docs'; top: string; nav: readonly string[]; parts: readonly (readonly [name: string, text: string, code: string])[] }
  | { kind: 'numbers'; top: string; name: string; figures: readonly (readonly [string, string])[]; bars: readonly number[]; rows: readonly (readonly [string, string, string])[] }
  | { kind: 'results'; query: string; rows: readonly (readonly [string, string, string])[] }
  | { kind: 'ask'; top: string; name: string; text: string; lines: readonly (readonly ['+' | '-', string])[]; button: string }
  | { kind: 'check'; name: string; text: string; box: string };

export const PAGES: Readonly<Record<string, SamplePage>> = {
  'github.com': {
    kind: 'repo', top: 'octo-lab / paint-server', name: 'Release 2.4.0', tabs: ['Code', 'Issues 12', 'Pull requests 3', 'Actions', 'Wiki', 'Settings'],
    rows: [['.github', 'Run the tests on every push', '3 d'], ['docs', 'Describe the new settings page', '5 h'], ['src', 'Move the queue into its own file', '2 h'], ['tests', 'Cover the empty queue', '2 h'],
      ['.env.example', 'Name the port', '9 d'], ['CHANGELOG.md', 'Draft notes for 2.4.0', '4 min'], ['Dockerfile', 'Use the smaller image', '6 d'], ['README.md', 'How to start it on your computer', '1 d'], ['package.json', 'Set version to 2.4.0', '9 min']],
    note: 'All 214 checks passed',
    about: 'Draw together on one canvas, live, in the browser.', side: [['Stars', '1.9k'], ['Forks', '143'], ['Releases', '31'], ['Contributors', '18'], ['License', 'MIT']],
  },
  'docs.hoody.com': {
    kind: 'docs', top: 'Docs', nav: ['Start here', 'Computers', 'Browsers', 'Files', 'Web addresses', 'Bots', 'Notes', 'Schedules', 'Command line', 'SDK'],
    parts: [
      ['Connect to a browser', 'Every browser has its own address. Give it to Playwright or Puppeteer and it is yours. It keeps running when you close your laptop.',
        'const browser = await chromium\n  .connectOverCDP(address)\nconst page = await browser.newPage()'],
      ['Open a page', 'The page opens on the computer the browser runs on. You see it in the Hub at the same moment.',
        "await page.goto('https://example.org')\nawait page.screenshot({ path: 'page.png' })"],
    ],
  },
  'status.example.org': {
    kind: 'numbers', top: 'Status', name: 'Errors, last 24 hours', figures: [['Requests', '1.8 M'], ['Errors', '37'], ['Slowest', '412 ms'], ['Uptime', '99.98 %']],
    bars: [18, 22, 16, 25, 30, 24, 19, 28, 64, 88, 52, 31, 24, 20, 26, 22, 17, 21, 19, 23, 18, 15, 20, 17],
    rows: [['09:12', 'The image queue answered late', '21'], ['08:47', 'Sign-in page, one timeout', '9'], ['08:05', 'Restart after the update', '4'], ['02:30', 'Backup took longer than usual', '3']],
  },
  'duckduckgo.com': {
    kind: 'results', query: 'self hosted runner arm64',
    rows: [['docs.example.org', 'Run your own runners on ARM', 'How to register a runner, keep it up to date and limit what it may do.'],
      ['forum.example.org', 'Runner stops after an update', 'Solved: the service file still named the old folder.'],
      ['blog.example.org', 'What we learned from 40 runners', 'Costs, caches and the one setting that saved us most.'],
      ['wiki.example.org', 'ARM builds, step by step', 'From the first image to a build that takes under a minute.'],
      ['news.example.org', 'Smaller machines, faster tests', 'Why several teams moved their test runs to ARM this year.']],
  },
  approve: {
    kind: 'ask', top: 'paint-server, pull request 318', name: 'Merge this change?', text: 'The queue keeps its order after a restart',
    lines: [['-', 'queue.sort(byAge)'], ['+', 'queue.restore(saved)'], ['+', 'queue.keepOrder = true']], button: 'Merge',
  },
  check: { kind: 'check', name: 'Confirm you are human', text: 'releases.example.org checks its visitors before it goes on.', box: 'I am human' },
};
