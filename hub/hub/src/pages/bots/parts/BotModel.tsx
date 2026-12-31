// The model of a Bot, or of its helpers, wherever one is chosen: the Hub's one model list (kit/pick ModelField) with a Bot's rules.
//   - BotModel: over what the Bot's computer says, plans included where the agent there can run a Bot on them (`cap`). A plan is signed in
//     to for the Bot's own realm. A Bot is saved with a version of a model, so "Always the newest" is not offered.
//   - RowModel: over the page's own rows, for a second model beside it (easy and hard tasks, titles). No provider is connected from there.
import { plan, providers, type Handoff } from '@core';
import { levelsWhy, modelLevels, Row, RowNote, ThinkLevel, type ModelChooserProps, type ThinkingLevel } from '@kit';
import { useMemo } from 'react';
import { ModelField, ModelPick, type PickModel } from '../../../kit/pick';
import { ShortNamed } from '../../../kit/shortform';
import { PlanScreen } from '../../board/links';
import { useBotEffortSaid, type LeadCap, type ModelRow } from '../data';
import { isCombined } from '../logic';
import type { BotChooser } from '../model-adapters';

export interface BotModelProps {
  label: string;
  chooser: BotChooser;
  /** undefined: none is chosen yet; '': the agent's own default. */
  value: string | undefined;
  /** The held model's name while the computer isn't read. */
  name?: string;
  /** The words of '' while that is what stands there. */
  unset: string;
  realm: string;
  cap: LeadCap;
  level: ThinkingLevel;
  /** The levels this computer's agent keeps for a Bot; false: it has no such setting. */
  levels: boolean;
  /** On the edge of a question's box: the level has its own button beside the model. */
  small?: boolean;
  /** `small`: the names over the two. */
  names?: { model: string; level: string };
  /** A combined model never runs a helper. */
  forHelpers?: boolean;
  /** What no level means for the helpers. */
  unsetLevel?: 'own' | 'least' | undefined;
  onPick: (c: providers.Choice, level: ThinkingLevel) => void;
  onLevel: (level: ThinkingLevel) => void;
  /** The form connects a pressed provider itself; false: the list's own window does. */
  onConnect?: (provider?: string, spec?: string, level?: ThinkingLevel) => boolean;
  leave: ModelChooserProps['leave'];
  restore: Handoff | null;
  begin?: { readonly spec: string; readonly ask?: boolean; readonly level?: ThinkingLevel } | null;
  onWindow?: (open: boolean) => void;
  /** The list itself opened or closed. */
  onList?: (open: boolean) => void;
  shut?: number;
  isDisabled?: boolean;
}

export function BotModel({ label, chooser: mc, value, name, unset, realm, cap, level, levels, small = false, names, forHelpers = false, unsetLevel, onPick, onLevel, onConnect, leave, restore, begin, onWindow, onList, shut, isDisabled = false }: BotModelProps) {
  const base = cap === false ? mc.rules : mc.planRules;
  const rules = useMemo((): providers.JudgeRules => (forHelpers ? { ...base, inherit: false, eligible: (spec, ev) => !isCombined(spec) && base.eligible(spec, ev) } : base), [base, forHelpers]);
  const fallback = useMemo(() => (forHelpers ? mc.fallback.filter((m) => !isCombined(m.spec)) : mc.fallback), [mc.fallback, forHelpers]);
  const planSignIn = useMemo(() => ({ realm, screen: PlanScreen, tooOld: cap === false, needs: 'bot_backend', use: 'bot' as const }), [realm, cap]);
  const own = value ? modelLevels(mc.catalogue.evidence, value) : [];
  // A new Bot's form (`small`): the level is always there beside the model, off and saying why while there is none to choose.
  const said = useBotEffortSaid(small ? mc.computer?.id : undefined);
  const why = levelsWhy(mc.catalogue.evidence, value ?? '', own, levels || said);
  const model = (
      <ModelField
        label={label} size={small ? 'toolbar' : 'md'} levelBeside={small} catalogue={mc.computer ? mc.catalogue : null} computer={mc.computer} rules={rules} purpose="bot"
        value={value ?? ''} unset={forHelpers ? unsetLevel : 'own'} {...(name ? { name } : {})} {...(value === '' || (value !== undefined && rules.inherit) ? { inherit: { label: unset } } : {})} level={level} {...(levels ? { levels: 'own' as const } : {})}
        fallback={fallback} defaultSpec={providers.FREE} offer={{ endpoint: true }} accountRealm={realm} planSignIn={planSignIn} leave={leave} restore={restore} begin={begin} onWindow={onWindow} shut={shut} isDisabled={isDisabled} onConnect={onConnect} onOpenChange={onList}
        onPick={(c, next) => ((c.kind === 'inherit' ? '' : c.spec) === value ? onLevel(next) : onPick(c, next))}
      />
  );
  if (!small) return model;
  const think = <ThinkLevel always of="model" levels={own} off={why} titled={names !== undefined} value={level} isDisabled={isDisabled} onPick={onLevel} />;
  return (
    <Row gap={names ? 2 : 1} align="center">
      {names ? <ShortNamed name={names.model}>{model}</ShortNamed> : model}
      {names ? <ShortNamed name={names.level}>{think}</ShortNamed> : think}
    </Row>
  );
}

/** A page's own row as the list takes it. */
const pickOf = (m: ModelRow): PickModel => {
  const member = plan.planModelOf(m.spec)?.member;
  return {
    spec: m.spec, label: m.label || m.spec, providerId: member === 'claude' ? 'claude' : member ? 'google' : m.provider, providerLabel: m.providerLabel || m.provider,
    ready: m.ready, source: member === 'claude' ? 'claude_code' : m.source, ...(member ? { pay: 'plan' as const } : {}), ...(m.efforts ? { levels: m.efforts } : {}),
  };
};

export interface RowModelProps {
  label: string;
  models: readonly ModelRow[];
  value: string | undefined;
  /** The held model's name, where no row has it. */
  nameOf: (spec: string) => string;
  /** '' as a choice of its own. */
  unset?: string | undefined;
  placeholder?: string;
  /** Left out: this model's level isn't set here. */
  level?: ThinkingLevel;
  onPick: (spec: string, level: ThinkingLevel) => void;
  isDisabled?: boolean;
  error?: string | undefined;
}

export function RowModel({ label, models, value, nameOf, unset, placeholder, level, onPick, isDisabled = false, error }: RowModelProps) {
  const rows = useMemo((): PickModel[] => {
    const list = models.filter((m) => !m.heldOnly || m.spec === value).map((m) => pickOf(level === undefined ? { ...m, efforts: undefined } : m));
    return !value || list.some((m) => m.spec === value) ? list
      : [{ spec: value, label: nameOf(value), providerId: providers.prefixOf(value), providerLabel: '', ready: 'unknown', source: 'provider' }, ...list];
  }, [models, value, level, nameOf]);
  return (
    <>
      <ModelPick
        label={label} models={rows} value={value} {...(level === undefined ? { levelBeside: true } : { level })} {...(unset === undefined ? {} : { inherit: { label: unset } })}
        {...(placeholder ? { placeholder } : {})} isInvalid={error !== undefined} isDisabled={isDisabled} onChange={onPick}
      />
      {error !== undefined && <RowNote>{error}</RowNote>}
    </>
  );
}
