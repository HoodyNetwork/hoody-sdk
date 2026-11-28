// Vitest: Add a program › a computer › Connect over SSH opens the form with that computer chosen, also when the list
// is only partly read (a realm of more than one page of computers): the picker's own choice is an id, which needs no
// lookup, while a link's handle still needs the whole list (SshForm.test.tsx).
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import strings from '../strings.en.json';
import { Picker } from './Picker';
import { tile } from './browse.testkit';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));
beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

const S = strings as Record<string, string>;
const pc = (id: string, name: string) => ({ id, name, project_id: 'p1', server_name: 'n12', status: 'running' }) as BoardComputer;
const alpha = pc('c0000000000000000000a001', 'alpha');
const beta = pc('c0000000000000000000b002', 'beta');

function open(complete: boolean) {
  render(
    <CoreQueryProvider>
      <Picker computers={[alpha, beta]} failed={false} complete={complete} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} />
    </CoreQueryProvider>,
  );
}

describe('Connect over SSH from a chosen computer', () => {
  for (const complete of [false, true]) {
    it(`the form opens with that computer chosen and says nothing is gone (${complete ? 'whole' : 'partial'} list)`, async () => {
      const user = userEvent.setup();
      open(complete);
      await user.click(screen.getByRole('row', { name: /beta/ }));
      await user.click(tile(new RegExp('^' + S['picker.ssh'])));
      const from = await screen.findByRole('button', { name: new RegExp(S['ssh.from']!) });
      expect(from.textContent).toContain('beta');
      expect(screen.queryByText(S['ssh.fromGone']!)).toBeNull();
    });
  }
});
