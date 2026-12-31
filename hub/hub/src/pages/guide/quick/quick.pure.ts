// The short way to connect one's own tool: which tools the bar's Connect window offers, and the steps of each. Every command
// comes from the Guide's door table (../logic.ts); this file only says which of its lines make a first connection.
import { hostEnv } from '@core';
import { doorById, resolveDoor, type CapId, type DoorId, type GuideFacts, type ResolvedLine } from '../logic';

export const TOOLS = ['claudeCode', 'codex', 'cursor', 'chat', 'cli', 'sdk', 'ssh', 'http'] as const;
export type ToolId = (typeof TOOLS)[number];

/** The door each tool goes through, and the part of "Ways to connect" that says more about it. */
export const DOOR: Readonly<Record<ToolId, DoorId>> = {
  claudeCode: 'coding', codex: 'coding', cursor: 'coding', chat: 'ai', cli: 'cli', sdk: 'sdk', ssh: 'ssh', http: 'http',
};

/** The name `npx skills -a` has for a coding agent (skills 1.7.4 docs/agents.md). */
const AGENT: Readonly<Partial<Record<ToolId, string>>> = { claudeCode: 'claude-code', codex: 'codex', cursor: 'cursor' };

/** `line`: a command to copy. `prompt`: the first question for the agent. `key`, `sshKey`: a button to where the key is made. */
export type QuickStep =
  | { id: string; is: 'line'; cap: CapId; line: ResolvedLine }
  | { id: string; is: 'prompt' }
  | { id: string; is: 'follow' }
  | { id: string; is: 'key' }
  | { id: string; is: 'sshKey' };

/** The steps for a tool, for the computer the bar shows; without one, what works for the whole account. */
export function quickSteps(tool: ToolId, facts: GuideFacts | undefined): readonly QuickStep[] {
  const lines = resolveDoor(doorById(DOOR[tool]), facts);
  const step = (cap: CapId, add = ''): QuickStep[] => {
    const line = lines.find((l) => l.cap === cap);
    if (!line) return [];
    return [{ id: cap, is: 'line', cap, line: add ? { ...line, parts: [...line.parts, add], text: line.text && line.text + add } : line }];
  };
  const agent = AGENT[tool];
  if (agent) return [...step('sdkSkill', ` -a ${agent} -y`), { id: 'key', is: 'key' }, { id: 'prompt', is: 'prompt' }];
  const computer = facts?.computer;
  switch (tool) {
    case 'chat':
      return [...step('paste'), { id: 'follow', is: 'follow' }];
    case 'sdk':
      return [...step('install'), { id: 'key', is: 'key' }, ...step('connect')];
    case 'http':
      return [{ id: 'key', is: 'key' }, ...step('callApi')];
    case 'ssh':
      return computer?.ssh ? [{ id: 'sshKey', is: 'sshKey' }, ...step('sshComputer')] : step('sshHoody');
    default:
      return [...step('install'), ...step('signIn'), ...step(computer ? 'openAgent' : 'list')];
  }
}

const TOOL_KEY = 'hub.v3.agentHint.tool';

/** The tool picked last in this browser. */
export function readTool(): ToolId {
  try {
    const raw = hostEnv().local?.getItem(TOOL_KEY);
    return TOOLS.find((id) => id === raw) ?? 'claudeCode';
  } catch {
    return 'claudeCode';
  }
}

export function saveTool(id: ToolId): void {
  try {
    hostEnv().local?.setItem(TOOL_KEY, id);
  } catch {
    // Storage refused: the choice holds while the window is open.
  }
}
