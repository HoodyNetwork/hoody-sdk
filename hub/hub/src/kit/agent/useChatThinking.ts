// useChatThinking: what a started chat's message box shows of its thinking level (ThinkLevel's props), on the same reads and the same
// one change at a time as Details → Session (useAgentSettings: a change sent there shows here, and the other way round).
//   - The levels are the running model's own: Claude Code's and Antigravity's as the computer's agent lists them, a catalogue
//     model's as its row lists them. None listed: no chip. Nor for a catalogue model on an agent that would forget the level (`kept`).
//   - While an approval or a question waits the agent drops a changed level, so nothing is sent then and the menu says why.
//   - A level the chat was started with for its whole life (an Antigravity chat's own) shows, and cannot be changed here.
import { agent, plan, type providers, type Target } from '@core';
import { useStrings } from '../strings';
import { levelRefusal } from './levelRefusal';
import type { ThinkLevelProps } from './ThinkLevel';
import { useAgentSettings, type AgentData } from './useAgentSettings';
import strings from './ThinkLevel.strings.en.json';

/** The levels a chat's model takes, lowest first, from the reads; empty when it takes none, they are not known, or the agent does not
 *  keep the level of a chat on a Hoody model (`kept` false; Claude Code's and Antigravity's chats keep theirs on every agent). */
export function chatLevels(d: Pick<AgentData, 'settings' | 'claude' | 'agy' | 'cat'>, kept: boolean): agent.Effort[] {
  const st = d.settings;
  if (!st) return [];
  if (st.backend === 'claude_code') return agent.claudeLevels(d.claude, agent.claudeModelOf(st.model ?? '') ?? '');
  if (st.backend === 'antigravity') return [...(d.agy?.efforts ?? [])];
  return kept ? catalogueLevels(d.cat, st.model ?? '') : [];
}

/** What a catalogue model's own row says of its levels (GET /models `efforts`): [] when it takes none (Hoody Free), undefined when the
 *  row says nothing (an older agent, or no such row). */
export function saidLevels(cat: AgentData['cat'], spec: string): agent.Effort[] | undefined {
  const said = (cat?.bySpec[spec] as { efforts?: unknown } | undefined)?.efforts;
  return Array.isArray(said) ? agent.levelsIn(said) : undefined;
}

/** The levels a catalogue model takes, as its own row lists them; empty when the row names none. */
export const catalogueLevels = (cat: AgentData['cat'], spec: string): agent.Effort[] => saidLevels(cat, spec) ?? [];

/** The levels a model takes where one is chosen for later (a Bot, a Feed), by its spec, from the same read its list of models stands on: a
 *  plan's as the agent lists them for that plan, a catalogue model's as its own row lists them. Empty: it takes none, or nobody says. */
export function modelLevels(ev: providers.Evidence | null | undefined, spec: string): agent.Effort[] {
  const member = plan.planModelOf(spec)?.member;
  if (member === undefined) return catalogueLevels(ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat : null, spec);
  const set = ev?.claude?.state === 'ok' ? ev.claude.value : undefined;
  return member === 'claude' ? agent.claudeLevels(set, plan.planModelOf(spec)?.model ?? '') : [...(set?.google?.efforts ?? [])];
}

/** The level that goes with a newly picked model: the one that was chosen where the model takes it, else the model's own setting. */
export const levelFor = <L extends string>(level: L, levels: readonly string[]): L | '' => (levels.includes(level) ? level : '');

/** What the message box shows, as ThinkLevel takes it. */
export type ChatThinkingShown = Pick<ThinkLevelProps, 'levels' | 'onPick' | 'why' | 'refused' | 'runs'> & { value: ThinkLevelProps['value']; busy: boolean; failed: boolean };

export interface ChatThinking {
  target: Target | null;
  session: string | null;
  realm: string;
  /** An approval or a question of this chat waits for a person. */
  waits: boolean;
  /** The chat's agent keeps the level of a chat on a Hoody model (ActiveSource.keepsLevel). */
  kept: boolean;
  /** The computer's catalogue where the host reads it anyway (null: not read, or not yet); absent: it is read here, for a chat on a
   *  Hoody model only. */
  cat?: AgentData['cat'];
}

/** How hard a started chat's model thinks, and the change of it: it counts from the next message. */
export function useChatThinking({ target, session, realm, waits, kept, cat }: ChatThinking): ChatThinkingShown {
  const t = useStrings(strings);
  const read = useAgentSettings(target, session, true, realm, cat === undefined && kept ? 'read' : 'given');
  const d = cat === undefined ? read : { ...read, cat };
  const fixed = d.settings?.fixedEffort;
  const change = d.fields.effort;
  const why = fixed !== undefined ? t('tl.why.fixed') : waits ? t('tl.why.waits') : change?.kind === 'pending' ? t('tl.why.unproven') : undefined;
  const own = chatLevels(d, kept);
  const lasts = agent.EFFORTS.find((e) => e === fixed);
  return {
    // The level a chat was started with for good counts whatever its model lists.
    levels: lasts && own.length > 0 && !own.includes(lasts) ? [...own, lasts] : own,
    value: fixed === undefined ? d.settings?.effort ?? null : fixed === 'unknown' ? null : fixed,
    onPick: (level) => { if (level !== 'off' && level !== 'on') d.save({ field: 'effort', value: level }); },
    busy: change?.kind === 'running',
    failed: change?.kind === 'failed' || change?.kind === 'not_sent',
    refused: change?.kind === 'failed' ? levelRefusal(change.code, change.details) : undefined,
    runs: fixed === undefined ? d.settings?.applied : undefined,
    why,
  };
}
