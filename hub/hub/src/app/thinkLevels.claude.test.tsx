// Claude's five thinking levels, Extra high among them, wherever the Hub offers a level: a Bot, a new Bot, its helpers, a chat, the AI
// page's agents, the Feed. Each place takes them from what the computer's agent says; one real answer goes through every reader here,
// every control is drawn with it, and a place that is new, or that writes a list of its own, fails until it is entered below.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { agent, providers } from '@core';
import { chatLevels, modelLevels } from '@kit/agent/useChatThinking';
import { ThinkLevel, ThinkLevelLine, ThinkLevelSelect } from '@kit/agent/ThinkLevel';
import words from '@kit/agent/ThinkLevel.strings.en.json';
import { levelsOf } from '../pages/ai/agents/modelLevels';
import { botLevels } from '../pages/bots/parts/HelperThink';
import { levelsFor } from '../pages/feed/models';
import { modelChoicesOf } from '../pages/feed/parse';

const FIVE = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
const OPUS = 'claude-opus-5-6';
const PLAN = `claude-code/${OPUS}`;
const KEY = `anthropic/${OPUS}`;

/** GET /acp/agents of a computer that is signed in to Claude. */
const set = agent.claudeSetOf({ ok: true, status: 200, body: {
  status: 'ok',
  report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', login_verified: true, enabled: true, startable: true }] },
  claude_code: { aliases: ['opus'], models: [{ id: OPUS, label: 'Claude Opus 5.6' }], efforts: FIVE },
} } as unknown as Parameters<typeof agent.claudeSetOf>[0]);
/** The same model on an API key, as GET /models lists it. */
const cat = providers.catalogue({ providers: { providers: [{ id: 'anthropic', prefix: 'anthropic/' }] }, models: { models: [{ spec: KEY, efforts: FIVE }] }, ready: null } as unknown as Parameters<typeof providers.catalogue>[0]);
const evidence = { claude: { state: 'ok', value: set }, catalogue: { state: 'ok', value: { cat } } } as unknown as providers.Evidence;
const feed = () => {
  const two = { questions: { model: OPUS, via: 'claude-code' }, work: { model: OPUS, via: 'claude-code' }, repair: null, setup: 'auto', questions_effort: '', work_effort: '' };
  const choices = modelChoicesOf({ choices: [{ via: 'claude-code', provider: '', ready: true, pays: 'plan', setups: { auto: two }, efforts: [{ model: OPUS, efforts: FIVE }] }] });
  return (row: 'small' | 'model') => levelsFor(choices, choices[0]!.setups.auto!, row);
};
const bot = (lead: object | null, model: string) => ({ lead, model, effort: '' }) as unknown as Parameters<typeof botLevels>[0];
const chat = (backend: string, model: string) => chatLevels({ settings: { backend, model }, claude: set, agy: null, cat } as unknown as Parameters<typeof chatLevels>[0], true);

describe('what each place reads out of one answer', () => {
  it.each<[string, () => readonly string[] | null | undefined]>([
    ['a Bot, a new Bot, its helpers, a new chat, the chat panel, a new agent: the person\'s own Claude', () => modelLevels(evidence, PLAN)],
    ['the same places: Claude on a key', () => modelLevels(evidence, KEY)],
    ['a Bot\'s message box: the person\'s own Claude', () => botLevels(bot({ backend: 'acp', delegatedAgent: 'claude', delegatedModel: OPUS }, ''), { models: [], plans: set } as unknown as Parameters<typeof botLevels>[1], true)?.levels],
    ['a chat that runs: the person\'s own Claude', () => chat('claude_code', PLAN)],
    ['a chat that runs: Claude on a key', () => chat('hoody', KEY)],
    ['an agent of the AI page', () => levelsOf({ model: { id: OPUS, efforts: FIVE } })],
    ['the Feed: the model of its drafts', () => feed()('model')],
    ['the Feed: the model of its questions', () => feed()('small')],
  ])('%s', (_place, read) => {
    expect(read()).toEqual([...FIVE]);
  });
});

describe('what each control shows of them', () => {
  afterEach(cleanup);
  const names = ['default', ...FIVE].map((l) => words[`tl.${l}` as 'tl.xhigh']);
  const nothing = () => {};
  it.each([
    ['the message box', <ThinkLevel key="box" levels={FIVE} value="" onPick={nothing} />, 'menuitemradio'],
    ['a model\'s row', <ThinkLevelLine key="row" levels={FIVE} value="" onPick={nothing} />, 'menuitemradio'],
    ['a settings row', <ThinkLevelSelect key="settings" aria-label="Thinking" levels={FIVE} value="" onPick={nothing} />, 'option'],
  ])('%s', async (_control, ui, role) => {
    render(ui);
    await userEvent.click(screen.getByRole('button'));
    const rows = await screen.findAllByRole(role);
    expect(rows).toHaveLength(names.length);
    names.forEach((name, i) => expect(rows[i]!.textContent).toMatch(new RegExp(`^${name}`)));
  });
});

const SRC = join(__dirname, '..');
const read = (file: string) => readFileSync(join(SRC, file), 'utf8');
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/'))
  .filter((f) => /\.tsx?$/.test(f) && !/\.(test|spec|gen|scenario)\.|\bfixtures?\b|\/gallery\//.test(f));

describe('no place has levels of its own', () => {
  /** Every file that draws a level, and the one that reads the levels for it. */
  const PLACES: Readonly<Record<string, string>> = {
    'ask/ModelChoice.tsx': 'ask/ModelChoice.tsx',
    'kit/agent/SessionTab.tsx': 'kit/agent/SessionTab.tsx',
    'kit/theme/designer/Panel.tsx': 'kit/theme/designer/agentCore.ts',
    'pages/ai/agents/Effort.tsx': 'pages/ai/agents/Effort.tsx',
    'pages/ai/agents/NewAgent.tsx': 'pages/ai/agents/NewAgent.tsx',
    'pages/ai/agents/ReviewThink.tsx': 'pages/ai/agents/ReviewThink.tsx',
    'pages/ai/new/NewChat.tsx': 'pages/ai/new/NewChat.tsx',
    'pages/ai/parts/Conversation.tsx': 'pages/ai/parts/Conversation.tsx',
    'pages/ai/parts/Default.tsx': 'pages/ai/parts/Default.tsx',
    'pages/bots/parts/HelperModels.tsx': 'pages/bots/parts/HelperModels.tsx',
    'pages/bots/parts/HelperThink.tsx': 'pages/bots/parts/HelperThink.tsx',
    'pages/bots/parts/NewBotDrawer.tsx': 'pages/bots/parts/NewBotDrawer.tsx',
    'pages/bots/parts/SettingsDrawer.tsx': 'pages/bots/parts/SettingsDrawer.tsx',
    'pages/bots/ready/AddDrawer.tsx': 'pages/bots/ready/AddDrawer.tsx',
    'pages/feed/parts/SettingsModels.tsx': 'pages/feed/parts/SettingsModels.tsx',
    'pages/logs/parts/ExplainDrawer.tsx': 'pages/logs/explain-flow.ts',
  };
  // The control itself, and the list of models that passes a line of it on.
  const OWN = ['kit/agent/ThinkLevel.tsx', 'kit/pickers/ModelRows.tsx'];
  const DRAWS = /<ThinkLevel\w*\s|\bthink=\{[^}]{0,160}\blevels\b/;
  const READS = /\b(modelLevels|claudeLevels|catalogueLevels|useModelLevels|useChatThinking|levelsFor)\(/;

  it('every place is known, and reads the levels where all of them do', () => {
    expect(sources.filter((f) => f.endsWith('.tsx') && !OWN.includes(f) && DRAWS.test(read(f))).sort()).toEqual(Object.keys(PLACES).sort());
    expect(Object.values(PLACES).filter((f) => !READS.test(read(f)))).toEqual([]);
  });

  it('a list of levels in the source has Extra high and Max too', () => {
    const lists = sources.flatMap((f) => [...read(f).matchAll(/\[[^[\]]*'low',\s*'medium',\s*'high'[^[\]]*\]/g)].map((m) => ({ f, list: m[0] })))
      // How bad a finding is, or how risky a command: other words, with the same first three.
      .filter(({ list }) => !list.includes("'critical'"));
    expect(lists.map(({ f }) => f)).toContain('core/agent/types.ts');
    // Google's own program has no Max.
    expect(lists.filter(({ f, list }) => !list.includes("'xhigh'") || (f !== 'core/agent/antigravity.ts' && !list.includes("'max'")))).toEqual([]);
  });
});
