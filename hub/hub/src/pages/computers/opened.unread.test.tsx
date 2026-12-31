// An opened computer where something can't be read: the control that needs it is off and says why, the read that failed keeps its
// details, and the server's technical name can be copied from Settings.
import { describe, expect, it } from 'vitest';
import { answers, reply, routingNode } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { computers } from './fixtures';
import { serverLabel } from './logic';
import page from './page';
import own from './parts/inside/overview/strings.en.json';
import place from './parts/inside/storage/strings.en.json';
import { snapshotRoutes } from './snapshots/routes';
import snapshots from './snapshots/strings.en.json';
import strings from './strings.en.json';

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture atlas');
const SEL = '/computers?sel=atlas.00a1';
const T = { timeout: 20000 };
const take = () => screen.findByRole('button', { name: snapshots['take.go'] }, T);

describe('computers: an opened computer where something is not read', () => {
  it.each([
    ['the read failed', answers.refused(500, 'SERVER_ERROR')],
    ['the answer holds no list', answers.ok({ data: {} })],
  ])('Take snapshot is off and says why: %s', async (_what, answer) => {
    await renderPage(page, { path: `${SEL}&tab=backups`, rules: [reply(snapshotRoutes.list, answer)] });
    await screen.findByRole('button', { name: /again/i }, T);
    const button = await take();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(place['take.unread']);
  });

  it('Take snapshot is on once the list was read', async () => {
    await renderPage(page, { path: `${SEL}&tab=backups` });
    await screen.findByText(place['now.body'], {}, T);
    expect(await take()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('usage that can\'t be read says so with its details and Try again', async () => {
    await renderPage(page, { path: SEL, state: 'noUsage' });
    await userEvent.click(await screen.findByRole('button', { name: own['where.usage'] }, T));
    await screen.findByText(strings['usage.failed'], {}, T);
    const where = within(screen.getByRole('region', { name: own['where.title'] }));
    expect(where.getByRole('button', { name: /details/i })).toBeInTheDocument();
    expect(where.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('Settings shows the server\'s technical name beside its shown one, with a copy', async () => {
    const node = routingNode(atlas);
    expect(node).not.toBe(serverLabel(atlas).name);
    await renderPage(page, { path: `${SEL}&tab=settings` });
    const label = await screen.findByText(strings['head.serverName'], {}, T);
    const row = within(label.parentElement as HTMLElement);
    expect(row.getByText(node)).toBeInTheDocument();
    expect(row.getByRole('button', { name: /copy/i })).toBeInTheDocument();
  });
});
