// Vitest: Add a program's computer list failed. The Board holds the read's rejection (useBoardComputers().error) and
// hands it to the Picker, so the failed state offers Details (the facts to copy for support) beside Try again, both
// when no list was ever read and when a search finds nothing in the rows an earlier read left.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import kitStrings from '@kit/strings.en.json';
import stateStrings from '@kit/states/strings.en.json';
import type { BoardComputer } from '../computers';
import { Picker, type PickerProps } from './Picker';
import strings from '../strings.en.json';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));

const S = strings as Record<string, string>;
const REJECTION = { kind: 'server', status: 503, code: 'SERVICE_UNAVAILABLE', requestId: 'req-list-1' };
const pc = (id: string, name: string) => ({ id, name, project_id: 'p1', server_name: 'n12', status: 'running' }) as BoardComputer;
const picker = (p: Partial<PickerProps>) => (
  <CoreQueryProvider>
    <Picker computers={null} failed onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} {...p} />
  </CoreQueryProvider>
);

beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(() => { cleanup(); });

describe('Add a program: the computer list failed', () => {
  it('no list read: Try again and the read\'s Details', async () => {
    const onRetry = vi.fn();
    render(picker({ error: REJECTION, onRetry }));
    expect(screen.getByText(S['picker.failed']!)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: stateStrings['err.details'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStrings['action.retry'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('a search with no match in the rows an earlier read left: the failed state carries Details too', async () => {
    render(picker({ computers: [pc('c0a7150000000000000000a1', 'atlas')], error: REJECTION }));
    await userEvent.type(screen.getByRole('searchbox'), 'zzzz-no-such');
    expect(await screen.findByText(S['picker.failed']!)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: stateStrings['err.details'] })).toBeInTheDocument();
  });

  it('no rejection handed in: no Details to show', () => {
    render(picker({}));
    expect(screen.getByText(S['picker.failed']!)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: stateStrings['err.details'] })).toBeNull();
  });
});
