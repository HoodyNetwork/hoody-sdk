// Core's resume record of a domain drawer left for Add funds (kind 'domain'): a Domains path only.
import { describe, expect, it } from 'vitest';
import { parseResume } from './commerce-pure';

const rec = (o: Record<string, unknown>) => JSON.stringify({ kind: 'domain', user: 'u1', title: 'ada-studio.com', at: 1000, ...o });

describe('parseResume: a domain drawer to come back to', () => {
  it('a Domains path is kept with its title; anything else is no record', () => {
    expect(parseResume(rec({ path: '/domains/new?quote=ada-studio.com&co=1-1-new' }), 2000)).toEqual({ user: 'u1', domain: '/domains/new?quote=ada-studio.com&co=1-1-new', title: 'ada-studio.com' });
    expect(parseResume(rec({ path: '/domains/ada.dev?renewal=now&co=2' }), 2000)).toMatchObject({ domain: '/domains/ada.dev?renewal=now&co=2' });
    for (const path of ['//evil.test/x', 'https://evil.test/', '/billing', '/domains//x', '/domains/x"onload', 7]) expect(parseResume(rec({ path }), 2000)).toBeNull();
    expect(parseResume(rec({ path: '/domains/new', user: '' }), 2000)).toBeNull();
  });
});
