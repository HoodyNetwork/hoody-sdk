// Fixture data only: the things of the told story that can be looked at: the page of a made-up command-line tool as it is at the moment,
// its docs, small pages, pictures and lines of a terminal. Nothing here is real, and nothing loads anything.
export interface Look { kind: 'page' | 'terminal' | 'text'; text: string; gap?: number }
export interface Page { top: 'none' | 'demo' | 'price' | 'line'; line: string; install: readonly string[]; copy: boolean; price: string; demo: 'dark' | 'light'; words: string; look: number; end?: 'install' | 'docs' }

export const NPM = 'npm install -g my-cli';
export const THREE = [NPM, 'brew install my-cli', 'curl -fsSL https://my-cli.example/get | sh'];
export const LINES = ['One command. Your app is online.', 'From your laptop to the web.'] as const;
export const terminal = (...lines: string[]): Look => ({ kind: 'terminal', text: lines.join('\n') });
export const text = (...lines: string[]): Look => ({ kind: 'text', text: lines.join('\n') });
export const escaped = (v: string): string => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const STYLE = `*{box-sizing:border-box;margin:0}body{font:18px/1.5 system-ui,sans-serif;color:#15181c;background:#fff}
header{display:flex;gap:28px;align-items:center;padding:22px 48px;border-bottom:1px solid #e3e5e8;font-size:16px;color:#5b636e}header b{font-size:22px;color:#15181c;margin-right:auto}
main{padding:36px 48px;display:grid;gap:28px}h1{font-size:46px;line-height:1.1;letter-spacing:-1px}.big{font-size:58px;font-weight:700;letter-spacing:-2px}
pre{font:17px/1.7 ui-monospace,monospace;padding:22px 26px;border-radius:10px;white-space:pre-wrap}.dark{background:#15181c;color:#e8eaed}.light{background:#f2f3f5;color:#15181c}
.cmd{display:flex;justify-content:space-between;border:1px solid #cfd3d8;border-radius:8px;padding:14px 18px;font:17px ui-monospace,monospace}.cmd i{font-style:normal;color:#1f5fbf}p{color:#5b636e}.mid{text-align:center;justify-items:center}
.row{display:flex;gap:24px;align-items:baseline;padding:16px 0;border-top:1px solid #e3e5e8}.row b{min-width:130px}.row span{color:#5b636e;margin-left:auto}.cols{display:grid;grid-template-columns:230px 1fr;gap:48px}nav{display:grid;gap:12px;align-content:start;color:#5b636e}nav b{color:#1f5fbf}.find{border:1px solid #cfd3d8;border-radius:8px;padding:12px 16px;color:#8a919b}h2{font-size:28px}
@media (prefers-color-scheme:dark){body{color:#e8eaed;background:#1b1f24}header{border-color:#363c44;color:#a9b0ba}header b{color:#fff}.dark{background:#0e1013}.light{background:#262b31;color:#e8eaed}.cmd,.find{border-color:#4a515b}.cmd i,nav b{color:#7db0ff}p,nav,.row span,.find{color:#a9b0ba}.row{border-color:#363c44}}`;
const HEAD = '<header><b>my-cli</b><span>Docs</span><span>Price</span><span>GitHub</span></header>';
const html = (body: string, more = ''): string => `<title>my-cli</title><style>${STYLE}${more}</style>${body}`;

export function pageHtml(p: Page): string {
  const demo = `<pre class="${p.demo}">$ my-cli deploy\nLooking at your project ... a Node app\nBuilding ... 4 s\nOnline: https://my-app.example</pre>`;
  const price = `<div><div class="big">${p.price}</div><p>a month for teams. Free for one person.</p></div>`;
  const line = `<h1>${p.line}</h1>`;
  const install = `<div>${p.install.map((c) => `<div class="cmd"><span>${c}</span>${p.copy ? '<i>Copy</i>' : ''}</div>`).join('')}</div>`;
  const said = p.words ? `<p>${p.words}</p>` : '';
  const blocks = { none: ['<h1>my-cli</h1>', '<p>A tool for the command line.</p>', demo, price], demo: [demo, line, install, price], price: [price, line, demo, install], line: [line, install, demo, price] }[p.top];
  const end = p.end === 'install' ? `<h2>Your turn.</h2><div class="cmd"><span>${NPM}</span></div>` : p.end === 'docs' ? '<h2>Read on: your first deploy, in three minutes.</h2>' : '';
  return html(`${HEAD}<main class="${p.look % 2 === 1 ? 'mid' : ''}">${said}${blocks.join('')}${end}</main>`);
}
/** Larger, for a choice between two that stand side by side. */
const LARGE = 'body{font-size:28px}header{font-size:24px}header b{font-size:34px}h1{font-size:84px}pre,.cmd{font-size:28px}main{padding:52px 48px;gap:44px}';
export const headOf = (line: string): Look => ({ kind: 'page', text: html(`<header><b>my-cli</b><span>Docs</span><span>Price</span></header><main><h1>${line}</h1><div class="cmd"><span>${NPM}</span></div><pre class="dark">$ my-cli deploy\nOnline: https://my-app.example</pre></main>`, LARGE) });
export const demoOf = (demo: Page['demo']): Look => ({ kind: 'page', text: html(`<main><pre class="${demo}"><span>$ my-cli deploy</span><span>Building ... 4 s</span><span>Online:</span><span>https://my-app.example</span></pre></main>`, `${LARGE}main{padding:36px}pre{display:grid;align-content:center;min-height:calc(100vh - 72px);font-size:32px}`) });

const row = (name: string, what: string, end = ''): string => `<div class="row"><b>${name}</b>${what}${end ? `<span>${end}</span>` : ''}</div>`;
export const versionsHtml = (): string => html(`${HEAD}<main><h1>All versions</h1><div>${row('1.4.2', 'An error text that says what to do', 'November')}${row('1.4.0', 'my-cli env keeps your settings', 'October')}${row('1.3.0', 'deploy takes a folder', 'August')}${row('1.2.0', 'Logs of the last hour', 'May')}${row('1.0.0', 'The first one', 'January')}</div></main>`);
export const statusHtml = (): string => html(`${HEAD}<main><h1>Online now</h1><div>${row('my-app', 'https://my-app.example', '2 hours ago')}${row('demo', 'https://demo.example', 'yesterday')}${row('blog', 'https://blog.example', '12 December')}</div><p>my-cli open leads to each of them.</p></main>`);
/** `find`: how somebody finds a page in them. */
export const docsHtml = (first: string, find: 'search' | 'list' | 'both'): string => {
  const list = `<nav>${find === 'list' ? '' : '<div class="find">Search the docs</div>'}${find === 'search' ? '' : `<b>${first}</b><div>Go back a version</div><div>Own addresses</div><div>Settings</div><div>Errors</div><div>All commands</div>`}</nav>`;
  return html(`${HEAD}<main><div class="cols">${list}<div><h1>${first}</h1><p>&nbsp;</p><p>In the folder of your app:</p><pre class="light">my-cli deploy</pre><p>&nbsp;</p><p>Open the address it prints. That is all.</p></div></div></main>`);
};

// ── pictures ──────────────────────────────────────────────────────────────────────
const svg = (w: number, h: number, body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="system-ui,sans-serif">${body}</svg>`;
const mark = (x: number, y: number, size: number): string => `<g transform="translate(${x} ${y}) scale(${size / 100})"><rect width="100" height="100" rx="18" fill="#15181c"/><path d="M24 30 46 50 24 70" fill="none" stroke="#fff" stroke-width="11"/><path d="M52 72h26" stroke="#5aa2ff" stroke-width="11"/></g>`;
/** The small picture of the browser tab, large and as it stands in a tab. */
export const tabSvg = (): string => svg(640, 260, `<rect width="640" height="260" fill="#fff"/>${mark(60, 50, 160)}<path d="M290 190v-70a14 14 0 0 1 14-14h242a14 14 0 0 1 14 14v70z" fill="#eef0f3"/><path d="M270 190h320" stroke="#cfd3d8" stroke-width="2"/>${mark(312, 132, 32)}<text x="358" y="156" font-size="22" fill="#15181c">my-cli</text>`);
/** What stands beside a link to the page. */
export const shareSvg = (line: string, isTerminal: boolean): string => svg(1200, 630, `<rect width="1200" height="630" fill="#15181c"/>${mark(80, 80, 96)}<text x="206" y="146" font-size="46" fill="#fff" font-weight="700">my-cli</text>${isTerminal
  ? '<g font-family="ui-monospace,monospace" font-size="46" fill="#e8eaed"><text x="80" y="330">$ my-cli deploy</text><text x="80" y="410">Building ... 4 s</text><text x="80" y="490" fill="#5aa2ff">Online: https://my-app.example</text></g>'
  : `${line.split('. ').map((x, i, all) => `<text x="80" y="${360 + i * 100}" font-size="80" font-weight="700" fill="#fff">${escaped(x)}${i < all.length - 1 ? '.' : ''}</text>`).join('')}`}`);
/** What deploy does with somebody's code. */
export const howSvg = (): string => {
  const box = (x: number, name: string, what: string): string => `<rect x="${x}" y="80" width="240" height="140" rx="14" fill="#fff" stroke="#15181c" stroke-width="3"/><text x="${x + 120}" y="140" font-size="28" font-weight="700" fill="#15181c" text-anchor="middle">${name}</text><text x="${x + 120}" y="178" font-size="20" fill="#5b636e" text-anchor="middle">${what}</text>`;
  const arrow = (x: number): string => `<path d="M${x} 150h72m-16-13 16 13-16 13" fill="none" stroke="#1f5fbf" stroke-width="5"/>`;
  return svg(980, 300, `<rect width="980" height="300" fill="#f7f8fa"/>${box(30, 'Your folder', '84 files, packed')}${arrow(284)}${box(370, 'Build', 'on a fresh computer')}${arrow(624)}${box(710, 'Online', 'at its own address')}`);
};
