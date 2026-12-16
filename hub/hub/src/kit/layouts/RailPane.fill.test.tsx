// RailFrame `fill`: a page that fills the region's height and scrolls its own panes (ListDetailPage, TablePage) needs a
// frame of a definite height. Without `fill` the frame only has a least height (min-block-size: 100%) and its one row
// grows to the page's content, so a long list grows the frame and nothing scrolls inside the page. With it the frame
// and its row are exactly the region's height. A browser lays out the grid; here the attribute and the rules are pinned.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RailFrame } from './RailPane';

afterEach(cleanup);

const css = readFileSync(join(import.meta.dirname, 'RailPane.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('RailFrame fill', () => {
  it('marks the frame only when asked', () => {
    const { container, rerender } = render(<RailFrame width={340} regionHeight={600}>x</RailFrame>);
    expect(container.firstElementChild).not.toHaveAttribute('data-rail-fill');
    rerender(<RailFrame width={340} regionHeight={600} fill>x</RailFrame>);
    expect(container.firstElementChild).toHaveAttribute('data-rail-fill');
  });

  it('a fill frame is the region height, its row too, and its slots may shrink', () => {
    expect(rule('.frame[data-rail-fill]')).toMatch(/block-size:\s*100%/);
    expect(rule('.frame[data-rail-fill]')).toMatch(/grid-template-rows:\s*minmax\(0,\s*1fr\)/);
    expect(rule('.frame[data-rail-fill] > *')).toMatch(/min-block-size:\s*0/);
    // The plain frame keeps only its least height: a SettingsPage or DashboardPage still scrolls the region.
    expect(rule('.frame')).toMatch(/min-block-size:\s*100%/);
    expect(rule('.frame')).not.toMatch(/(^|[^-])block-size:\s*100%/);
  });

  it('on a phone a fill frame grows with its page, so the floating button\'s room stays below the last row', () => {
    // A filling page scrolls as one document under 600 px (ListDetailPage.module.css); a fixed frame there lets it
    // overflow, and the main area's end padding (bottom bar + button room) lands before its last rows.
    const phone = /@container content \(width < 600px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    const inner = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(phone)?.[1] ?? '';
    expect(inner('.frame[data-rail-fill]')).toMatch(/block-size:\s*auto/);
    expect(inner('.frame[data-rail-fill]')).toMatch(/grid-template-rows:\s*auto/);
    // One slot is a plain block: as a grid item the page's least height (a share of its region) would grow past the row.
    expect(inner('.frame[data-rail-fill][data-rail-single]')).toMatch(/display:\s*block/);
  });
});
