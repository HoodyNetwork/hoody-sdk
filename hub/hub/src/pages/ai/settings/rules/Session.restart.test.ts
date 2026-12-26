// The computer was restarted while its settings are open: the session that was opened on the older agent is replaced before the next
// request, so what the older agent could not do is never said about the new one.
import { beginRestart, resetRestarts, versionRoute, answers, bootFixtureCore, computerLifecycleRoute, reply, RESTART_ASK_MS, type Target } from '@core';
import type { LeaseManager } from '@kit';
import { afterEach, expect, it, vi } from 'vitest';
import { createSettingsSessions, type SettingsAt } from './Session';

const target: Target = { project: { id: '1'.repeat(24) }, container: { id: '2'.repeat(24), server_name: 'sg-1' } };
const at: SettingsAt = { target, realm: 'a'.repeat(24) };
const cap = (name: string) => ({ name, supported: true, available: true });

afterEach(() => { resetRestarts(); vi.useRealTimers(); });

it('the next request opens a new session and asks the new agent what it can do', async () => {
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, () => answers.ok({ status: 'success', data: {} })),
    reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [cap('hook_edit')] })),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let made = 0;
  let caps = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'];
  const leases = {
    track: () => ({ set: () => undefined, close: () => undefined }), ensure: async () => undefined, state: () => ({ phase: 'held' }),
    subscribe: () => () => undefined, forget: () => undefined, releaseAll: () => undefined, resume: () => undefined, reset: () => undefined,
  } as unknown as LeaseManager;
  const sessions = createSettingsSessions({
    api: {
      status: async () => ({ connected: true, account_id: 'acct', auth_active: true, owner_fingerprint: 'fp', restriction: 'none' }),
      version: async () => ({ session_protocol_version: 3, capabilities: caps.map(cap) }),
      create: async (a) => ({ session_id: `s${++made}`, started: { realm_selector: a.realm, computer_id: target.container.id, owner_fingerprint: 'fp' } }),
      close: async () => undefined,
    },
    leases, newKey: () => `key-${made}`, account: () => 'acct',
  });
  const hold = sessions.hold(at);
  const ask = () => sessions.run(hold, async (sid, _alive, has) => [sid, has('hook_edit')]);
  expect(await ask()).toEqual(['s1', false]);
  expect(await ask()).toEqual(['s1', false]);
  caps = [...caps, 'hook_edit'];
  await beginRestart(target, 'restart', 'hook_edit');
  await vi.advanceTimersByTimeAsync(RESTART_ASK_MS + 5_000);
  expect(await ask()).toEqual(['s2', true]);
  expect(await ask()).toEqual(['s2', true]);
  sessions.reset();
});
