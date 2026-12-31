// Sample data only (fixture builds): what the sample programs' own pages look like, for their live pictures. One drawing in
// one image: the Hub's content policy holds for a frame's own text too and would drop its styles.
const text = (x: number, y: number, size: number, fill: string, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${words}</text>`;
const BOLD = 'font-weight="700"';
const END = 'text-anchor="end"';

const page = (ground: string, font: string, body: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800" font-family="${font}"><rect width="1280" height="800" fill="${ground}"/>${body}</svg>`;
  return `<!doctype html><meta charset="utf-8"><body topmargin="0" leftmargin="0" marginwidth="0" marginheight="0" bgcolor="${ground}"><img alt="" width="100%" src="data:image/svg+xml,${encodeURIComponent(svg)}">`;
};

const APP = page('#f3f5f7', 'system-ui, sans-serif', [
  '<rect width="1280" height="100" fill="#1f2a37"/>',
  text(48, 61, 30, '#e8edf2', 'Release desk', BOLD), text(290, 60, 22, '#e8edf2', 'Builds'), text(395, 60, 22, '#e8edf2', 'Tests'), text(490, 60, 22, '#e8edf2', 'People'),
  text(48, 196, 46, '#22262b', 'Build 482 is ready', BOLD),
  ...[['Tests passed', '1,204'], ['Waiting', '3'], ['Last release', 'Tuesday']].map(([a, b], i) => {
    const x = 48 + i * 404;
    return `<rect x="${x}" y="244" width="376" height="156" fill="#fff" stroke="#d9dfe5" stroke-width="2"/>${text(x + 28, 298, 22, '#66727e', a ?? '')}${text(x + 28, 360, 44, '#22262b', b ?? '', BOLD)}`;
  }),
  '<rect x="48" y="432" width="1184" height="312" fill="#fff" stroke="#d9dfe5" stroke-width="2"/>',
  ...['main', 'fix/login', 'docs/search', 'api/limits'].map((x, i) => {
    const y = 432 + i * 78;
    return `${i ? `<path d="M48 ${y}H1232" stroke="#e6eaee" stroke-width="2"/>` : ''}${text(76, y + 47, 22, '#22262b', x, BOLD)}${text(1204, y + 47, 22, i === 1 ? '#a35b00' : '#28714a', i === 1 ? 'running' : 'passed', END)}`;
  }),
].join(''));

const API = page('#161b20', 'ui-monospace, monospace', ([
  [0, '', '{'], [1, '"service"', ': "api",'], [1, '"version"', ': "2.14.0",'], [1, '"status"', ': "ok",'], [1, '"uptime"', ': 3600,'], [1, '"queue"', ': {'],
  [2, '"waiting"', ': 3,'], [2, '"done"', ': 18422'], [1, '', '},'], [1, '"docs"', ': "/v1/docs"'], [0, '', '}'],
] as const).map(([depth, key, rest], i) => `<text x="${56 + depth * 48}" y="${96 + i * 62}" font-size="38" fill="#c9d3dc"><tspan fill="#8fb4d9">${key}</tspan>${rest}</text>`).join(''));

export const samplePage = (name: string): string => (name === 'api' ? API : APP);
