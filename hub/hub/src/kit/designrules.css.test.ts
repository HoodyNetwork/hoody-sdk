// The kit's measurable look rules, read from the real stylesheets (a happy-dom render has no layout, so each rule is pinned
// where it is written).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const css = (p: string) => strip(readFileSync(join(import.meta.dirname, p), 'utf8'));

/** The declarations of the first rule whose selector list is exactly `sel` (whitespace folded). */
function rule(sheet: string, sel: string): string {
  for (const m of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if ((m[1] ?? '').trim().replace(/\s+/g, ' ') === sel) return (m[2] ?? '').replace(/\s+/g, ' ');
  }
  throw new Error(`no rule ${sel}`);
}

describe('kit look rules', () => {
  it('a ⋯ beside full-size buttons is drawn at their height and cut', () => {
    const anatomy = css('layouts/anatomy/anatomy.module.css');
    expect(rule(anatomy, ".bar[data-size=md] > button[data-more]")).toMatch(/--plate-h:\s*var\(--group-control-h, var\(--btn-h\)\);\s*--plate-cut:\s*var\(--btn-cut\)/);
    // A small bar (a sub-section's) keeps the small plate: nothing sets the plate for it.
    expect(anatomy).not.toMatch(/\[data-size=sm\] > \[data-more\]/);
    const ldp = css('layouts/ListDetailPage.module.css');
    expect(rule(ldp, '.detailEnd button[data-more][data-rac]')).toMatch(/--plate-h:\s*var\(--group-control-h, var\(--btn-h\)\);\s*--plate-cut:\s*var\(--btn-cut\)/);
    // The Button marks its three-dot buttons and the bar says its size: the hooks those selectors read.
    expect(readFileSync(join(import.meta.dirname, 'controls/Button.tsx'), 'utf8')).toMatch(/data-more=\{more \? '' : undefined\}/);
    expect(readFileSync(join(import.meta.dirname, 'layouts/anatomy/ActionBar.tsx'), 'utf8')).toMatch(/data-hub-action-group="" data-size=\{size\}/);
  });

  it('a standalone table\'s toolbar, check column and footer share the cells\' 16 px edges; a rail table\'s check column starts at the rail inset', () => {
    const table = css('data/DataTable.module.css');
    expect(rule(table, '.toolbar')).toMatch(/padding-inline:\s*var\(--dt-toolbar-inset, var\(--sp-4\)\) var\(--dt-toolbar-end, var\(--sp-4\)\)/);
    expect(rule(table, '.footer')).toMatch(/padding-inline:\s*var\(--dt-first-inset, var\(--sp-4\)\) var\(--dt-toolbar-end, var\(--sp-4\)\)/);
    expect(rule(table, '.rail .thead .thCheck, .rail .tr > .tdCheck')).toMatch(/padding-inline:\s*var\(--rail-pad\) 0/);
    // A list row's first line adds no end padding of its own: its status ends where the ⋯ under it ends.
    expect(rule(table, '.listLine1')).not.toMatch(/padding-inline-end/);
  });

  it('a wrapped one-line Outcome keeps its icon on the first line', () => {
    const o = css('forms/Outcome.module.css');
    expect(rule(o, '.line.wrap')).toMatch(/align-items:\s*flex-start/);
    expect(rule(o, '.line.wrap > .icon')).toMatch(/margin-block-start:\s*var\(--sp-half\)/);
  });

  it('a read-only address chip is as tall as an editable one', () => {
    expect(rule(css('forms/AddressListField.module.css'), '.chip')).toMatch(/min-block-size:\s*calc\(var\(--ctl-h-xs\) \+ 2 \* var\(--bw\)\)/);
  });

  it('a read-only field takes a quiet surface, an off field a muted hint, and a read-only text area asking for 1-2 rows is that tall', () => {
    const box = css('forms/fieldBox.module.css');
    expect(rule(box, '.box:is(input, textarea)[readonly], .box[data-readonly]')).toMatch(/border-color:\s*var\(--hx-line\);\s*background:\s*var\(--field-off-bg\)/);
    expect(rule(box, '.box:is(input, textarea)[readonly][data-hovered], .box[data-readonly][data-hovered]')).toMatch(/border-color:\s*var\(--hx-line\)/);
    // Ink stays at full strength: read-only is not off.
    expect(rule(box, '.box:is(input, textarea)[readonly], .box[data-readonly]')).not.toMatch(/(^|[\s;])color:/);
    const fields = css('forms/fields.module.css');
    expect(rule(box, '.box[data-disabled]::placeholder, .box[data-disabled] :is(input, textarea)::placeholder')).toMatch(/color:\s*var\(--field-off-ink\)/);
    expect(rule(fields, '.readCompact')).toMatch(/min-height:\s*0/);
    // fields.tsx adds it only to a read-only text area that asks for one or two rows.
    expect(readFileSync(join(import.meta.dirname, 'forms/fields.tsx'), 'utf8')).toMatch(/multiline && rest\.isReadOnly && rows <= 2 && s\.readCompact/);
  });

  it('an off field\'s label takes the off ink like a Switch\'s, and a read-only one keeps full ink', () => {
    const fields = css('forms/fields.module.css');
    expect(rule(fields, '.field[data-disabled] > .label')).toMatch(/color:\s*var\(--field-off-ink\)/);
    expect(rule(fields, '.label')).toMatch(/color:\s*var\(--hx-ink\)/);
  });

  it('a strip\'s underline runs under the label, so a first label on the page edge starts its line there', () => {
    const menu = css('layouts/SectionMenu.module.css');
    expect(rule(menu, '.item.current::after')).toMatch(/inset-inline:\s*var\(--sp-3\)/);
    expect(rule(menu, '.item.current::after')).toMatch(/background:\s*var\(--section-menu-current-line, transparent\)/);
    expect(rule(menu, '.item.current')).not.toMatch(/box-shadow/);
    expect(rule(menu, '.item')).toMatch(/position:\s*relative/);
  });

  it('the tab strip\'s attention mark is a dot clear of the faded tab\'s frame', () => {
    const tabs = rule(css('controls/Tabs.module.css'), '.more[data-attention]::after');
    expect(tabs).toMatch(/border-radius:\s*var\(--r-round\)/);
    // On the chevron's own corner, measured from the slot's middle.
    expect(tabs).toMatch(/inset-block-start:\s*calc\(50% - var\(--icon-sm\) \/ 2 - var\(--sp-half\)\)/);
    expect(tabs).toMatch(/inset-inline-start:\s*calc\(50% \+ var\(--sp-half\)\)/);
  });

  it('an open row of an ItemList shows its chevron at rest', () => {
    expect(rule(css('layouts/anatomy/anatomy.module.css'), '.itemCue')).toMatch(/color:\s*var\(--hx-muted\)/);
    // The chevron sits at the end of the title line (after the status), pinned there, with room kept for it.
    expect(rule(css('layouts/anatomy/anatomy.module.css'), '.itemCue')).toMatch(/position:\s*absolute;\s*inset-block-start:\s*50%;\s*inset-inline-end:\s*0/);
    expect(rule(css('layouts/anatomy/anatomy.module.css'), '.itemTitleLine:has(> .itemOpen)')).toMatch(/padding-inline-end:\s*calc\(var\(--icon-sm\) \+ var\(--sp-2\)\)/);
  });

  it('a list adds no space above its first row or below its last (a nested list keeps its own)', () => {
    const a = css('layouts/anatomy/anatomy.module.css');
    expect(rule(a, '.items:not(.itemsNested) > .item:first-child')).toMatch(/padding-block-start:\s*0/);
    expect(rule(a, '.items:not(.itemsNested) > .item:last-child')).toMatch(/padding-block-end:\s*0/);
  });

  it('a setting row whose control is off takes the off ink for its name, as a disabled field does', () => {
    const g = css('forms/SettingGroup.module.css');
    // A picker sits in the row's value, a switch in its control: both dim the name.
    expect(rule(g, '.row:has(:is(.control, .value) :is([data-disabled], :disabled)) .name:not(.danger)')).toMatch(/color:\s*var\(--field-off-ink\)/);
  });

  it('a chip in a read-only or an off address box is a step apart from the box', () => {
    const c = css('forms/AddressListField.module.css');
    expect(rule(c, '.box[data-readonly] .chip, .box[data-disabled] .chip')).toMatch(/background:\s*var\(--hx-card\)/);
    expect(rule(c, '.input.input')).toMatch(/padding-inline:\s*var\(--sp-2\)/);
  });

  it('a rail with no row actions has no end track; the lines column is placed by its own rule', () => {
    const d = css('data/DataTable.module.css');
    expect(rule(d, '.rail')).toMatch(/--rail-cols:\s*minmax\(0, 1fr\);/);
    expect(rule(d, '.railLead')).toMatch(/--rail-cols:\s*var\(--rail-lead\) minmax\(0, 1fr\);/);
    expect(rule(d, '.railEnd')).toMatch(/--rail-cols:\s*minmax\(0, 1fr\) minmax\(var\(--ctl-h-xs\), max-content\);/);
    expect(rule(d, '.railLead.railEnd')).toMatch(/--rail-cols:\s*var\(--rail-lead\) minmax\(0, 1fr\) minmax\(var\(--ctl-h-xs\), max-content\);/);
    expect(rule(d, '.rail .listLines')).toMatch(/grid-column:\s*1;/);
    expect(rule(d, '.railLead .listLines')).toMatch(/grid-column:\s*2;/);
  });

  it('a detail header no tab strip follows ends in a hairline, and the first block under it clears the line', () => {
    const l = css('layouts/ListDetailPage.module.css');
    expect(rule(l, '.detailRuled')).toMatch(/border-block-end:\s*var\(--bw\) solid var\(--hx-line\)/);
    expect(l).toMatch(/@container content \(width < 600px\) \{[\s\S]*?\.detailRuled \{\s*border-block-end:\s*0;/);
    expect(css('layouts/Layouts.module.css')).toMatch(/@container content \(width >= 600px\) \{\s*\.inPane > \[data-ruled\] \+ :is\(\.paneNotice, \.paneBody\) \{\s*padding-block-start:\s*var\(--sp-3\)/);
  });

  it('the page header lifts its actions only under a subtitle or context line; a short title keeps its action on its line', () => {
    const p = css('layouts/PageHeader.module.css');
    expect(p).toContain('.header:not(.sm) .row:not(.stacked):has(> .titles > :is(.subtitle, .context)) > .actions {');
    expect(p).toContain('.header:not(.sm) .row:not(.stacked):has(> .titles > :is(.subtitle, .context)) > .menuEnd {');
    expect(p).not.toMatch(/\n  \.row:not\(\.stacked\) > \.(actions|menuEnd) \{/);
    // Under 600 px a title with no line under it keeps about its own width beside the actions (up to 240 px), so two actions wrap under "Addresses"
    // instead of squeezing it to "Addr / esses", while "Mail" keeps its action on its line.
    const narrow = p.slice(p.indexOf('@container pagehead (width < 600px) {'));
    expect(rule(narrow, '.titles')).toMatch(/min-width:\s*min\(100%, 240px\)/);
    expect(rule(narrow, '.row:not(:has(> .titles > :is(.subtitle, .context))) > .titles')).toMatch(/min-width:\s*min\(100%, 240px, calc\(var\(--title-chars, 99\) \* 0\.7 \* var\(--fs-xl\)\)\)/);
    expect(rule(narrow, '.title')).toMatch(/overflow-wrap:\s*break-word/);
  });
});
