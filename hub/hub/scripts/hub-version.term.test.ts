// hub-version.ts: the one-file Hub names the package version it ships in, once, right after its charset meta; a
// version that is missing or not X.Y.Z refuses the build. build-single.ts writes it from the package.json beside hub/.
import { afterAll, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HUB_VERSION_RE, packageVersion, VERSION_META, withVersionMeta } from './hub-version';

const top = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'hub-version-'));
afterAll(() => { fs.rmSync(top, { recursive: true, force: true }); });
const pkg = (name: string, body: string): string => {
  const f = path.join(top, name);
  fs.writeFileSync(f, body);
  return f;
};
const PAGE = '<!DOCTYPE html>\n<html lang="en" data-hub-standalone="">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="x">\n</head><body></body></html>\n';

test('the package version, when it is X.Y.Z', () => {
  expect(packageVersion(pkg('ok.json', JSON.stringify({ name: 'hoody-sdk', version: '1.0.3' })))).toEqual({ version: '1.0.3' });
  expect(packageVersion(pkg('zero.json', JSON.stringify({ version: '0.10.0' })))).toEqual({ version: '0.10.0' });
});

test.each([
  ['missing', JSON.stringify({ name: 'x' })],
  ['a pre-release', JSON.stringify({ version: '1.0.4-rc.1' })],
  ['a build suffix', JSON.stringify({ version: '1.0.4+abc' })],
  ['two parts', JSON.stringify({ version: '1.0' })],
  ['a leading zero', JSON.stringify({ version: '1.01.0' })],
  ['quotes inside', JSON.stringify({ version: '1.0.3"><script>' })],
  ['a number', JSON.stringify({ version: 103 })],
  ['not JSON', '{ version: 1.0.3'],
])('a version that is %s refuses, naming the file', (_n, body) => {
  const f = pkg(`bad-${_n.replace(/\W+/g, '-')}.json`, body);
  const r = packageVersion(f);
  expect('problem' in r && r.problem.includes(f)).toBe(true);
});

test('no package.json beside hub/ refuses too', () => {
  const r = packageVersion(path.join(top, 'absent', 'package.json'));
  expect('problem' in r && r.problem).toContain('not found');
});

test('the meta goes right after the charset meta, once', () => {
  const r = withVersionMeta(PAGE, '1.0.3');
  expect('html' in r).toBe(true);
  const html = 'html' in r ? r.html : '';
  expect(html).toContain('<meta charset="UTF-8">\n  <meta name="hoody-hub-version" content="1.0.3">\n  <meta name="viewport"');
  expect(html.split(`name="${VERSION_META}"`)).toHaveLength(2);
  // Near the top: a reader of the first bytes (a Hoody API serving the file) finds it.
  expect(html.indexOf(VERSION_META)).toBeLessThan(200);
});

test('a page that already names a version, has no charset meta, or a version that is not X.Y.Z: refused', () => {
  const once = withVersionMeta(PAGE, '1.0.3');
  expect(withVersionMeta('html' in once ? once.html : '', '1.0.4')).toEqual({ problem: 'version: the page already names a version' });
  expect('problem' in withVersionMeta('<html><head></head></html>', '1.0.3')).toBe(true);
  for (const v of ['', '1.0', '1.0.3-rc.1', '1.0.3"', 'x.y.z']) expect('problem' in withVersionMeta(PAGE, v)).toBe(true);
});

test('the pattern is the one the Hub reads (src/core/origin.ts hubVersionOf)', () => {
  const origin = fs.readFileSync(path.join(import.meta.dir, '..', 'src', 'core', 'origin.ts'), 'utf8');
  expect(origin).toContain(`const HUB_VERSION_RE = ${HUB_VERSION_RE.toString()};`);
});

test('the template carries the charset meta the label goes after', () => {
  expect(fs.readFileSync(path.join(import.meta.dir, '..', 'src', 'standalone', 'hub.html'), 'utf8')).toContain('<meta charset="UTF-8">');
});

test('build-single labels the file from the package.json beside hub/, and a problem refuses the file', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'build-single.ts'), 'utf8');
  expect(src).toContain("packageVersion(path.join(API_ROOT, '..', 'package.json'))");
  expect(src).toContain("if ('problem' in labelled) problems.push(labelled.problem);");
  // Labelled before the fixture scan, the size budget and the release scan, which read the file as it ships.
  const at = (s: string) => src.indexOf(s);
  expect(at('const html = \'html\' in labelled')).toBeGreaterThan(0);
  expect(at('const html = \'html\' in labelled')).toBeLessThan(at('scanFixtureMarkers('));
  expect(at('const html = \'html\' in labelled')).toBeLessThan(at('Buffer.byteLength(html'));
});
