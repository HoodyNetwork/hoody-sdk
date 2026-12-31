// The Docker form without its window: who can reach what it starts, what the free field may hold, what the computer keeps of it,
// and that line read back into the form.
import { describe, expect, it } from 'vitest';
import { EMPTY_DOCKER, commandOf, doorOf, keptOf, parseRun, problemsOf, reachOf, readKept, suggestedFolders, uncovered, wordsOf, type PortRow, type Whole } from './docker.pure';
import { readHere, readImage } from './reads';

const whole = (p: Partial<Whole>): Whole => ({ ...EMPTY_DOCKER, image: 'nginx', name: 'web', ports: [], folders: [], ...p });
const port = (p: Partial<PortRow> = {}): PortRow => ({ id: 1, host: '8080', inside: '80', reach: 'open', ...p });
const codes = (f: Whole) => problemsOf(f, []).map((p) => `${p.code} ${p.what ?? ''}`.trim());
/** The daemon's own reading of a command: these names it fills in with the computer's values. */
const filledIn = (command: string) => [...command.matchAll(/\$([a-zA-Z0-9_]+)|\$\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1] ?? m[2]);

describe('who can reach it', () => {
  it('the computer’s own network: its ports are the computer’s, wherever that was written', () => {
    for (const f of [{ network: 'host' }, { extra: '--network host' }, { extra: '--net=host' }, { extra: '--init --network=host' }]) {
      expect(reachOf(whole({ ...f, ports: [port({ reach: 'here' })] })), JSON.stringify(f)).toBe('host');
      expect(doorOf(whole({ ...f, ports: [port()] }))).toBeUndefined();
    }
  });

  it('ports opened in the free field count, but not those for this computer only', () => {
    for (const extra of ['-P', '--publish-all', '-p 9000-9010:9000-9010', '-p9000-9001:9000-9001', '--publish=0.0.0.0:80:80', '-iP', '-p 127.0.0.1:81:81']) expect(reachOf(whole({ extra })), extra).toBe('extra');
    expect(reachOf(whole({ extra: '-p 127.0.0.2:81:81' }))).toBe('here');
    expect(reachOf(whole({ extra: '--publish-all=false' }))).toBe('none');
    // The value of another option is no option.
    expect(reachOf(whole({ extra: '--label -P' }))).toBe('none');
  });

  it('the rows: open, for this computer, udp (no address carries it), none', () => {
    expect(reachOf(whole({ ports: [port({ reach: 'here' }), port({ id: 2, host: '81' })] }))).toBe('open');
    expect(reachOf(whole({ ports: [port({ reach: 'here' })] }))).toBe('here');
    expect(reachOf(whole({ ports: [port({ inside: '53/udp' })] }))).toBe('udp');
    expect(reachOf(whole({}))).toBe('none');
    expect(reachOf(whole({ network: 'none', ports: [port()] }))).toBe('none');
    expect(reachOf(whole({ network: 'container:db', ports: [port()] }))).toBe('own');
  });
});

describe('the free field', () => {
  it('what fights with how it is kept is refused, written together too', () => {
    expect(codes(whole({ extra: '-dp 8080:80' }))).toEqual(['option -dp']);
    expect(codes(whole({ extra: '-itd' }))).toEqual(['option -itd']);
    expect(codes(whole({ extra: '--rm=false' }))).toEqual(['option --rm=false']);
    expect(codes(whole({ extra: '--init --name=x' }))).toEqual(['option --name=x']);
    // A value that only looks like one of them is a value.
    expect(codes(whole({ extra: '--label -d --user 1000:1000 --entrypoint sh -w /app --gpus all --init' }))).toEqual([]);
  });

  it('a word that belongs to no option would be run as the image', () => {
    expect(codes(whole({ extra: '--init foo' }))).toEqual(['optionFirst foo']);
    expect(codes(whole({ extra: '--shm-size 1g foo --init' }))).toEqual(['optionFirst foo']);
    expect(codes(whole({ extra: '-- foo' }))).toEqual(['optionFirst --']);
  });

  it('an option without its value would take the image for it', () => {
    expect(codes(whole({ extra: '--init --shm-size' }))).toEqual(['optionEnd --shm-size']);
    expect(codes(whole({ extra: '-u' }))).toEqual(['optionEnd -u']);
  });

  it('a space before # is marked where it stands', () => {
    expect(problemsOf(whole({ folders: [{ id: 7, kind: 'folder', from: '/home/user/a #1', inside: '/a', readOnly: false }] }), [])).toMatchObject([{ part: 'folders', code: 'cut', row: 7 }]);
    expect(problemsOf(whole({ args: "sh -c 'a ; b'" }), [])).toMatchObject([{ part: 'more', code: 'cut', field: 'args' }]);
  });
});

describe('what the computer keeps', () => {
  const run = (f: Whole) => wordsOf(keptOf(f, []))?.words.map((w) => w.text) ?? [];

  it('names in arguments stay as typed: the daemon finds none to fill in', () => {
    const f = whole({ image: 'alpine', args: `sh -c 'PATH=$PATH:/app; echo \${HOME} $HOODY_X "it'"'"'s" 5%(here)s'` });
    const kept = keptOf(f, []);
    expect(filledIn(kept).filter((n) => !/^(?:0|_[ckprs])$/.test(n ?? ''))).toEqual([]);
    // Two of them are one for supervisord. It puts %(here)s in as plain text first, also behind another %.
    expect(kept).toContain("5%%''(here)s");
    expect(kept).not.toContain('%(here)s');
    expect(run(f).slice(-3)).toEqual(['sh', '-c', `PATH=$PATH:/app; echo \${HOME} $HOODY_X "it's" 5%%(here)s`]);
    // The shown line means the same in a shell: nothing in it is filled in there either.
    expect(wordsOf(commandOf(f, []))?.words.some((w) => w.shell)).toBe(false);
  });

  it('a failed start is not tried again without a pause; a single run ends at once', () => {
    // 125: Docker's own failure. Any other counts as one too while Docker doesn't answer: it ends with 1 then.
    expect(keptOf(whole({}), [])).toMatch(/\{ test \$_r != 125 && docker info [^}]*\} \|\| \{ [^}]*sleep 60; \}/);
    expect(keptOf(whole({}), [], { again: false })).not.toContain('sleep 60');
  });

  it('Stop ends only the container this start made, never another one of the same name', () => {
    const line = keptOf(whole({}), []);
    // The client is ended only when none of it runs, never because `docker stop` was cut short: a database may be closing.
    expect(line).toMatch(/_c=\\\$\(docker ps -qf label=hoody\.start=\$0\.\$\$\); test \\\$_c && docker stop -t 7 \\\$_c >\/dev\/null 2>&1; test \\\$_c \|\| \{ _k=1; kill -9 /);
    expect(line).toContain('docker rm -f $(docker ps -aqf label=hoody.start=$0.$$)');
    expect(line).toContain('docker run --label hoody.start=$0.$$ --label hoody.program=$0 "$@"');
    // Before a start: only what this program made and never ran, never by the name.
    expect(line).toContain('docker rm $(docker ps -aqf label=hoody.program=$0 -f status=created)');
    expect(line).not.toMatch(/docker stop -t \d+ \$0/);
  });

  it('Stop waits as long as asked, and the container gets one signal, not two', () => {
    expect(keptOf(whole({}), [])).toContain('docker stop -t 7 ');
    expect(keptOf(whole({ stop: '60' }), [])).toContain('docker stop -t 60 ');
    expect(keptOf(whole({}), [])).toContain('setsid docker run');
    expect(codes(whole({ stop: 'long' }))).toEqual(['stop']);
    expect(codes(whole({ stop: '591' }))).toEqual(['stop']);
  });

  it('two folders never share a volume', () => {
    const names = (folders: string[], used?: string[]) => suggestedFolders({ ports: [], folders }, 'web', used).map((v) => v.from);
    expect(names(['/config/data', '/var/data'])).toEqual(['web-data', 'web-data-2']);
    expect(names(['/var/lib/new'], ['web-data', ' web-data-2 '])).toEqual(['web-data-3']);
    expect(names(['/data'])).toEqual(['web-data']);
  });

  it('read, written and read again gives the same line', () => {
    for (const extra of ['-e LOG_LEVEL=debug', '--env=A=1 -eB=2', "--env 'A=b c'", '-p 80', '-p 127.0.0.1:81:81', '-p 127.0.0.2:81:81', '-p 0.0.0.0:82:82', '-p 192.168.1.4:83:83', '-p 53:53/udp', '-v /a:/b:z', '-v data:/d:ro', '--gpus all', '--init', '--user 1000:1000', '--label a=b', "--health-cmd 'curl -f x'"]) {
      const first = readKept(keptOf(whole({ image: 'nginx', name: 'web', extra, args: `sh -c 'echo $PATH 5%'` }), ['KEY']))!;
      const line = keptOf({ ...whole({}), ...first.form, ports: first.form.ports ?? [], folders: first.form.folders ?? [] }, first.env);
      const again = readKept(line)!;
      expect(again.form, extra).toEqual(first.form);
      expect(again.env, extra).toEqual(['KEY']);
      const had = wordsOf(extra)!.words.map((w) => w.text.replace(/^-(?:e|p|v|-env=)(?=.)/, ''));
      for (const w of had) if (/[=:]|^80$/.test(w)) expect(line, extra).toContain(w.replace(/\/tcp$/, ''));
    }
  });

  it('is read back into the same form', () => {
    const f = whole({
      image: 'postgres:17', name: 'db', args: `-c 'a b' '$PATH' "it's 5%"`, memory: '512m', cpus: '1.5', network: 'app', extra: '--shm-size 1g', stop: '30',
      ports: [port({ host: '5432', inside: '5432', reach: 'here' }), port({ id: 2 })],
      folders: [{ id: 1, kind: 'volume', from: 'db-data', inside: '/var/lib/postgresql/data', readOnly: false }, { id: 2, kind: 'folder', from: '/home/user/my conf', inside: '/etc/x', readOnly: true }],
    });
    const got = readKept(keptOf(f, ['POSTGRES_PASSWORD']));
    expect(got?.env).toEqual(['POSTGRES_PASSWORD']);
    const again = { ...f, ...got?.form, ports: got?.form.ports ?? [], folders: got?.form.folders ?? [] };
    expect(keptOf(again, ['POSTGRES_PASSWORD'])).toBe(keptOf(f, ['POSTGRES_PASSWORD']));
    expect(got?.form).toMatchObject({ image: 'postgres:17', name: 'db', memory: '512m', cpus: '1.5', network: 'app', extra: '--shm-size 1g', stop: '30' });
    // What was typed into the free field stays there, whatever a field could make of it.
    const typed = "--env FOO=bar -p 80 -p 127.0.0.1:8080:80 --env 'A=b c'";
    const back = readKept(keptOf(whole({ image: 'nginx', name: 'web', extra: typed }), ['KEY']));
    expect(back).toMatchObject({ env: ['KEY'], form: { extra: typed, ports: [] } });
    for (const other of ['node server.js', 'docker run --rm nginx', "sh -c 'echo hi' web --rm nginx"]) expect(readKept(other), other).toBeNull();
  });
});

describe('data', () => {
  it('a folder one level higher does not keep it: Docker puts a nameless volume in between and deletes it', () => {
    const at = (inside: string) => uncovered(['/var/lib/postgresql/data'], [{ id: 1, kind: 'volume', from: 'db-data', inside, readOnly: false }]);
    expect(at('/var/lib/postgresql')).toEqual(['/var/lib/postgresql/data']);
    expect(at('/var/lib/postgresql/data/')).toEqual([]);
    expect(at('/var/lib/postgresql/data')).toEqual([]);
  });

  it('a mount in the free field keeps it too', () => {
    expect(uncovered(['/data'], [], '--mount type=bind,src=/a,dst=/data')).toEqual([]);
    expect(uncovered(['/data'], [], '-v /srv/x:/data:z')).toEqual([]);
    // One without a name is deleted with the container.
    expect(uncovered(['/data'], [], '-v /data')).toEqual(['/data']);
  });
});

describe('what the computer says', () => {
  it('Docker runs, is stopped, says no, or is not there; its containers and volumes', () => {
    expect(readHere('DOCKER\nUP\nC web\nV web-data\nF 1500000\nL 0.0.0.0:22\n')).toEqual({ docker: 'up', listening: ['0.0.0.0:22'], containers: ['web'], volumes: ['web-data'], free: 1536000000 });
    expect(readHere('DOCKER\nUP\n').free).toBeNull();
    expect(readHere('DOCKER\nDOWN\n').docker).toBe('down');
    expect(readHere('DOCKER\nDENIED\n').docker).toBe('denied');
    expect(readHere('L 0.0.0.0:22\n').docker).toBe('none');
  });

  it('a Docker that says no is not a private image', () => {
    expect(readImage({ out: 'HUB\n', err: 'permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock\n', code: 1 })).toEqual({ state: 'unread' });
  });

  it('a container of the same name is found before the start', () => {
    expect(problemsOf(whole({}), [], [], ['web'])).toMatchObject([{ part: 'more', code: 'nameUsed', field: 'name', what: 'web' }]);
    expect(problemsOf(whole({}), [], [], ['web-2'])).toEqual([]);
  });

  it('ports on the computer’s own network are not checked: Docker ignores the rows', () => {
    expect(problemsOf(whole({ network: 'host', ports: [port()] }), [], ['*:8080'])).toEqual([]);
  });
});

it('a pasted Stop time has its field', () => {
  const got = parseRun('docker run --stop-timeout 30 nginx');
  expect(got?.form).toMatchObject({ stop: '30', extra: '' });
});
