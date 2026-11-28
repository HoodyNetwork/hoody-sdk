// Vitest: the two status classifiers of core/computer.ts. computerState is the coarse lifecycle (selection, power);
// computerDisplayState is the word a card shows (Home's Welcome and context line, the Computers page). Both read only a
// string: an array or an object is never coerced into a state word (["stopped"] is not stopped).
import { describe, expect, it } from 'vitest';
import { computerDisplayState, computerState } from './computer';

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
