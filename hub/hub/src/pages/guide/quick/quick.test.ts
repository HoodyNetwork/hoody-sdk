// Which commands the Connect window shows: always lines of the Guide's own table, with the computer in the top bar filled in.
import { beforeEach, describe, expect, it } from 'vitest';
import { currentPlatformHosts } from '@kit';
import { DOORS, resolveDoor, type GuideFacts } from '../logic';
import { DOOR, TOOLS, quickSteps, readTool, saveTool } from './quick.pure';

const computer = { id: '6a1f00000000000000000071', name: 'atlas', project: '6a1f000000000000000000b1', node: 'node-a', state: 'running' as const, ssh: 'atlas-ssh.example.com' };
const facts = (over: Partial<GuideFacts> = {}): GuideFacts => ({
  known: true, computer, domain: 'computers.example.com', botLabel: null, docsBase: '', realm: { name: 'Personal', all: false }, hosts: currentPlatformHosts(), ...over,
});
const texts = (tool: (typeof TOOLS)[number], f?: GuideFacts) => quickSteps(tool, f).flatMap((s) => (s.is === 'line' ? [s.line.text] : []));

describe('the steps of the Connect window', () => {
  it('every command is a line of its door, or that line with the name of the agent after it', () => {
    for (const f of [facts(), facts({ computer: null }), undefined])
      for (const tool of TOOLS) {
        const known = resolveDoor(DOORS.find((d) => d.id === DOOR[tool])!, f).map((l) => l.text);
        for (const text of texts(tool, f)) expect(known, `${tool}: ${text}`).toContain(text.replace(/ -a [a-z-]+ -y$/, ''));
      }
  });

  it('two or three steps for every tool with a computer', () => {
    for (const tool of TOOLS) expect([2, 3], tool).toContain(quickSteps(tool, facts()).length);
  });

  it('a coding agent gets the skill for itself alone, then a key, then a question', () => {
    expect(texts('codex', facts())).toEqual(['npx skills add HoodyNetwork/hoody-sdk -a codex -y']);
    expect(quickSteps('claudeCode', facts()).map((s) => s.is)).toEqual(['line', 'key', 'prompt']);
  });

  it('names the computer of the top bar, and what works without one', () => {
    expect(texts('cli', facts()).at(-1)).toContain(computer.id);
    expect(texts('ssh', facts())).toEqual([`ssh ${computer.ssh}`]);
    expect(texts('cli', facts({ computer: null })).at(-1)).toContain('computers list');
    expect(quickSteps('ssh', facts({ computer: null })).map((s) => s.id)).toEqual(['sshHoody']);
    // No whole command without a computer: nothing that would fail when it is pasted.
    expect(texts('sdk', facts({ computer: null })).at(-1)).toBe('');
  });
});

describe('the tool picked last', () => {
  beforeEach(() => localStorage.clear());
  it('is kept in this browser; anything else stored counts as none', () => {
    expect(readTool()).toBe('claudeCode');
    saveTool('ssh');
    expect(readTool()).toBe('ssh');
    localStorage.setItem('hub.v3.agentHint.tool', 'nonsense');
    expect(readTool()).toBe('claudeCode');
  });
});
