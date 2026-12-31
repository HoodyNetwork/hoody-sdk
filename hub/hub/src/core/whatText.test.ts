// What a typed or pasted text means, on the sample world: every form of a link and an id finds its own thing, and nothing else.
import { describe, expect, it } from 'vitest';
import { computersMeant, isPrivate, placeMeant, whatText, type FindableComputer, type TextEnv } from './whatText';
import { fixtureWorld } from './world';

const ENV: TextEnv = { origin: 'https://hoody.com', proxy: 'computers.hoody.com' };
const HOME = '6a0000000000000000000001', ACME = '6a0000000000000000000002';
const ATLAS = 'c0a7150000000000000000a1', BOREALIS = 'c0a7150000000000000000b2';
const LIST: FindableComputer[] = fixtureWorld.computers.map((c) => ({
  id: c.id, name: c.name, project: c.project_id, projectName: fixtureWorld.projects.find((p) => p.id === c.project_id)?.name, ssh: `${c.name}.ssh.cloud.example`,
  place: `${c.server.city}, ${c.server.country_name}`, server: { id: c.server_id, name: c.server_display_name, host: c.server_name, city: c.server.city },
}));
const found = (text: string) => computersMeant(whatText(text, ENV), LIST).map((c) => c.name);
const kind = (text: string) => whatText(text, ENV).kind;
const shut = (text: string) => isPrivate(whatText(text, ENV));
const host = (program: string) => `https://${ACME}-${BOREALIS}-${program}.fra-7.computers.hoody.com`;

describe('a computer', () => {
  it.each([
    ['its id', BOREALIS], ['its id in capitals', BOREALIS.toUpperCase()], ['the end of its id', '0000b2'], ['its id as it is shown', 'c0a7…00b2'], ['the same with three dots', 'c0a7...00b2'],
    ['a label before the id', `Computer ID: ${BOREALIS}`], ['its name', 'boreal'], ['its name in a link', 'borealis.00b2'], ['a name of before, with the long end', 'oldname.0000000000b2'],
    ['the terminal', host('terminal-1')], ['its short name', host('t-1')], ['files with a path', `${host('files-1')}/home/user/notes.md?x=1`], ['a port', `${host('http-3000')}/`],
    ['the address without https', host('display-3').slice(8)], ['the address as it is shown', '6a00…0002-c0a7…00b2-terminal-1.fra-7.computers.hoody.com'],
    ['another domain of ours', `https://${ACME}-${BOREALIS}-notes-1.fra-7.computers.hoody.com/`],
    ['the SSH host', `${ACME}-${BOREALIS}-ssh.fra-7.computers.hoody.com`], ['the SSH host by name', 'borealis.ssh.cloud.example'],
    ['an ssh command', `ssh -p 22 -i ~/.ssh/id_ed25519 user@${ACME}-${BOREALIS}-ssh.fra-7.computers.hoody.com`], ['an ssh command by name', '$ ssh borealis.ssh.cloud.example'],
    ['an ssh command with a command', 'ssh -L 3000:localhost:3000 root@borealis.ssh.cloud.example uptime'], ['scp', 'scp ./a.txt user@borealis.ssh.cloud.example:/tmp/'],
    ['a Hub link', 'https://hoody.com/auth/home#/computers?sel=borealis.0000000000b2&tab=desktop'], ['the short Hub link', '#/computers?sel=borealis.00b2'],
    ['a Board link', '#/board/open/borealis.00b2/terminal-1'], ['an API address', `https://api.hoody.com/api/v1/computers/${BOREALIS}/stats`],
    ['an API path', `GET /api/v1/computers/${BOREALIS}`], ['curl', `curl -H "Authorization: Bearer x" https://api.hoody.com/api/v1/computers/${BOREALIS}`],
  ])('is found by %s', (_, text) => expect(found(text)).toEqual(['borealis']));

  it.each([
    ['spaces', `   ${host('terminal-1')}  `], ['quotes', `"${host('terminal-1')}"`], ['curly quotes', `“${host('terminal-1')}”`], ['angle brackets', `<${host('terminal-1')}/>`],
    ['a round bracket left over', `${host('terminal-1')})`], ['a full stop', `${host('terminal-1')}.`], ['a Markdown link', `[my terminal](${host('terminal-1')})`], ['a slash', `${host('terminal-1')}/`],
    ['a break in the middle', `${host('terminal-1').slice(0, 40)}\n  ${host('terminal-1').slice(40)}`], ['a break at the end', `${host('terminal-1')}\r\n`], ['an invisible character', `\u200b${host('terminal-1')}`],
    ['two links', `${host('terminal-1')}\nhttps://example.com/`],
  ])('is found through %s', (_, text) => expect(whatText(text, ENV)).toMatchObject({ kind: 'program', computer: BOREALIS, program: 'terminal', n: 1, alone: true, sure: true }));

  it('is found with its neighbours by a project, a server and a place', () => {
    expect(found(HOME)).toEqual(['atlas', 'cedar', 'fjord']);
    expect(found('5e0000000000000000000012')).toEqual(['atlas', 'cedar', 'granite']);
    for (const text of ['Swift Otter', 'n12', 'singap', `/api/v1/servers/5e0000000000000000000012`, '#/computers/servers?server=n12']) expect(found(text), text).toEqual(['atlas', 'cedar', 'granite']);
    for (const text of ['Acme staging', `/api/v1/projects/${ACME}/computers`, 'https://hoody.com/auth/home#/computers/projects?psel=Acme+staging.0002&win=project-overview']) expect(found(text), text).toEqual(['borealis', 'ember', 'granite']);
    expect(found('germany')).toEqual(['borealis', 'ember']);
    expect(found('singapore cedar')).toEqual(['cedar']);
  });

  it('is not found by what only looks alike', () => {
    for (const text of ['c0a7150000000000000000ff', 'borealis.00a1', `https://${ACME}-c0a7150000000000000000ff-terminal-1.fra-7.computers.hoody.com`, 'https://borealis.example.com/', 'ssh nobody.example', '#/computers?sel=borealis.0000000000ff', '']) expect(found(text), text).toEqual([]);
  });
});

describe('the rest', () => {
  it('words stay words', () => {
    for (const text of ['why is my site down?', 'borealis', 'node project', '/home/user/app', 'a', 'files on atlas']) expect(kind(text), text).toBe('words');
  });
  it('a word that could be a part of an id finds a computer of that name too', () => {
    const cafe = { id: 'c0a7150000000000000009ff', name: 'cafe' };
    expect(computersMeant(whatText('cafe', ENV), [cafe]).length).toBe(1);
    expect(computersMeant(whatText('cafe.dev', ENV), [{ ...cafe, name: 'cafe.dev' }]).length).toBe(1);
  });
  it('a repository is named', () => {
    for (const text of ['https://github.com/oven-sh/bun', 'https://github.com/oven-sh/bun/tree/main/docs', 'git@github.com:oven-sh/bun.git', 'git clone https://github.com/oven-sh/bun.git', 'github.com/oven-sh/bun']) expect(whatText(text, ENV), text).toMatchObject({ kind: 'repo', repo: 'oven-sh/bun' });
  });
  it('an address only a list can tell is a host', () => {
    expect(whatText('https://acme-docs.hoody.link/guide?a=1', ENV)).toMatchObject({ kind: 'host', host: 'acme-docs.hoody.link', sure: true });
    expect(whatText('https://quiet-amber-heron-bot.hoody.bot/v1', ENV)).toMatchObject({ kind: 'host', host: 'quiet-amber-heron-bot.hoody.bot' });
    expect(whatText('docs.acme.dev', ENV)).toMatchObject({ kind: 'host', sure: false });
  });
  it('a chat, a Bot and a note are found by the id in their address', () => {
    const chat = '/ai/c/ses_4f1a2b3c4d5e?computer=atlas.00a1&realm=global&idend=0000000000a1';
    expect(placeMeant(chat, whatText('ses_4f1a2b3c4d5e', ENV))).toBe(true);
    expect(placeMeant(chat, whatText('https://hoody.com/auth/home#' + chat, ENV))).toBe(true);
    expect(placeMeant(chat, whatText('ses_4f1a2b3c4dff', ENV))).toBe(false);
    const note = `/notes?sel=${ATLAS}~0a1b2c3d4e5f6a7b8c9d0e1f`;
    expect(placeMeant(note, whatText('0a1b2c3d4e5f6a7b8c9d0e1f', ENV))).toBe(true);
    expect(placeMeant(note, whatText(`${ATLAS}~0a1b2c3d4e5f6a7b8c9d0e1f`, ENV))).toBe(true);
  });
});

describe('nothing of a pasted address acts', () => {
  it('a command, a path and a sign-in in it are dropped', () => {
    const m = whatText(`https:${'//'}me:secret@${ACME}-${BOREALIS}-terminal-1.fra-7.computers.hoody.com/api/v1/x?cmd=rm%20-rf&shell=sh#open_url=x`, ENV);
    expect(m).toMatchObject({ kind: 'program', computer: BOREALIS, program: 'terminal', n: 1 });
    const { text: _, ...parts } = m;
    expect(JSON.stringify(parts)).not.toMatch(/cmd|shell|secret|open_url/);
  });
  it('a Hub address keeps its page and what it selects', () => {
    expect(whatText('https://hoody.com/auth/home#/bots?sel=k1&do=delete&drawer=new&settings=model&open_realm=x&tab=files', ENV)).toMatchObject({ kind: 'hub', to: '/bots?sel=k1&tab=files' });
    expect(kind('#//evil.example/x')).toBe('words');
    expect(kind('https://evil.example/#/computers?sel=a')).toBe('host');
  });
});

describe('what is private', () => {
  it('a link or an id is, a question and a word are not', () => {
    for (const text of [BOREALIS, 'c0a7…00b2', '0a1b2c3d4e', host('terminal-1'), `ssh user@${ACME}-${BOREALIS}-ssh.fra-7.computers.hoody.com`, 'ssh me@borealis', 'ssh -p 22 borealis', `curl ${host('http-3000')}`, 'https://example.com/a', `/api/v1/computers/${ATLAS}`]) expect(shut(text), text).toBe(true);
    for (const text of ['cafe', '2024', 'node.js', 'why is my site down?', `why is ${host('http-3000')} so slow today`, 'https://github.com/oven-sh/bun', '']) expect(shut(text), text).toBe(false);
  });
  it('a word behind ssh is a search too, and still finds the computer of that name', () => {
    for (const text of ['ssh keys', 'ssh key', 'ssh access', 'ssh into my server', 'rsync backup', 'ssh borealis']) expect(shut(text), text).toBe(false);
    expect(computersMeant(whatText('ssh keys', ENV), LIST)).toEqual([]);
    expect(computersMeant(whatText('ssh borealis', ENV), LIST).map((c) => c.name)).toEqual(['borealis']);
  });
});

it('the words of 500 computers are made ready once, however often one types', () => {
  let reads = 0;
  const many = Array.from({ length: 500 }, (_, i): FindableComputer => ({ ...LIST[i % LIST.length]!, id: i.toString(16).padStart(24, 'a'), name: `web-${i}`, get location() { reads++; return 'Singapore'; } }));
  const texts = ['web-49', 'singapore', 'c0a7', host('terminal-1'), 'a'.repeat(20) + '01f3'];
  for (let i = 0; i < 20; i++) for (const text of texts) computersMeant(whatText(text, ENV), many);
  expect(reads).toBe(500);
});
