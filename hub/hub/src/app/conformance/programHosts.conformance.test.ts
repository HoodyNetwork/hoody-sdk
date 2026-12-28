// Every program address the Hub gives out can be found by a browser. The first part of the address is one name
// (`<project>-<computer>-<program>-<n>`), and a name in DNS holds 63 characters: the two ids of 24 characters take 50 with
// their hyphens, so 13 are left for the program and its number. Computer › Connect and the Guide's Every link build it
// their own way from one list (pages/computers/links.ts KIT_PROGRAMS).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentBaseFor, buildPortUrl, setProxyDomain } from '../../core/hosts';
import { LINK_KIT_HOSTS, LINK_PROGRAMS } from '../../core/linkRead';
import { BAND, LEGACY_BAND } from '../../core/run-open/kitRoutes';
import { unpackCatalog, type PackedCatalog } from '../../pages/api/catalog';
import apiCatalog from '../../pages/api/catalog.gen.json';
import { baseFor } from '../../pages/api/logic';
import { TILE_PROGRAMS, type Catalog as BoardCatalog } from '../../pages/board/embed/catalog';
import boardCatalog from '../../pages/board/embed/catalog.ui.json';
import { tileUrl } from '../../pages/board/embed/options';
import { DESKTOP_MAX } from '../../pages/computers/desktop';
import { computers } from '../../pages/computers/fixtures';
import { KIT_PROGRAMS } from '../../pages/computers/links';
import { PROGRAMS, SLUG } from '../../pages/computers/logic';
import { desktopUrl, desktopViewerUrl, kitProgramUrl, portUrl, programUrl, temporaryTerminalUrl } from '../../pages/computers/urls';
import { LINKS, MORE_LINK_SLUGS, kitUrl } from '../../pages/guide/logic';

const PROJECT = '5d1c0a9e3b7f2468ace13579';
const ID = 'b2d4f6a8c0e1357924680ace';
const NODE = 'quiet-amber-heron-1234-fra';
const DOMAIN = 'computers.example.test';
const atlas = computers.find((c) => c.name === 'atlas')!;
const computer = { ...atlas, id: ID, project_id: PROJECT, server_name: NODE };
const facts: Parameters<typeof kitUrl>[0] = { computer: { project: PROJECT, id: ID, node: NODE, name: 'atlas', state: 'running' }, domain: DOMAIN };

beforeEach(() => setProxyDomain(DOMAIN));
afterEach(() => setProxyDomain(null));

/** The addresses whose first name is longer than DNS allows, as `<length> <name>`; one that was not built at all is listed too. */
const tooLong = (urls: readonly string[]): string[] =>
  urls.flatMap((u) => {
    const label = u ? new URL(u).hostname.split('.')[0]! : '';
    return label.startsWith(`${PROJECT}-${ID}-`) && label.length <= 63 ? [] : [`${label.length} ${label}`];
  });

describe('the first name of a program address holds 63 characters at most', () => {
  it('every program of Connect', () => {
    expect(tooLong(KIT_PROGRAMS.map((p) => kitProgramUrl(computer, p.slug)))).toEqual([]);
  });

  it("every program of the Guide's Every link, and its two further examples", () => {
    const kits = LINKS.filter(([key]) => key !== 'http');
    expect(kits).toHaveLength(KIT_PROGRAMS.length);
    expect(tooLong(kits.map(([, slug, n]) => kitUrl(facts, slug, n)))).toEqual([]);
    expect(tooLong(MORE_LINK_SLUGS.map((slug) => kitUrl(facts, slug, 1)))).toEqual([]);
  });

  it('every program a computer opens from its row and Overview', () => {
    expect(tooLong(PROGRAMS.map((p) => programUrl(computer, p)))).toEqual([]);
  });

  it('every program by its own name, as core and the terminal version build it, and the ones an access rule names', () => {
    const names = new Set([...LINK_PROGRAMS, ...LINK_KIT_HOSTS, ...KIT_PROGRAMS.map((p) => p.slug), ...Object.values(SLUG), 'http', 'https', 'exec']);
    const { project_id, id, server_name } = computer;
    expect(tooLong([...names].map((n) => buildPortUrl({ id: project_id }, { id, server_name }, n, 1)))).toEqual([]);
    expect(tooLong([agentBaseFor({ id: project_id }, { id, server_name })])).toEqual([]);
    expect(tooLong([...names].map((n) => kitUrl(facts, n, 1)))).toEqual([]);
  });

  it('the highest numbers the Hub gives out: desktops and their displays, launched terminals, ports, the alerts of a display', () => {
    expect(tooLong([desktopUrl(computer, DESKTOP_MAX), desktopViewerUrl(computer, DESKTOP_MAX), temporaryTerminalUrl(computer), portUrl(computer, 65535)])).toEqual([]);
    const of = (n: string, port: number): string => buildPortUrl({ id: PROJECT }, { id: ID, server_name: NODE }, n, port);
    // core/run-open/kitRoutes.ts: launches live up to 9999, the ones made before up to 19999.
    expect(tooLong([LEGACY_BAND[1], BAND[1]].flatMap((n) => [of('terminal', n), of('display', n), of('notifications', n)]))).toEqual([]);
    expect(tooLong([of('https', 65535), of('exec', 9999), of('browser', 9999)])).toEqual([]);
  });

  it('every program tile of the Board, from its first number to its last', () => {
    const target = { id: ID, project_id: PROJECT, server_name: NODE };
    const urls = TILE_PROGRAMS.flatMap((program) => [1, 9999].map((session) => {
      const r = tileUrl(boardCatalog as unknown as BoardCatalog, { program, session }, target, { computersDomain: DOMAIN });
      return 'url' in r ? r.url : '';
    }));
    expect(tooLong(urls)).toEqual([]);
  });

  it('every program the API page writes a request for', () => {
    const api = unpackCatalog(apiCatalog as unknown as PackedCatalog);
    const place = { project: PROJECT, computer: ID, server: NODE };
    const urls = new Set(api.ops.filter((o) => o.service !== 'api').map((o) => baseFor(api, o, place, DOMAIN) ?? ''));
    expect(urls.size).toBeGreaterThan(15);
    expect(tooLong([...urls])).toEqual([]);
  });

  it('Notifications has the short name the command line and the SDK give it; the pages name the program, core shortens it', () => {
    const slug = KIT_PROGRAMS.find((p) => p.key === 'notifications')!.slug;
    expect(slug).toBe('notifications');
    expect(SLUG.notifications).toBe('notifications');
    const url = `https://${PROJECT}-${ID}-n-1.${NODE}.${DOMAIN}`;
    expect(kitProgramUrl(computer, slug)).toBe(url);
    expect(kitUrl(facts, slug, 1)).toBe(url);
  });
});
