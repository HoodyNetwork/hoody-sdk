// The rules behind opening Files where nothing names a folder: which folder is asked for next (homeFolder.ts nextStep), what is
// remembered of where a person was (lastFolder.ts), what is kept of a choice Files made (chosen.ts), and the address that
// names no folder yet (logic.ts).
import { describe, expect, it } from 'vitest';
import { CHOSEN_MAX, chosenRows, withChosen, withoutFailure, type Chosen } from './chosen';
import { homeNamed, nextStep, STANDARD_HOME, waysFrom, type Known, type Listed, type Opening } from './homeFolder';
import { foldersOf, LAST_FOLDER_MAX, withFolder } from './lastFolder';
import { HOME_PATH, panesOf, startHref } from './logic';

describe('the last folder of each computer', () => {
  it('is kept for each computer and each pane', () => {
    let kept = withFolder(null, 'c1', 'a', '/srv/app');
    kept = withFolder(kept, 'c1', 'b', '/tmp');
    kept = withFolder(kept, 'c2', 'a', '/');
    expect(Object.fromEntries(foldersOf(kept))).toEqual({ c1: { a: '/srv/app', b: '/tmp' }, c2: { a: '/' } });
    expect(foldersOf(withFolder(kept, 'c1', 'a', '/etc')).get('c1')).toEqual({ a: '/etc', b: '/tmp' });
  });

  it('holds the computers used last, and no more', () => {
    let kept: string | null = null;
    for (let i = 0; i <= LAST_FOLDER_MAX; i++) kept = withFolder(kept, `c${i}`, 'a', '/srv');
    kept = withFolder(kept, 'c1', 'a', '/srv');
    kept = withFolder(kept, 'new', 'a', '/srv');
    const ids = [...foldersOf(kept).keys()];
    expect(ids).toHaveLength(LAST_FOLDER_MAX);
    expect(ids).not.toContain('c0');
    expect(ids).not.toContain('c2');
    expect(ids.slice(-2)).toEqual(['c1', 'new']);
  });

  it.each(['', 'no', '{}', '[1,"x",null]', '[["c1"]]', '[["c1","srv","../etc"]]', '[["c1",7,"/a/../b"]]', '[["","/srv",""]]'])('a stored value that is not its own (%s) is nothing kept', (raw) => {
    expect(foldersOf(raw).size).toBe(0);
  });
});

describe('a choice kept with its history entry', () => {
  const x = (path: string, why: Chosen['why'] = null, failed: Chosen['failed'] = null): Chosen => ({ id: 'c1', path, why, own: false, failed });

  it('is one for each entry and pane, the newest last', () => {
    let kept = withChosen(null, 'e1', 'a', x('/home', { kind: 'gone', folder: '/home/ada' }));
    kept = withChosen(kept, 'e1', 'b', x('/srv'));
    kept = withChosen(kept, 'e1', 'a', x('/home/user', { kind: 'silent' }, 'down'));
    expect(chosenRows(kept)).toEqual([['e1', 'b', 'c1', '/srv', '', '', 0], ['e1', 'a', 'c1', '/home/user', 'silent', '', 1]]);
  });

  it('of the newest entries only', () => {
    let kept: string | null = null;
    for (let i = 0; i <= CHOSEN_MAX; i++) kept = withChosen(kept, `e${i}`, 'a', x('/srv'));
    expect(chosenRows(kept)).toHaveLength(CHOSEN_MAX);
    expect(chosenRows(kept)[0]![0]).toBe('e1');
  });

  it.each(['', 'no', '{}', '[1,null]', '[["e1","c","c1","/srv","","",0]]', '[["e1","a","c1","srv","","",0]]', '[["","a","c1","/srv","","",0]]', '[["e1","a","","/srv","","",0]]'])('a stored value that is not its own (%s) is nothing kept', (raw) => {
    expect(chosenRows(raw)).toEqual([]);
  });

  it.each(['[["e1","a","c1","/srv","odd","/x",0]]', '[["e1","a","c1","/srv","gone","../x",0]]', '[["e1","a","c1","/srv","gone","",0]]'])('a reason that names no folder is none (%s)', (raw) => {
    expect(chosenRows(raw)).toEqual([['e1', 'a', 'c1', '/srv', '', '', 0]]);
  });
});

describe('a folder that was read after a failure', () => {
  const down: Chosen = { id: 'c1', path: '/srv', why: null, own: false, failed: 'down' };

  it('is no failed one in any entry and pane that shows it, and the others stay as they are', () => {
    let kept = withChosen(null, 'e1', 'a', down);
    kept = withChosen(kept, 'e2', 'b', down);
    kept = withChosen(kept, 'e3', 'a', { ...down, id: 'c2' });
    kept = withChosen(kept, 'e4', 'a', { ...down, path: '/tmp' });
    kept = withChosen(kept, 'e5', 'a', { ...down, path: '/home', why: { kind: 'gone', folder: '/home/ada' }, failed: null });
    expect(chosenRows(withoutFailure(kept, 'c1', '/srv'))).toEqual([
      ['e1', 'a', 'c1', '/srv', '', '', 0], ['e2', 'b', 'c1', '/srv', '', '', 0], ['e3', 'a', 'c2', '/srv', '', '', 1],
      ['e4', 'a', 'c1', '/tmp', '', '', 1], ['e5', 'a', 'c1', '/home', 'gone', '/home/ada', 0],
    ]);
  });
});

describe('the home folder a computer names', () => {
  it.each<[string | null | undefined, string | null]>([['/home/ada', '/home/ada'], ['/root', '/root'], ['/', null], ['', null], [null, null], [undefined, null]])('%s', (answer, home) => {
    expect(homeNamed(answer)).toBe(home);
  });
  it('is taken however deep it lies, up to the 4,096 bytes a computer can name', () => {
    const deep = '/a'.repeat(2048), over = '/a'.repeat(2049);
    expect(homeNamed(deep)).toBe(deep);
    expect(homeNamed(over)).toBeNull();
  });

  it.each<[string | null, readonly string[]]>([
    [null, [STANDARD_HOME, '/']],
    [STANDARD_HOME, [STANDARD_HOME, '/home', '/']],
    ['/home/user/work', ['/home/user/work', STANDARD_HOME, '/home', '/']],
    ['/srv/app/none', ['/srv/app/none', '/srv/app', '/srv', STANDARD_HOME, '/']],
    ['/root', ['/root', STANDARD_HOME, '/']],
  ])('%s: the folders tried for it', (named, ways) => { expect(waysFrom(named)).toEqual(ways); });
});

describe('finding the folder to open', () => {
  type World = Partial<Pick<Known, 'last' | 'named' | 'told' | 'old' | 'late'>> & { says: (path: string) => Listed; now?: string | null };
  /** One opening from start to end: the folders it asks for, in order, whether it asks the agent again, and where it goes. */
  const open = (w: World): { reads: string[]; asks: number; to: Opening | { wait: string | null } } => {
    const reads: string[] = [];
    let asks = 0;
    for (;;) {
      const told = w.told ?? true;
      const step = nextStep({
        last: w.last ?? null, named: !told ? null : asks ? (w.now ?? null) : (w.named ?? null), told, old: asks === 0 && (w.old ?? false), again: asks ? 'done' : 'no',
        late: w.late ?? false, at: (path) => (reads.includes(path) ? w.says(path) : undefined),
      });
      if ('wait' in step) return { reads, asks, to: step };
      if ('go' in step) return { reads, asks, to: step.go };
      if ('ask' in step) asks++;
      else reads.push(step.read);
      if (reads.length + asks > 20) throw new Error(`does not end: ${reads.join(' ')}`);
    }
  };
  const only = (...can: string[]) => (path: string): Listed => (can.includes(path) ? 'yes' : 'gone');
  const go = (path: string, why: Opening['why'] = null, more: Partial<Opening> = {}): Opening => ({ path, why, own: false, failed: null, ...more });

  it.each<[string, World, Opening | { wait: string | null }, readonly string[]]>([
    ['the last folder', { last: '/srv/app', named: '/home/ada', says: only('/srv/app', '/home/ada') }, go('/srv/app', null, { own: true }), ['/srv/app']],
    ['the home folder when the last one is gone', { last: '/srv/app', named: '/home/ada', says: only('/home/ada') }, go('/home/ada', { kind: 'lastGone', folder: '/srv/app' }), ['/srv/app', '/home/ada']],
    ['above the home folder when that is gone too', { last: '/srv/app', named: '/home/ada', says: only('/home') }, go('/home', { kind: 'gone', folder: '/home/ada' }), ['/srv/app', '/home/ada', '/home']],
    ['the last folder when the computer can\'t say', { last: '/srv/app', named: '/home/ada', says: () => 'down' }, go('/srv/app', null, { own: true, failed: 'down' }), ['/srv/app']],
    ['the home folder itself when no folder can be read', { named: '/home/ada', says: only() }, go('/home/ada', null, { failed: 'none' }), ['/home/ada', '/home', STANDARD_HOME, '/']],
    ['the home folder itself when the computer can\'t say', { named: '/home/ada', says: () => 'down' }, go('/home/ada', null, { failed: 'down' }), ['/home/ada']],
    ['the missing home folder when the one above can\'t be told', { named: '/home/ada', says: (p) => (p === '/home/ada' ? 'gone' : 'down') }, go('/home/ada', null, { failed: 'none' }), ['/home/ada', '/home']],
    ['the top folder when none is named and there is no standard one', { says: only('/') }, go('/'), [STANDARD_HOME, '/']],
    ['nowhere while the agent may still answer', { told: false, says: only(STANDARD_HOME) }, { wait: null }, [STANDARD_HOME]],
    ['nowhere when the standard folder refuses before the agent answers', { told: false, says: () => 'refused' }, { wait: null }, [STANDARD_HOME]],
    ['the standard home when the agent took too long', { told: false, late: true, says: only(STANDARD_HOME) }, go(STANDARD_HOME, { kind: 'silent' }), [STANDARD_HOME]],
    ['nowhere while the home folder is being read, however long', { named: '/home/ada', late: true, says: () => 'wait' }, { wait: '/home/ada' }, ['/home/ada']],
  ])('goes to %s', (_, world, to, reads) => {
    const out = open(world);
    expect(out.to).toEqual(to);
    expect(out.reads).toEqual(reads);
  });

  it('asks the agent once more when the folder it named before is gone, and only then', () => {
    expect(open({ named: '/srv/old', old: true, now: '/home/ada', says: only('/home/ada') })).toEqual({ reads: ['/srv/old', '/home/ada'], asks: 1, to: go('/home/ada') });
    expect(open({ named: '/srv/old', old: true, now: '/srv/old', says: only('/srv') })).toEqual({ reads: ['/srv/old', '/srv'], asks: 1, to: go('/srv', { kind: 'gone', folder: '/srv/old' }) });
    expect(open({ named: '/srv/old', old: false, says: only('/srv') }).asks).toBe(0);
    expect(open({ named: '/srv/old', old: true, says: only('/srv/old') }).asks).toBe(0);
  });

  it('asks for no folder twice and always ends, whatever the computer answers', () => {
    const folders = ['/', '/root', '/home', '/home/ada', '/home/user', '/home/user/work', '/srv/app'];
    const says: readonly Listed[] = ['yes', 'gone', 'refused', 'down'];
    let openings = 0;
    for (const last of [null, ...folders]) for (const named of [null, ...folders.filter((x) => x !== '/')]) {
      for (let n = 0; n < says.length ** folders.length; n++) {
        const world: World = { last, named, says: (path) => (path === '/srv' ? 'gone' : says[Math.floor(n / says.length ** folders.indexOf(path)) % says.length]!) };
        const { reads, to } = open(world);
        const listed = 'path' in to ? world.says(to.path) : 'wait';
        // It ends on a folder it asked for; on one that lists unless it says it does not; and a folder in another's place says why.
        if (new Set(reads).size !== reads.length || 'wait' in to || !reads.includes(to.path) || (listed === 'yes') !== (to.failed === null)
          || (to.failed === null && !to.own && named !== null && to.path !== named && to.why === null)) throw new Error(`${last} ${named} ${n}: ${reads.join(' ')} ${JSON.stringify(to)}`);
        openings++;
      }
    }
    expect(openings).toBe(8 * 7 * 4 ** 7);
  }, 60_000);
});

describe('an address that names no folder yet', () => {
  it('is one that names the computer alone; the top folder is named', () => {
    expect(panesOf({ a: 'x.1', ap: HOME_PATH }).a.home).toBe(true);
    expect(panesOf({ a: 'x.1' }).a.home).toBeUndefined();
    expect(startHref({ computer: 'x.1' })).toBe('/files?a=x.1&ap=%7E');
    expect(startHref({ computer: 'x.1', path: '/' })).toBe('/files?a=x.1');
  });
});
