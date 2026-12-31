// A Bot's block picture: which shape, in which colour, on the 16-unit grid of the black plate. It comes from the Bot's name
// alone, so a Bot has the same picture on every page (pages/bots/parts/BotMark.tsx, pages/feed/parts/Mark.tsx), present or
// archived. A rename changes it, a change of status never does.
export type BotShape = readonly [ink: string, path: string, glyph: string];

const SHAPES: readonly BotShape[] = [
  ['var(--hx-acc)', 'M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', '✦'],
  ['var(--hx-r-yellow)', 'M8 2l6 6-6 6-6-6zm0 4L6 8l2 2 2-2z', '◇'],
  ['var(--hx-verdict-danger)', 'M3 3h10v3H3zm0 5h7v2H3zm0 4h4v2H3z', '≡'],
  ['var(--hx-r-orange)', 'M3 8h2v5H3zm4-5h2v10H7zm4 2h2v8h-2z', '▥'],
  ['var(--hx-r-teal)', 'M3 3h10v8H8l-4 3v-3H3zm2 3v2h2V6zm4 0v2h2V6z', '▣'],
  ['var(--hx-r-green)', 'M3 3h4v4H3zm6 0h4v4H9zm-6 6h4v4H3zm6 0h4v4H9z', '⊞'],
  ['var(--hx-r-green)', 'M3 3h10v2H3zm0 4h10v2H3zm0 4h7v2H3z', '☰'],
];

/** The ready-made Bots' own shapes, by the name they are offered under: what the Bot does, no two alike. */
const READY: Readonly<Record<string, BotShape>> = {
  // A shield that speaks up.
  'Site Guard': ['var(--hx-r-green)', 'M3 2h10v7l-5 5-5-5zm4 2v4h2V4zm0 5v2h2V9z', '▾'],
  // An eye.
  'Page Watch': ['var(--hx-r-teal)', 'M1 8l4-4h6l4 4-4 4H5zm5-2v4h4V6zm1 1h2v2H7z', '◉'],
  // A sheet and its copy.
  'Backup Keeper': ['var(--hx-r-blue)', 'M2 2h8v2H4v7H2zm3 3h9v7l-2 2H5zm2 2v1h5V7zm0 3v1h3v-1z', '▤'],
  // Two servers with their lamps.
  'Server Caretaker': ['var(--hx-r-orange)', 'M2 3h12v4H2zm2 1v2h2V4zm4 1h4V4H8zM2 9h12v4H2zm2 1v2h2v-2zm4 1h4v-1H8z', '▥'],
  // The sun over the horizon.
  'Morning Brief': ['var(--hx-r-yellow)', 'M7 1h2v2H7zM2 4h2v2H2zm10 0h2v2h-2zM4 10V8l2-3h4l2 3v2zm-3 1h14v2H1z', '☀'],
  // One list out of many Bots.
  'Daily Desk': ['var(--hx-r-green)', 'M2 3h2v2H2zm4 0h8v2H6zM2 7h2v2H2zm4 0h8v2H6zm-4 4h2v2H2zm4 0h5v2H6z', '☷'],
  // A bill with its total.
  'Invoice Desk': ['var(--hx-acc)', 'M3 1h10v13l-2-1-2 1H7l-2-1-2 1zm2 3v1h6V4zm0 2v1h6V6zm3 3v2h3V9z', '▧'],
  // Two people talk.
  'Meeting Notes': ['var(--hx-verdict-danger)', 'M1 2h9v6H5l-2 2V8H1zm2 2v1h5V4zm4 5h8v4h-1v2l-2-2H7z', '◫'],
  // A letter.
  'School and Club Digest': ['var(--hx-r-teal)', 'M1 3h14v1L8 9 1 4zm0 3l7 5 7-5v7H1z', '✉'],
  // A bookmark.
  'Second Brain': ['var(--hx-r-orange)', 'M4 1h8v13l-4-3-4 3zm2 2v2h4V3z', '▮'],
  // A page with a picture and two texts.
  'Website Builder': ['var(--hx-r-blue)', 'M1 2h14v11H1zm2 3v6h4V5zm6 0v2h4V5zm0 4v2h4V9z', '▣'],
  // Two lines of work that meet: a project and the copy of it.
  'Project Remix': ['var(--hx-r-teal)', 'M3 2h4v4H6v2h4V6H9V2h4v4h-1v4H9v1h1v3H6v-3h1v-1H4V6H3z', '⚯'],
};

/** The shape of the Bot with this name. A second "Site Guard" is offered as "Site Guard 2" and keeps the shield. */
export function botShape(name: string): BotShape {
  const plain = name.normalize();
  const offered = plain.replace(/ \d+$/, '');
  if (Object.hasOwn(READY, offered)) return READY[offered]!;
  let hash = 0;
  for (const c of plain) hash = (hash * 33 + c.charCodeAt(0)) >>> 0;
  return SHAPES[hash % SHAPES.length] ?? SHAPES[0]!;
}
