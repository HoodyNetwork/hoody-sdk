// This page's spacing is its own padding or its parent's gap, never a margin (layout.cssMargin).
// Formatting-tolerant: declarations are parsed.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = ['parts/Learn.module.css'];

/** Every rule as [selector list, declarations]; nested at-rules contribute their inner rules. */
function rules(css: string): [string[], Map<string, string>][] {
  const out: [string[], Map<string, string>][] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1]!.trim();
    if (sel.startsWith('@')) continue;
    const decls = new Map<string, string>();
    for (const d of m[2]!.split(';')) {
      const i = d.indexOf(':');
      if (i > 0) decls.set(d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' '));
    }
    out.push([sel.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls]);
  }
  return out;
}

describe('notifications CSS: padding or gap, not margin', () => {
  it('has no non-zero margin', () => {
    for (const f of FILES)
      for (const [sels, d] of rules(read(f)))
        for (const [p, v] of d)
          if (/^margin/.test(p)) expect(v.split(' ').every((x) => x === '0' || x === 'auto'), `${f} ${sels.join(', ')} ${p}: ${v}`).toBe(true);
  });

  // The kinds list's groups are kit SettingGroups now (their spacing is the kit's): no page group rule is left to pin.
  it('draws no group of its own for the kinds list', () => {
    expect(rules(read('parts/Learn.module.css')).some(([sels]) => sels.some((x) => /^\.(group|groupTitle|items)\b/.test(x)))).toBe(false);
  });
});

describe('the rows over the days: one column for the button, one for the time, one for the dots', () => {
  const top = rules(read('parts/NeedsFirst.module.css'));
  const last = (sel: string, prop: string) => top.filter(([sels]) => sels.includes(sel)).map(([, d]) => d.get(prop)).filter(Boolean).at(-1);
  it('side by side each part names its own column, so a part that is missing moves no other', () => {
    expect([last('.act', 'grid-column'), last('.end', 'grid-column'), last('.menu', 'grid-column')]).toEqual(['3', '4', '5']);
  });
  it('with little room the button ends where the time does, beside the title and under the words, and the dots stand beside both lines', () => {
    expect(last('.beside > .act', 'grid-column')).toBe('3');
    for (const sel of ['.below > .act', '.tight > .line']) expect(last(sel, 'grid-column')).toBe('2 / 4');
    expect(last('.below > .act', 'justify-self')).toBe('end');
    expect(last('.tight > .menu', 'grid-column')).toBe('4');
    expect(last('.tight > .menu', 'grid-row')).toBe('1 / 3');
  });
  it('a title in the pane takes the lines it needs, and a name without a space breaks', () => {
    for (const [file, sel] of [['parts/Desk.module.css', '.joined .pane header h2'], ['parts/NeedsFirst.module.css', ':root[data-hx-look] .open header h2']] as const) {
      const title = rules(read(file)).find(([sels]) => sels.includes(sel))?.[1];
      expect([title?.get('white-space'), title?.get('overflow-wrap'), title?.get('overflow')], sel).toEqual(['normal', 'anywhere', 'visible']);
    }
  });
  it('with little room a title that does not fit takes a second line, two at most', () => {
    expect([last('.wraps > .top > .head', '-webkit-line-clamp'), last('.wraps > .top > .head', 'white-space')]).toEqual(['2', 'normal']);
  });
});

describe('the one frame: how wide the list and the pane are', () => {
  const desk = rules(read('parts/Desk.module.css'));
  const inbox = read('parts/Inbox.tsx');
  const px = (name: string) => Number(new RegExp(`const ${name} = (\\d+);`).exec(inbox)?.[1]);
  const rest = desk.map(([, d]) => d.get('--pane-rest')).find(Boolean) ?? '';
  const [least = NaN, half = NaN, list = NaN] = (/^max\((\d+)px, min\((\d+)%, 100% - (\d+)px\)\)$/.exec(rest) ?? []).slice(1).map(Number);
  /** What a page of this width leaves for the frame, in a window with a menu of `menu` px: the page's edges and the room of a scroll bar go. */
  const frameOf = (page: number, menu = 96) => page - menu - 48 - 7;
  const paneOf = (frame: number) => Math.max(least, Math.min((frame * half) / 100, frame - list));
  const listOf = (frame: number) => frame - 1 - paneOf(frame);
  /** What "Notice about one of your servers" needs with its whole button beside it: sign 76, title 259, button 152, time's gap and dots 84. */
  const ROW = 571;

  it.each([[1070, 96], [1070, 72], [1100, 96], [1200, 96], [1300, 96]])('a page of %d px with a menu of %d: the list has most of it, and a title stands beside its button', (page, menu) => {
    const frame = frameOf(page, menu);
    expect(listOf(frame) / frame).toBeGreaterThanOrEqual(0.56);
    expect(listOf(frame)).toBeGreaterThanOrEqual(ROW + 20);
  });
  it('where the two begin to stand beside each other the row has that room already', () => {
    expect(listOf(px('BOTH_MIN_PX') - 48)).toBeGreaterThanOrEqual(ROW);
  });
  it('at 1440 px the list is as it was chosen, and over 1700 px it has half at most', () => {
    expect([listOf(frameOf(1440)), paneOf(frameOf(1440))]).toEqual([728, 560]);
    for (const page of [1700, 1920, 2560]) expect(listOf(frameOf(page)) / frameOf(page)).toBeLessThanOrEqual(0.5);
  });
  it('what the person moved the line by is added to that, from the width the kit keeps', () => {
    const columns = desk.map(([, d]) => d.get('grid-template-columns')).find((x) => x?.includes('--ld-insp-w'));
    expect(columns).toContain(`calc(var(--pane-rest) + var(--ld-insp-w) - ${px('PANE_PX')}px)`);
  });
});

describe('the rows: what may be cut', () => {
  const desk = rules(read('parts/Desk.module.css'));
  const rule = (sel: string) => new Map(desk.filter(([sels]) => sels.includes(sel)).flatMap(([, d]) => [...d]));
  it('a title and the words of the second line are cut on the element that has their own direction', () => {
    for (const sel of ['.rows.rows.rows [data-message-title] > bdi', '.line > .what']) expect(rule(sel).get('text-overflow'), sel).toBe('ellipsis');
  });
  it('an address is never cut: the words before it take the whole shortage', () => {
    expect([rule('.line > .where').get('overflow'), rule('.line > .where').get('max-inline-size'), rule('.line > .what').get('flex')]).toEqual([undefined, undefined, '0 1000000 auto']);
  });
});

describe('Inbox CSS: the unread dot is the kit message row', () => {
  const inbox = rules(read('parts/Inbox.module.css'));
  it('the cards over the feed sit 12 px above the table (padding, not a margin)', () => {
    expect(inbox.find(([sels]) => sels.includes('.cardsRow'))?.[1].get('padding-block-end')).toBe('var(--sp-3)');
    expect(read('parts/noticeBits.tsx')).toMatch(/return <div className=\{s\.cardsRow\}>\{cards\}<\/div>;/);
  });
  it('the tip under the list sits 8 px below the table (padding, not a margin), and a dismissed tip leaves no gap', () => {
    expect(inbox.find(([sels]) => sels.includes('.hintRow'))?.[1].get('padding-block-start')).toBe('var(--sp-2)');
    expect(inbox.find(([sels]) => sels.includes('.hintRow:empty'))?.[1].get('display')).toBe('none');
    // The row's div is written once, in parts/noticeBits.tsx (hintRow, styled by Inbox.module.css; its terminal twin
    // draws its own); the Inbox hands it the tip.
    const bits = read('parts/noticeBits.tsx');
    expect(bits).toMatch(/import s from '\.\/Inbox\.module\.css';/);
    expect(bits).toMatch(/return <div className=\{s\.hintRow\}>\{hint\}<\/div>;/);
    expect(read('parts/Inbox.tsx')).toMatch(/hintRow\(<NotifyHint kind="inbox" \/>\)/);
  });
  it('draws no dot of its own', () => {
    expect(inbox.some(([sels]) => sels.some((s) => /\.dot\b/.test(s)))).toBe(false);
  });
  it('draws no severity colour of its own: the sign says the kind', () => {
    expect(inbox.some(([sels]) => sels.some((x) => /\.sev[A-Z]|\.readSev/.test(x)))).toBe(false);
    // The row's sign is the notice's kind, one of our drawn signs, and its name is read out.
    expect(read('parts/Inbox.tsx')).toMatch(/return kindMark\(SIGN\[kind\], t\(`kind\.\$\{kind\}`\)\);/);
    expect(read('parts/noticeBits.tsx')).toMatch(/return <><PixelSign name=\{sign\} size=\{20\} \/>\{label && <SrOnly>\{label\}<\/SrOnly>\}<\/>;/);
  });
  it('bold and quiet titles are the kit message row’s, none of its own', () => {
    expect(inbox.some(([sels]) => sels.some((x) => /[uU]nread|\.read/.test(x)))).toBe(false);
  });
});
