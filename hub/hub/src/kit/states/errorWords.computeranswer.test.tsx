// What a page says when the proxy in front of a computer answered in its place: stopped, paused, starting, its access
// settings keep the Hub out, no answer behind it. Never "Your sign-in ended": the Hub's own sign-in is fine then, and a
// person who signs in again meets the same refusal. The way on is one link: the computer, or its permissions.
import { describe, expect, it } from 'vitest';
import { errorInfo, SourceError } from '@core';
import { render, screen } from '@app/testing';
import { readReason } from '../data/computerRead';
import { ErrorState } from './States';
import { UnreachableState } from './Unreachable';
import { errorWords } from './errorWords';
import strings from './strings.en.json';

const ID = '0c1d2e3f4a5b6c7d8e9f0a1b';
const FILES = 'GET /{path}';
const err = (status: number, code: string | null) => new SourceError(status === 401 || status === 403 ? 'forbidden' : 'server', code, status, { route: FILES, computer: ID });
const words = (status: number, code: string | null) => errorWords(errorInfo(err(status, code)));
const PERMISSIONS = `/computers?sel=computer.${ID.slice(-12)}&tab=permissions`;
const COMPUTER = `/computers?sel=computer.${ID.slice(-12)}`;

describe('an answer given in the computer\'s place', () => {
  it('its access settings refuse the Hub: said, with the way to them; never a sign-in that ended', () => {
    expect(words(401, 'AUTH_REQUIRED')).toEqual({ key: 'err.computerPassword', link: { href: PERMISSIONS, label: 'computer.openAccess' } });
    // The same refusal where the Hub can sign in: its own sentence, the same way to the permissions.
    expect(words(401, 'COMPUTER_LOGIN')).toEqual({ key: 'err.computerLogin', link: { href: PERMISSIONS, label: 'computer.openAccess' } });
    for (const code of ['ACCESS_DENIED', 'ACCESS_DENIED_BY_RULE']) {
      expect(words(403, code)).toEqual({ key: 'err.computerLocked', link: { href: PERMISSIONS, label: 'computer.openAccess' } });
    }
  });

  it('stopped, paused, starting, being set up, new settings, no answer: each its own words', () => {
    expect(words(503, 'COMPUTER_STOPPED')).toEqual({ key: 'err.computerStopped', link: { href: COMPUTER, label: 'computer.open' } });
    expect(words(503, 'COMPUTER_PAUSED')).toEqual({ key: 'err.computerPaused', link: { href: COMPUTER, label: 'computer.open' } });
    expect(words(503, 'COMPUTER_STARTING').key).toBe('err.starting');
    expect(words(503, 'COMPUTER_PROVISIONING').key).toBe('err.computerFinalizing');
    expect(words(503, 'ACCESS_RULES_PENDING').key).toBe('err.computerRulesPending');
    expect(words(503, 'BACKEND_UNREACHABLE').key).toBe('err.computerNoAnswer');
    expect(words(502, 'BACKEND_GATEWAY_ERROR').key).toBe('err.computerNoAnswer');
    expect(words(504, 'BACKEND_TIMEOUT').key).toBe('err.slow');
  });

  it('an ended sign-in of the Hub keeps its own words, and an unknown outcome stays unknown', () => {
    expect(errorWords(errorInfo({ status: 401, code: 'UNAUTHORIZED' })).key).toBe('err.signedOut');
    expect(errorWords(errorInfo({ status: 401 })).key).toBe('err.signedOut');
    expect(errorWords(errorInfo({ pending: true, status: 503, code: 'COMPUTER_STOPPED' })).key).toBe('err.pending');
  });

  it('without a known computer the words stand alone', () => {
    expect(errorWords(errorInfo(new SourceError('server', 'COMPUTER_STOPPED', 503)))).toEqual({ key: 'err.computerStopped' });
  });
});

describe('the states a page draws', () => {
  it('ErrorState names the access settings and links to them', () => {
    render(<ErrorState title="Couldn't load the storage" error={err(401, 'AUTH_REQUIRED')} onRetry={() => undefined} />);
    expect(screen.getByText(strings['err.computerPassword'], { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings['computer.openAccess'] }).getAttribute('href')).toContain('tab=permissions');
    expect(screen.queryByText(strings['err.signedOut'], { exact: false })).toBeNull();
  });

  it('UnreachableState says what the computer\'s address answered, not a guess', () => {
    const { rerender } = render(<UnreachableState computer="atlas" error={err(503, 'COMPUTER_STOPPED')} onRetry={() => undefined} />);
    expect(screen.getByText(strings['err.computerStopped'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(strings['unreach.why'], { exact: false })).toBeNull();
    rerender(<UnreachableState computer="atlas" error={new SourceError('network', 'NETWORK', null)} onRetry={() => undefined} />);
    expect(screen.getByText(strings['unreach.why'], { exact: false })).toBeInTheDocument();
  });
});

describe('the grouped notice of several computers', () => {
  const reason = (status: number, code: string) => readReason(errorInfo(err(status, code)), 'unreachable', 'program');
  it('sorts the same answers', () => {
    expect(reason(503, 'COMPUTER_STOPPED')).toBe('stopped');
    expect(reason(503, 'COMPUTER_PAUSED')).toBe('attention');
    expect(reason(503, 'COMPUTER_STARTING')).toBe('starting');
    expect(reason(503, 'COMPUTER_PROVISIONING')).toBe('starting');
    expect(reason(503, 'BACKEND_UNREACHABLE')).toBe('unreachable');
    expect(reason(504, 'BACKEND_TIMEOUT')).toBe('timeout');
    expect(reason(401, 'AUTH_REQUIRED')).toBe('password');
    expect(reason(401, 'COMPUTER_LOGIN')).toBe('password');
    expect(reason(403, 'ACCESS_DENIED_BY_RULE')).toBe('locked');
  });
});
