// Vitest: the two status classifiers of core/computer.ts. computerState is the coarse lifecycle (selection, power);
// computerDisplayState is the word a card shows (Home's Welcome and context line, the Computers page). Both read only a
// string: an array or an object is never coerced into a state word (["stopped"] is not stopped).
import { describe, expect, it } from 'vitest';
import { computerDisplayState, computerStanding, computerState } from './computer';

describe('computerDisplayState', () => {
  it('keeps running, stopped, paused and failed as their own words, in any case', () => {
    for (const s of ['running', 'stopped', 'paused', 'failed'] as const) {
      expect(computerDisplayState(s)).toBe(s);
      expect(computerDisplayState(s.toUpperCase())).toBe(s);
    }
  });

  it('folds being made into starting, deleting into gone, a reinstalled host into reinstalled', () => {
    for (const s of ['creating', 'copying', 'claiming', 'starting', 'provisioning', 'restarting', 'pending']) expect(computerDisplayState(s), s).toBe('starting');
    expect(computerDisplayState('deleting')).toBe('gone');
    expect(computerDisplayState('deleted')).toBe('gone');
    expect(computerDisplayState('host_reinstalled')).toBe('reinstalled');
  });

  it('anything else, and anything that is not a string, needs attention', () => {
    for (const s of ['exploded', '', undefined, null, 42, ['stopped'], { toString: null }, { toString: () => 'running' }]) expect(computerDisplayState(s), String(typeof s)).toBe('attention');
  });
});

describe('computerStanding: the display state, or expired', () => {
  it('a computer whose server ended (the API writes stopped and marks it) is expired, never stopped', () => {
    expect(computerStanding({ status: 'stopped', server_expired: true })).toBe('expired');
    expect(computerStanding({ status: 'failed', server_expired: true })).toBe('expired');
  });
  it('being deleted, and a reinstalled host, say more than expired', () => {
    expect(computerStanding({ status: 'deleting', server_expired: true })).toBe('gone');
    expect(computerStanding({ status: 'host_reinstalled', server_expired: true })).toBe('reinstalled');
  });
  it('without the mark (or with one that is not true) it is the display state', () => {
    for (const server_expired of [undefined, false, null, 'true', 1]) expect(computerStanding({ status: 'Stopped', server_expired })).toBe('stopped');
    expect(computerStanding({ status: 'running' })).toBe('running');
    expect(computerStanding({})).toBe('attention');
  });
});

describe('computerState and computerDisplayState agree on a computer being made', () => {
  it('every word of one being made or started is starting in both, never one that needs a look', () => {
    for (const s of ['creating', 'copying', 'claiming', 'starting', 'provisioning', 'restarting', 'pending', 'Claiming']) {
      expect(computerState(s), s).toBe('starting');
      expect(computerDisplayState(s), s).toBe('starting');
    }
    for (const s of ['failed', 'deleting', 'exploded', '']) expect(computerState(s), s).toBe('attention');
  });
});

describe('computerState reads only a string', () => {
  it('an array or an object is never a state word, and never throws', () => {
    expect(computerState(['stopped'])).toBe('attention');
    expect(computerState(['running'])).toBe('attention');
    expect(computerState({ toString: null })).toBe('attention');
    expect(computerState({ toString: () => 'running' })).toBe('attention');
    expect(computerState('Paused')).toBe('stopped');
    expect(computerState('RUNNING')).toBe('running');
  });
});
