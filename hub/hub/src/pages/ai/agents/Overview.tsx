// An agent's page under its header, as one article: its tools (the host's) and which of the person's Bots may
// use it (Bots.tsx), or who starts it when Hoody owns it; beside them its model (Model.tsx) and how much it thinks (Effort.tsx);
// then what the host adds (More settings). Its name, what it is good for, its Default mark and New chat are the detail page's header (AgentsView).
// AgentFacts is the rest of what the agent's file says (limits, how its tool list counts, skills, MCP tools, labels, the
// file), read only: the page keeps it in its More settings fold. Product-owned agents are read-only except their model: their
// effort stays a fact.
import type { ReactNode } from 'react';
import { Facts, RowNote, SettingGroup, Stack, useStrings, type Fact } from '@kit';
import { Cols, Part as SubSection } from '../place/Place';
import type { Target } from '@core';
import type { AgentRow, NameList } from './logic';
import { AgentBots } from './Bots';
import { AgentEffortRow } from './Effort';
import { AgentModel } from './Model';
import { useEffortName } from './modelLevels';
import s from './agents.module.css';
import strings from './strings.en.json';

export interface AgentOverviewProps {
  agent: AgentRow;
  /** The computer and the realm the agent is read in: whose Bots are named here. Without them no Bots are read or named. */
  target?: Target;
  realm?: string;
  /** A model change was read back as saved: the host reads the agents list again. */
  onModelSaved?: () => void;
  /** An effort change was read back as saved: the host reads the agents list again. */
  onEffortSaved?: () => void;
  /** Its tools: the first block, over its Bots and beside its model. */
  tools?: ReactNode;
  /** The rest of the agent's page: More settings. */
  children?: ReactNode;
}

const join = (l: readonly string[]) => l.join(', ');

export function AgentOverview({ agent, target, realm, onModelSaved, onEffortSaved, tools, children }: AgentOverviewProps) {
  const t = useStrings(strings);
  const advisories = [
    ...(agent.unknownTools.length ? [t('ov.unknownTools', { list: join(agent.unknownTools) })] : []),
    ...(agent.unknownSkills.length ? [t('ov.unknownSkills', { list: join(agent.unknownSkills) })] : []),
    ...(agent.missingVsDefault.length ? [t('ov.missing', { name: agent.name, list: join(agent.missingVsDefault) })] : []),
  ];
  return (
    <article className={s.overview} aria-label={agent.name}>
      {agent.productOwned && <RowNote>{t(agent.name === 'bot' ? 'ov.ownedBot' : 'ov.ownedOther')}</RowNote>}
      <Cols
        split="1-1"
        even
        main={(
          <>
            {tools}
            {!agent.productOwned && target && realm && <AgentBots agent={agent} target={target} realm={realm} />}
          </>
        )}
        side={(
          <SubSection title={t(agent.productOwned ? 'ov.model' : 'ov.how')}>
            <SettingGroup label={t(agent.productOwned ? 'ov.model' : 'ov.how')}>
              <AgentModel agent={agent} onSaved={onModelSaved} />
              <AgentEffortRow agent={agent} onSaved={onEffortSaved ?? onModelSaved} />
            </SettingGroup>
          </SubSection>
        )}
      />
      {advisories.length > 0 && (
        <SubSection title={t('ov.advisory')} state={{ kind: 'ready' }}>
          <Stack gap={1}>
            {advisories.map((a) => <RowNote key={a}>{a}</RowNote>)}
          </Stack>
        </SubSection>
      )}
      {children}
    </article>
  );
}

/** What the agent's file says beside the settings above, read only. */
export function AgentFacts({ agent }: { agent: AgentRow }) {
  const t = useStrings(strings);
  const effortName = useEffortName();
  const nameList = (l: NameList, every: string, none: string) => (l === null ? every : l.length ? join(l) : none);
  // Without an mcp_tools key a strict agent gets no MCP tools and any other agent every connected one.
  const mcp = agent.mcpTools === null && agent.strict ? t('ov.mcpNone') : nameList(agent.mcpTools, t('ov.mcpEvery'), t('ov.mcpNone'));
  // Skills reach an agent only through the skill tool. The list the agent reports names it, or the Hub cannot tell:
  // the tools an absent or narrower list resolves to are the daemon's policy (strict defaults, widening), never
  // re-derived here. Named: without a skills key a chat gets every enabled skill and a spawned helper none.
  const skillTool = agent.tools !== null && agent.tools.includes('skill');
  const skills = skillTool ? nameList(agent.skills, t('ov.skillsEvery'), t('ov.skillsNone')) : t('ov.skillsDepend');
  const facts: Fact[] = [
    ...(agent.productOwned ? [{ label: t('ov.effort'), value: effortName(agent.effort) }] : []),
    { label: t('ov.turns'), value: agent.maxTurns === null ? t('ov.turnsUnset') : String(agent.maxTurns) },
    { label: t('ov.toolsMode'), value: agent.strict ? t('tools.strict') : t('tools.base') },
    { label: t('ov.skills'), value: skills },
    { label: t('ov.mcp'), value: mcp },
    ...(agent.labels.length ? [{ label: t('ov.labels'), value: join(agent.labels) }] : []),
    { label: t('ov.file'), value: agent.path || t('ov.fileNone'), mono: !!agent.path, wide: true, ...(agent.path ? { copy: agent.path } : {}) },
  ];
  return <Facts items={facts} layout="spec" featured={0} label={t('ov.facts')} />;
}
