// The 100 situations of cases.json as the live status would send them, and how an answer is judged. Pure: run.ts asks a real agent
// with these, and cases.test.ts holds the set itself (enough of them, each with groups that can be reached). Never shipped: no page
// imports this folder.
import { activityIds, askable, groupOf, GROUPS, type ActivityId, type Family, type Group } from '../activities';
import { familyOf, fileKindOf, type FileKind } from '../rules';
import type { Known } from '../wire';
import raw from './cases.json';

export interface Case {
  id: string;
  title: string;
  /** Each tool and how often, the one that runs now last. */
  tools: [name: string, times: number][];
  files: string[];
  /** Minutes since the task began, and seconds in this step. */
  ran: number;
  step: number;
  /** The groups a phrase may come from. */
  ok: Group[];
  /** "None of these" is right as well. */
  none?: boolean;
}

export const cases = (): Case[] => (raw as { id: string; title: string; tools: (string | number)[][]; files: string[]; ran: number; step: number; ok: string[]; none?: boolean }[]).map((c) => ({
  ...c,
  tools: c.tools.map(([name, times]): [string, number] => [String(name), Number(times)]),
  ok: c.ok.filter((g): g is Group => (GROUPS as readonly string[]).includes(g)),
}));

export function knownOf(c: Case): Known {
  return {
    title: c.title, doing: 'tool', tools: new Map(c.tools), families: [...new Set(c.tools.map(([name]): Family => familyOf(name)))],
    files: c.files.map(fileKindOf).filter((k): k is FileKind => k !== null), ranMs: c.ran * 60_000, stepMs: c.step * 1000, steps: null,
  };
}

/** The phrases that would be right and that the model is offered. */
export const reachable = (c: Case): ActivityId[] => activityIds().filter((id) => c.ok.includes(groupOf(id)) && askable(id, knownOf(c).families));

export type Verdict = 'right' | 'none' | 'wrong';
/** 'none': no phrase came, where one would have fitted. The plain words stay then, which is dull but never false. */
export function judged(c: Case, activity: ActivityId | null): Verdict {
  if (activity === null) return c.none ? 'right' : 'none';
  return c.ok.includes(groupOf(activity)) ? 'right' : 'wrong';
}
