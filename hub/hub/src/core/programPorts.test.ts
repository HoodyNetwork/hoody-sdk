import { describe, expect, it } from 'vitest';
import { portsOf, saidPorts, takeSaid } from './programPorts';
import { webPort, type Listener } from './computerRuntime';

// As a real computer answers: two web servers, one added with its port, one without.
const answer = () => ({ programs: [
  { id: 1, name: 'hoody-terminal', command: '/hoody/plugins/terminal/hoody-terminal -p 76', hoody_kit: true },
  { id: 20, name: 'http.server', command: 'python3 -m http.server 8123', environment: {}, hoody_kit: false },
  { id: 21, name: 'http.server-2', command: 'python3 -m http.server 8125', environment: {}, ready_port: 8125, hoody_kit: false },
] });
const at = (port: number, kind: Listener['kind'] = 'web'): Listener => ({ port, program: 'http.server', kind });
const both = new Set(['20', '21']);
const ports = (programs: object[], running: string[], listeners: Listener[] | undefined) => Object.fromEntries(portsOf(saidPorts({ programs }), new Set(running), listeners));

describe('the port of a program', () => {
  it('is the one it was added with, or the one in its command that listens', () => {
    expect(Object.fromEntries(portsOf(saidPorts(answer()), both, [at(8123), at(8125)]))).toEqual({ 20: 8123, 21: 8125 });
  });
  it('a number in the command that nobody listens on is no port; the one it was added with stays', () => {
    expect(Object.fromEntries(portsOf(saidPorts(answer()), both, []))).toEqual({ 21: 8125 });
    expect(Object.fromEntries(portsOf(saidPorts(answer()), both, undefined))).toEqual({ 21: 8125 });
  });
  it('a stopped program does not take the port of another one', () => {
    expect(Object.fromEntries(portsOf(saidPorts(answer()), new Set(['21']), [at(8123)]))).toEqual({ 21: 8125 });
  });
  it('two programs that name one port, in the command or as the one they are ready at: said for neither', () => {
    expect(ports([{ id: 5, command: 'serve -l 3000' }, { id: 6, command: 'node a.js --port=3000' }], ['5', '6'], [at(3000)])).toEqual({});
    expect(ports([{ id: 5, command: 'a', ready_port: 3000 }, { id: 6, command: 'b', ready_port: 3000 }], ['5', '6'], [at(3000)])).toEqual({});
  });
  it('a program that only calls a port does not take the address of the one that serves it', () => {
    const calls = ['curl http://localhost:3000/health', 'watch localhost:3000', 'node w.js --api=http://127.0.0.1:3000', 'probe 127.0.0.1:3000'];
    for (const command of calls) expect(ports([{ id: 5, command: 'node server.js' }, { id: 6, command }], ['5', '6'], [at(3000)]), command).toEqual({});
  });
  it('a number that is no port, a port elsewhere and the inside of a container give no address', () => {
    const others = [
      'node w.js --timeout 3000', 'node --max-old-space-size=3000 w.js', 'TTL=3000 w', 'sh -c "node w.js --timeout 3000"', "sh -c 'TTL=3000 w'", 'node w.js --timeout="3000"', 'TTL="3000" w', 'node w.js --timeout 3000; echo done',
      'w 10.0.0.5:3000', 'w api.internal:3000', 'w LOCALHOST:3000', 'w [::1]:3000', 'w [2001:db8::1]:3000', 'w [fe80::1]:3000',
      'docker run -p 9000:3000 x', 'docker run -p 127.0.0.1:9000:3000 x', 'docker run -p 0.0.0.0:9000:3000 x', 'docker run -p [::]:9000:3000 x', 'docker run --publish=9000:3000 x', 'docker run -p 9000:3000/tcp x', 'docker run -p "9000:3000" x', 'docker run -p 127.0.0.1::3000 x', 'docker run -p 3000:3000/udp x', 'docker run --env=TTL=3000 x',
      'w -interval 3000', 'w -ttl 3000', 'w -poll 3000', 'w --report-interval 3000', 'w --server-timeout 3000', 'REPORT_MS=3000 w', 'HOST_TIMEOUT=3000 w', 'w --export-batch=3000', 'w --timeout:3000', 'java -Dhttp.timeout=3000 -jar w.jar', 'w --db.timeout=3000',
      'w --report 3000', 'REPORT=3000 w', 'w --export=3000', 'w --viewport 3000', 'DB_PORT=3000 w', 'w --redis-port 3000', 'w --range=3000:4000', 'chown 3000:3000 /data',
      'docker run -p 3000 x', 'docker run -e PORT=3000 x', 'docker run -u 3000:3000 x', 'docker run --ulimit nofile=3000:3000 x', 'docker run -p 127.0.0.1:9000:3000/udp x',
    ];
    for (const command of others) expect(ports([{ id: 5, command: 'npm start' }, { id: 6, command }], ['5', '6'], [at(3000)]), command).toEqual({});
  });
  it.each([
    'serve -l 3000', 'serve -sl 3000', 'next start -H 0.0.0.0 -p 3000', 'app --bind=0.0.0.0:3000', 'app --bind [::]:3000', 'gunicorn -w 4 -b :3000 app:app', 'APP_PORT=3000 node a.js', 'sh -c "node a.js --port 3000"', 'npm start -- 3000',
    'docker run -p 3000:80 x', 'docker run -p 0.0.0.0:3000:80/tcp x', 'npx esbuild --servedir=dist --serve=3000', 'ASPNETCORE_URLS=http://0.0.0.0:3000 dotnet a.dll', 'puma -b tcp://0.0.0.0:3000', 'caddy file-server --listen http://:3000',
    'docker run --publish 3000:80 x', 'docker run --publish=0.0.0.0:3000:80/tcp x', 'java -Dserver.port=3000 -jar a.jar', 'streamlit run app.py --server.port 3000', 'java -jar jenkins.war --httpPort=3000', 'python manage.py runserver --noreload 3000', 'python3 -m http.server --cgi 3000',
    'ASPNETCORE_URLS="http://localhost:5000;http://0.0.0.0:3000" dotnet a.dll', 'sh -c "API=http://api:8080&&PORT=3000 node a.js"', 'app --origin https://example.com 3000', 'app --port:3000',
    'docker run -dp 3000:80 x', 'docker run -p3000:80 x', 'docker run -u 1000:1000 -p 3000:80 x', 'docker run --network host -e PORT=3000 x', 'sh -c "chown 1000:1000 /data && node a.js --port 3000"', 'app --schedule 09:30 --port 3000',
    'app --urls=http://0.0.0.0:3000,http://localhost:5000', 'ASPNETCORE_HTTP_PORTS=3000 dotnet a.dll', 'app --port="3000"',
  ])('the port in %s, whoever runs beside it', (command) => {
    expect(ports([{ id: 5, command }, { id: 6, command: 'npm start' }, { id: 7, command: 'node w.js --timeout 3000' }], ['5', '6', '7'], [at(3000)])).toEqual({ 5: 3000 });
  });
  it('two programs, each with a number that is the port of the other one: neither gets it', () => {
    expect(ports([{ id: 5, command: 'node a.js --timeout 5000' }, { id: 6, command: 'node b.js --timeout 3000' }], ['5', '6'], [at(3000), at(5000)])).toEqual({});
  });
  it('of a container only what it publishes', () => {
    expect(ports([{ id: 5, command: 'npm start' }, { id: 6, command: 'docker run -e PORT=3000 -p 8080:3000 x' }], ['5', '6'], [at(3000), at(8080)])).toEqual({ 6: 8080 });
  });
  it.each(['a', 'a.', '-a', 'a-port', '1', '1.', ':', '[', ' '])('a very long command of %j is read to its end', (x) => {
    expect(ports([{ id: 5, command: x.repeat(100_000) + ' --port 3000' }], ['5'], [at(3000)])).toEqual({ 5: 3000 });
  });
  it('a port of a port range belongs to that program, whoever names it', () => {
    const api = { id: 4, command: 'api', port_range: { start: 8000, end: 8003 } };
    expect(ports([api, { id: 5, command: 'worker 8001' }, { id: 6, command: 'b', ready_port: 8002 }], ['4', '5', '6'], [at(8001), at(8002)])).toEqual({});
  });
  it("a port of Hoody's own programs is nobody's", () => {
    const own = { ...at(76), kit: { name: 'terminal' } } as Listener;
    expect(ports([{ id: 5, command: 'x 76' }, { id: 6, command: 'y', ready_port: 76 }], ['5', '6'], [own])).toEqual({});
    // Also while it rests and nothing listens, or what listens is not known: its range says it.
    const rests = { id: 1, command: 'hoody-files', hoody_kit: true, port_range: { start: 78, end: 78 } };
    expect(ports([rests, { id: 6, command: 'y', ready_port: 78 }], ['6'], undefined)).toEqual({});
    // A computer names most of them only among the system's ports.
    expect(Object.fromEntries(portsOf(saidPorts({ programs: [{ id: 6, command: 'y', ready_port: 76 }] }), new Set(['6']), [], [76]))).toEqual({});
  });
  it('more than one that listens: its first one, never two', () => {
    expect(ports([{ id: 5, command: 'docker run -p 8080:80 -p 9090:90 web' }], ['5'], [at(9090), at(8080)])).toEqual({ 5: 8080 });
  });
  it('keeps numbers only: --port=, host:port, PORT; no other value of the environment', () => {
    const said = saidPorts({ programs: [{ id: 7, command: 'app --port=3000 --bind 0.0.0.0:4000 v1.8080x', environment: { PORT: '5000', TOKEN: '6000' } }] });
    expect(said.get('7')).toEqual({ ready: null, named: [5000, 3000, 4000] });
  });
  it('the answer is empty once it was read, whatever it was', () => {
    const got = answer();
    expect(takeSaid(got).size).toBe(2);
    expect(got).toEqual({});
    expect(takeSaid(null).size).toBe(0);
    expect(takeSaid({ programs: 'x' }).size).toBe(0);
  });
  it('a web address opens what listens to everyone, no database and nothing for the computer itself only', () => {
    expect([webPort(3000, [at(3000)]), webPort(3000, [at(3000, 'local')]), webPort(5433, [at(5433, 'other')])]).toEqual([true, false, false]);
    expect([webPort(3000, undefined), webPort(5432, [])]).toEqual([true, false]);
  });
});
