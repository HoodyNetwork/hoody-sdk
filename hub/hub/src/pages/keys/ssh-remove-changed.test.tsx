// Keys > SSH key: Remove takes off whatever key the computer holds, so it asks the computer again before it sends. Only
// the key the question was about is removed: another key put there meanwhile stays, and the tab says what happened.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import * as C from '@core/changes';
import { snapshot } from '@core/ctx';
import page from './page';
import { forgetKept } from './parts/SshTab';
import strings from './strings.en.json';
import type * as Data from './data';

/** What the computer's own read finds before the send: the key shown, another key, or no answer. */
const world = vi.hoisted(() => ({
  now: 'shown' as 'shown' | 'other' | 'unread',
  sent: [] as (string | null)[],
  /** What each read asked for (`own`: it joins no read-back sent before the press). */
  asked: [] as ({ own?: boolean } | undefined)[],
  /** Runs once while Remove's read is out. */
  during: null as null | ((id: string) => Promise<void>),
}));
const OTHER = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAnotherFakeFixtureKey00000000000000000000000 bo@desk';

vi.mock('./data', async (importOriginal) => {
  const real = await importOriginal<typeof Data>();
  return {
    ...real,
    useFreshComputer: () => {
      const fresh = real.useFreshComputer();
      return async (id: string, o?: { own?: boolean }) => {
        world.asked.push(o);
        const during = world.during;
        world.during = null;
        if (during) await during(id);
        if (world.now === 'unread') return { data: undefined, error: true };
        const r = await fresh(id, o);
        return world.now === 'other' && r.data ? { ...r, data: { ...r.data, ssh_public_key: OTHER } } : r;
      };
    },
    useSetSshKey: () => async (v: { key: string | null }) => {
      world.sent.push(v.key);
      return { outcome: 'done' as const };
    },
  };
});

beforeEach(() => {
  world.now = 'shown';
  world.sent = [];
  world.asked = [];
  world.during = null;
  C.resetChanges();
  forgetKept();
});

const said = (key: 'ssh.rmChanged' | 'ssh.rmUnread') => strings[key].replace('{{name}}', 'atlas');
const askAndConfirm = async () => {
  await renderPage(page);
  await userEvent.click(await screen.findByRole('tab', { name: new RegExp(strings['tab.ssh']) }));
  await userEvent.click(await screen.findByRole('button', { name: strings['ssh.remove'] }, { timeout: 8000 }));
  await userEvent.click(await screen.findByRole('button', { name: strings['ssh.rmGo'] }));
};

describe('keys: Remove, the SSH key looked at again before it goes', () => {
  it('another key is on the computer by now: nothing is sent, the question closes and the tab says so', async () => {
    world.now = 'other';
    await askAndConfirm();
    expect(await screen.findByText(said('ssh.rmChanged'), {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(world.sent).toEqual([]);
  }, 40000);

  it('the computer cannot be read: nothing is sent, and the next press reads it again', async () => {
    world.now = 'unread';
    await askAndConfirm();
    expect((await screen.findAllByText(said('ssh.rmUnread'), {}, { timeout: 8000 })).length).toBeGreaterThan(0);
    expect(world.sent).toEqual([]);
    world.now = 'shown';
    await userEvent.click(screen.getByRole('button', { name: strings['ssh.rmGo'] }));
    await waitFor(() => expect(world.sent).toEqual([null]));
  }, 40000);

  it('the key the question was about: removed once', async () => {
    await askAndConfirm();
    await waitFor(() => expect(world.sent).toEqual([null]), { timeout: 8000 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    // Its read is its own: it never joins one that was sent before the press.
    expect(world.asked[0]).toEqual({ own: true });
  }, 40000);

  it('another change of this computer left open during the read stays shown, never "nothing was sent" over it', async () => {
    world.now = 'other';
    const LOCK = 'computer.ssh_key';
    world.during = async (id) => {
      const at = snapshot();
      const target = at.target as NonNullable<typeof at.target>;
      const meta = { base: 'lock:' + LOCK, target: { project: { id: target.project.id }, container: { id: target.container.id } }, realm: at.realm, identity: { computer: id }, by: 'q:test@' + LOCK };
      await act(async () => {
        await C.guarded(C.realmScoped(`${LOCK}|${id}`), 'd', async () => ({ outcome: 'pending' as const, idem: 'K-other' }), meta as never);
      });
    };
    await askAndConfirm();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 8000 });
    expect(C.heldChanges(LOCK)).toHaveLength(1);
    expect(document.querySelector('[data-outcome="pending"]')).not.toBeNull();
    expect(screen.queryByText(said('ssh.rmChanged'))).toBeNull();
    expect(world.sent).toEqual([]);
  }, 40000);
});
