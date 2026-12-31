import { describe, expect, it } from 'vitest';
import type { AccessMode } from '../parts/access.logic';
import { linkCan, type LinkTo } from './who';

const sites = [{ program: 'http', port: 3000 }, { program: 'http', port: 8000, to: 8010 }, { program: 'https', port: 9443 }];
describe('who can open a link into a computer', () => {
  it.each([
    [{ kind: 'anyone' }, 'kit', 'anyone'],
    [{ kind: 'private' }, 'kit', 'nobody'],
    [{ kind: 'private' }, 3000, 'nobody'],
    [{ kind: 'private' }, null, 'nobody'],
    // Single ports left open: that port, the end of a range, one outside it, one of Hoody's own programs, a port not known.
    [{ kind: 'private', sites }, 3000, 'anyone'],
    [{ kind: 'private', sites }, 8010, 'anyone'],
    [{ kind: 'private', sites }, 8011, 'nobody'],
    // http and https on the same port are two rules.
    [{ kind: 'private', sites }, { https: 9443 }, 'anyone'],
    [{ kind: 'private', sites }, 9443, 'nobody'],
    [{ kind: 'private', sites }, { https: 3000 }, 'nobody'],
    [{ kind: 'private', sites }, 'kit', 'nobody'],
    [{ kind: 'private', sites }, null, 'own'],
    [{ kind: 'ips', entries: [] }, 'kit', 'some'],
    [{ kind: 'myIp', ip: '203.0.113.7' }, 3000, 'some'],
    [{ kind: 'people' }, 'kit', 'some'],
    [{ kind: 'people', open: true }, 'kit', 'anyone'],
    [{ kind: 'people', open: true, sites }, null, 'anyone'],
    [{ kind: 'advanced', why: ['project'] }, 'kit', 'own'],
  ] as unknown as [AccessMode, LinkTo, string][])('%o, to %s: %s', (mode, to, can) => {
    expect(linkCan(mode, to)).toBe(can);
  });
});
