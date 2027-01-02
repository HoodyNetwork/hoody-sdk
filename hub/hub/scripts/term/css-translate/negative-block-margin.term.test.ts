// A negative block margin never reaches the terminal. On the web `margin-top: calc(-1 * var(--sp-3))` pulls a paragraph
// into the 12px gap above it; a terminal parent often draws no row there, so -1 row put the paragraph ON the previous
// line and the two texts mixed (Scripts build step: "Adds ac404tfor unknown.cities."). No row may draw over another:
// top and bottom clamp at 0. Inline (left/right) negatives keep their value: they pull into padding, not over a row.
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { buildTable, HUB_SRC } from '../css-translate';
import { translateDecls, type Scope, type SrcDecl } from './translate';

const scope = (): Scope => ({ global: () => undefined, module: () => undefined });
let order = 0;
const decls = (css: string): SrcDecl[] => css.split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
  const i = x.indexOf(':');
  return { prop: x.slice(0, i).trim(), value: x.slice(i + 1).trim(), important: false, order: order++, spec: [0, 1, 0] as [number, number, number], file: 't', line: 0 };
});
const tr = (css: string) => translateDecls(decls(css), scope());
const style = (css: string) => tr(css).style as Record<string, unknown>;
const kind = (css: string, prop: string) => [...tr(css).outcomes.values()].find((o) => o.decl.startsWith(prop + ':'))?.kind;

describe('negative block margins', () => {
  test('top and bottom clamp at 0 and are reported lossy', () => {
    expect(style('margin-top: -12px').marginTop).toBe(0);
    expect(style('margin-bottom: -16px').marginBottom).toBe(0);
    expect(style('margin-top: -48px').marginTop).toBe(0);
    expect(kind('margin-top: -12px', 'margin-top')).toBe('lossy');
    expect(kind('margin-bottom: -16px', 'margin-bottom')).toBe('lossy');
  });
  test('positive block margins and inline negatives are as before', () => {
    expect(style('margin-top: 12px').marginTop).toBe(1);
    expect(style('margin-bottom: 24px').marginBottom).toBe(2);
    expect(style('margin-left: -8px').marginLeft).toBe(-1);
    expect(style('margin-right: -4px').marginRight).toBe(-1);
    expect(kind('margin-left: -8px', 'margin-left')).toBe('translated');
  });
  test('padding is untouched', () => {
    expect(style('padding-top: 12px').paddingTop).toBe(1);
  });
});

describe('the whole tree', () => {
  // Every place a style can sit (the class, its variants, its child rules): the entry's JSON is searched whole.
  const negatives = (width: string): string[] =>
    buildTable({ width }).results.flatMap((r) => r.entries).filter((e) => /"margin(Top|Bottom)":-\d/.test(JSON.stringify(e))).map((e) => e.id);
  test('no class, at any width, carries a negative top or bottom margin', () => {
    for (const w of ['narrow', 'medium', 'wide']) expect(negatives(w)).toEqual([]);
  }, 120_000);
  // The classes that lose a pull today, by name: a new one shows here, to be looked at (does it pull into its parent's
  // gap, as Layouts .settingsWide does on the web, or onto a sibling's row?). Layouts and DataTable have terminal
  // siblings (and so has FormSection: its .docked pulls a drawer's summary plate out of the body's padding onto the
  // footer, and FormSection.term pins nothing), so only Flow .lead and launch .fade are drawn from these. The board
  // ones belong to web parts (a terminal draws BoardView.term; FrameBody's fade never shows there, it reads no size),
  // and FirstRun is the web sign-in screen
  // (standalone/entry.tsx only): touch-target pulls inside a narrow-screen media rule.
  // Pulls into the padding of the box around them, so here they keep that padding's row and cover nothing: a table that
  // ends a settings card (.settingsSectionBody) or a part (anatomy .part) and the agent panel's sticky tabs (AgentHint
  // .tabs). The agent's message field (Conversation .input) reaches into the padding of its own box. The palette's .guide is the web's
  // (a terminal draws its own command palette), and so is the panel beside a Bot's conversation (pane .inspector: Details
  // and the Feed, only drawn in a browser), which reaches out to the pane's own edges. A Bot's rows and its address (link .rows, .setup) pull into the gap under
  // their card's head, which a terminal keeps. A settings card's head band (.settingsSectionHead) fills its card's padding on
  // the web; the terminal draws that head itself (Layouts.term, TermSection).
  // The example page's grip (gallery .railGrip) takes no room of its own on the web; a terminal draws no grip, so there an empty
  // box stays above the example's slim line (the kit's own example page only, no page of the Hub).
  // Home's open computer (stage .shelf, .peek: the drawings that stand on the card's edge) is the web's; a terminal never loads it.
  // So is a draft of the Feed shown whole (Run .whole, .wholePage), from edge to edge of its drawer: the terminal's Feed only says where to open it.
  // Two of these stand on the first screen of a page in the terminal: the search line of Apps (shelf .seek) and the part under
  // the head of Billing and Plans (Showroom .sections). Both keep the rows they would pull over on the web, and cover nothing.
  // GateDock .dock, run .find, FilterWindow .phone, more .footer, canDo .title, look .phoneLead and .readings, HoverCard .head,
  // Popover .title, start .folds and .stage, place .foot, paper .number, free .under, rent .fold, Statement .top, board .rail,
  // link .card, the .desk of a Bot, browser .start, wall .line, Board .figures, PointLine .mark, files .pathScope and .where,
  // the .panel of Files, now .band and .end, Reader .arrivedHead, door .why, Bench .ask and AreaFrame .head are on no first
  // screen there; drawn in a window or a later step, they keep their row in the same way.
  test('exactly these classes carry a clamped negative block margin', () => {
    const clamped = new Set<string>();
    for (const w of ['narrow', 'medium', 'wide'])
      for (const e of buildTable({ width: w }).results.flatMap((r) => r.entries))
        if (JSON.stringify(e).includes('would draw over the neighbouring row')) clamped.add(e.id);
    expect([...clamped].sort()).toEqual([
      'kit/agent/Conversation.module.css#input',
      'kit/agent/GateDock.module.css#dock',
      'kit/chat/run/run.module.css#find',
      'kit/data/DataTable.module.css#cardBottom',
      'kit/data/FilterWindow.module.css#phone',
      'kit/forms/FormSection.module.css#docked',
      'kit/forms/more.module.css#footer',
      'kit/gallery/gallery.module.css#railGrip',
      'kit/layouts/Layouts.module.css#settingsSectionBody',
      'kit/layouts/Layouts.module.css#settingsSectionHead',
      'kit/layouts/Layouts.module.css#settingsWide',
      'kit/layouts/anatomy/anatomy.module.css#part',
      'kit/look/canDo.module.css#title',
      'kit/look/look.module.css#phoneLead',
      'kit/look/look.module.css#readings',
      'kit/overlays/HoverCard.module.css#head',
      'kit/overlays/Popover.module.css#title',
      'kit/start/start.module.css#folds',
      'kit/widgets/AgentHint.module.css#tabs',
      'pages/ai/new/start/start.module.css#stage',
      'pages/ai/place/place.module.css#foot',
      'pages/apps/launch/launch.module.css#fade',
      'pages/apps/shelf/shelf.module.css#seek',
      'pages/billing/concept/Showroom.module.css#sections',
      'pages/billing/documents/paper.module.css#number',
      'pages/billing/free/free.module.css#under',
      'pages/billing/lineup/rent.module.css#fold',
      'pages/billing/parts/Statement.module.css#top',
      'pages/board/parts/board.module.css#formFoot',
      'pages/board/parts/board.module.css#moreBelow',
      'pages/board/parts/board.module.css#rail',
      'pages/bots/parts/link.module.css#card',
      'pages/bots/parts/link.module.css#rows',
      'pages/bots/parts/link.module.css#setup',
      'pages/bots/parts/pane.module.css#inspector',
      'pages/bots/parts/place/desk.module.css#desk',
      'pages/browsers/browser.module.css#start',
      'pages/computers/parts/wall/wall.module.css#line',
      'pages/domains/parts/Board.module.css#figures',
      'pages/domains/parts/PointLine.module.css#mark',
      'pages/feed/parts/Run.module.css#whole',
      'pages/feed/parts/Run.module.css#wholePage',
      'pages/files/files.module.css#pathScope',
      'pages/files/files.module.css#where',
      'pages/files/places/desk.module.css#panel',
      'pages/home/now/now.module.css#band',
      'pages/home/now/now.module.css#end',
      'pages/home/stage/stage.module.css#peek',
      'pages/home/stage/stage.module.css#shelf',
      'pages/mail/parts/Reader.module.css#arrivedHead',
      'pages/onboarding/door/door.module.css#why',
      'pages/scripts/new/Flow.module.css#lead',
      'pages/scripts/parts/Bench.module.css#ask',
      'shell/AreaFrame.module.css#head',
      'shell/CommandPalette.module.css#guide',
      'standalone/FirstRun.module.css#labelAction',
      'standalone/FirstRun.module.css#legal',
    ]);
  }, 120_000);
  test('the Scripts build step: .lead (margin: calc(-1 * var(--sp-3)) 0 0) sits under the line before it, not on it', () => {
    expect(fs.readFileSync(path.join(HUB_SRC, 'pages/scripts/new/Flow.module.css'), 'utf8')).toMatch(/\.lead\s*\{[^}]*margin:\s*calc\(-1 \* var\(--sp-3\)\) 0 0/);
    const flow = buildTable({ width: 'narrow' }).results.find((x) => x.path === 'pages/scripts/new/Flow.module.css')!;
    const lead = flow.entries.find((e) => e.id.endsWith('#lead'))!;
    expect((lead.style as Record<string, unknown>).marginTop).toBe(0);
  }, 120_000);
});
