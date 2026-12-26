// The layout guide of the designer's prompt: what each layout part DOES, generated from
// the v3 catalogue the reader checks against (pages, views, screens, nests, templates, screen rules, routes), so a
// page the catalogue makes arrangeable reaches the model with no designer change. The contract block above it says
// what is ALLOWED; this says what each choice draws. The only hand-written words are the meaning tables below, each
// keyed by catalogue ids and held to the catalogue both ways by layoutGuide.test.ts (no id without a meaning where it
// is used, no meaning for an id that does not exist).
// No restriction lives here: the guide explains, the reader decides.
import { CURRENT, TEMPLATES, type Catalogue, type PageSpec, type ScreenSpec, type TemplateId } from '../v3/catalogue';
import { DOCK_WIDEST, LEAST_WIDTH, MAIN_LEAST, sidebarWidest } from '../v3/read';

/** What each template variant draws (kit/layouts/composed/arrangement.ts dashboardVariant, listDetailProps; Composed
 *  drawDetail), keyed "<template>.<variant>". Needed for every variant of a template some page uses. */
export const VARIANT_MEANINGS: Readonly<Record<string, string>> = {
  'dashboard.grid': 'cards flow densely, filling gaps',
  'dashboard.ordered': 'cards keep exactly the order given',
  'dashboard.centered': 'one centred column',
  'list-detail.side': 'a full-width list with the open item in an inspector beside it',
  'list-detail.fill': 'the list narrows beside a large open item',
  'table.plain': 'the table as it is',
  'detail.aside': 'the aside blocks form a facts rail beside the main column',
  'detail.plain': 'no rail: the aside blocks follow the main content',
  'settings.rail': 'the section list as a rail beside the sections',
  'settings.strip': 'the section list as a strip above the sections',
  'wizard.stepped': 'one step at a time',
  'wizard.flow': 'one column with the aside beside it',
  'canvas.one': 'one tile column',
  'canvas.two-side': 'two columns, the second narrow',
  'canvas.one-two': 'one wide tile over two',
  'canvas.grid': 'an even grid of tiles',
  'rail-pane.nav-top': 'the rail navigation under its head',
  'rail-pane.nav-bottom': 'the rail navigation at its bottom',
};

/** What the `detail` field draws on a template whose catalogue entry has `detail: true` (arrangement.ts
 *  listDetailProps). */
export const DETAIL_MEANINGS: Readonly<Record<string, string>> = {
  side: 'the open item sits beside the list',
  replace: 'the open item takes the list’s place',
};

/** When a screen is drawn: the page facts of the catalogue's screen rules (PageSpec.screens `when`). */
export const FACT_MEANINGS: Readonly<Record<string, string>> = {
  setup: 'while the account is being set up',
  empty: 'when there is nothing to list yet',
  sel: 'when an item is selected',
};

const isHand = (s: ScreenSpec | { template: string }): boolean => s.template === 'hand';
const tpl = (id: string) => TEMPLATES[id as TemplateId];

/** The templates the catalogue's pages use, in first-use order. */
export function templatesUsed(cat: Catalogue = CURRENT): TemplateId[] {
  const out: TemplateId[] = [];
  const add = (t: string) => { if (t !== 'hand' && !out.includes(t as TemplateId)) out.push(t as TemplateId); };
  for (const spec of Object.values(cat.pages)) {
    for (const screens of Object.values(spec.views)) {
      for (const s of Object.values(screens)) {
        add(s.template);
        if (!isHand(s)) for (const n of Object.values((s as { nested: Record<string, { template: string }> }).nested)) add(n.template);
      }
    }
  }
  return out;
}

function routeWords(spec: PageSpec): string {
  const r = spec.route;
  if (r === null) return '';
  const how = 'param' in r.by ? `?${r.by.param}=` : 'the path';
  return `; a link may choose the view (${how}) and wins over the theme`;
}

function screenLine(spec: PageSpec, view: string, screen: string, s: ScreenSpec): string {
  const at = `${view}/${screen}`;
  if (isHand(s)) return `    ${at}: hand-written, only "default"`;
  const nested = Object.entries((s as { nested: Record<string, { template: string }> }).nested)
    .map(([k, n]) => `nested ${k}: ${n.template === 'hand' ? 'hand-written, only "default"' : `${n.template} template`}`);
  // Which screen of the view is drawn (first rule that matches): its own cases, and "otherwise" for the catch-all.
  const rules = (spec.screens[view] ?? []).filter((r) => r.screen === screen);
  const when = rules.filter((r) => r.when !== null).map((r) => FACT_MEANINGS[r.when!] ?? r.when!);
  const always = rules.some((r) => r.when === null);
  const drawn = when.length === 0 ? (always && Object.keys(spec.views[view] ?? {}).length > 1 ? '; drawn otherwise' : '')
    : `; drawn ${when.join(' or ')}${always ? ', and otherwise' : ''}`;
  return `    ${at}: ${s.template} template${nested.length ? `, ${nested.join(', ')}` : ''}${drawn}`;
}

/** The guide's lines. Deterministic, catalogue order. */
export function layoutGuide(cat: Catalogue = CURRENT): string[] {
  const arrangeable = Object.keys(cat.pages).filter((p) => cat.pageIds.includes(p));
  const fixed = cat.pageIds.filter((p) => !arrangeable.includes(p));
  const out: string[] = [];
  out.push('Layout guide (what each layout part draws; the document above says what is allowed):');
  out.push('- layout "default" is the Full Hub’s layout and "account" follows the account’s ready-made theme; an object sets the shell, its sizes (tokens), the default density and the pages.');
  out.push('- look "account" keeps the person’s own colours, letters and shapes: change it only when the wish asks for colours, letters or shapes. {"builtin":"hoody"} replaces them with Hoody’s.');
  out.push(`- Pages you can arrange: ${arrangeable.join(', ')}. Every other page takes only "default" and keeps its own layout, while the look, the menu and the shell still change around it: ${fixed.join(', ')}.`);
  out.push('- A written page names its view and every view; a view names every screen; a screen is "default" or an object with every key: variant, detail, columns, density, slots (every slot of its template, each a list of placements) and nested (every nested screen).');
  out.push('- A placement is {"block": <id>, "size": "default" or one of that block’s sizes, "params": "default"}. The order of a list is the order on the screen; [] leaves a slot empty.');
  out.push('- "view" is the view a page opens on when its link names none.');
  out.push('Pages:');
  for (const page of arrangeable) {
    const spec = cat.pages[page]!;
    out.push(`  ${page} (opens on ${spec.defaultView}${routeWords(spec)}):`);
    for (const [view, screens] of Object.entries(spec.views)) {
      for (const [screen, s] of Object.entries(screens)) out.push(screenLine(spec, view, screen, s));
    }
  }
  out.push('Templates:');
  for (const id of templatesUsed(cat)) {
    const t = tpl(id);
    const variants = t.variants.map((v) => `${v} = ${VARIANT_MEANINGS[`${id}.${v}`]}`).join('; ');
    const extra: string[] = [];
    if (t.columns) extra.push('columns: how many cards per row');
    if (t.detail) extra.push(`detail: ${Object.entries(DETAIL_MEANINGS).map(([k, m]) => `${k} = ${m}`).join('; ')}`);
    out.push(`  ${id}: slots ${t.slots.join(', ')}. variant: ${variants}${extra.length ? `. ${extra.join('. ')}` : ''}.`);
  }
  const w = LEAST_WIDTH;
  out.push(`The page’s room (every shell keeps it): main has an "fr" column and an "fr" row of its own; no other region sits in an "auto" column beside it, and only notice, top and line in an "auto" row; the fixed sizes beside it leave main ${MAIN_LEAST.cols}px at a window of ${w.phone} (phone), ${w.tablet} (tablet), ${w.desktop} (desktop) and ${w.wide} (wide). There the sidebar (and {"token":"sidebar-w"}) counts ${sidebarWidest(w.tablet)}px on a tablet and ${sidebarWidest(w.desktop)}px on desktop and wide, and an ask "push" dock ${DOCK_WIDEST}px in a {"runtime":"dock"} column of its own: use "push" on desktop and wide only, and write the tablet tier out when desktop pushes.`);
  out.push('How to change an arrangement:');
  out.push('- Move a block: take it out of one list and put it in another slot it may use (the blocks list gives each block’s addresses and slots).');
  out.push('- Resize a block: give it one of its sizes ("default" is its usual size; in cards, "full" spans the whole row).');
  out.push('- Leave a block out: drop it from its list. A REQUIRED block is never left out: move or resize it instead.');
  out.push('- density "compact" makes lists and tables tighter; layout.density applies to every page, a screen’s density wins on that screen.');
  out.push('- "default" keeps a part as the Full Hub draws it.');
  return out;
}
