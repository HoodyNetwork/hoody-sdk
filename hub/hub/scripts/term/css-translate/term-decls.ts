// Terminal overrides for individual CSS declarations. Each override applies only to
// the named class's base rule while the stylesheet still has the expected value.
export interface TermDecl { cls: string; prop: string; web: string; term: string; why: string }

export const TERM_DECLS: readonly TermDecl[] = [
  {
    cls: 'pages/bots/parts/pane.module.css#runtimeText',
    prop: 'grid-column',
    web: '2 / -1',
    term: '1 / -1',
    why: 'the activity message takes a full row under its heading so it can use the whole width',
  },
  {
    cls: 'pages/bots/parts/pane.module.css#runtimeRaw',
    prop: 'grid-column',
    web: '2 / -1',
    term: '1 / -1',
    why: 'the activity details take a full row after the message',
  },
  {
    cls: 'pages/bots/parts/tasks.module.css#view',
    prop: 'block-size',
    web: '100%',
    term: 'auto',
    why: 'the terminal drawer\'s body scrolls, so "all of its height" is no height there: the open task\'s conversation got none, and nothing of it or of what it waits on was drawn. The window is as tall as the body by the minimum below, and grows past it when the facts are long',
  },
  {
    cls: 'pages/bots/parts/tasks.module.css#view',
    prop: 'min-block-size',
    web: '0',
    term: 'calc(100vh - 1rem)',
    why: 'the rows of the drawer\'s body (100vh is the region it is mounted in), less the blank row the body keeps under its header',
  },
  {
    cls: 'pages/bots/parts/tasks.module.css#conversation',
    prop: 'block-size',
    web: '16rem',
    term: '12rem',
    why: 'the conversation starts from 12 rows and grows into those the facts leave. Without a height of its own it was as tall as everything said in it (the layout takes no flex basis in a column without a fixed height), and the card that waits stood below the last row',
  },
  {
    cls: 'pages/bots/parts/tasks.module.css#conversation',
    prop: 'min-block-size',
    web: '16rem',
    term: '12rem',
    why: 'as its height above: 16 rows and the facts are more than the 18 rows the body has at 80x24',
  },
  {
    cls: 'pages/scripts/parts/Building.module.css#row',
    prop: 'grid-template-columns',
    web: 'minmax(0, 1fr) fit-content(40rem) auto auto auto',
    term: 'minmax(128px, 1fr) fit-content(40rem) auto auto',
    why: 'a build row\'s description keeps 16 cells: the web\'s words are narrower than the terminal\'s "[Open] [Stop] [Discard]" (23 cells), so at 80 columns the buttons, the age and the step text ("Running a code check") took the whole row and a build drew with no description at all; the step text now gives way first',
  },
  {
    cls: 'pages/scripts/parts/Building.module.css#row',
    prop: 'gap',
    web: 'var(--sp-3)',
    term: '0 var(--sp-3)',
    why: 'no blank row between a build row\'s line and its buttons under it: 12px is a whole row here, so each build took three rows with an empty one in the middle',
  },
  {
    cls: 'pages/scripts/parts/Building.module.css#actions',
    prop: 'justify-content',
    web: 'flex-end',
    term: 'flex-start',
    why: 'a build row\'s buttons start under its description, as on the narrow layout: on their own line at the right edge they sat 60 cells away from the build they act on',
  },
  {
    cls: 'pages/guide/parts/guide.module.css#doors',
    prop: 'grid-template-columns',
    web: 'var(--plate-rail-w) minmax(0, 1fr)',
    term: 'max-content minmax(0, 1fr)',
    why: 'the ways rail is as wide as its names ("Chat apps") and the commands get the rest: 176px is 22 cells of a 62-cell card here, which left a command 17 cells and broke its words in the middle ("ANTHROPIC_BASE_U" / "RL=")',
  },
  {
    cls: 'pages/apps/launch/launch.module.css#summary',
    prop: 'max-inline-size',
    web: 'calc(100% - var(--hit-narrow) - var(--sp-2))',
    term: '100%',
    why: 'a picker row\'s summary keeps clear of the touch-sized end button that overlays it on the web; here the row\'s actions have a column of their own, so the summary takes its whole line (a percent less a length has no terminal form)',
  },
  {
    cls: 'kit/pickers/ModelChooser.module.css#cardSetup',
    prop: 'grid-column',
    web: '3',
    term: 'auto',
    why: 'a provider card\'s Set up button follows its name in the card\'s first row, where the terminal\'s rows of three tracks put it anyway (a placed column has no flex form)',
  },
  {
    cls: 'kit/pickers/ModelChooser.module.css#cardSetup',
    prop: 'grid-row',
    web: '1 / 3',
    term: 'auto',
    why: 'the Set up button stays in the card\'s first row: the web spans it beside the name and the facts, which a terminal row of three tracks cannot',
  },
  {
    cls: 'kit/pickers/ModelChooser.module.css#cardFacts',
    prop: 'grid-column',
    web: '2 / 4',
    term: '1 / -1',
    why: 'a provider card\'s facts ("2 models · Included with Hoody") take a row of their own under its name: in the rows of three tracks they fell into the 3-cell mark column and broke after every third letter',
  },
  {
    cls: 'kit/purchase/Purchase.module.css#item',
    prop: 'padding',
    web: 'var(--sp-4)',
    term: '0 var(--sp-4)',
    why: 'one blank row between the parts of a purchase: the web\'s 16px inside the plate and the gap around it made two, and at 80x24 what the wallet is short by fell below the first screen',
  },
  {
    cls: 'kit/purchase/Purchase.module.css#pay',
    prop: 'padding',
    web: 'var(--sp-4)',
    term: '0 var(--sp-4)',
    why: 'one blank row above and below the price, as for what is bought',
  },
  {
    cls: 'kit/purchase/Purchase.module.css#lines',
    prop: 'padding-block-start',
    web: 'var(--sp-3)',
    term: '0',
    why: 'one blank row between the price and the wallet: the 12px on each side of the web\'s rule are a row each here, and the rule itself is not drawn',
  },
  {
    cls: 'pages/vms/parts/Vm.module.css#faultEnd',
    prop: 'padding-block-start',
    web: 'var(--sp-6)',
    term: 'var(--sp-4)',
    why: 'a field\'s label is one row here: the web\'s 24px are two, and "Remove port" stood a row below the fields it belongs to',
  },
];

const norm = (v: string): string => v.replace(/\s+/g, ' ').trim();

/** The terminal's value for a base-rule declaration, or undefined (no row, or the row is stale: the web value moved). */
export function termDecl(cls: string, prop: string, webValue: string, rows: readonly TermDecl[] = TERM_DECLS): string | undefined {
  const row = rows.find((r) => r.cls === cls && r.prop === prop);
  return row && norm(row.web) === norm(webValue) ? row.term : undefined;
}
