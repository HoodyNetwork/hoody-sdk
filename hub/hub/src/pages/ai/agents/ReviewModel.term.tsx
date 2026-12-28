// The review model chooser in the terminal (the web's ReviewModel.tsx): the reviewer or the verifier, in a drawer, the
// kit's one model picker (ModelPickPanel, live: a pick is handed on at once) with the same rules and the same judgement
// (autoReview.ts reviewRules, judgeReviewPick). Automatic is the inherit row; a refused pick reaches the caller, which says it
// on the row (FileSettings).
// Why a sibling: the web file draws the shared ModelChooser (as the agent's own model chooser, Model.tsx, does), which has
// no terminal twin; the terminal kit's ModelPickPanel draws the same chooser in the terminal.
import { Drawer, ModelPickPanel, useClaudePlan, useModelCatalogue, useShellData, useStrings } from '@kit';
import { agent, providers, type Ctx, type Target } from '@core';
import { useMemo } from 'react';
import { judgeReviewPick, reviewRules } from './autoReview';
import type * as Web from './ReviewModel';
import strings from './FileSettings.strings.en.json';

export type { ModelMember, PickRefusal, ReviewModelProps } from './ReviewModel';

export const ReviewModel: typeof Web.ReviewModel = ({ member, name, value, target, realm, onClose, onPick, onRefused }) => {
  const t = useStrings(strings);
  const open = member !== null;
  const shell = useShellData();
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
    onClose();
    const v = judgeReviewPick(c, models.evidence, models.scope, rules);
    if (v.ok) onPick(member, v.spec, v.unknown);
    else onRefused(member, v.spec, v.why);
  };
  return (
    <Drawer overlayId="ai-agent-review-model" resizeKey="ai-agent-review-model" isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title} size="md">
      {open && (
        <ModelPickPanel
          id="ai-agent-review-model"
          label={title}
          catalogue={target ? models : null}
          computer={chooserComputer}
          value={{ spec: value, thinking: '' }}
          draft={{ spec: value, thinking: '' }}
          onDraft={() => undefined}
          mode="live"
          rules={rules}
          purpose="agent"
          inherit={{ label: t('review.auto'), detail: t('review.autoHelp') }}
          offer={{ endpoint: false, claude: false }}
          hasClaudePlan={hasClaudePlan}
          planRealm={realm}
          onCommit={(_d, c) => {
            if (c) choose(c);
            return { kind: 'done' };
          }}
        />
      )}
    </Drawer>
  );
};
