// The summary strip as drawn: the numbers under "Computers" add up to the number beside it.
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { computers } from './fixtures';
import { StatStrip } from './parts/StatStrip';
import strings from './strings.en.json';

describe('the computers summary strip, drawn', () => {
  it('a starting computer is in the split: the parts sum to the total', async () => {
    // Drawn in a page: the strip reads the paid plans' servers itself (useStripServers).
    const Harness = () => <StatStrip computers={[...computers]} servers={undefined} />;
    const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
    const { container } = await renderPage(p, { path: '/computers' });
    await screen.findByText(strings['strip.computers'], undefined, { timeout: 8000 });
    const detail = [...container.querySelectorAll('*')].find((el) => el.children.length === 0 && /running/.test(el.textContent ?? ''));
    expect(detail, 'the split line').toBeTruthy();
    const sum = (detail!.textContent!.match(/\d+/g) ?? []).map(Number).reduce((a, b) => a + b, 0);
    expect(sum).toBe(computers.length);
    expect(detail!.textContent).toContain('1 starting');
  });
});
