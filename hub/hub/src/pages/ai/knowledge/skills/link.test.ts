// Which links to a skill the Hub understands, and what it asks the agent for: a source ("owner/repo" or a domain) and, where the
// link names one, a skill of it.
import { describe, expect, it } from 'vitest';
import { folderNote, isSkillLink, skillLink } from './link';

const skill = (source: string, skillId: string, more: object = {}) => ({ k: 'skill', ref: { provider: 'skills.sh', source, skillId }, ...more });
const from = (source: string, more: object = {}) => ({ k: 'source', source, ...more });

describe('links that name one skill', () => {
  it.each([
    ['https://github.com/atlas/skills/tree/main/skills/changelog', skill('atlas/skills', 'changelog', { path: 'skills/changelog' })],
    ['https://github.com/atlas/skills/blob/main/skills/changelog/SKILL.md', skill('atlas/skills', 'changelog', { path: 'skills/changelog' })],
    ['https://github.com/atlas/skills/tree/main/skills/changelog/?tab=readme#top', skill('atlas/skills', 'changelog', { path: 'skills/changelog' })],
    ['github.com/atlas/skills/tree/main/changelog', skill('atlas/skills', 'changelog', { path: 'changelog' })],
    ['https://raw.githubusercontent.com/atlas/skills/main/skills/changelog/SKILL.md', skill('atlas/skills', 'changelog', { path: 'skills/changelog' })],
    ['https://raw.githubusercontent.com/atlas/skills/refs/heads/main/skills/changelog/SKILL.md', skill('atlas/skills', 'changelog', { path: 'skills/changelog' })],
    ['https://skills.sh/atlas/skills/changelog', skill('atlas/skills', 'changelog')],
    ['https://www.skills.sh/atlas/skills/changelog/', skill('atlas/skills', 'changelog')],
    ['https://skills.sh/site/docs.example.com/writer', skill('docs.example.com', 'writer')],
    ['https://example.com/.well-known/agent-skills/writer/SKILL.md', skill('example.com', 'writer')],
    ['https://www.example.com/.well-known/skills/writer/', skill('example.com', 'writer')],
  ])('%s', (text, want) => {
    expect(skillLink(text)).toEqual(want);
    expect(isSkillLink(text)).toBe(true);
  });

  it('keeps a branch that is not the usual one, for the line that says so', () => {
    expect(skillLink('https://github.com/atlas/skills/tree/next/skills/changelog')).toEqual(skill('atlas/skills', 'changelog', { path: 'skills/changelog', branch: 'next' }));
    expect(skillLink('https://raw.githubusercontent.com/atlas/skills/v2/changelog/SKILL.md')).toEqual(skill('atlas/skills', 'changelog', { path: 'changelog', branch: 'v2' }));
  });
});

describe('links that name a place with skills', () => {
  it.each([
    ['https://github.com/atlas/skills', from('atlas/skills')],
    ['https://github.com/atlas/skills.git', from('atlas/skills')],
    ['https://github.com/atlas/skills/tree/main', from('atlas/skills')],
    ['https://github.com/atlas/skills/blob/main/SKILL.md', from('atlas/skills')],
    ['https://github.com/atlas/skills/tree/next', from('atlas/skills', { branch: 'next' })],
    ['https://skills.sh/atlas/skills', from('atlas/skills')],
    ['https://example.com', from('example.com')],
    ['https://www.example.com/docs/start', from('example.com')],
    ['https://example.com/.well-known/agent-skills/index.json', from('example.com')],
  ])('%s', (text, want) => expect(skillLink(text)).toEqual(want));
});

describe('links nothing can be got from', () => {
  it.each([
    ['https://github.com/atlas/skills/blob/main/README.md', 'file'],
    ['https://raw.githubusercontent.com/atlas/skills/main/logo.png', 'file'],
    ['https://github.com/atlas', 'page'],
    ['https://skills.sh/', 'page'],
    ['https://gitlab.com/atlas/skills', 'host'],
    ['https://gist.github.com/atlas/0123', 'host'],
    ['http://localhost:3000/skills', 'host'],
    ['https://192.0.2.7/skills', 'host'],
    ['https://example.com:8443/skills', 'host'],
  ])('%s', (text, why) => {
    expect(skillLink(text)).toMatchObject({ k: 'bad', why });
    expect(isSkillLink(text)).toBe(true);
  });

  it('never keeps what a link carries beside its address: a name and password, a key of a private file', () => {
    expect(skillLink('https://ada:abc@github.com/atlas/skills')).toMatchObject({ k: 'bad', why: 'host' });
    expect(JSON.stringify(skillLink('https://raw.githubusercontent.com/atlas/skills/main/changelog/SKILL.md?token=ABCDEF'))).not.toContain('ABCDEF');
  });
});

describe('text that is no link', () => {
  it.each(['', 'release-check', 'home/ada/notes', 'etc/nginx.conf', 'node.js/readme', 'https://', 'two words https://github.com/a/b', 'ftp://example.com/x'])('%s', (text) => {
    expect(skillLink(text)).toEqual({ k: 'none' });
    expect(isSkillLink(text)).toBe(false);
  });
});

describe('where the package was read from', () => {
  const at = (path: string) => `https://github.com/atlas/skills/tree/0123456789abcdef0123456789abcdef01234567/${path}`;
  it('says another folder than the one of the link, and nothing where it is the same or not known', () => {
    expect(folderNote('skills/changelog', at('skills/changelog'))).toBe('');
    expect(folderNote('feature/x/skills/changelog', at('skills/changelog'))).toBe('');
    expect(folderNote('old/changelog', at('skills/changelog'))).toBe('skills/changelog');
    expect(folderNote(undefined, at('skills/changelog'))).toBe('');
    expect(folderNote('skills/changelog', 'atlas/skills@fixture')).toBe('');
  });
});
