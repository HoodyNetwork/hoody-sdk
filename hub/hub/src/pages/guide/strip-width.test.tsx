// Vitest: the Guide's section index is a strip (no icons, no chevrons, no J/K hint) only while the `guide` box around it
// is under 760 px, the box and size guide.module.css's `@container guide (width < 760px)` reads. It measured its own
// element: a 192 px rail column, under 760 px at every width, so the wide rail always drew as the strip. happy-dom lays
// nothing out, so the widths are given: the guide box (`.layout`) at a desktop or a phone width, the nav at its rail
// column.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@app/testing';
import { STRIP_BELOW_PX } from './parts/IndexList';
import { SectionNav } from './parts/SectionNav';
import s from './parts/guide.module.css';
import strings from './strings.en.json';

afterEach(() => vi.restoreAllMocks());

/** The guide box `box` px wide, the nav 192 px (its rail column) or the box's width as a strip. */
function widths(box: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains(s.layout!)) return box;
    if (this.tagName === 'NAV') return box < 760 ? box : 192;
    return 0;
  });
}

function draw() {
  return render(
    <div className={s.layout}>
      <SectionNav sections={['ask', 'connect', 'skills']} current="ask" onPick={() => undefined} />
    </div>,
  );
}

const nav = () => screen.getByRole('navigation', { name: strings['sections.label'] });
/** The current section's link ('ask' is current in draw()). */
const current = () => nav().querySelector<HTMLElement>('a[aria-current="location"]')!;

describe('guide section index: rail or strip by the guide box', () => {
  it('a desktop-wide guide box (1145 px, the 1440 px window) draws the rail: icons, chevrons and the J/K hint', () => {
    widths(1145);
    draw();
    expect(nav().textContent).toContain(strings['ix.hintAfter']);
    expect(nav().querySelectorAll('a svg').length).toBeGreaterThanOrEqual(3);
    // The current item's trailing chevron on its own (the section icons alone would pass the count above): the
    // chevron-right is the one mirrored icon in a row (kit icons.tsx MIRRORED); no section icon is.
    expect(current().querySelectorAll('svg[data-icon-mirror]')).toHaveLength(1);
  });

  it('a phone-wide guide box (358 px, the 390 px window) draws the strip: no icons, no chevrons, no hint', () => {
    widths(358);
    draw();
    expect(nav().textContent).not.toContain(strings['ix.hintAfter']);
    expect(nav().querySelectorAll('a svg')).toHaveLength(0);
    expect(current().querySelectorAll('svg[data-icon-mirror]')).toHaveLength(0);
  });

  // Against the code before the fix this test fails at its first line too (STRIP_BELOW_PX did not exist then); with only
  // the old SectionNav put back, it fails where it should, at the 760 px guide box drawn as the strip.
  it('the turn is at 760 px of the guide box, as the stylesheet', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'parts/guide.module.css'), 'utf8');
    expect(css).toContain(`.layout {\n  container: guide / inline-size;`);
    expect(css).toContain(`@container guide (width < ${STRIP_BELOW_PX}px)`);
    widths(760);
    const wide = draw();
    expect(nav().textContent).toContain(strings['ix.hintAfter']);
    wide.unmount();
    vi.restoreAllMocks();
    widths(759);
    draw();
    expect(nav().textContent).not.toContain(strings['ix.hintAfter']);
  });
});
