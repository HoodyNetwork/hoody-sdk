// The Docker form without its window: the line it makes, what it reads back from a pasted one, and what it finds wrong.
import { describe, expect, it } from 'vitest';
import { EMPTY_DOCKER, commandOf, factsOf, freePort, imageOk, keptOf, neededVar, parseRun, problemsOf, suggestedFolders, suggestedPorts, taken, wordsOf, type Whole } from './docker.pure';
import { readHere, readImage } from './reads';

const whole = (p: Partial<Whole>): Whole => ({ ...EMPTY_DOCKER, ports: [], folders: [], ...p });
/** A pasted line as the line the form makes of it. */
const again = (line: string) => {
  const got = parseRun(line);
  if (!got) throw new Error('not read');
  return { ...got, line: commandOf(whole({ ...got.form, ports: got.form.ports ?? [], folders: got.form.folders ?? [] }), got.env.map((e) => e.name)) };
};

describe('the line', () => {
  it('has every field in its place, and a variable by its name only', () => {
    expect(commandOf(whole({
      image: 'postgres:17', name: 'db', args: '-c shared_buffers=256MB', memory: '512m', cpus: '1.5', network: 'app', extra: '--shm-size 1g',
      ports: [{ id: 1, host: '5432', inside: '5432', reach: 'here' }, { id: 2, host: '8080', inside: '80', reach: 'open' }],
      folders: [{ id: 1, kind: 'volume', from: 'db-data', inside: '/var/lib/postgresql/data', readOnly: false }, { id: 2, kind: 'folder', from: '/home/user/my conf', inside: '/etc/x', readOnly: true }],
    }), ['POSTGRES_PASSWORD'])).toBe(
      "docker run --rm --name db -p 127.0.0.2:5432:5432 -p 8080:80 --env POSTGRES_PASSWORD -v db-data:/var/lib/postgresql/data -v '/home/user/my conf:/etc/x:ro' --network app --memory 512m --cpus 1.5 --shm-size 1g postgres:17 -c shared_buffers=256MB");
  });

  it('is kept with a Stop that ends the container, not only Docker’s client', () => {
    const f = whole({ image: 'alpine', name: 'my-box', args: `sh -c "echo 'a b'"` });
    const words = wordsOf(keptOf(f, ['KEY']))?.words.map((w) => w.text) ?? [];
    expect(words.slice(0, 2)).toEqual(['sh', '-c']);
    expect(words[2]).toBe('trap "_s=1; kill -0 \\$_p 2>/dev/null && { _c=\\$(docker ps -qf label=hoody.start=$0.$$); test \\$_c && docker stop -t 7 \\$_c >/dev/null 2>&1; test \\$_c || { _k=1; kill -9 \\$_p; }; }" TERM; _s=; _k=; echo "Docker starts $0." >&2; '
      + 'docker rm $(docker ps -aqf label=hoody.program=$0 -f status=created) >/dev/null 2>&1; setsid docker run --label hoody.start=$0.$$ --label hoody.program=$0 "$@" & _p=$!; test $_s && { _k=1; kill -9 $_p; }; while kill -0 $_p 2>/dev/null; do wait $_p; _r=$?; done; test $_k && for _i in 1 2 3 4; do sleep 1; docker rm -f $(docker ps -aqf label=hoody.start=$0.$$) && break; done >/dev/null 2>&1; '
      + 'test $_r = 0 || test $_s || { test $_r != 125 && docker info >/dev/null 2>&1; } || { echo "Docker could not start it. The next try is in 60 seconds." >&2; sleep 60; }; exit $_r');
    // $0, then every word of the shown line after `docker run`.
    expect(words.slice(3)).toEqual(['my-box', ...(wordsOf(commandOf(f, ['KEY']))?.words.map((w) => w.text) ?? []).slice(2)]);
    // The daemon's own reading cuts a command at a space followed by one of these.
    expect(keptOf(f, [])).not.toMatch(/\s[;#]/);
    expect(keptOf(whole({ name: 'x' }), [])).toBe('');
  });

  it('keeps words with quotes whole', () => {
    const words = wordsOf(commandOf(whole({ image: 'alpine', args: `sh -c "echo 'a b' && ls"` }), []))?.words.map((w) => w.text);
    expect(words?.slice(-3)).toEqual(['sh', '-c', "echo 'a b' && ls"]);
  });
});

describe('a pasted line', () => {
  it('fills the fields; the password is in no line', () => {
    const got = again('docker run -d --name some-postgres -e POSTGRES_PASSWORD=mysecret -p 5432:5432 -v pgdata:/var/lib/postgresql/data --restart unless-stopped postgres:17');
    expect(got.form).toMatchObject({ image: 'postgres:17', name: 'some-postgres', ports: [{ host: '5432', inside: '5432', reach: 'open' }], folders: [{ kind: 'volume', from: 'pgdata' }], extra: '' });
    expect(got.env).toEqual([{ name: 'POSTGRES_PASSWORD', value: 'mysecret' }]);
    expect(got.restart).toBe('always');
    expect(got.line).not.toContain('mysecret');
    expect(got.notes).toEqual([{ code: 'kept', what: '-d' }]);
  });

  it('several lines, short options written together, and the image’s own arguments', () => {
    const got = again('$ sudo docker run -itp8080:80 \\\n  -eMODE=dev \\\n  --memory=1g \\\n  nginx:1.29 nginx -g "daemon off;"');
    expect(got.form).toMatchObject({ image: 'nginx:1.29', memory: '1g', ports: [{ host: '8080', inside: '80' }] });
    expect(got.env).toEqual([{ name: 'MODE', value: 'dev' }]);
    expect(got.line.endsWith("nginx:1.29 nginx -g 'daemon off;'")).toBe(true);
    // The same when the field it was pasted into dropped the line breaks.
    expect(parseRun('docker run \\  -p 8080:80 \\  nginx')?.form).toMatchObject({ image: 'nginx', ports: [{ host: '8080' }] });
  });

  it('what no field takes stays, word for word', () => {
    const got = again("docker run --gpus all --shm-size=1g --mount type=bind,src=/a,dst=/b -p 9000-9010:9000-9010 -e discovery.type=single-node --label 'a=b c' -v /data --init acme/api:2");
    expect(got.form.extra).toBe("--gpus all --shm-size=1g --mount type=bind,src=/a,dst=/b -p 9000-9010:9000-9010 -e discovery.type=single-node --label 'a=b c' -v /data --init");
    expect(problemsOf(whole({ ...got.form, ports: [], folders: [] }), [])).toEqual([]);
  });

  it('says what only a shell fills in, and never sends it as it stands', () => {
    const got = again('docker run -v $(pwd)/conf:/conf -v ~/data:/data -e KEY=$KEY -e TOKEN --user $(id -u):$(id -g) acme/api && echo ok');
    expect(got.form.folders).toMatchObject([{ kind: 'folder', from: '', inside: '/conf' }, { kind: 'folder', from: '/home/user/data', inside: '/data' }]);
    expect(got.env).toEqual([{ name: 'KEY', value: '' }, { name: 'TOKEN', value: '' }]);
    expect(got.notes.map((n) => n.code)).toEqual(['folder', 'value', 'value', 'shell', 'after']);
    const wrong = problemsOf(whole({ ...got.form, ports: [], folders: got.form.folders ?? [] }), got.env);
    expect(wrong.map((p) => p.code)).toEqual(['folder', 'shell']);
  });

  it('127.0.0.1 stays private: on this computer that is 127.0.0.2', () => {
    const got = again('docker run -p 127.0.0.1:6379:6379 redis');
    expect(got.line).toContain('-p 127.0.0.2:6379:6379');
    expect(got.notes).toEqual([{ code: 'private', what: '6379' }]);
  });

  it('is none without an image, with an open quote, or when it is another command', () => {
    for (const line of ['docker run -d', "docker run -e A='x redis", 'docker ps', 'npm run dev', 'postgres']) expect(parseRun(line)).toBeNull();
  });
});

describe('what an image says of itself', () => {
  it('its ports and folders are the beginning: a database stays on the computer, a web page moves above 1024', () => {
    const pg = factsOf({ 'linux/arm64': {}, 'linux/amd64': { config: { ExposedPorts: { '5432/tcp': {} }, Volumes: { '/var/lib/postgresql/data': {} } } } });
    expect(suggestedPorts(pg, [])).toMatchObject([{ host: '5432', inside: '5432', reach: 'here' }]);
    expect(suggestedFolders(pg, 'db')).toMatchObject([{ kind: 'volume', from: 'db-data', inside: '/var/lib/postgresql/data' }]);
    expect(suggestedPorts(factsOf({ ExposedPorts: { '80/tcp': {} } }), ['0.0.0.0:8080'])).toMatchObject([{ host: '8081', inside: '80', reach: 'open' }]);
    expect(suggestedPorts({ ports: ['1', '2', '3'], folders: [] }, [])).toEqual([]);
  });

  it('a port in use: a private one minds only its own address and those that take all', () => {
    expect(taken('5432', 'here', ['127.0.0.1:5432'])).toBe(false);
    expect(taken('5432', 'here', ['[::]:5432'])).toBe(true);
    expect(taken('5432', 'open', ['127.0.0.1:5432'])).toBe(true);
    expect(freePort('5432', 'here', ['0.0.0.0:5432'], ['5433'])).toBe('5434');
  });

  it('postgres needs a password, or what stands in for it', () => {
    expect(neededVar('postgres:17', [])).toEqual({ name: 'POSTGRES_PASSWORD', set: false });
    expect(neededVar('docker.io/library/postgres', [{ name: 'POSTGRES_HOST_AUTH_METHOD', value: 'trust' }])?.set).toBe(true);
    expect(neededVar('mysql', [], '--env-file /home/user/db.env')?.set).toBe(true);
    expect(neededVar('acme/postgres', [])).toBeNull();
  });
});

describe('checks', () => {
  it('finds each wrong field', () => {
    const f = whole({
      image: 'Post gres', memory: 'lots', cpus: '0', args: '"open', extra: '--restart always',
      ports: [{ id: 1, host: '3000', inside: '80', reach: 'open' }, { id: 2, host: '', inside: '80', reach: 'open' }],
      folders: [{ id: 1, kind: 'volume', from: 'x', inside: '/a', readOnly: false }, { id: 2, kind: 'volume', from: 'xx', inside: 'a', readOnly: false }],
    });
    expect(problemsOf(f, [{ name: 'PATH', value: '/x' }], ['*:3000']).map((p) => p.code)).toEqual(['image', 'envOwn', 'portTaken', 'port', 'volume', 'folderInside', 'memory', 'cpus', 'quote', 'option']);
    expect(problemsOf(whole({ image: 'alpine', args: "sh -c 'a ; b'" }), []).map((p) => p.code)).toEqual(['cut']);
  });

  it('image names', () => {
    for (const ok of ['postgres', 'postgres:17-alpine', 'ghcr.io/acme/api:1.2', 'localhost:5000/x', `redis@sha256:${'a'.repeat(64)}`]) expect(imageOk(ok), ok).toBe(true);
    for (const no of ['', 'Postgres', 'a b', 'x;ls', '-v', 'https://hub.docker.com/_/redis', "a'b", 'a$(ls)']) expect(imageOk(no), no).toBe(false);
  });
});

describe('the two reads', () => {
  it('Docker and the ports in use', () => {
    expect(readHere('DOCKER\nUP\nL 0.0.0.0:22\nL *:80\n')).toMatchObject({ docker: 'up', listening: ['0.0.0.0:22', '*:80'] });
    expect(readHere('L 0.0.0.0:22\n').docker).toBe('none');
  });

  it('an image: on the computer, at its registry, not there, closed, not known', () => {
    expect(readImage({ out: 'HERE\n{"ExposedPorts":{"6379/tcp":{}}}\n', err: '', code: 0 })).toEqual({ state: 'found', here: true, facts: { ports: ['6379'], folders: [] } });
    expect(readImage({ out: 'HUB\n', err: 'ERROR: docker.io/library/postgres:nope99: not found\n', code: 1 })).toEqual({ state: 'missing' });
    expect(readImage({ out: 'HUB\n', err: 'ERROR: pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed\n', code: 1 })).toEqual({ state: 'closed' });
    expect(readImage({ out: 'HUB\n', err: 'ERROR: toomanyrequests: rate limit\n', code: 1 })).toEqual({ state: 'unread' });
  });
});
