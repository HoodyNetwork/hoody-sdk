// Settings > Your own programs (address `advanced`): the way to connect a program (the Bot's Link and keys), and what counts for programs
// that call the Bot, not for its chat.
//   mcp_hints            each answer to an app connected by MCP ends with what is waiting
//   async, wait_seconds  whether a program's answer waits for the helpers the Bot has just started, and how long at most
//   realtime_max_items   how many messages the Bot takes over live connections, all together
//
// Contract:
//   - A setting the Bot's read does not carry (an older agent) has no row, and is never sent; with none, only the way to connect stands there.
//   - Only what was changed is sent (programPatch). The most messages never goes below those already taken: the agent refuses that.
import { Band, LinkButton, NumberField, SettingGroup, SettingRow, SettingSwitch, formatNumber, useStrings } from '@kit';
import type { BotView, SettingsPatch } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';

/** The agent's own bounds (PATCH /bots/:id). */
const WAIT_MAX = 60;
const LIVE_MAX = 16_777_216;

export interface ProgramForm {
  mcpHints: boolean;
  async: boolean;
  wait: number;
  live: number;
}

type Held = Pick<BotView, 'mcpHints' | 'async' | 'waitSeconds' | 'realtimeMaxItems' | 'realtimeUsed'>;

export const programFormOf = (bot: Held): ProgramForm => ({ mcpHints: bot.mcpHints ?? true, async: bot.async, wait: bot.waitSeconds, live: bot.realtimeMaxItems });

const leastLive = (bot: Held): number => Math.max(1, bot.realtimeUsed ?? 0);
const within = (n: number, least: number, most: number): boolean => Number.isSafeInteger(n) && n >= least && n <= most;

/** What a save sends: the changed ones alone. */
export function programPatch(form: ProgramForm, bot: Held): Pick<SettingsPatch, 'mcp_hints' | 'async' | 'wait_seconds' | 'realtime_max_items'> {
  const waits = bot.waitSeconds > 0;
  return {
    ...(typeof bot.mcpHints === 'boolean' && form.mcpHints !== bot.mcpHints ? { mcp_hints: form.mcpHints } : {}),
    ...(waits && form.async !== bot.async ? { async: form.async } : {}),
    ...(waits && !form.async && form.wait !== bot.waitSeconds ? { wait_seconds: form.wait } : {}),
    ...(bot.realtimeMaxItems > 0 && form.live !== bot.realtimeMaxItems ? { realtime_max_items: form.live } : {}),
  };
}

/** A changed number the agent would refuse, by its name in the PATCH. */
export function programProblem(form: ProgramForm, bot: Held): 'wait_seconds' | 'realtime_max_items' | undefined {
  const p = programPatch(form, bot);
  if (p.wait_seconds !== undefined && !within(p.wait_seconds, 1, WAIT_MAX)) return 'wait_seconds';
  if (p.realtime_max_items !== undefined && !within(p.realtime_max_items, leastLive(bot), LIVE_MAX)) return 'realtime_max_items';
  return undefined;
}

export function ProgramSettings({ bot, form, onChange, isDisabled, refused, differs = false }: { bot: Held & Pick<BotView, 'key'>; form: ProgramForm; onChange: (f: ProgramForm) => void; isDisabled: boolean; refused: string | undefined; /** The Bot, read after a save, holds other values than were sent. */ differs?: boolean }) {
  const t = useStrings(strings);
  const hints = typeof bot.mcpHints === 'boolean';
  const waits = bot.waitSeconds > 0;
  const live = bot.realtimeMaxItems > 0;
  const connect = (
    <SettingGroup variant="field" title={t('program.group')}>
      <SettingRow label={t('program.connect')} help={t('program.connectHelp')} actions={<LinkButton size="sm" variant="secondary" chip={false} href={links.tab(bot.key, 'link')}>{t('tab.link')}</LinkButton>} />
    </SettingGroup>
  );
  if (!hints && !waits && !live) return connect;
  const problem = programProblem(form, bot);
  const error = (field: 'wait_seconds' | 'realtime_max_items'): string | undefined => (problem === field ? t('program.number') : refused === field ? t('program.refused') : undefined);
  return (
    <>
      {connect}
      <SettingGroup variant="field" title={t('program.title')}>
        {differs && <div><Band size="table" tone="warn" /* noDetails: the save was answered; the line says what the Bot holds */>{t('program.differs')}</Band></div>}
        {hints && (
          <SettingSwitch label={t('behaviour.mcpHints')} help={form.mcpHints ? t('behaviour.mcpHintsOn') : t('behaviour.mcpHintsOff')}
            isSelected={form.mcpHints} onChange={(mcpHints) => onChange({ ...form, mcpHints })} isDisabled={isDisabled} />
        )}
        {waits && (
          <SettingSwitch label={t('program.async')} help={form.async ? t('program.asyncOn') : t('program.asyncOff')}
            isSelected={form.async} onChange={(async) => onChange({ ...form, async })} isDisabled={isDisabled} />
        )}
        {waits && !form.async && (
          <SettingRow label={t('program.wait')} help={t('program.waitHelp')}>
            {(ids) => (
              <NumberField aria-label={t('program.wait')} aria-describedby={ids.helpId} measure="second" isDisabled={isDisabled} minValue={1} maxValue={WAIT_MAX} step={1}
                value={form.wait} onChange={(wait) => onChange({ ...form, wait })} errorMessage={error('wait_seconds')} />
            )}
          </SettingRow>
        )}
        {live && (
          <SettingRow label={t('program.live')} help={bot.realtimeUsed === undefined ? t('program.liveHelpUnread') : t('program.liveHelp', { used: formatNumber(bot.realtimeUsed) })}>
            {(ids) => (
              <NumberField aria-label={t('program.live')} aria-describedby={ids.helpId} isDisabled={isDisabled} minValue={leastLive(bot)} maxValue={LIVE_MAX}
                value={form.live} onChange={(to) => onChange({ ...form, live: to })} errorMessage={error('realtime_max_items')} />
            )}
          </SettingRow>
        )}
      </SettingGroup>
    </>
  );
}
