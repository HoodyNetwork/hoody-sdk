// The model that answers for a Bot, in its settings, and the helpers' own model: the Hub's one model list (BotModel), with how hard the
// model thinks in the same window. A pick saves at once (`onPick`).
//
// Contract:
//   - A model whose provider or plan isn't connected is connected first, in the list's own window, and is picked by that same press once it
//     can answer. Until then the Bot keeps the model it has.
//   - Opening the section starts nothing. A Bot that already runs on a plan which cannot answer (signed out, or not on here) has the way
//     back under its model; on a provider that isn't connected, the press that opens its setup.
//   - The model for titles and quick checks stands under "More", only where a plan's model answers (an ordinary model does both). It
//     lists the models the computer can run now, and nothing about it holds the model above.
//   - `helpers`: the same list for a model of the Bot's helpers' own (New Bot and Settings > Helpers, their checkbox off). A
//     combined model is not offered there: the agent never runs a helper on one.
import { plan, providers, type Handoff } from '@core';
import { MoreSettings, PlanWindow, Row, RowNote, SettingGroup, SettingRow, SettingsForm, Stack, TextButton, usePlanJob, usePlanStep, usePlanView, useStrings, type ModelChooserProps, type ThinkingLevel, type ThinkLevelLineProps } from '@kit';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import pickWords from '../../../kit/pick/strings.en.json';
import { PlanScreen } from '../../board/links';
import type { LeadCap, ModelRow } from '../data';
import { labelOf, type BotChooser, type ModelNames } from '../model-adapters';
import strings from '../strings.en.json';
import { BotModel, RowModel } from './BotModel';

type Choice = providers.Choice;

export interface ModelSettingsProps {
  chooser: BotChooser;
  /** The model that answers, as one spec ('' = the Agent's default); a plan's model by its own. */
  value: string;
  names: ModelNames;
  /** The realm the Bot lives in ('global' or its id). */
  realm: string;
  /** Whether this Bot can be saved on a plan at all: false offers Claude and Gemini by key alone. */
  cap: LeadCap;
  /** The Bot was not read, or may not be changed here: `cap` is false for that, not because the agent is too old. Nothing is said
   *  about the agent then, and no plan's sign-in is offered. */
  fixed?: boolean;
  /** Saves the pick at once, with the level pressed for it ('': the model's own). */
  onPick: (c: Choice, level: ThinkingLevel) => void;
  /** The pick whose save the agent just refused because Claude Code there is too old for a Bot (a new object per refusal): the
   *  computer is read again, and the window offers the update; the pick is saved after it. */
  refusedOld?: { readonly spec: string; readonly level?: ThinkingLevel } | null;
  isDisabled: boolean;
  leave: ModelChooserProps['leave'];
  /** A trip back from the AI page: the connect window opens and takes it. */
  restore: Handoff | null;
  /** That window opened or closed: a trip is taken once. */
  onWindow?: (open: boolean) => void;
  /** The model for titles and quick checks, beside a plan's model. */
  small?: { value: string; options: readonly ModelRow[]; onPick: (spec: string) => void };
  /** How hard that model thinks; without it no level is set here. */
  think?: ThinkLevelLineProps | null | undefined;
  /** A row under it in the same group (what the Bot's helpers use). */
  follow?: ReactNode;
  /** The list is for the helpers' own model. `unset`: what they use while `value` is '' (no one model is theirs). */
  helpers?: { unset?: string };
}

export function ModelSettings({ chooser: mc, value, names, realm, cap, fixed = false, onPick, refusedOld = null, isDisabled, leave, restore, onWindow, small, think, follow, helpers }: ModelSettingsProps) {
  const t = useStrings(strings);
  const tp = useStrings(pickWords);
  const ev = mc.catalogue.evidence;
  const [begin, setBegin] = useState<{ readonly spec: string; readonly ask?: true; readonly level?: ThinkingLevel } | null>(null);
  const member = plan.planModelOf(value)?.member ?? null;
  const job = usePlanJob(member ?? 'claude', member !== null ? mc.target : null, realm);
  const said = ev !== null && value !== '' ? providers.readinessOf(ev, value) : null;
  // Claude Code there is too old for a Bot: the same press updates it.
  const saysOld = ev?.claude?.state === 'ok' && ev.claude.value.old === true;
  const claudeOld = member === 'claude' && saysOld;
  const lookAgain = useRef(mc.catalogue.retry);
  lookAgain.current = mc.catalogue.retry;
  useEffect(() => { if (refusedOld) lookAgain.current(); }, [refusedOld]);
  // Only once the computer says so itself: a pick that reads ready would be saved, and refused, again and again.
  // Once for each refusal: a later read that says it again doesn't open the window a person closed.
  const offered = useRef<typeof refusedOld>(null);
  useEffect(() => {
    if (!refusedOld || !saysOld || offered.current === refusedOld) return;
    offered.current = refusedOld;
    setBegin({ ...refusedOld, ask: true });
  }, [refusedOld, saysOld]);
  const view = usePlanView(job, member !== null && ev !== null && said !== null ? { from: ev.from ?? ev.at, can: said === 'ready' ? true : said === 'needs_key' ? false : null, old: claudeOld } : null);
  // Signed in here: that stands, whatever a read says that does not know of it yet.
  const doneHere = member !== null && view?.at === 'done' && !view.old;
  const step = usePlanStep({ member, view: view?.old ? null : view, known: said === 'ready', models: false, read: mc.catalogue.retry });
  const login = ev?.claude?.state === 'ok' ? (member === 'claude' ? ev.claude.value.login : ev.claude.value.google?.login) : undefined;
  const waits = said === 'needs_key' && !doneHere;
  const named = value === '' ? '' : labelOf(value, mc.fallback.map((r) => ({ ...r, provider: '', providerLabel: '', source: 'provider' as const, ready: 'unknown' as const, computerDefault: false })), names);
  const list = (
    <BotModel
      label={t(helpers ? 'helpers.which' : 'model.title')} chooser={mc} value={value} name={named} unset={helpers?.unset ?? t('newBot.model.inherit')} realm={realm} cap={cap}
      level={think?.value ?? ''} levels={!!think} forHelpers={helpers !== undefined} unsetLevel={think?.unset} leave={leave} restore={restore} {...(onWindow ? { onWindow } : {})} begin={begin} isDisabled={isDisabled}
      onPick={onPick} onLevel={(l) => { if (l !== 'off' && l !== 'on') think?.onPick(l); }}
    />
  );
  return (
    <Stack gap={4}>
      <Stack gap={2}>
        {/* The helpers' list stands in a row of their own page already. */}
        {helpers ? list : (
          <SettingsForm>
            <SettingGroup variant="field" label={t('model.title')}>
              <SettingRow below label={t('model.answers')} help={t('model.answersHelp')}>{list}</SettingRow>
              {follow}
            </SettingGroup>
          </SettingsForm>
        )}
        {think?.refused ? <RowNote>{think.refused}</RowNote> : null}
        {member !== null && !fixed && (waits || doneHere) ? (
          <PlanWindow titled member={member} target={mc.target} realm={realm} computer={mc.name} screen={PlanScreen} tooOld={cap === false} needs="bot_backend" use="bot" step={step} onReady={() => mc.catalogue.retry()} {...(login === 'in' ? { signedIn: claudeOld ? 'old' as const : 'off' as const } : {})} />
        ) : member === null && waits ? (
          <Row gap={2} align="center" wrap><RowNote>{tp('model.notConnected', { name: named || names.any })}</RowNote><TextButton isDisabled={isDisabled} onPress={() => setBegin({ spec: value })}>{tp('model.how')}</TextButton></Row>
        ) : null}
      </Stack>
      {small && plan.planModelOf(value) !== null && (
        <MoreSettings title={t('model.smallMore')}>
          <SettingGroup variant="field" label={t('model.small')}>
            <SettingRow label={t('model.small')} help={t('model.smallHelp')}>
              <RowModel label={t('model.small')} models={small.options} value={small.value} nameOf={(spec) => labelOf(spec, small.options, names)} {...(small.value === '' ? { unset: t('newBot.model.inherit') } : {})} onPick={(spec) => small.onPick(spec)} isDisabled={isDisabled} />
            </SettingRow>
          </SettingGroup>
        </MoreSettings>
      )}
    </Stack>
  );
}
