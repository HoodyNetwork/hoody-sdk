// Vitest: which copy of an app gets a data folder of its own, and what is sent for it.
import { describe, expect, it } from 'vitest';
import type { Item, OpenApp } from '../logic';
import { openRequest } from '../parts/live';
import { apartOf, baseName, keepsApart, takenBy } from './apart';

const starter = (id: string, name: string) => ({ type: 'starter', id, name, app: '', opensIn: 'screen' }) as unknown as Item;
const row = (catalogId: string, name: string, state: OpenApp['state'] = 'running') => ({ catalogId, name, state });
const firefox = starter('firefox', 'Firefox');

describe('a second copy', () => {
  it('needs nothing while no copy is open, or the first place is free', () => {
    expect(apartOf(firefox, [])).toBeUndefined();
    expect(apartOf(firefox, [row('firefox', 'Firefox', 'exited'), row('firefox', 'Firefox 2'), row('vscodium', 'VSCodium')])).toBeUndefined();
  });

  it('takes the lowest free number, and its folder with it', () => {
    expect(apartOf(firefox, [row('firefox', 'Firefox')])).toMatchObject({ n: 2, dir: '/home/user/.local/share/hoody-apps/firefox-2' });
    expect(apartOf(firefox, [row('firefox', 'Firefox', 'starting'), row('firefox', 'Firefox 2'), row('firefox', 'Firefox 4')])?.n).toBe(3);
  });

  it('is found under its name too, when it came from the search', () => {
    const found = { type: 'row', id: 'cand1', name: 'firefox', app: 'fire', opensIn: 'screen' } as unknown as Item;
    expect(apartOf(found, [row('firefox', 'Firefox')])?.n).toBe(2);
  });

  it('keeps its own number when it is opened again, while that is free', () => {
    const again = { ...firefox, name: 'Firefox 2' };
    expect(apartOf(again, [])?.n).toBe(2);
    expect(apartOf(again, [row('firefox', 'Firefox 2')])).toBeUndefined();
    expect(apartOf(again, [row('firefox', 'Firefox'), row('firefox', 'Firefox 2')])?.n).toBe(3);
  });

  it('counts what the computer says is running, also when no row here knows it', () => {
    expect(apartOf(firefox, [], [1])?.n).toBe(2);
    expect(apartOf(firefox, [row('firefox', 'Firefox')], [1, 2])?.n).toBe(3);
  });

  // Command lines as a real computer gave them (29 Dec 2026), the data folders moved to ours.
  it('reads the numbers from the command lines, and leaves the helpers out', () => {
    const ff = '/nix/store/1lgd5di6gs00nzi705rzy6vqsqgn16qw-firefox-162.0.2';
    const vs = '/nix/store/l2hs2xxrnfa50f246yrnhs91kds897vz-vscodium-1.143.17232/lib/vscode/codium';
    const home = '/home/user/.local/share/hoody-apps';
    const says = (...lines: string[]) => ({ processes: lines.map((cmdline) => ({ cmdline, state: 'S' })) });
    const helpers = [`${ff}/lib/firefox/crashhelper 1027 9 /tmp/ 11 20261218144139`, `${ff}/lib/firefox/firefox -contentproc -isForBrowser -prefsHandle 0:27525`];
    expect(takenBy('firefox', says(...helpers))).toEqual([]);
    expect(takenBy('firefox', says(`${ff}/bin/firefox`, ...helpers, `${ff}/bin/firefox --new-instance --profile ${home}/firefox-2`))).toEqual([1, 2]);
    expect(takenBy('firefox', says(`${ff}/bin/firefox --profile /home/user/work`, 'vim firefox'))).toEqual([]);
    expect(takenBy('vscodium', says(`${vs} --type=zygote`, `${vs} --type=renderer --user-data-dir=${home}/vscodium-3`, `${vs} --user-data-dir ${home}/vscodium-2`))).toEqual([2]);
    expect(takenBy('vscodium', says(vs))).toEqual([1]);
    expect(takenBy('firefox', { processes: [{ cmdline: `${ff}/bin/firefox`, state: 'Z' }] })).toEqual([]);
    expect(takenBy('firefox', null)).toEqual([]);
  });

  it('is an ordinary start for every other app', () => {
    const gimp = starter('gimp', 'GIMP');
    expect(keepsApart(gimp)).toBe(false);
    expect(apartOf(gimp, [row('gimp', 'GIMP')])).toBeUndefined();
    expect(baseName({ type: 'row', id: 'c', name: 'Quake 2' })).toBe('Quake 2');
    expect(baseName({ ...firefox, name: 'Firefox 2' })).toBe('Firefox');
  });

  it('puts the folder before the person\'s own arguments', () => {
    const apart = apartOf(firefox, [row('firefox', 'Firefox')]);
    expect(openRequest(firefox, { args: ['https://hoody.com'], ...(apart ? { apart } : {}) })).toEqual({
      app: 'firefox', catalog: true, args: ['--new-instance', '--profile', '/home/user/.local/share/hoody-apps/firefox-2', 'https://hoody.com'],
    });
  });
});
