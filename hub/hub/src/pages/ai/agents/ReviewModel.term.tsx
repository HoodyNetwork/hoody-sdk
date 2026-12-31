// The model of an agent's automatic review: the reviewer or the verifier, changed in place in the Hub's one model list (kit/pick
// ModelField) with the agent's own model rules (purpose agent: Claude Code where this computer has it) plus what a review model must be. It
// never offers Hoody Decide, a Model Fusion composite (its members cannot report a review) or the bot agent, and its
// "Automatic" row is the agent's own choice (no member in the file). A pick is judged on the evidence the list
// showed: only a pick that passes reaches the caller, which writes it to the agent's file (FileSettings, autoReview.ts).
import { Band, Stack, useModelCatalogue, useShellData, useStrings } from '@kit';
import { agent, providers, type Ctx, type Target } from '@core';
import { useMemo, useState } from 'react';
import { ModelField } from '../../../kit/pick';
import { judgeReviewPick, reviewRules, type ReviewMember } from './autoReview';
import strings from './FileSettings.strings.en.json';

/** The two members a model is chosen for. */
export type ModelMember = Extract<ReviewMember, 'reviewer_model' | 'verifier_model'>;

/** Why a pick was not sent: the list's evidence was not read in this scope, or the model cannot review. */
export type PickRefusal = 'unread' | 'cannot';

export interface ReviewModelProps {
  member: ModelMember;
  /** The agent's name, for the list's own name. */
  name?: string;
  /** The list's own name where no agent's file is edited (a chat). */
  label?: string;
  /** Says under the field that the model cannot be used on the computer now. The agent takes such a model without a word and then runs no
   *  review with it, so it is said before anything is saved. */
  warns?: boolean;
  /** The member's value now ('' = Automatic). */
  value: string;
  /** The computer whose models are read; null: no computer (nothing can be chosen). */
  target: Target | null;
  /** The realm the agent lives in (Claude Code's reading). */
  realm: string | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isDisabled: boolean;
  /** A pick that passed the judgement: '' is Automatic; `unknown`: its readiness could not be proven. */
  onPick: (member: ModelMember, spec: string, unknown: boolean) => void;
  /** A pick that was not sent, and why. */
  onRefused: (member: ModelMember, spec: string, why: PickRefusal) => void;
}

export function ReviewModel({ member, name = '', label, warns = false, value, target, realm, isOpen, onOpenChange, isDisabled, onPick, onRefused }: ReviewModelProps) {
  const t = useStrings(strings);
  const shell = useShellData();
  const wanted = useMemo(() => (value ? [value] : []), [value]);
  // The computer is asked for its models once the list was opened here, or at once where a chosen model has to be judged.
  const [read, setRead] = useState(false);
  if ((isOpen || (warns && value !== '')) && !read) setRead(true);
  // Claude Code can review too: its models are read from the computer's agent, asked in the agent's own realm (the
  // context's may be 'all', which that read refuses unsent).
  const models = useModelCatalogue(read ? target : null, {
    wanted,
    claude: true,
    ...(realm ? { reads: (tg: Target, ctx: Ctx) => ({ catalogue: providers.providersApi(tg, { ctx }), acp: () => providers.call(agent.agentRoutes.acp, { target: tg, ctx, realm }) }) } : {}),
  });
  const rules = useMemo(() => reviewRules(value), [value]);
  const computer = target ? shell.computers.find((c) => c.id === target.container.id) : undefined;
  const where = target ? { id: target.container.id, name: computer?.name ?? '', row: { ...target.container, project_id: target.project.id } } : null;

  // How Automatic chooses, as the agent does it. Which model it took is not reported.
  const auto = useMemo(() => ({
    label: t('review.auto'), line: t('review.autoHelp'),
    facts: [
      { label: t('review.auto.first'), value: t(member === 'verifier_model' ? 'review.auto.first.checker' : 'review.auto.first.reviewer') },
      { label: t('review.auto.else'), value: t('review.auto.else.value') },
    ],
    note: t('review.auto.plan'),
  }), [member, t]);

  const choose = (c: providers.Choice) => {
    const v = judgeReviewPick(c, models.evidence, models.scope, rules);
    if (v.ok) onPick(member, v.spec, v.unknown);
    else onRefused(member, v.spec, v.why);
  };

  // (Both sentences name the computer: until its name is read, neither stands there.)
  const on = where?.name ?? '';
  const stands = warns && value !== '' && on !== '' && models.evidence ? providers.readinessOf(models.evidence, value) : null;
  const says = stands === 'needs_key' ? t('review.model.off', { computer: on }) : stands === 'gone' ? t('review.model.gone', { computer: on }) : null;
  const field = (
    <ModelField
      label={label ?? (member === 'verifier_model' ? t('review.verifier_model.pick', { name }) : t('review.reviewer_model.pick', { name }))}
      catalogue={target ? models : null} computer={where} value={value} rules={rules} purpose="agent" inherit={auto}
      offer={{ endpoint: false, claude: false }} planRealm={realm} isOpen={isOpen} onOpenChange={onOpenChange} isDisabled={isDisabled || target === null} onPick={choose}
    />
  );
  return warns ? <Stack gap={2}>{field}{says && <Band tone="warn" size="table" /* noDetails: a state of the computer, nothing was sent */>{says}</Band>}</Stack> : field;
}
