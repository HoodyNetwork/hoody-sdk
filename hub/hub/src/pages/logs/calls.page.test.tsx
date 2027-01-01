// drawn: the way from the source list to the requests and back goes through the page's own address and its drawn lists.
// Vitest: Logs of the scheduled web requests: from the source list, from one schedule's link, and the ways out.
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import calls from '@kit/webcalls/strings.en.json';
import type { LogsApi } from './api';
import { logsLinkFor } from './links';
import { CallLog } from './parts/CallLog';
import strings from './strings.en.json';
import thing from './thing.strings.en.json';

const { default: page } = await import('./page');

afterEach(cleanup);

const source = () => screen.findByRole('button', { name: new RegExp(strings['f.source']) });

describe('Logs of the scheduled web requests', () => {
  it('stands in the source list and shows what the first request got back', async () => {
    const { router } = await renderPage(page, { path: '/logs' });
    const user = userEvent.setup();
    await user.click(await source());
    await user.click(await screen.findByRole('option', { name: new RegExp(calls.source) }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ call: 'all' }));
    expect(await screen.findByText('503')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(calls.pick) })).toHaveTextContent('ping-api');
    // Its lines cannot be searched, watched or explained.
    expect(screen.queryByRole('searchbox', { name: strings['act.search'] })).toBeNull();
    // Another source leads back to the lines.
    await user.click(await source());
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${strings['src.visits']}`) }));
    await waitFor(() => expect(router.state.location.search).toEqual({ src: 'visits' }));
  });

  it('opened from a schedule it names that one and has the way back and out', async () => {
    const { router } = await renderPage(page, { path: logsLinkFor({ call: 'c2', from: '/schedules?sel=curl%3Ac2' }) });
    const back = await screen.findByRole('button', { name: thing.backTo.replace('{{name}}', 'POST hooks.example.org') });
    expect(await screen.findByText('204')).toBeInTheDocument();
    expect(back).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: thing.all }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(await screen.findByRole('searchbox', { name: strings['act.search'] })).toBeInTheDocument();
  });

  it('R reads the requests again, as the Refresh button says', async () => {
    const kit = vi.fn(() => Promise.resolve({ items: [] }));
    render(<CallLog api={{ kit } as unknown as LogsApi} call={undefined} source={null} refreshLabel={strings['act.refresh']} onCall={() => {}} onAll={() => {}} />);
    expect(await screen.findByText(calls.noneOn)).toBeInTheDocument();
    expect(kit).toHaveBeenCalledTimes(1);
    await userEvent.setup().keyboard('r');
    await waitFor(() => expect(kit).toHaveBeenCalledTimes(2));
  });
});
