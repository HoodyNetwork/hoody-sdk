// The access drawer's Agent starts and change watches, and the firewall's Agent re-read deadlines, are session-owned:
// the account's end (core's auth purge) forgets them, a start's answer arriving after it writes nothing back, and a
// deadline is kept per account, so a next session never inherits one.
import { capture } from '@core';
import { runAuthPurge } from '@core/realm';
import { afterEach, describe, expect, it } from 'vitest';
import { accessAskTesting, resetAccessAsks } from './AccessDrawer';
import { agentPollTesting, resetAgentStartsForTests } from './Firewall';
import { runCommandsForTests, runFoldersForTests } from './Run';

afterEach(() => {
  resetAccessAsks();
  resetAgentStartsForTests();
});

it('Run a command: the folder last used on a computer and a command typed there are gone with the account', () => {
  runFoldersForTests.set('atlas', '/srv/ada');
  runCommandsForTests.set('atlas', 'ls');
  runAuthPurge();
  expect(runFoldersForTests.size).toBe(0);
  expect(runCommandsForTests.size).toBe(0);
});

describe('computers: session-owned Agent state ends with the account', () => {
  it('a start and a watch are forgotten at the account\'s end', () => {
    accessAskTesting.start('c:atlas');
    accessAskTesting.watch('atlas', Date.now() + 60_000);
    expect(accessAskTesting.ask('c:atlas')).toEqual({ busy: true, outcome: null });
    expect(accessAskTesting.watched('atlas')).toBeDefined();
    runAuthPurge();
    expect(accessAskTesting.ask('c:atlas')).toBeUndefined();
    expect(accessAskTesting.watched('atlas')).toBeUndefined();
  });

  it('a start\'s late answer after the account ended writes nothing back', () => {
    const write = accessAskTesting.start('c:atlas');
    runAuthPurge();
    expect(write('c:atlas', { busy: true, outcome: 'unknown' })).toBe(false);
    expect(accessAskTesting.ask('c:atlas')).toBeUndefined();
    // A start of the new session writes as usual.
    const next = accessAskTesting.start('c:atlas');
    expect(next('c:atlas', { busy: false, outcome: null })).toBe(true);
    expect(accessAskTesting.ask('c:atlas')).toEqual({ busy: false, outcome: null });
  });

  it('a firewall re-read deadline is per account, and the account\'s end forgets it', () => {
    const ada = agentPollTesting.key('ada', 'r1', 'atlas');
    const other = agentPollTesting.key('bob', 'r1', 'atlas');
    expect(ada).not.toBe(other);
    agentPollTesting.set(ada, Date.now() + 60_000);
    expect(agentPollTesting.get(other)).toBeUndefined();
    expect(agentPollTesting.get(ada)).toBeGreaterThan(0);
    runAuthPurge();
    expect(agentPollTesting.get(ada)).toBeUndefined();
  });

  it('a question\'s late "sent" from before the account\'s end starts no re-read, even for the same account signed in again', () => {
    const account = capture().account ?? '';
    const key = agentPollTesting.key(account, 'r1', 'atlas');
    // Without an end, the asking session's "sent" starts its re-reads.
    agentPollTesting.onSent(key, account)('sent');
    expect(agentPollTesting.get(key)).toBeGreaterThan(0);
    const late = agentPollTesting.onSent(key, account);
    runAuthPurge();
    expect(agentPollTesting.get(key)).toBeUndefined();
    expect(capture().account ?? '').toBe(account);
    late('sent');
    expect(agentPollTesting.get(key)).toBeUndefined();
    // A question of the session now still starts its re-reads.
    agentPollTesting.onSent(key, account)('sent');
    expect(agentPollTesting.get(key)).toBeGreaterThan(0);
  });

  it('a start\'s late answer after the account ended and the same account came back writes nothing', () => {
    const write = accessAskTesting.start('c:atlas');
    runAuthPurge();
    accessAskTesting.start('c:atlas');
    expect(write('c:atlas', { busy: false, outcome: 'unknown' })).toBe(false);
    expect(accessAskTesting.ask('c:atlas')).toEqual({ busy: true, outcome: null });
  });
});
