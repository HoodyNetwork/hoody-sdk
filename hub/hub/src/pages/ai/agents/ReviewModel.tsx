// The model chooser of an agent's automatic review: the reviewer or the verifier, in a drawer, the shared chooser with the
// agent's own model rules (purpose agent: Claude Code where this computer has it) plus what a review model must be. It
// never offers Hoody Decide, a Model Fusion composite (its members cannot report a review) or the bot agent, and its
// "Automatic" row is the agent's own choice (no member in the file). A pick is judged on the evidence the chooser
// showed: only a pick that passes reaches the caller, which writes it to the agent's file (FileSettings). The terminal draws
// ReviewModel.term.tsx (the kit's ModelPickPanel) with the same rules and judgement (autoReview.ts).
import { Drawer, ModelChooser, useClaudePlan, useModelCatalogue, useShellData, useStrings } from '@kit';
import { agent, providers, type Ctx, type Target } from '@core';
import { useMemo, useState } from 'react';
import { judgeReviewPick, reviewRules, type ReviewMember } from './autoReview';
import strings from './FileSettings.strings.en.json';

/** The two members a model is chosen for. */
export type ModelMember = Extract<ReviewMember, 'reviewer_model' | 'verifier_model'>;

/** Why a pick was not sent: the chooser's evidence was not read in this scope, or the model cannot review. */
export type PickRefusal = 'unread' | 'cannot';

export interface ReviewModelProps {
  /** The member being chosen; null: the drawer is closed. */
  member: ModelMember | null;
  /** The agent's name, for the title. */
  name: string;
  /** The member's value now ('' = Automatic). */
  value: string;
  /** The computer whose models are read; null: no computer (nothing can be chosen). */
  target: Target | null;
  /** The realm the agent lives in (Claude Code's reading). */
  realm: string | null;
  onClose: () => void;
  /** A pick that passed the judgement: '' is Automatic; `unknown`: its readiness could not be proven. */
  onPick: (member: ModelMember, spec: string, unknown: boolean) => void;
  /** A pick that was not sent, and why. */
  onRefused: (member: ModelMember, spec: string, why: PickRefusal) => void;
}

export function ReviewModel({ member, name, value, target, realm, onClose, onPick, onRefused }: ReviewModelProps) {
  const t = useStrings(strings);
  const open = member !== null;
  const shell = useShellData();
  const [choice, setChoice] = useState<providers.Choice | null>(null);
  const wanted = useMemo(() => (value ? [value] : []), [value]);
  // Claude Code can review too: its models are read from the computer's agent, asked in the agent's own realm (the
  // context's may be 'all', which that read refuses unsent).
  const models = useModelCatalogue(open ? target : null, {
    wanted,
    claude: true,
    ...(realm ? { reads: (tg: Target, ctx: Ctx) => ({ catalogue: providers.providersApi(tg, { ctx }), acp: () => providers.call(agent.agentRoutes.acp, { target: tg, ctx, realm }) }) } : {}),
  });
  const hasClaudePlan = useClaudePlan(open ? target : null, realm);
  const rules = useMemo(() => reviewRules(value), [value]);
  const computer = target ? shell.computers.find((c) => c.id === target.container.id) : undefined;
  const chooserComputer = target ? { id: target.container.id, name: computer?.name ?? '', row: { ...target.container, project_id: target.project.id } } : null;
  const title = member === 'verifier_model' ? t('review.verifier_model.pick', { name }) : t('review.reviewer_model.pick', { name });

  const choose = (c: providers.Choice) => {
    if (!member) return;
    setChoice(c);
    onClose();
    const v = judgeReviewPick(c, models.evidence, models.scope, rules);
    if (v.ok) onPick(member, v.spec, v.unknown);
    else onRefused(member, v.spec, v.why);
  };

  return (
    <Drawer overlayId="ai-agent-review-model" resizeKey="ai-agent-review-model" isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title} size="md">
      {open && (
        <ModelChooser
          id="ai-agent-review-model"
          label={title}
          catalogue={target ? models : null}
          computer={chooserComputer}
          value={value}
          choice={choice}
          rules={rules}
          purpose="agent"
          inheritText={{ label: t('review.auto'), description: t('review.autoHelp') }}
          offer={{ endpoint: false, claude: false }}
          hasClaudePlan={hasClaudePlan}
          planRealm={realm}
          onChoose={choose}
        />
      )}
    </Drawer>
  );
}
