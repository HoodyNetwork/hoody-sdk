// What a tile shows with sample data (Sample.tsx, never in a real build): whole pages, a shell and an editor, drawn. The web pages
// are those of the Browsers page's sample, so the same browser looks the same on both. Sizes are in em of the tile.
import type { ReactNode } from 'react';
import s from './drawn.module.css';

const FILES = [['src', 'Move the queue into its own file', '2 h'], ['tests', 'Cover the empty queue', '2 h'], ['CHANGELOG.md', 'Draft notes for 2.4.0', '4 min'], ['package.json', 'Set version to 2.4.0', '9 min']] as const;
const FIGURES = [['Requests', '1.8 M'], ['Errors', '37'], ['Slowest', '412 ms']] as const;
const BARS = [18, 22, 16, 25, 30, 24, 19, 28, 64, 88, 52, 31, 24, 20, 26, 22, 17, 21, 19, 23, 18, 15, 20, 17] as const;
const NAV = ['Start here', 'Computers', 'Browsers', 'Files', 'Web addresses', 'Bots'] as const;

const WEB: readonly { at: string; page: (computer: string) => ReactNode }[] = [
  { at: 'localhost:3000', page: (computer) => <>
    <div className={s.site}><b>orbit</b><span>Features</span><span>Docs</span><span>Changelog</span></div>
    <div className={s.hero}><h4>Hello from {computer}</h4><p>Every deploy of your team on one page, live.</p><div><em>Start</em><span>Read the docs</span></div></div>
    <div className={s.three}>{[['Deploys', '12 today'], ['Checks', '214 passed'], ['Uptime', '99.98 %']].map(([name, value]) => <p key={name}><span>{name}</span><b>{value}</b></p>)}</div>
  </> },
  { at: 'status.example.org', page: () => <>
    <div className={s.top}>Status</div>
    <div className={s.three}>{FIGURES.map(([name, value]) => <p key={name}><span>{name}</span><b>{value}</b></p>)}</div>
    <h5>Errors, last 24 hours</h5>
    <svg className={s.bars} viewBox={`0 0 ${BARS.length * 10} 100`} preserveAspectRatio="none">
      {BARS.map((n, i) => <rect key={i} x={i * 10} y={100 - n} width="7" height={n} data-high={n > 50 || undefined} />)}
    </svg>
  </> },
  { at: 'docs.hoody.com', page: () => <>
    <div className={s.top}>Docs</div>
    <div className={s.split}>
      <div className={s.nav}>{NAV.map((row, i) => <span key={row} data-on={i === 2 || undefined}>{row}</span>)}</div>
      <div className={s.text}>
        <h4>Connect to a browser</h4>
        <p>Every browser has its own address. Give it to Playwright or Puppeteer and it is yours.</p>
        <pre>{'const browser = await chromium\n  .connectOverCDP(address)\nconst page = await browser.newPage()'}</pre>
      </div>
    </div>
  </> },
  { at: 'github.com/octo-lab/paint-server', page: () => <>
    <div className={s.top}>octo-lab / paint-server</div>
    <div className={s.tabs}><span>Code</span><span>Issues 12</span><span>Pull requests 3</span><span>Actions</span></div>
    <h4>Release 2.4.0</h4>
    <div className={s.table}>{FILES.map(([file, words, when]) => <p key={file}><b>{file}</b><span>{words}</span><i>{when}</i></p>)}</div>
    <div className={s.good}>All 214 checks passed</div>
  </> },
];

const shells = (computer: string): readonly ReactNode[] => [
  <><p><u>user@{computer}</u>:<em>~/orbit</em>$ bun run dev</p><p><i>$ vite --port 3000</i></p><p /><p>  <b>VITE</b> ready in 212 ms</p><p>  Local: <em>http://localhost:3000/</em></p><p /><p><i>09:41:07</i> <em>[vite]</em> <b>hmr update</b> /src/app.tsx</p><p><i>09:41:32</i> <em>[vite]</em> <b>hmr update</b> /src/start.tsx</p><p><s /></p></>,
  <><p><u>user@{computer}</u>:<em>~/orbit</em>$ bun test</p><p /><p>src/start.test.tsx:</p><p><b>(pass)</b> start opens the first deploy <i>[4 ms]</i></p><p><b>(pass)</b> start says why it is off <i>[2 ms]</i></p><p>src/queue.test.ts:</p><p><b>(pass)</b> the queue keeps its order <i>[9 ms]</i></p><p /><p> <b>12 pass</b>, 0 fail</p><p><u>user@{computer}</u>:<em>~/orbit</em>$ <s /></p></>,
  <><p><u>user@{computer}</u>:<em>~/orbit</em>$ git log --oneline -4</p><p><em>9c1f2e4</em> Add the Start button</p><p><em>41ab07d</em> Show deploys as they come in</p><p><em>e80d5b1</em> Move the queue into its own file</p><p><em>07c3a9f</em> First page</p><p><u>user@{computer}</u>:<em>~/orbit</em>$ git status</p><p>On branch main</p><p>nothing to commit, working tree clean</p><p><u>user@{computer}</u>:<em>~/orbit</em>$ <s /></p></>,
];

const code = (computer: string): readonly ReactNode[] => [
  <><em>import</em> {'{ Start }'} <em>from</em> <b>'./start'</b></>,
  <><em>import</em> {'{ useDeploys }'} <em>from</em> <b>'./deploys'</b></>,
  '',
  <><em>export default function</em> <u>App</u>() {'{'}</>,
  <>  <em>const</em> deploys = <u>useDeploys</u>()</>,
  <>  <em>return</em> (</>,
  <>    {'<'}<u>main</u>{'>'}</>,
  <>      {'<'}<u>h1</u>{'>'}Hello from {computer}{'</'}<u>h1</u>{'>'}</>,
  <>      {'<'}<u>Start</u> count={'{deploys.length}'} {'/>'}</>,
  <>    {'</'}<u>main</u>{'>'}</>,
  '  )',
  '}',
];

const rows = (list: readonly (readonly string[])[], head: readonly string[]) => (
  <table className={s.grid}>
    <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{list.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
  </table>
);

/** The programs that show one place, whatever their number. */
const OTHERS: Readonly<Record<string, () => ReactNode>> = {
  files: () => <div className={s.split}>
    <div className={s.nav}>{['Home', 'orbit', 'Downloads', 'Backups', 'Trash'].map((f, i) => <span key={f} data-on={i === 1 || undefined}>{f}</span>)}</div>
    <div className={s.text}><h4>orbit</h4>{rows([['public', '', '2 days ago'], ['src', '', '4 min ago'], ['CHANGELOG.md', '3 KB', '4 min ago'], ['index.html', '1 KB', '2 days ago'], ['package.json', '2 KB', '9 min ago'], ['README.md', '5 KB', '2 days ago']], ['Name', 'Size', 'Changed'])}</div>
  </div>,
  notes: () => <div className={s.split}>
    <div className={s.nav}>{['Orbit', 'Release 2.4.0', 'Ideas', 'How we deploy', 'Meetings'].map((f, i) => <span key={f} data-on={i === 1 || undefined}>{f}</span>)}</div>
    <div className={s.text}><h4>Release 2.4.0</h4><p>The queue keeps its order after a restart.</p><p>[x] Move the queue into its own file</p><p>[x] Cover the empty queue</p><p>[ ] Draft the notes</p><p>[ ] Tell the team</p></div>
  </div>,
  sqlite: () => <div className={s.split}>
    <div className={s.nav}>{['deploys', 'checks', 'people', 'settings'].map((f, i) => <span key={f} data-on={i === 0 || undefined}>{f}</span>)}</div>
    <div className={s.text}><pre>select * from deploys order by id desc</pre>{rows([['318', 'main', 'live', '41 s'], ['317', 'queue', 'live', '38 s'], ['316', 'main', 'failed', '12 s'], ['315', 'main', 'live', '44 s'], ['314', 'docs', 'live', '29 s']], ['id', 'branch', 'state', 'took'])}</div>
  </div>,
  agent: () => <div className={s.chat}>
    <p data-mine="">Add a Start button to the page</p>
    <p>I added the button to app.tsx. It opens the first deploy, and stays off while there is none.</p>
    <pre>{'src/app.tsx    +12\nsrc/start.tsx  +31\n12 pass, 0 fail'}</pre>
    <p>Shall I deploy it?</p>
  </div>,
};

export const isDrawn = (program: string): boolean => program === 'browser' || program === 'terminal' || program === 'code' || program in OTHERS;

export function Drawn({ program, session, computer }: { program: string; session: number; computer: string }) {
  const at = Math.max(0, session - 1);
  const other = OTHERS[program];
  if (other) return <div className={s.web}><div className={s.frame}><div className={s.page} data-program="">{other()}</div></div></div>;
  const shell = shells(computer);
  if (program === 'terminal') return <div className={s.shell} dir="ltr">{shell[at % shell.length]}</div>;
  if (program === 'code') return (
    <div className={s.editor} dir="ltr">
      <div className={s.files}><b>ORBIT</b>{['src', '  app.tsx', '  deploys.ts', '  start.tsx', 'index.html', 'package.json'].map((f) => <span key={f} data-on={f === '  app.tsx' || undefined}>{f}</span>)}</div>
      <div className={s.write}>
        <div className={s.open}><span data-on="">app.tsx</span><span>start.tsx</span></div>
        <ol>{code(computer).map((line, i) => <li key={i} data-on={i === 8 || undefined}><i>{i + 1}</i><span>{line}</span></li>)}</ol>
      </div>
    </div>
  );
  const web = WEB[at % WEB.length]!;
  return (
    <div className={s.web}>
      <div className={s.bar} dir="ltr">{web.at}</div>
      <div className={s.frame}><div className={s.page}>{web.page(computer)}</div></div>
    </div>
  );
}
