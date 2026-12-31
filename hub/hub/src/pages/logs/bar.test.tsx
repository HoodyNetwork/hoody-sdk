// Vitest: the controls over the lines. The search, the source and the result stand in the bar; Live, Refresh and the ⋯
// menu stand in the head of the list, and the ⋯ opens with Export. Clear all is a chip row's end, or in ⋯.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import strings from './strings.en.json';

const { default: page } = await import('./page');
const table = strings as Record<string, string>;
const bar = () => screen.getByRole('group', { name: table['title'] });
/** The list with its head: the bar is inside it. */
const area = () => screen.getByRole('region', { name: table['area.lines'] });

describe('Logs controls', () => {
  it('has one Live control, the switch in the head of the list, and no live button', async () => {
    await renderPage(page, { state: 'quiet', path: '/logs' });
    await screen.findByRole('switch', { name: table['act.live'] });
    expect(within(area()).getAllByRole('switch', { name: table['act.live'] })).toHaveLength(1);
    expect(screen.getAllByRole('switch', { name: table['act.live'] })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Watch live$|^Live: on$/ })).toBeNull();
  });

  it('the head ends with Live, Refresh and ⋯, and the ⋯ opens with Export, then Explain this view and the views', async () => {
    await renderPage(page, { path: '/logs' });
    await screen.findByRole('switch', { name: table['act.live'] });
    const live = within(area()).getByRole('switch', { name: table['act.live'] });
    const refresh = within(area()).getByRole('button', { name: table['act.refresh'] });
    const more = within(area()).getByRole('button', { name: table['act.barMore'] });
    expect(live.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(refresh.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Export is no button of its own.
    expect(screen.queryByRole('button', { name: table['act.export'] })).toBeNull();
    await userEvent.setup().click(more);
    const names = screen.getAllByRole('menuitem').map((m) => m.textContent ?? '');
    expect(names[0]).toMatch(new RegExp(`^${table['act.export']}`));
    expect(names[1]).toMatch(new RegExp(`^${table['act.explain']}`));
    expect(names.some((n) => n.startsWith(table['v.save'] as string))).toBe(true);
  });

  it('offers Clear all in ⋯ when filters are off their defaults, never alone on an empty row', async () => {
    const { router } = await renderPage(page, { path: '/logs?src=visits&sev=failed&win=24h' });
    await screen.findByRole('switch', { name: table['act.live'] });
    expect(screen.queryByRole('button', { name: table['act.reset'] })).toBeNull();
    await act(async () => { await userEvent.setup().click(within(area()).getByRole('button', { name: table['act.barMore'] })); });
    await act(async () => { await userEvent.setup().click(screen.getByRole('menuitem', { name: table['act.reset'] })); });
    for (const key of ['src', 'sev', 'win']) expect(router.state.location.search).not.toHaveProperty(key);
  });

  it('shows the result as All, Problems and Failed, and a press on one goes into the address', async () => {
    const { router } = await renderPage(page, { path: '/logs?sev=failed' });
    await screen.findByRole('switch', { name: table['act.live'] });
    const result = within(bar()).getByRole('radiogroup', { name: table['f.severity'] });
    expect(within(result).getByRole('radio', { name: new RegExp(`^${table['out.failed']}`) })).toBeChecked();
    await act(async () => { await userEvent.setup().click(within(result).getByRole('radio', { name: new RegExp(`^${table['sev.problems']}`) })); });
    expect(router.state.location.search).toMatchObject({ sev: 'problems' });
  });
});
