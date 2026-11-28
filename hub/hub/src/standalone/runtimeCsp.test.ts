// runtimeCsp.ts: the one-file Hub's second CSP. Its text for a set of records (both proxy families, empty domains,
// hostile values left out), its directives (connect-src and frame-src only), once per page, and entry.tsx adding it
// right before the Hub's import on the 'app' path only.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyRuntimeCsp, runtimePolicy, withRuntimeCsp } from './runtimeCsp';

const API = { origin: 'https://api.cloud.test', realmApiDomain: 'api.cloud.test', proxyDomain: 'computers.cloud.test' };
const metas = () => [...document.head.querySelectorAll('meta[http-equiv="Content-Security-Policy"]')];

afterEach(() => {
  for (const m of metas()) m.remove();
});

describe('runtimePolicy', () => {
  it('the API origin, its realm hosts and both computer families (https + wss); frames on both families only', () => {
    expect(runtimePolicy(API)).toBe(
      'connect-src https://api.cloud.test https://*.api.cloud.test https://*.computers.cloud.test wss://*.computers.cloud.test https://*.containers.cloud.test wss://*.containers.cloud.test; '
      + 'frame-src https://*.computers.cloud.test https://*.containers.cloud.test',
    );
  });

  it('a proxy domain under the containers label stands for both families too; any other stands for itself', () => {
    expect(runtimePolicy({ ...API, proxyDomain: 'containers.cloud.test' })).toContain('frame-src https://*.computers.cloud.test https://*.containers.cloud.test');
    expect(runtimePolicy({ ...API, proxyDomain: 'apps.example.test' })).toContain('frame-src https://*.apps.example.test');
    expect(runtimePolicy({ ...API, proxyDomain: 'apps.example.test' })).not.toContain('computers');
  });

  it('holds connect-src and frame-src only: never default-src, script-src, style-src or img-src', () => {
    const names = runtimePolicy(API).split('; ').map((d) => d.split(' ')[0]);
    expect(names).toEqual(['connect-src', 'frame-src']);
  });

  it('an empty domain is left out; with no proxy domain the page frames nothing', () => {
    expect(runtimePolicy({ ...API, realmApiDomain: '', proxyDomain: '' })).toBe("connect-src https://api.cloud.test; frame-src 'none'");
    expect(runtimePolicy({ ...API, realmApiDomain: '' })).not.toContain('*.api.cloud.test');
  });

  it('this machine over http (a build that lists an alternative) is named as it is', () => {
    expect(runtimePolicy({ origin: 'http://localhost:3000', realmApiDomain: '', proxyDomain: '' })).toBe("connect-src http://localhost:3000; frame-src 'none'");
    expect(runtimePolicy({ origin: 'http://127.0.0.1:8080', realmApiDomain: '', proxyDomain: '' })).toMatch(/^connect-src http:\/\/127\.0\.0\.1:8080;/);
  });

  it('a hostile or malformed value is never written into the policy', () => {
    const hostile = [
      'x.test; script-src *', 'x.test https:', 'x.test\n', '*.x.test', 'X.TEST', 'x', '-x.test', 'x-.test', 'x..test', 'x.test.',
      'x.test/', "'self'", 'x.test:443', '', 'a'.repeat(64) + '.test', `${'a.'.repeat(127)}test`,
    ];
    for (const bad of hostile) {
      const p = runtimePolicy({ origin: API.origin, realmApiDomain: bad, proxyDomain: bad });
      expect(p, JSON.stringify(bad)).toBe("connect-src https://api.cloud.test; frame-src 'none'");
    }
    for (const bad of ['https://x.test; script-src *', 'https://x.test/', 'https://*.x.test', 'http://x.test', 'https://x', 'javascript:x', 'https://x.test:0', 'https://x.test:999999', ' https://x.test', 'HTTPS://X.TEST', 'http://localhost.evil.test']) {
      const p = runtimePolicy({ origin: bad, realmApiDomain: '', proxyDomain: '' });
      expect(p, JSON.stringify(bad)).toBe("connect-src 'none'; frame-src 'none'");
    }
  });
});

describe('applyRuntimeCsp', () => {
  it('adds one policy meta to <head> with the text set, and a second call changes nothing', () => {
    expect(applyRuntimeCsp(API)).toBe('added');
    expect(metas()).toHaveLength(1);
    expect(metas()[0]?.parentElement).toBe(document.head);
    expect(metas()[0]?.getAttribute('content')).toBe(runtimePolicy(API));
    expect(applyRuntimeCsp({ ...API, proxyDomain: 'computers.other.test' })).toBe('present');
    expect(metas()).toHaveLength(1);
    expect(metas()[0]?.getAttribute('content')).toBe(runtimePolicy(API));
  });

  it('the policy is in the page before the Hub is loaded', async () => {
    let seen = -1;
    const load = withRuntimeCsp(API, () => { seen = metas().length; return Promise.resolve('hub'); });
    expect(metas()).toHaveLength(0);
    expect(await load()).toBe('hub');
    expect(seen).toBe(1);
  });
});

describe('entry.tsx', () => {
  const entry = fs.readFileSync(path.join(__dirname, 'entry.tsx'), 'utf8');
  it("the Hub's only import goes through withRuntimeCsp, on the 'app' path; the sign-in screen never adds it", () => {
    expect(entry.match(/import\('\.\.\/app\/main'\)/g)).toHaveLength(1);
    expect(entry).toMatch(/loadHub: withRuntimeCsp\(start\.api, \(\) => import\('\.\.\/app\/main'\)\)/);
    expect(entry.match(/RuntimeCsp\(/g)).toHaveLength(1);
    const app = entry.indexOf("start.kind === 'app'");
    const firstRun = entry.indexOf("import('./FirstRun')");
    expect(app).toBeGreaterThan(0);
    expect(entry.indexOf('withRuntimeCsp(')).toBeGreaterThan(app);
    expect(entry.indexOf('withRuntimeCsp(')).toBeLessThan(firstRun);
  });
});
