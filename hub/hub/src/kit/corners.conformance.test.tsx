// The corner rule, one for every look (tokens.css "corner roles"). A content container (a card, a frame, a plate, a
// setting group) takes the look's container radius, --r-card; a window --window-radius; a menu, a popover and a
// choice tile --r-2; a field, an ordinary button, a chip --r-1; an accent action (the primary button, the floating
// action, the sidebar's current row) --r-action. Only an OUTERMOST card is cut: a nested card never gets the cut, and
// keeps its radius. A record card of a card table is outermost, whatever box holds the table. In a look that rounds its
// cards a plain CutFrame is a card like any other: the look's radius and cut, and a card scope for what it holds; in a
// square look (the default, Console, Swiss) it is cut wherever it sits and passes its scope through, as it always did
// (the default look stays as it was). Inner surfaces inset in another (a
// selected segment, a switch thumb) take the outer radius less the inset. Look sheets give values only.
import { act, render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './data/DataTable';
import { CardEdge, CardScope, CardScopeReset, useCardCut } from './layouts/CardEdge';
import { lookFrameCut } from './layouts/cardScope';
import { CutFrame, cutFramePath } from './layouts/CutFrame';

vi.mock('./nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

const SRC = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every innermost rule of a stylesheet: its selector (whitespace collapsed) and its declarations. */
function rules(css: string): Array<{ sel: string; body: string }> {
  const out: Array<{ sel: string; body: string }> = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) out.push({ sel: m[1]!.trim().replace(/\s+/g, ' '), body: m[2]! });
  return out;
}
/** The declarations of the rule with exactly this selector (the first one), or undefined. */
const ruleOf = (file: string, sel: string) => rules(read(file)).find((r) => r.sel === sel)?.body;
const decl = (body: string | undefined, prop: string) => new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);`).exec(body ?? '')?.[1]?.trim();
/** As ruleOf, but only among the rules inside the stylesheet's first `@media <query>` block. */
function mediaRuleOf(file: string, query: string, sel: string): string | undefined {
  const css = read(file);
  const at = css.indexOf(`@media ${query} {`);
  if (at < 0) return undefined;
  const open = css.indexOf('{', at);
  let depth = 0;
  let end = open;
  for (; end < css.length; end++) if (css[end] === '{') depth++; else if (css[end] === '}' && --depth === 0) break;
  return rules(css.slice(open + 1, end)).find((r) => r.sel === sel)?.body;
}

let fire: Array<() => void> = [];
function sized(w: number, h: number) {
  fire = [];
  vi.stubGlobal('ResizeObserver', class {
    private cb: (e: unknown[]) => void;
    constructor(cb: (e: unknown[]) => void) {
      this.cb = cb;
    }
    observe() {
      fire.push(() => this.cb([]));
    }
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => w);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => h);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A look's corner as the page's style resolves it on a frame: its card cut and the radius --r-card rounds it by. */
/** A look's corner tokens on one element: its card cut and container radius, and the border radius the shared rule
 *  would give it (no stylesheet in a test DOM). A radius of 0 is a square look (the default, Console, Swiss). */
const look = (cut: number, radius: number) => ({ '--card-cut': `${cut}px`, '--r-card': `${radius}px`, borderTopLeftRadius: `${radius}px` }) as React.CSSProperties;
const frameOf = (label: string) => screen.getByLabelText(label);
const pathOf = (el: Element) => el.querySelector(':scope > svg[data-cut-edge] path')?.getAttribute('d');

/** Reports whether the card scope it sits in would cut a card (useCardCut). */
function Probe({ id }: { id: string }) {
  const cut = useCardCut();
  return <span data-testid={id} data-would-cut={'data-card-cut' in cut ? 'yes' : 'no'} />;
}

describe('a plain CutFrame takes the look corner, as a kit card does', () => {
  it('the default look: the kit cut, square, byte for byte as it always drew', () => {
    sized(420, 300);
    render(<CutFrame aria-label="f">x</CutFrame>);
    const f = frameOf('f');
    expect(f.style.getPropertyValue('--cut')).toBe('16px');
    expect(f.hasAttribute('data-frame-cut')).toBe(true);
    expect(pathOf(f)).toBe(cutFramePath(420, 300, 16));
    expect(cutFramePath(420, 300, 16, 0)).toBe(cutFramePath(420, 300, 16));
  });
  it('a rounded look that cuts (Paper, Aurora): three arcs and the slant at the frame cut', () => {
    sized(420, 300);
    render(
      <CutFrame aria-label="f" style={look(16, 12)}>
        x
      </CutFrame>,
    );
    const f = frameOf('f');
    expect(f.hasAttribute('data-frame-cut')).toBe(true);
    expect(pathOf(f)).toBe(cutFramePath(420, 300, 16, 12));
  });
  it('a rounded look that cuts no card (Studio, Fresh): four arcs, no slant, no square corner left', () => {
    sized(420, 300);
    render(
      <CutFrame aria-label="f" cut={24} style={look(0, 20)}>
        x
      </CutFrame>,
    );
    const f = frameOf('f');
    expect(f.style.getPropertyValue('--cut')).toBe('0px');
    expect(f.hasAttribute('data-frame-cut')).toBe(false);
    expect(pathOf(f)).toBe(cutFramePath(420, 300, 0, 20));
    expect(pathOf(f)).not.toMatch(/L/);
  });
  it("a sized frame keeps its size against the look's cut: its own size times the look cut over the kit's 16", () => {
    expect(lookFrameCut(16, 16)).toBe(16);
    expect(lookFrameCut(24, 16)).toBe(24);
    expect(lookFrameCut(18, 16)).toBe(18);
    expect(lookFrameCut(16, 8)).toBe(8);
    expect(lookFrameCut(24, 8)).toBe(12);
    expect(lookFrameCut(24, 0)).toBe(0);
    expect(lookFrameCut(0, 16)).toBe(0);
    sized(420, 300);
    render(
      <CutFrame aria-label="f" cut={24} style={look(8, 0)}>
        x
      </CutFrame>,
    );
    expect(frameOf('f').style.getPropertyValue('--cut')).toBe('12px');
    expect(pathOf(frameOf('f'))).toBe(cutFramePath(420, 300, 12));
  });
  it('a CutFrame and a kit card draw the same outline for the same size, radius and cut', () => {
    sized(300, 200);
    const { container } = render(
      <>
        <CutFrame aria-label="f" style={look(16, 12)}>
          x
        </CutFrame>
        <div data-testid="card" style={look(16, 12)}>
          <CardEdge />
        </div>
      </>,
    );
    act(() => fire.forEach((f) => f()));
    const card = container.querySelector('[data-testid="card"] path')?.getAttribute('d');
    expect(card).toBe(cutFramePath(300, 200, 16, 12));
    expect(pathOf(frameOf('f'))).toBe(card);
  });
  it('the frame rounds by --r-card, square under its slant, and clips with the look (CutFrame.module.css)', () => {
    const css = 'kit/layouts/CutFrame.module.css';
    // Weightless (:where), so a caller's own class on the frame or its inner box wins in any stylesheet order.
    expect(decl(ruleOf(css, ':where(.plain)'), 'border-radius')).toBe('var(--r-card)');
    expect(decl(ruleOf(css, ':where(.plain > .inner)'), 'border-radius')).toBe('var(--r-card)');
    expect(decl(ruleOf(css, ':where(.plain > .inner)'), 'overflow')).toBe('var(--card-clip)');
    expect(decl(ruleOf(css, ':where(.plain[data-frame-cut] > .inner)'), 'border-bottom-right-radius')).toBe('0');
    // A ticket keeps its own outline (notches, tear line, stack) in every look: the corner rule is the plain frame's.
    expect(decl(ruleOf(css, '.frame'), 'border-radius')).toBeUndefined();
    expect(decl(ruleOf(css, '.inner'), 'border-radius')).toBeUndefined();
  });
});

describe('a nested card never gets the cut, and keeps its radius', () => {
  it('a rounded look: a CutFrame inside a card scope has no cut, and the look radius stays', () => {
    sized(420, 300);
    render(
      <CardScope>
        <CutFrame aria-label="cuts" style={look(16, 12)}>
          x
        </CutFrame>
        <CutFrame aria-label="round" cut={24} style={look(0, 20)}>
          y
        </CutFrame>
      </CardScope>,
    );
    for (const label of ['cuts', 'round']) {
      expect(frameOf(label).style.getPropertyValue('--cut'), label).toBe('0px');
      expect(frameOf(label).hasAttribute('data-frame-cut'), label).toBe(false);
    }
    expect(pathOf(frameOf('cuts'))).toBe(cutFramePath(420, 300, 0, 12));
    expect(pathOf(frameOf('round'))).toBe(cutFramePath(420, 300, 0, 20));
  });
  it('a square look (the default, Console, Swiss): a CutFrame is cut wherever it sits, as it always was', () => {
    // The settings drawer's summary plate (PanelSummary in a drawer's sections, a card scope) keeps its cut.
    sized(420, 300);
    render(
      <>
        <CardScope panelSections>
          <CutFrame aria-label="drawer plate">x</CutFrame>
        </CardScope>
        <CardScope>
          <CutFrame aria-label="in a card" cut={24} style={look(16, 0)}>
            y
          </CutFrame>
        </CardScope>
      </>,
    );
    expect(frameOf('drawer plate').style.getPropertyValue('--cut')).toBe('16px');
    expect(frameOf('drawer plate').hasAttribute('data-frame-cut')).toBe(true);
    expect(pathOf(frameOf('drawer plate'))).toBe(cutFramePath(420, 300, 16));
    expect(frameOf('in a card').style.getPropertyValue('--cut')).toBe('24px');
    expect(pathOf(frameOf('in a card'))).toBe(cutFramePath(420, 300, 24));
  });
  it('a rounded look: a CutFrame is a card scope, so a card inside it is nested; an overlay inside it starts a new surface', () => {
    render(
      <>
        <Probe id="page" />
        <CutFrame aria-label="f" style={look(16, 12)}>
          <Probe id="inFrame" />
          <CutFrame aria-label="inner" style={look(16, 12)}>
            <Probe id="inInner" />
          </CutFrame>
          <CardScopeReset>
            <Probe id="inOverlay" />
          </CardScopeReset>
        </CutFrame>
      </>,
    );
    expect(screen.getByTestId('page').dataset.wouldCut).toBe('yes');
    expect(screen.getByTestId('inFrame').dataset.wouldCut).toBe('no');
    expect(screen.getByTestId('inInner').dataset.wouldCut).toBe('no');
    expect(screen.getByTestId('inOverlay').dataset.wouldCut).toBe('yes');
    expect(frameOf('f').hasAttribute('data-frame-cut')).toBe(true);
    expect(frameOf('inner').hasAttribute('data-frame-cut')).toBe(false);
  });
  it('a square look: a CutFrame passes the scope it sits in through, untouched, as it always did', () => {
    render(
      <>
        <CutFrame aria-label="on the page">
          <Probe id="inPageFrame" />
          <CutFrame aria-label="inner">
            <Probe id="inInner" />
          </CutFrame>
        </CutFrame>
        <CardScope>
          <CutFrame aria-label="in a card">
            <Probe id="inCardFrame" />
          </CutFrame>
        </CardScope>
      </>,
    );
    expect(screen.getByTestId('inPageFrame').dataset.wouldCut).toBe('yes');
    expect(screen.getByTestId('inInner').dataset.wouldCut).toBe('yes');
    expect(screen.getByTestId('inCardFrame').dataset.wouldCut).toBe('no');
    for (const label of ['on the page', 'inner', 'in a card']) expect(frameOf(label).hasAttribute('data-frame-cut'), label).toBe(true);
  });
  it("a card table's record card is outermost, as a native card row is, whatever box holds the table", () => {
    interface Row {
      id: string;
      name: string;
    }
    const col = createColumnHelper<Row>();
    const table = (
      <DataTable<Row>
        label="Things"
        data={[{ id: 'a', name: 'alpha' }]}
        columns={[col.accessor('name', { header: 'Name', meta: { pinned: true } })]}
        getRowId={(r) => r.id}
        presentation="cards"
        cardRender={(r) => (
          <CutFrame aria-label={`record ${r.name}`} style={look(16, 12)}>
            <Probe id={`in-${r.name}`} />
          </CutFrame>
        )}
      />
    );
    render(<CardScope>{table}</CardScope>);
    expect(frameOf('record alpha').hasAttribute('data-frame-cut')).toBe(true);
    // Inside the record (a rounded look) it is a card scope again: a card in a record card is nested.
    expect(screen.getByTestId('in-alpha').dataset.wouldCut).toBe('no');
    // The table itself, in the card scope, is not cut (no independent outer cut in a card).
    expect(document.querySelector('[data-table-cut]')).toBeNull();
  });
  it("a page's own card row paints no kit fill in any state: its reset comes after the native hover and selected fills", () => {
    const all = rules(read('kit/data/DataTable.module.css'));
    const at = (sel: string) => all.findIndex((r) => r.sel === sel);
    const reset = at('.cardsCustom .tr, .cardsCustom .tr:hover, .cardsCustom .selected, .cardsCustom .active');
    const fills = [at('.cards .tr:hover'), at('.cards .selected, .cards .active')];
    expect(Math.min(...fills)).toBeGreaterThanOrEqual(0);
    expect(reset).toBeGreaterThan(Math.max(...fills));
    expect(decl(all[reset]?.body, 'background')).toBe('transparent');
    expect(decl(all[reset]?.body, 'border-radius')).toBe('var(--r-card)');
  });
});

/** Every border radius in the app's stylesheets that reads --r-0, by file and selector. */
function r0Readers(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.css')) {
        const file = relative(SRC, p);
        if (file === 'kit/tokens.css' || file.startsWith('kit/themes/')) continue;
        for (const r of rules(read(file))) {
          if (/(?:^|;|\s)border(?:-[a-z-]+)?-radius\s*:[^;]*var\(--r-0\)/.test(r.body)) out.push(`${file} ${r.sel}`);
        }
      }
    }
  };
  walk(SRC);
  return out.sort();
}

describe('every surface reads the corner of its role', () => {
  it('no container or control reads --r-0: only marks and the scrollbar, each named here with its reason', () => {
    // --r-0 is the look's raw small corner. A container reads --r-card (a look may round its panels apart from it:
    // Fresh), an accent action --r-action, an inset thumb the outer radius less its inset. What still reads it is a
    // mark (an emblem, a dot, a letter tile) or the scrollbar, whose shape is the look's own, not a role's.
    expect(r0Readers()).toEqual(
      [
        'ask/Ask.module.css .emblem', // the assistant's emblem tile: a mark
        'kit/agent/SentMessage.module.css .authorMark', // a message author's letter tile: a mark
        'kit/agent/SessionView.module.css .workMark', // the work line's tile: a mark
        // The step trail's head row: a pressable row over the list under it (a disclosure), not a container on its own.
        'kit/agent/StepTrail.module.css .trailHead .trailRow',
        'kit/base.css ::-webkit-scrollbar-thumb', // the scrollbar thumb: the look's own small corner
        // Forced colours: a table frame's plain system border rounds by the look's own corner, never a card radius
        // set apart from it (CardEdge.module.css; cardedge.look-corner.test.tsx).
        'kit/layouts/CardEdge.module.css :global([data-table-cut][data-table-cut])',
        // Precise: the one corner of a small window that is cut like the main button; its paper is drawn by a gradient, so the
        // box itself has the look's own small corner there. Its other three corners keep the window's role.
        'kit/skins.css :root[data-hx-skin="precise"] [data-window-frame="popup"]',
        'shell/AskDock.module.css .realmDot', // a realm's colour dot: a mark
        'shell/RenameRealms.module.css .dot', // a realm's colour dot: a mark
        'shell/Switchers.module.css .realmDot', // a realm's colour dot: a mark
      ].sort(),
    );
  });
  it('content containers take --r-card, cut or not', () => {
    const containers: Array<[string, string]> = [
      ['kit/layouts/CutFrame.module.css', ':where(.plain)'],
      ['kit/layouts/HeaderReadout.module.css', '.plate'],
      ['kit/layouts/HeaderReadout.module.css', '.tone_warn:not(.failed):has(.note)'],
      ['kit/data/Display.module.css', '.ss'],
      ['kit/data/Display.module.css', '.stat'],
      ['kit/data/ActionCards.module.css', '.card'],
      ['kit/data/LinkRows.module.css', '.list'],
      ['kit/data/Display.module.css', '.bubble'],
      ['kit/data/Ledger.module.css', '.strip'],
      ['kit/layouts/Layouts.module.css', '.tileFill'],
      ['kit/states/PanelSummary.module.css', '.note'],
      ['kit/states/States.module.css', '.sk_cards .skRow'],
      ['kit/data/DataTable.module.css', '.cards .tr'],
      ['kit/states/Band.module.css', '.band'],
      ['kit/states/States.module.css', '.card'],
      ['kit/states/States.module.css', '.outcome'],
      ['kit/states/Verdict.module.css', '.tone_calm'],
      ['kit/forms/SettingGroup.module.css', '.group'],
      ['kit/forms/Outcome.module.css', '.block'],
      ['kit/pickers/PickCard.module.css', '.card'],
      ['kit/agent/Conversation.module.css', '.card'],
      ['kit/agent/Conversation.module.css', '.prose .codeWrap'],
      ['kit/agent/NeedsBar.module.css', '.bar'],
      ['kit/agent/SessionView.module.css', '.user'],
      ['kit/agent/SessionView.module.css', '.work'],
      ['ask/Ask.module.css', '.user'],
    ];
    for (const [file, sel] of containers) expect(decl(ruleOf(file, sel), 'border-radius'), `${file} ${sel}`).toBe('var(--r-card)');
    // The sidebar group does not clip (a focus ring and the rule above it stand outside): what paints to its edge, its
    // heading, rounds inside the corner, the corner less the line.
    const inner = 'max(0px, var(--r-card) - var(--bw))';
    // The sidebar group's inner corner is a registered length, so the default look's unitless 0 resolves to 0px and the
    // rows' max() stays valid (an invalid max() would drop a row's own corner).
    const machine = ruleOf('shell/Sidebar.module.css', '.machine');
    expect(decl(machine, 'overflow')).toBeUndefined();
    // The group is a container too, under its own token (--r-card unless a look draws it without a frame).
    expect(decl(/(?:^|})\s*:root\s*\{([^}]*)\}/.exec(read('kit/tokens.css'))?.[1] ?? '', '--nav-group-r')).toBe('var(--r-card)');
    expect(decl(machine, 'border-radius')).toBe('var(--nav-group-r)');
    expect(decl(machine, '--nav-in-r')).toBe(inner.replace('--r-card', '--nav-group-r'));
    expect(decl(ruleOf('shell/Sidebar.module.css', '@property --nav-in-r'), 'syntax')).toBe("'<length>'");
    expect(decl(ruleOf('shell/Sidebar.module.css', '.sidebar:not(.rail) .machine .groupSwitch'), 'border-start-end-radius')).toBe('var(--nav-in-r)');
    // The list clips the current row's rail and cut at the group's round bottom corners; the bottom row's own corners
    // (its fills and focus ring) take that corner, never less than their own.
    const list = ruleOf('shell/Sidebar.module.css', '.sidebar:not(.rail) .machine .list');
    expect(decl(list, 'border-end-end-radius')).toBe('var(--nav-in-r)');
    expect(decl(list, 'overflow')).toBe('var(--card-clip)');
    const bottom = ruleOf('shell/Sidebar.module.css', '.sidebar:not(.rail) .machine .list > li:last-child');
    expect([decl(bottom, '--nav-row-bottom'), decl(bottom, '--nav-row-ees'), decl(bottom, '--nav-row-eee')]).toEqual(['1', 'var(--nav-in-r)', 'var(--nav-in-r)']);
    // The drawer's two columns: the bottom row is the last option at its side and, with an even count, the one before.
    expect(decl(ruleOf('shell/Sidebar.module.css', '.drawer .machine .list > li:last-child:nth-child(odd)'), '--nav-row-eee')).toBe('0px');
    expect(decl(ruleOf('shell/Sidebar.module.css', '.drawer .machine .list > li:last-child:nth-child(even)'), '--nav-row-ees')).toBe('0px');
    const before = ruleOf('shell/Sidebar.module.css', '.drawer .machine .list > li:nth-last-child(2):nth-child(odd)');
    expect([decl(before, '--nav-row-bottom'), decl(before, '--nav-row-ees')]).toEqual(['1', 'var(--nav-in-r)']);
    // A row's own corner is registered too. In the bottom row it is never deeper than the row (--nav-own-fit), each
    // bottom corner is the larger of it and the group's, and each top corner gives way to the bottom one below it, on
    // both sides, so a short row is never scaled down below the list's clip (a browser shrinks every corner when one
    // side overruns; Aurora: 16 px over 17 px on a 32 px row). Elsewhere (no flag) the added own corner lifts the top's
    // limit, so a row keeps its own corner on all four, even one deeper than the row (a pill).
    const row = ruleOf('shell/Sidebar.module.css', '.item');
    const lift = '(1 - var(--nav-row-bottom, 0)) * var(--nav-own-r)';
    const room = (side: 'ees' | 'eee') => `min(var(--nav-own-r), ${lift} + max(0px, var(--nav-item-h) - max(var(--nav-own-fit), var(--nav-row-${side}, 0px))))`;
    const low = (side: 'ees' | 'eee') => `max(var(--nav-own-fit), var(--nav-row-${side}, 0px))`;
    expect(decl(row, '--nav-own-r')).toBe('var(--r-1)');
    expect(decl(row, '--nav-own-fit')).toBe('calc(var(--nav-own-r) - var(--nav-row-bottom, 0) * max(0px, var(--nav-own-r) - var(--nav-item-h)))');
    expect(decl(row, 'border-end-start-radius')).toBe(low('ees'));
    expect(decl(row, 'border-end-end-radius')).toBe(low('eee'));
    expect(decl(row, 'border-start-start-radius')).toBe(room('ees'));
    expect(decl(row, 'border-start-end-radius')).toBe(room('eee'));
    // An accent row: its cut corner is square outside the bottom row, so its top-end corner gives way to the group's
    // corner only; in forced colours (no cut) the cut corner rounds again and the top-end corner gives way as a row's.
    const accent = ruleOf('shell/Sidebar.module.css', '.current, .upgrade');
    expect(decl(accent, '--nav-own-r')).toBe('var(--r-action)');
    expect(decl(accent, 'border-start-start-radius')).toBe(room('ees'));
    expect(decl(accent, 'border-start-end-radius')).toBe(`min(var(--nav-own-r), ${lift} + max(0px, var(--nav-item-h) - var(--nav-row-eee, 0px)))`);
    expect(decl(accent, 'border-end-start-radius')).toBe(low('ees'));
    const forcedAccent = mediaRuleOf('shell/Sidebar.module.css', '(forced-colors: active)', '.current, .upgrade');
    expect(decl(forcedAccent, 'border-start-end-radius')).toBe(room('eee'));
    expect(decl(forcedAccent, 'border-end-end-radius')).toBe(low('eee'));
    for (const [file, p] of [['shell/Sidebar.module.css', '--nav-in-r'], ['shell/Sidebar.module.css', '--nav-own-r']] as const) {
      const reg = ruleOf(file, `@property ${p}`);
      // A row's own corner is set on each row and inherits nothing; the containers' lengths reach their rows.
      expect([decl(reg, 'syntax'), decl(reg, 'inherits'), decl(reg, 'initial-value')], p).toEqual(["'<length>'", p === '--nav-own-r' ? 'false' : 'true', '0']);
    }
  });
  it('floating shells take --r-2, and a window its own radius', () => {
    const shells: Array<[string, string]> = [
      ['kit/overlays/Popover.module.css', '.popover'],
      ['kit/overlays/InfoTip.module.css', '.pop'],
      ['kit/overlays/HoverCard.module.css', '.pop'],
      ['kit/qr/Qr.module.css', '.popover'],
      ['shell/Switchers.module.css', '.popover'],
    ];
    for (const [file, sel] of shells) expect(decl(ruleOf(file, sel), 'border-radius'), `${file} ${sel}`).toBe('var(--r-2)');
    // A menu is cut to an outline, so that a look can draw another one; unless it does, the outline is round by --r-2.
    const root = /(?:^|})\s*:root\s*\{([^}]*)\}/.exec(read('kit/tokens.css'))?.[1] ?? '';
    expect(decl(root, '--shape-pop')).toBe('inset(0 round var(--r-2))');
    // The lists of a message box ("/", "@") name the outline; the frame they share (BoxList) is cut to it.
    for (const file of ['kit/overlays/Menu.module.css', 'kit/agent/SlashMenu.module.css', 'kit/mention/mention.module.css'])
      expect(rules(read(file)).some((r) => decl(r.body, '--menu-steps') === 'var(--shape-pop)'), file).toBe(true);
    for (const file of ['kit/overlays/Menu.module.css', 'kit/overlays/BoxList.module.css'])
      expect(decl(ruleOf(file, '.frame, .inside'), 'clip-path'), file).toBe('var(--menu-steps)');
    // Square where a skin names nothing (windowStyle.css); its head and foot follow it (popsurfaces.test.ts).
    expect(decl(ruleOf('kit/overlays/Dialog.module.css', '.modal'), 'border-radius')).toBe('var(--window-radius)');
  });
  it('accent actions take --r-action, and --r-action-end at the corner their slant cuts (square, unless a look draws no cut)', () => {
    const root = /(?:^|})\s*:root\s*\{([^}]*)\}/.exec(read('kit/tokens.css'))?.[1] ?? '';
    expect([decl(root, '--action-cut'), decl(root, '--r-action-end')]).toEqual(['1', '0px']);
    const primary = ruleOf('kit/controls/Button.module.css', '.primary');
    expect(decl(primary, 'border-radius')).toBe('var(--r-action)');
    expect(decl(primary, 'border-end-end-radius')).toBe('var(--r-action-end)');
    const nav = ruleOf('shell/Sidebar.module.css', '.current, .upgrade');
    expect(decl(nav, 'border-radius')).toBe('var(--r-action)');
    // Square (0px) at the cut, except in the sidebar group's bottom row, where the group's inner corner clips it.
    expect(decl(nav, 'border-end-end-radius')).toBe('max(var(--r-action-end), var(--nav-row-eee, 0px))');
    expect(decl(ruleOf('kit/layouts/PageHeader.module.css', '.fab > button'), 'border-radius')).toBe('var(--r-action)');
    expect(decl(ruleOf('kit/layouts/PageHeader.module.css', ".fab > button[data-variant='primary']"), 'border-end-end-radius')).toBe('var(--r-action-end)');
  });
  it('an inset thumb takes the outer radius less its inset, so the two curves run together', () => {
    const seg = 'kit/controls/SegmentedControl.module.css';
    expect(decl(ruleOf(seg, '.track'), '--segment-inner-r')).toBe('max(0px, var(--tog-radius) - var(--bw) - var(--tog-pad))');
    expect(decl(ruleOf(seg, '.track'), 'border-radius')).toBe('var(--tog-radius)');
    expect(decl(ruleOf(seg, '.segment'), 'border-radius')).toBe('var(--segment-inner-r)');
    expect(decl(ruleOf(seg, '.track:not(.folder, .underline) .segment[data-selected]::before'), 'border-radius')).toBe('var(--segment-inner-r)');
    // A folder's options reach the track: the thumb's corner between options, the track's corner at its two ends.
    expect(decl(ruleOf(seg, '.folder .segment'), 'border-radius')).toBe('var(--segment-inner-r)');
    expect(decl(ruleOf(seg, '.folder .segment:not(.segment ~ .segment)'), 'border-start-start-radius')).toBe('var(--tog-flush-radius)');
    expect(decl(ruleOf(seg, '.folder .segment:not(:has(~ .segment))'), 'border-end-end-radius')).toBe('var(--tog-flush-radius)');
    expect(decl(ruleOf('kit/forms/fields.module.css', '.thumb'), 'border-radius')).toBe('max(0px, var(--switch-r, var(--r-1)) - (var(--switch-h) - var(--switch-thumb)) / 2)');
  });
});

describe('look sheets give values only', () => {
  const sheet = (look: string) => read(`kit/themes/${look}.css`);
  it('the default look: accent actions square (--r-action is --r-0), cards square and cut', () => {
    const root = /(?:^|})\s*:root\s*\{([^}]*)\}/.exec(read('kit/tokens.css'))?.[1] ?? '';
    expect(decl(root, '--r-action')).toBe('var(--r-0)');
    expect(decl(root, '--r-card')).toBe('var(--r-0)');
  });
  it('a look that rounds its containers rounds its accent actions as its controls; a square look leaves them square', () => {
    for (const look of ['paper', 'aurora', 'studio', 'fresh']) expect(sheet(look), look).toMatch(/--r-action:\s*var\(--r-1\);/);
    for (const look of ['console', 'swiss']) expect(sheet(look), look).not.toMatch(/--r-action\s*:/);
  });
  // Studio draws some parts without a box (a list on the page's own ground, a flat row, a tile), and the skins stand on
  // Studio (shell/looks.ts). These files say so by its name, with the number of such rules. That should be a token of
  // the look: a number may only go down, and no other file or look may join.
  const BY_STUDIO: Readonly<Record<string, number>> = {
    'kit/controls/ListItemButton.module.css': 1,
    'kit/controls/SideTabs.module.css': 1,
    'kit/data/ActionCards.module.css': 1,
    'kit/data/CountTiles.module.css': 1,
    'kit/data/DataTable.module.css': 5,
    'kit/data/Display.module.css': 3,
    'kit/data/LinkRows.module.css': 1,
    'kit/data/Marks.module.css': 1,
    'kit/layouts/Layouts.module.css': 1,
    'kit/layouts/ListDetailPage.module.css': 1,
    'kit/layouts/RailPane.module.css': 1,
    'kit/layouts/SectionMenu.module.css': 1,
  };
  it('no component branches on a look name for a corner, but for the counted ones of Studio', () => {
    const offenders: string[] = [];
    const studio: Record<string, number> = {};
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.css')) {
          const file = relative(SRC, p);
          if (file.startsWith('kit/themes/') || file.startsWith('kit/pro/') || ['kit/tokens.css', 'kit/looks.after.css', 'kit/skins.css'].includes(file)) continue;
          for (const r of rules(read(file))) {
            if (!/data-hx-look/.test(r.sel) || !/radius|--card-cut|--table-cut|--r-/.test(r.body)) continue;
            const names = [...r.sel.matchAll(/data-hx-look=["']?([\w-]+)/g)].map((m) => m[1]);
            if (file in BY_STUDIO && names.length > 0 && names.every((n) => n === 'studio')) studio[file] = (studio[file] ?? 0) + 1;
            else offenders.push(`${file} ${r.sel}`);
          }
        }
      }
    };
    walk(SRC);
    expect(offenders).toEqual([]);
    expect(studio).toEqual(BY_STUDIO); // fewer now? lower the number in the list
  });
});
