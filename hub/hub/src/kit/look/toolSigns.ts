// The tools and ways people connect to Hoody with, each with its one sign: the same tool has the same sign on every page. `toolMark` is
// the plain icon or sign of the kit; with its one color it is drawn by ToolSign.tsx, for the Connect window and the Guide's ways to
// connect only.
import type { IconName } from '../icons';
import type { PixelSignName } from '../PixelSign';

export type ToolKey = 'claudeCode' | 'codex' | 'cursor' | 'coding' | 'chat' | 'cli' | 'sdk' | 'ssh' | 'http' | 'browser';

/** A maker's own mark, or a sign of the Hub. */
export type ToolMark = { icon: IconName } | { sign: PixelSignName };

const MARKS = {
  claudeCode: { icon: 'claude' }, codex: { icon: 'openai' }, cursor: { icon: 'cursor' },
  coding: { sign: 'code' }, chat: { sign: 'chat' }, cli: { sign: 'terminal' }, sdk: { sign: 'book' }, ssh: { sign: 'key' }, http: { sign: 'web' },
  browser: { sign: 'window' },
} as const satisfies Record<ToolKey, ToolMark>;

export const toolMark = (tool: ToolKey): ToolMark => MARKS[tool];
/** The sign of a way that is no maker's product. */
export const toolSign = (tool: keyof { [K in ToolKey as (typeof MARKS)[K] extends { sign: PixelSignName } ? K : never]: true }): PixelSignName => MARKS[tool].sign;
