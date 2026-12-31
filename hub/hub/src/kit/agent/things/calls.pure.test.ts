// What a command did in Notes, read from the command itself: exact ids or nothing, and a change only where it is certain.
import { describe, expect, it } from 'vitest';
import { noteCalls, notesOf } from './calls.pure';

const C = 'c0a7150000000000000000a1', NB = 'b2c3d4e5f6a7b8c9d0e1f2a3', N = 'a1b2c3d4e5f6a7b8c9d0e1f1', N2 = 'a1b2c3d4e5f6a7b8c9d0e1f2';
const append = (id = N, text = "'One'") => `hoody -c ${C} notes document append --notebook-id ${NB} --node-id ${id} --type paragraph --text ${text}`;

describe('noteCalls', () => {
  it('a read, with the computer in front or at the end, long or short', () => {
    expect(noteCalls(`hoody --computer ${C} notes document get --notebook-id ${NB} --node-id ${N} --format md`)).toEqual([{ on: C, notebook: NB, id: N, did: 'read' }]);
    expect(noteCalls(`hoody notes document get --node-id=${N} --format md -c ${C}`)).toEqual([{ on: C, id: N, did: 'read' }]);
    expect(noteCalls(`hoody notes nodes get --node-id ${N}`)).toEqual([{ id: N, did: 'read' }]);
  });
  it('an append is a change, with its text line by line', () => {
    expect(noteCalls(append(N, "'One\n\nTwo'"))).toEqual([{ on: C, notebook: NB, id: N, did: 'changed', added: ['One', 'Two'] }]);
    expect(noteCalls(append(N, '"It\'s \\"here\\""'))[0]?.added).toEqual(['It\'s "here"']);
  });
  it('a whole replace is a change without counted lines; a delete says so', () => {
    expect(noteCalls(`hoody notes document update --node-id ${N} --content 'x'`)).toEqual([{ id: N, did: 'changed' }]);
    expect(noteCalls(`hoody notes nodes delete --node-id ${N} --yes`)).toEqual([{ id: N, did: 'deleted' }]);
  });
  it('several joined with && all count', () => {
    expect(noteCalls(`${append()} && ${append(N2)}`).map((x) => [x.id, x.did])).toEqual([[N, 'changed'], [N2, 'changed']]);
  });
  it('where a failure would not show, a change is not certain', () => {
    for (const line of [`${append()}; echo ok`, `${append()} || true`, `${append()} | cat`, `${append()}\necho ok`, `false || ${append()}`, `${append()} &`]) {
      expect(noteCalls(line).map((x) => x.did), line).toEqual(['read']);
    }
    expect(noteCalls(`echo start; ${append()}`).map((x) => x.did)).toEqual(['changed']);
    expect(noteCalls(append(), false).map((x) => x.did)).toEqual(['read']);
  });
  it('a variable, a substitution or a pattern in it: nothing', () => {
    for (const line of [`hoody notes document get --node-id $ID`, `hoody notes document get --node-id "${N}$X"`, `hoody notes document get --node-id \`cat id\``, `hoody notes document append --node-id ${N} --text "$(cat x)"`, `hoody notes nodes get --node-id ${N}*`]) {
      expect(noteCalls(line), line).toEqual([]);
    }
  });
  it('a command that is only written about, quoted or fed in: nothing', () => {
    for (const line of [`echo "hoody notes document get --node-id ${N}"`, `echo hoody notes document get --node-id ${N}`, `# hoody notes document get --node-id ${N}`, `cat <<E\nhoody notes document get --node-id ${N}\nE`, `grep 'hoody notes nodes get --node-id ${N}' log.txt`, `my-hoody notes nodes get --node-id ${N}`]) {
      expect(noteCalls(line), line).toEqual([]);
    }
  });
  it('no id, an odd id, an odd computer or another program: nothing', () => {
    for (const line of ['hoody notes nodes list', 'hoody notes nodes get --node-id a/b', 'hoody notes nodes get --node-id', `hoody -c '../x' notes nodes get --node-id ${N}`, `hoody bots list --node-id ${N}`, `hoody notes nodes get --node-id 'unclosed`]) {
      expect(noteCalls(line), line).toEqual([]);
    }
  });
  it('redirects and line breaks inside one command change nothing', () => {
    expect(noteCalls(`hoody notes nodes get \\\n  --node-id ${N} 2>&1 > out.txt`)).toEqual([{ id: N, did: 'read' }]);
    expect(noteCalls(`hoody notes document append --node-id ${N} --text 'a' 2>/dev/null`)[0]?.did).toBe('changed');
  });
  it('a very long command is not read, and one command gives at most twenty', () => {
    expect(noteCalls(`${append()} ${'x'.repeat(100_001)}`)).toEqual([]);
    expect(noteCalls(Array.from({ length: 30 }, () => append()).join(' && '))).toHaveLength(20);
  });
});

describe('notesOf', () => {
  it('reads only the shell tool and only its command', () => {
    expect(notesOf('bash', { command: append() }).notes).toHaveLength(1);
    expect(notesOf('write_file', { command: append() })).toEqual({});
    expect(notesOf('bash', { description: append() })).toEqual({});
    expect(notesOf('bash', undefined)).toEqual({});
    expect(notesOf('bash', { command: 'ls' })).toEqual({});
  });
  it('a command sent to the background: its note, never as a change', () => {
    expect(notesOf('bash', { command: append(), background: true }).notes?.map((x) => [x.id, x.did, x.added])).toEqual([[N, 'read', undefined]]);
    expect(notesOf('bash', { command: append(), background: false }).notes?.[0]?.did).toBe('changed');
  });
  it('a call that came without its input: its summary, and never as a change', () => {
    expect(notesOf('bash', undefined, `$ ${append()}`).notes?.map((x) => [x.id, x.did, x.added])).toEqual([[N, 'read', undefined]]);
    expect(notesOf('write_file', undefined, append())).toEqual({});
    expect(notesOf('bash', { description: 'x' }, append())).toEqual({});
  });
});
