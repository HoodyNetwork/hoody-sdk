// The proxy in front of a computer answers in the computer's place when it is stopped, paused or starting, when its access
// settings refuse the caller, or when nothing answers behind it. Its code (the X-Hoody-Error-Code header, the body's
// errorCode) is read once, in core, so every page tells these apart from its own sign-in and from a fault.
import { describe, expect, it } from 'vitest';
import { errorComputer, errorInfo } from './errors';
import { errorOf, rejection } from './kit';
import { reachOf } from './reachability';
import { SourceError } from './source';

const answer = (status: number, body: unknown, header?: string) =>
  errorOf(new Response(null, { status, ...(header ? { headers: { 'x-hoody-error-code': header } } : {}) }), body === undefined ? null : JSON.stringify(body));
const STOPPED = { error: 'Computer is stopped. Start it, then try again.', errorCode: 'COMPUTER_STOPPED' };

describe('the code of an answer given in the computer\'s place', () => {
  it('is the proxy\'s code, never its sentence', () => {
    expect(answer(503, STOPPED).code).toBe('COMPUTER_STOPPED');
    expect(answer(503, STOPPED, 'COMPUTER_STOPPED').code).toBe('COMPUTER_STOPPED');
    expect(answer(401, { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' }).code).toBe('AUTH_REQUIRED');
    // A page answered as text: the header alone names it.
    expect(answer(503, undefined, 'COMPUTER_PAUSED').code).toBe('COMPUTER_PAUSED');
  });

  it('a program\'s own answer keeps its own code', () => {
    expect(answer(409, { error: 'in_use', code: 'IN_USE' }).code).toBe('IN_USE');
    expect(answer(500, { error: 'boom', errorCode: 'SOMETHING_ELSE' }).code).toBe('boom');
    // A header and a body that disagree name nothing.
    expect(answer(503, { ...STOPPED, code: 'OWN' }, 'AUTH_REQUIRED').code).toBe('OWN');
  });

  it('is kept in the error facts every page reads', () => {
    for (const code of ['COMPUTER_STOPPED', 'COMPUTER_PAUSED', 'COMPUTER_STARTING', 'COMPUTER_PROVISIONING', 'ACCESS_RULES_PENDING', 'AUTH_REQUIRED', 'ACCESS_DENIED', 'ACCESS_DENIED_BY_RULE', 'BACKEND_UNREACHABLE', 'BACKEND_GATEWAY_ERROR', 'BACKEND_TIMEOUT']) {
      expect(errorInfo(new SourceError('server', code, 503)).code, code).toBe(code);
    }
  });
});

describe('whether the computer answered', () => {
  it('an answer given in its place is not its answer', () => {
    for (const code of ['COMPUTER_STOPPED', 'COMPUTER_PAUSED', 'COMPUTER_STARTING', 'COMPUTER_PROVISIONING', 'BACKEND_UNREACHABLE', 'BACKEND_GATEWAY_ERROR', 'BACKEND_TIMEOUT']) {
      expect(reachOf(rejection('unavailable', 503, code)), code).toBe('unreachable');
      expect(reachOf(new SourceError('server', code, 503)), code).toBe('unreachable');
      expect(reachOf(errorInfo(new SourceError('server', code, 503))), code).toBe('unreachable');
    }
  });

  it('a refusal by its access settings, and a program\'s own 503, are answers', () => {
    expect(reachOf(new SourceError('forbidden', 'AUTH_REQUIRED', 401))).toBe('reachable');
    expect(reachOf(new SourceError('forbidden', 'ACCESS_DENIED_BY_RULE', 403))).toBe('reachable');
    expect(reachOf(new SourceError('server', null, 503))).toBe('reachable');
  });
});

describe('which computer an error is about', () => {
  const id = '0c1d2e3f4a5b6c7d8e9f0a1b';
  it('is known beside the facts, never in them', () => {
    const info = errorInfo(new SourceError('server', 'COMPUTER_STOPPED', 503, { computer: id }));
    expect(errorComputer(info)).toBe(id);
    expect(JSON.stringify(info)).not.toContain(id);
    expect(errorComputer(errorInfo({ ...rejection('unavailable', 503, 'COMPUTER_STOPPED'), computer: id }))).toBe(id);
  });
  it('is null when the call named none, or something that is no id', () => {
    expect(errorComputer(errorInfo(new SourceError('server', null, 503)))).toBeNull();
    expect(errorComputer(errorInfo(new SourceError('server', null, 503, { computer: '../x' })))).toBeNull();
  });
});
