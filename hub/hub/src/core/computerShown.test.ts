import { describe, expect, it } from 'vitest';
import { computerShownState } from './computerShown';

describe('the one state a computer shows', () => {
  it.each([
    ['running', 'running'],
    ['RUNNING', 'running'],
    ['stopped', 'stopped'],
    ['paused', 'paused'],
    ['failed', 'failed'],
    ['creating', 'starting'],
    ['claiming', 'starting'],
    ['copying', 'starting'],
    ['starting', 'starting'],
    ['restarting', 'starting'],
    ['deleting', 'gone'],
    ['host_reinstalled', 'reinstalled'],
  ])('status %s shows %s', (status, shown) => {
    expect(computerShownState({ status })).toBe(shown);
  });

  it('a status that is missing, malformed or new is not known, never stopped', () => {
    for (const status of [undefined, null, '', 0, {}, ['running'], 'some_new_word']) expect(computerShownState({ status })).toBe('unknown');
    expect(computerShownState(undefined)).toBe('unknown');
    expect(computerShownState(null)).toBe('unknown');
  });

  it('a server that ran out shows over the status its computer kept', () => {
    for (const status of ['stopped', 'running', 'failed', 'some_new_word']) expect(computerShownState({ status, server_expired: true })).toBe('expired');
  });

  it('only a real true is expired', () => {
    for (const server_expired of [false, undefined, null, 'true', 1]) expect(computerShownState({ status: 'stopped', server_expired })).toBe('stopped');
  });

  it('a computer that is being deleted or whose server was reinstalled says so, expired or not', () => {
    expect(computerShownState({ status: 'deleting', server_expired: true })).toBe('gone');
    expect(computerShownState({ status: 'host_reinstalled', server_expired: true })).toBe('reinstalled');
  });
});
