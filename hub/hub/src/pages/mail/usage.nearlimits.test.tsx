// Design pass 3, the Email settings screens: the rules that can be asserted without a browser.
//   - Usage: the cards that can warn (sending today, storage) come first; each per-mailbox list has a visible heading;
//     the plan's sending rule is a capitalised value like its neighbours.
//   - Mailbox settings: Plus addressing is saved with the card's Save (one Save for the card), not by the switch alone.
//   - Addresses: the table's own section keeps the list's states, and the stat strip is the page's `stats`, not a second card.
//   - The kit's CSS for what these screens rely on (collapsed empty notices, one bottom rule on a flush table, a label that
//     ends in an ellipsis, a solid disabled floating button, one bar width for selected and unread rows).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import lanes from './parts/Lanes.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 15000 };
const KIT = join(import.meta.dirname, '../../kit');
const css = (file: string): string => readFileSync(join(KIT, file), 'utf8');
const bare = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the first rule whose selector (whitespace squeezed) is exactly `sel` (alone or in a selector list). */
const rule = (src: string, sel: string): string | undefined => {
  for (const m of bare(src).matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const full = m[1]!.replace(/\s+/g, ' ').trim();
    if (full === sel || full.split(',').some((p) => p.trim() === sel)) return m[2]!;
  }
  return undefined;
};

afterEach(() => cleanup());

describe('usage: what can warn comes first', () => {
  it('sending today and storage lead the cards, so a near limit is never below the fold', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage?all=1' });
    await screen.findByRole('heading', { name: strings['usage.card.sending'] }, WAIT);
    const names = screen.getAllByRole('heading').map((h) => h.textContent ?? '');
    const at = (key: 'sending' | 'storage' | 'addresses' | 'automation' | 'forwarding') => names.indexOf(strings[`usage.card.${key}`]);
    expect(at('sending')).toBeGreaterThanOrEqual(0);
    expect(at('storage')).toBeGreaterThan(at('sending'));
    expect(at('addresses')).toBeGreaterThan(at('storage'));
    expect(at('automation')).toBeGreaterThan(at('addresses'));
  });

  it('each per-mailbox list has a visible heading, and a near mailbox says so before its count', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage?all=1' });
    await screen.findByRole('heading', { name: strings['usage.card.storage'] }, WAIT);
    expect(screen.getByRole('heading', { name: strings['usage.perBoxStorage'] })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: strings['usage.perBoxSends'] })).toBeInTheDocument();
    const tags = screen.getAllByText(strings['usage.nearLimit']);
    expect(tags.length).toBeGreaterThan(0);
    // The tag sits before the amount ("Almost at the limit  1.9 GB of 2 GB"), so every amount ends on one edge, here on
    // each near mailbox's row.
    for (const tag of tags) {
      const cell = tag.closest('dd') ?? tag.closest('li') ?? tag.parentElement!;
      const text = cell.textContent ?? '';
      expect(text.indexOf(strings['usage.nearLimit']), text).toBeLessThan(text.search(/\d/));
    }
  });

  it('the plan rules read as values: capitalised, like Included and Not included', () => {
    for (const k of ['usage.mode.none', 'usage.mode.internal_only', 'usage.mode.reply_only', 'usage.mode.full', 'usage.mode.other'] as const) {
      expect(strings[k][0], k).toBe(strings[k][0]!.toUpperCase());
    }
    expect(strings['usage.custom'].split(' ').length).toBe(1);
  });
});

describe('mailbox settings: one Save for the name and signature card', () => {
  it('turning Plus addressing over waits for Save, as the name and the signature do', async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
    // The page first draws the name card alone while the mailbox is read; the card to use is the loaded one, with its tabs.
    await screen.findByRole('tab', { name: strings['pgp.title'] }, WAIT);
    const card = screen.getByRole('region', { name: strings['box.identity'] });
    expect(within(card).queryByRole('button', { name: strings['box.save'] })).toBeNull();
    const plus = await within(card).findByRole('switch', { name: strings['box.plus'] }, WAIT);
    const was = plus.getAttribute('aria-checked') ?? (plus as HTMLInputElement).checked;
    await userEvent.click(plus);
    // Nothing was sent by the switch alone: the card is dirty and Save appears live in its footer.
    await waitFor(() => expect(within(card).getByRole('button', { name: strings['box.save'] })).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(plus.getAttribute('aria-checked') ?? (plus as HTMLInputElement).checked).not.toBe(was);
  });
});

describe('addresses: one list card and the strip over it', () => {
  it('the stat strip is not inside the list card, and the list keeps its own section', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const section = await screen.findByRole('region', { name: lanes['addr.others'] }, WAIT);
    expect(within(section).queryByText(strings['usage.label.max_mailboxes'])).toBeNull();
    expect(within(section).getByRole('table')).toBeInTheDocument();
    // The strip is still on the page, ahead of the card.
    const strip = screen.getAllByText(strings['usage.label.max_mailboxes'])[0]!;
    expect(strip.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Throwaways are counted over their own list.
    expect(document.body.textContent).toMatch(new RegExp(`${strings['usage.label.max_throwaways']} \\d+ of \\d+`));
  });
});

describe('kit rules these screens rely on', () => {
  it('a notices box that rendered nothing leaves no gap, and a flush table has one bottom rule', () => {
    const anatomy = css('layouts/anatomy/anatomy.module.css');
    expect(rule(anatomy, '.notices:empty, .keep:empty')).toMatch(/display:\s*none/);
    expect(rule(css('layouts/Layouts.module.css'), '.flush > [data-table-frame]:last-child')).toMatch(/border-block-end:\s*0/);
  });

  it('a stat label ends in an ellipsis: the label is a block with the dot or icon inline (an ellipsis does nothing on a flex box)', () => {
    const body = rule(css('data/Display.module.css'), '.ssLabel');
    expect(body).toMatch(/display:\s*block/);
    expect(body).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule(css('data/Display.module.css'), '.ssDot')).toMatch(/display:\s*inline-block/);
  });

  it('the selected row bar is as wide as the unread bar; the first fill field on line 2 starts under line 1', () => {
    const table = css('data/DataTable.module.css');
    expect(rule(table, '.tr')).toMatch(/--mark-direction:\s*1;/);
    expect(rule(table, '.tr:dir(rtl)')).toMatch(/--mark-direction:\s*-1;/);
    expect(rule(table, ".tr[data-mark='ink']")).toContain('--mark-w: var(--dt-mark-w-ink)');
    expect(rule(table, '.tr[data-mark]:not(.active) > td:first-child')).toContain('inset calc(var(--mark-w) * var(--mark-direction)) 0 0');
    expect(rule(table, '.active > td:first-child')).toContain('inset calc(var(--dt-mark-w-ink) * var(--mark-direction)) 0 0');
    expect(rule(table, '.listMeta > .listItem[data-list-fill]:first-child')).toMatch(/margin-inline-start:\s*var\(--meta-sep\)/);
    expect(readFileSync(join(KIT, 'layouts/anatomy/slots.ts'), 'utf8')).toMatch(/cell: \[[^\]]*'SrOnly'/);
  });

  it('the section strip starts its first label on the page edge, and a short settings title lets its actions stay beside it', () => {
    const layouts = css('layouts/Layouts.module.css');
    expect(bare(layouts)).toMatch(/\.navStrip \.settingsNavList \{[^}]*padding-inline: calc\(var\(--pad-page\) - var\(--sp-3\)\)/);
    expect(rule(layouts, '.settingsHeadRow .panelTitles')).toMatch(/flex-basis:\s*8rem/);
  });

  it('in a flush section the table starts its toolbar and its first column at the head band inset, one left edge for all three', () => {
    const layouts = css('layouts/Layouts.module.css');
    expect(rule(layouts, '.flush')).toMatch(/--dt-toolbar-inset:\s*var\(--pad-card\)/);
    expect(rule(layouts, '.flush')).toMatch(/--dt-first-inset:\s*var\(--pad-card\)/);
    // The row menu column and the toolbar's end control end on the same line as the head band's actions.
    expect(rule(layouts, '.flush')).toMatch(/--dt-toolbar-end:\s*var\(--pad-card\)/);
    expect(rule(layouts, '.flush')).toMatch(/--dt-actions-end:\s*var\(--pad-card\)/);
    const table = css('data/DataTable.module.css');
    expect(rule(table, '.toolbar')).toMatch(/padding-inline:\s*var\(--dt-toolbar-inset, var\(--sp-4\)\)/);
    expect(rule(table, '.thead th:first-child, .tr > td:first-child')).toMatch(/padding-inline-start:\s*var\(--dt-first-inset, var\(--sp-4\)\)/);
  });

  it('the section strip under a page title (RailSubnav) starts its first label on the title edge', () => {
    expect(rule(css('layouts/RailPane.module.css'), '.subStripList')).toMatch(/padding-inline:\s*calc\(var\(--pad-page\) - var\(--sp-3\)\)/);
  });

  it('a narrow track keeps the open step numbered: the number sits at the start of its name while the side node is hidden', () => {
    const track = css('data/Track.module.css');
    expect(rule(track, '.nodeInline')).toMatch(/display:\s*none/);
    expect(bare(track)).toMatch(/\.open \.nodeInline \{[^}]*display:\s*inline-flex/);
    expect(readFileSync(join(KIT, 'data/Track.tsx'), 'utf8')).toMatch(/\{open && <Node state=\{state\} n=\{n\} optional=\{optional\} inline \/>\}/);
  });

  it('a list row has no separator beside a fill field, and a filling page under a strip is a column that does not push its footer out', () => {
    expect(rule(css('data/DataTable.module.css'), '.listMeta > .listItem[data-list-fill] + .listItem::before')).toMatch(/content:\s*none/);
    const rail = css('layouts/RailPane.module.css');
    expect(rule(rail, '.frame[data-rail-fill] > :last-child')).toMatch(/display:\s*flex/);
    expect(rule(rail, '.frame[data-rail-fill] > :last-child > :last-child')).toMatch(/flex:\s*1 1 0/);
    expect(bare(rail)).toMatch(/@container content \(width < 600px\) \{[\s\S]*\.frame\[data-rail-fill\] > :last-child \{\s*display:\s*block/);
  });

  it('a screen longer than the region scrolls in its own column, so the rail stays (not the whole main area with the rail in it); a phone keeps one document', () => {
    const rail = css('layouts/RailPane.module.css');
    expect(rule(rail, '.frame[data-rail-fill] > :last-child')).toMatch(/overflow-y:\s*auto/);
    expect(bare(rail)).toMatch(/@container content \(width < 600px\) \{[\s\S]*\.frame\[data-rail-fill\] > :last-child \{\s*display:\s*block;\s*overflow-y:\s*visible/);
  });

  it('4B kit rules: the strip page keeps its notices at the cards\' width, a closed step above an open one draws no second rule, a done mark is the highlight colour with an ink tick in both themes, the header menu is a button high, a literal crumb keeps its case', () => {
    const lay = css('layouts/Layouts.module.css');
    expect(rule(lay, '.noticeInForm')).toMatch(/max-inline-size:\s*var\(--form-max\)/);
    expect(readFileSync(join(KIT, 'layouts/Layouts.tsx'), 'utf8')).toMatch(/s\.noticeStack, rail && navMode === 'strip' && summary === undefined && s\.noticeInForm/);
    const track = css('data/Track.module.css');
    expect(rule(track, '.step:has(+ .step > .card) > .row')).toMatch(/border-block-end:\s*0/);
    const done = rule(track, '.state_done .node') ?? '';
    expect(done).toMatch(/background:\s*var\(--hx-acc\)/);
    expect(done).toMatch(/[^-]color:\s*var\(--hx-acc-ink\)/);
    const head = css('layouts/PageHeader.module.css');
    expect(rule(head, '.row :is(.menuEnd, .questions) button[data-rac]')).toMatch(/--plate-h:\s*var\(--group-control-h,\s*var\(--btn-h\)\)[\s\S]*--plate-cut:\s*var\(--btn-cut\)/);
    expect(rule(head, '.crumb[data-literal], .crumbBack[data-literal]')).toMatch(/text-transform:\s*none/);
  });

  it('one pane: the reader header ends at the pane inset, so the ⋯, REPLY and the sheet share one right edge', () => {
    const src = bare(css('layouts/ListDetailPage.module.css'));
    const at = src.indexOf('@container ldpage (width < 846px) {');
    expect(at).toBeGreaterThan(-1);
    let depth = 0;
    let end = at;
    for (let i = src.indexOf('{', at); i < src.length; i++) {
      if (src[i] === '{') depth++;
      if (src[i] === '}' && --depth === 0) {
        end = i;
        break;
      }
    }
    const one = src.slice(at, end);
    expect(rule(one, '.detailHeader')).toMatch(/padding-inline-end:\s*var\(--pane-inset, var\(--sp-5\)\)/);
    expect(rule(one, '.detailStacked .detailActions, .detailNarrow:has(> .detailEnd) > .detailActions')).toMatch(/padding-inline-end:\s*0/);
  });

  it('a fact meter is capped at one length, so a lone count-bearing row is not five times a neighbour', () => {
    expect(rule(css('data/Display.module.css'), '.cellValue .cellMeter')).toMatch(/max-inline-size:\s*15rem/);
  });

  it('split-pane and rail details: peer panes share a border, the back link ends where the title does, the rail footer starts at the rows, an empty frame starts where the table did, a selected read row keeps full ink', () => {
    expect(rule(css('layouts/ListDetailPage.module.css'), '.detail')).toMatch(/border:\s*var\(--bw\) solid var\(--hx-panel-line\)/);
    expect(rule(css('layouts/ListDetailPage.module.css'), '.back')).toMatch(/padding:\s*var\(--sp-2\) var\(--pane-inset, var\(--sp-5\)\) 0/);
    const table = css('data/DataTable.module.css');
    expect(rule(table, '.rail > .footer')).toMatch(/padding-inline-start:\s*var\(--rail-pad\)/);
    expect(rule(css('layouts/ListDetailPage.module.css'), ".listEmptyAsFrame :is(div, section):has(> [data-empty-place='frame'])")).toMatch(/padding-block:\s*0 var\(--sp-7\)/);
    expect(rule(table, ".nothing:has(> [data-empty-place='frame'])")).toMatch(/padding-block:\s*var\(--sp-6\) var\(--sp-7\)/);
    expect(rule(table, '.selected > td, .active > td')).toMatch(/--mark-quiet-ink:\s*var\(--hx-ink\)/);
    expect(rule(css('data/cells.module.css'), '.markedQuiet')).toMatch(/color:\s*var\(--mark-quiet-ink, var\(--hx-muted\)\)/);
    // The row's weight class sits on the outer span, so the mark and the words after it share the row's ink.
    expect(readFileSync(join(KIT, 'data/cells.tsx'), 'utf8')).toMatch(/weight === 'quiet' \? `\$\{s\.marked\} \$\{s\.markedQuiet\}`/);
  });
});
