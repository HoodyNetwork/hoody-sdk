// A skill written here, the pure part: its name, its file, what the agent's answers say, and what proves a lost write.
import { describe, expect, it } from 'vitest';
import { skillsOf } from './logic';
import { aboutLine, genOf, madeOf, skillFile, skillNameFrom, skillNameOk, writeProved } from './make';

describe('the name', () => {
  it('what is typed after "/" in small letters, without the slash', () => {
    expect(skillNameFrom('/Release-Check')).toBe('release-check');
    expect(skillNameFrom('')).toBe('');
  });
  it('small letters, digits, - and _, starting with a letter or a digit, at most 64', () => {
    for (const ok of ['a', 'release-check', '7zip', 'a_b', 'a'.repeat(64)]) expect(skillNameOk(ok)).toBe(true);
    for (const no of ['', '-a', '_a', 'A', 'a b', 'a/b', 'a.b', 'été', '..', 'a'.repeat(65)]) expect(skillNameOk(no)).toBe(false);
  });
});

describe('the file', () => {
  it('quotes both header values, so a mark in them never changes the header', () => {
    expect(skillFile({ name: '123', about: 'Say "hi": #1\n---\nname: x', text: '\nDo it.\n\n' })).toBe('---\nname: "123"\ndescription: "Say \\"hi\\": #1 --- name: x"\n---\n\nDo it.\n');
    expect(aboutLine('  a\n b ')).toBe('a b');
  });
});

describe('the agent\'s answers', () => {
  it('made: its root and a folder of the name asked for; anything else says nothing', () => {
    expect(madeOf({ root_dir: '/u', rel_dir: 'a', path: '/u/a/SKILL.md' }, 'a')).toEqual({ rootDir: '/u', relDir: 'a' });
    for (const bad of [null, {}, { root_dir: '/u' }, { root_dir: 'u', rel_dir: 'a' }, { root_dir: '/u', rel_dir: 'b' }, { root_dir: 1, rel_dir: 'a' }]) expect(madeOf(bad, 'a')).toBeNull();
  });
  it('the token of the bytes read: a positive whole number beside a text', () => {
    expect(genOf({ content: '', gen: 7 })).toBe(7);
    for (const bad of [null, { gen: 7 }, { content: '' }, { content: '', gen: 0 }, { content: '', gen: '7' }, { content: '', gen: 1.5 }]) expect(genOf(bad)).toBeNull();
  });
});

describe('a lost write', () => {
  const list = (description: string, o: Record<string, unknown> = {}, at = { computer: 'c1', realm: 'global' }) =>
    skillsOf({ items: [{ name: 'a', description, root_id: 'user', root_dir: '/u', rel_dir: 'a', dir: '/u/a', ...o }], meta: { total: 1 } }, at);
  const id = { computer: 'c1', realm: 'global', dir: '/u/a', about: 'Check it' };
  it('is proved by its own folder showing the description sent, on its computer and realm', () => {
    expect(writeProved(id, [[list('Check it')]])).toBe('applied');
  });
  it('is not proved by the placeholder, another folder, a broken file, another place, or a description that is the placeholder\'s', () => {
    expect(writeProved(id, [[list('TODO')]])).toBeUndefined();
    expect(writeProved(id, [[list('Check it', { dir: '/p/a' })]])).toBeUndefined();
    expect(writeProved(id, [[list('Check it', { parse_err: 'x' })]])).toBeUndefined();
    expect(writeProved(id, [[list('Check it', {}, { computer: 'c2', realm: 'global' })]])).toBeUndefined();
    expect(writeProved(id, [[list('Check it', {}, { computer: 'c1', realm: 'r' })]])).toBeUndefined();
    expect(writeProved({ ...id, about: 'TODO' }, [[list('TODO')]])).toBeUndefined();
    expect(writeProved(null, [[list('Check it')]])).toBeUndefined();
  });
});
