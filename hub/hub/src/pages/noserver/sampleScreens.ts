// The windows on the sample desktops of ServerPitch: a program's own name and what it prints, or a file and its lines. Data as
// programs and files write it, so it is the same in every language; what the sample shows is said in words beside it.

/** One line; with a tone the whole line is colored. */
export type ScreenLine = string | readonly [tone: 'quiet' | 'good' | 'warn' | 'name', line: string];
export interface Screen {
  /** The name in the window's bar. */
  name: string;
  lines: readonly ScreenLine[];
}

/** The dev server of a web project. */
export const DEV_SERVER: Screen = {
  name: 'Terminal',
  lines: [
    '$ npm run dev',
    ['quiet', '> web-app@1.4.0 dev'],
    ['quiet', '> vite --host'],
    '',
    ['good', '  ready in 412 ms'],
    '  Local:   http://localhost:3000/',
    '',
    ['quiet', '  page reload src/App.tsx'],
  ],
};

/** A sign-in from the person's own terminal. */
export const SSH_LOGIN: Screen = {
  name: 'Terminal',
  lines: [
    '$ ssh web-app',
    ['good', 'web-app:~$ uptime'],
    '  up 41 days, 3:12',
    ['good', 'web-app:~$ cd my-project'],
    ['good', 'web-app:~/my-project$ git pull'],
    ['quiet', '  Already up to date.'],
    ['good', 'web-app:~/my-project$'],
  ],
};

export const APP_CODE: Screen = {
  name: 'App.tsx',
  lines: [
    ['name', "import { Routes } from './routes';"],
    '',
    'export function App() {',
    '  const user = useUser();',
    '  if (!user) return <SignIn />;',
    '  return <Routes user={user} />;',
    '}',
  ],
};

export const TESTS_PASS: Screen = {
  name: 'Claude Code',
  lines: [
    '$ npm test',
    ['good', '  ok  routes.test.ts   (18)'],
    ['good', '  ok  session.test.ts  (24)'],
    ['good', '  ok  upload.test.ts   (9)'],
    '',
    '  Tests  51 passed',
  ],
};

export const LAST_CHANGES: Screen = {
  name: 'Codex CLI',
  lines: [
    '$ git log --oneline -4',
    '9f2c1ab Raise the memory limit',
    '41d07be Retry a failed upload',
    'c80e5f3 Update the dependencies',
    '7ab9d20 Fix the failing test',
  ],
};

/** A game from one sentence: written, played in real browsers, repaired, online. Short lines: the window stands beside the game. */
export const GAME_BUILT: Screen = {
  name: 'Claude Code',
  lines: [
    '> Build a space game for two',
    ['quiet', '  Wrote   server.ts, game.ts'],
    ['quiet', '  Played  in 2 browsers'],
    ['warn', '  Score stops at 9'],
    ['quiet', '  Edited  game.ts'],
    ['good', '  Played to the end'],
    ['good', '  Online'],
  ],
};

export const UPLOAD_CODE: Screen = {
  name: 'VSCodium',
  lines: [
    ['quiet', '// Try again, three times at most.'],
    'export async function upload(f) {',
    '  for (let n = 0; n < 3; n++) {',
    '    const res = await send(f);',
    '    if (res.ok) return res.json();',
    '    await wait(2 ** n * 500);',
    '  }',
    ['warn', "  throw new Error('Upload failed');"],
    '}',
  ],
};

export const RETRY_TEST: Screen = {
  name: 'Claude Code',
  lines: [
    '> Add a test for the retry',
    '',
    ['quiet', '  Read    src/upload.ts'],
    ['quiet', '  Wrote   src/upload.test.ts'],
    ['quiet', '  Ran     npm test'],
    '',
    ['good', '  9 tests passed'],
  ],
};

export const PLAN_READ: Screen = {
  name: 'Claude Code',
  lines: [
    '> Read the plan and add what is open',
    '',
    ['quiet', '  Read    plan-version-2.md'],
    ['quiet', '  Ran     npm test'],
    ['quiet', '  Edited  plan-version-2.md'],
    '',
    ['good', '  2 open points added'],
  ],
};

export const BACKUP_RUN: Screen = {
  name: 'Terminal',
  lines: [
    '$ pg_dump -Fc app > app.dump',
    '$ ls -lh app.dump',
    ['quiet', '  214M  app.dump'],
    '$ createdb try',
    '$ pg_restore -d try app.dump',
    '$ psql try -tc "select count(*) from users"',
    ['quiet', '  18204'],
    '$ dropdb try',
    '',
    ['good', '  exit 0'],
  ],
};

/** An open issue, repaired and sent as a pull request. */
export const ISSUE_FIXED: Screen = {
  name: 'Claude Code',
  lines: [
    '> Fix one open issue',
    '',
    ['name', '  #214  Upload stops at 2 GB'],
    ['quiet', '  Branch  fix/large-upload'],
    ['quiet', '  Edited  src/upload.ts'],
    ['quiet', '  Wrote   src/upload.test.ts'],
    ['quiet', '  Ran     npm test'],
    ['good', '  52 tests passed'],
    '',
    ['good', '  Pull request #218 is open'],
  ],
};

/** A large update: what is done, what the new version breaks. */
export const REACT_UPDATE: Screen = {
  name: 'Claude Code',
  lines: [
    '> Move the app to React 19',
    '',
    ['quiet', '  react   18.3.1 > 19.2.0'],
    ['quiet', '  Edited  84 files'],
    ['quiet', '  Opened  12 pages in a browser'],
    ['good', '  10 pages work'],
    ['warn', '  SignUp.tsx    needs a rewrite'],
    ['warn', '  Settings.tsx  needs a rewrite'],
  ],
};
