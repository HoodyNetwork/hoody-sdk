import { useRef, useState } from 'react';
import { alive, capture, providers, refusal, useRunner, type HeldChange, type Target } from '@core';
import {
  Button, Checkbox, CheckboxGroup, ConfirmDialog, Drawer, FormSection, ModelChooser, Outcome,
  RestartLine, SettingRow, TextField, ThinkLevelRow, levelFor, modelLevels, useClaudePlan, useModelCatalogue, useShellData, useStrings,
} from '@kit';
import { DECIDE, idText } from '../logic';
import { agentCreateBody, agentNameValid, AGENT_CREATE_LOCK, type AgentCreate, type AgentDraft } from './create';
import { agentsSource } from './data';
import { isLevel } from './modelLevels';
import { useCatalogue } from './toolsData';
import strings from './strings.en.json';
import toolStrings from './Tools.strings.en.json';
import nameStrings from './toolNames.strings.en.json';

const blank: AgentDraft = { name: '', description: '', instructions: '', model: '', effort: '', tools: '' };
const modelRules = providers.rulesFor('agent', { inherit: true });
const rules: providers.JudgeRules = {
  ...modelRules,
  eligible: (spec, evidence) => spec !== DECIDE && modelRules.eligible(spec, evidence),
};
const heldBy = (hold: HeldChange) => agentsSource.heldBy('create', hold);

export function NewAgent({ target, realm, taken, onClose, onCreated, onRefresh }: {
  target: Target;
  realm: string;
  taken: readonly string[];
  onClose: () => void;
  onCreated: (name: string) => void;
  onRefresh: () => void;
}) {
  const t = useStrings(strings);
  const tt = useStrings(toolStrings);
  const tn = useStrings(nameStrings);
  const [draft, setDraft] = useState(blank);
  const [modelOpen, setModelOpen] = useState(false);
  const [toolOpen, setToolOpen] = useState(false);
  const [choice, setChoice] = useState<providers.Choice | null>(null);
  const models = useModelCatalogue(modelOpen || draft.model ? target : null);
  const levelsOf = (spec: string) => (spec ? modelLevels(models.evidence, spec) : []);
  const tools = useCatalogue(toolOpen || !!draft.tools);
  const hasClaudePlan = useClaudePlan(modelOpen ? target : null, realm);
  const shell = useShellData();
  const computer = shell.computers.find((c) => c.id === target.container.id);
  const chooserComputer = { id: target.container.id, name: computer?.name ?? '', row: { ...target.container, project_id: target.project.id } };
  const [confirmHold, setConfirmHold] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const sending = useRef(false);
  const change = agentsSource.useMutation<unknown, AgentCreate>('create');
  const runner = useRunner<AgentCreate>(change, {
    lock: AGENT_CREATE_LOCK,
    pick: (i) => i.computer === target.container.id && i.realm === realm,
    heldBy,
  });
  const body = agentCreateBody(draft);
  const nameError = body.name && (!agentNameValid(body.name) ? t('create.nameRule') : taken.includes(body.name) ? t('create.nameTaken') : '');
  const error = refusal(runner.outcome);
  const unsupported = error?.status === 404 || error?.status === 405;
  const badRequest = error?.status === 400 && error.code === 'bad_request';
  const modelProblem = !!body.frontmatter.model && !providers.judge(choice, body.frontmatter.model, models.evidence, models.scope, rules).ok;
  const toolProblem = body.frontmatter.tools?.some((id) => !tools.data?.some((tool) => tool.name === id));
  // What the footer says is missing, one short line (a name the rule refuses is explained at its field); nothing goes out
  // while there is any, nor to a computer whose agent cannot create agents (the outcome says that one).
  const missing = (!body.name && t('create.enterName')) || (nameError && t('create.fixName')) ||
    (modelProblem && t('create.modelProblem')) || (toolProblem && t('create.toolsProblem')) || '';
  const off = unsupported || missing !== '';
  const waiting = runner.outcome?.kind === 'pending';
  const locked = runner.busy || waiting;
  const set = (key: keyof AgentDraft) => (value: string) => {
    if (locked || value === draft[key]) return;
    if (!unsupported) runner.reset();
    setDraft((previous) => ({ ...previous, [key]: value }));
  };
  const create = async () => {
    if (sending.current || locked || off) return;
    const ctx = capture(target);
    sending.current = true;
    try {
      const result = await runner.run({ target, realm, name: body.name, body });
      if (!alive(ctx)) return;
      if (result.outcome === 'done') onCreated(body.name);
      if (result.outcome === 'failed' && result.code === 'bad_request') onRefresh();
    } finally {
      sending.current = false;
    }
  };
  const heldName = typeof runner.held?.name === 'string' ? runner.held.name : '';
  const shownHold = runner.elsewhere ? undefined : runner.hold;
  const stopTracking = async () => {
    if (!confirmHold || confirmHold !== shownHold || !heldName) return;
    await change.dismiss({ target, realm, name: heldName }, confirmHold);
    setConfirmHold(null);
  };
  const check = async () => {
    if (!heldName || checking) return;
    setChecking(true);
    try {
      // After a lost receipt, a name in the list cannot prove which request wrote it.
      await runner.check();
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <Drawer
        overlayId="ai-new-agent"
        resizeKey="ai-new-agent"
        isOpen
        onOpenChange={(open) => { if (!open) onClose(); }}
        title={t('create.open')}
        subtitle={t('create.subtitle')}
        height="fit"
        busy={runner.busy || checking}
        dirty={Object.values(draft).some(Boolean) && !waiting}
        reason={!waiting && !unsupported && missing ? missing : undefined}
        primary={waiting ? undefined : <Button variant="primary" onPress={() => void create()} isDisabled={off} busy={runner.busy}>{t('create.submit')}</Button>}
        secondary={waiting && shownHold ? <Button onPress={() => setConfirmHold(shownHold)}>{t('create.stop')}</Button> : undefined}
        outcome={runner.outcome ? (
          <Outcome outcome={runner.outcome} error={error} wrap
            detail={waiting ? t('create.checkHelp', { name: heldName })
              // Create is the person's again after the restart: the refusal goes, what was typed stays.
              : unsupported ? <RestartLine target={target} onReady={() => runner.reset()}>{t('create.unsupported')}</RestartLine>
              : badRequest ? taken.includes(body.name) ? t('create.nameTaken') : t('create.invalid')
              : undefined}
            onCheck={waiting ? () => void check() : undefined} checking={checking} />
        ) : undefined}
      >
        <FormSection>
          {/* The name's rule stands under it from the start, not only after a mistake; each box shows an example of what goes in. */}
          <TextField label={t('create.name')} value={draft.name} maxLength={128} onChange={set('name')} description={t('create.nameHelp')} placeholder={t('create.nameExample')} errorMessage={nameError || undefined} isRequired isDisabled={locked} />
          <TextField label={t('create.description')} value={draft.description} onChange={set('description')} placeholder={t('create.descriptionExample')} isDisabled={locked} />
          <TextField label={t('create.instructions')} value={draft.instructions} onChange={set('instructions')} placeholder={t('create.instructionsExample')} multiline rows={4} isDisabled={locked} />
        </FormSection>
        <FormSection>
          <SettingRow label={t('create.model')} actions={
            <Button size="sm" onPress={() => setModelOpen(true)} isDisabled={locked}>{t('model.change')}</Button>
          }>
            {draft.model ? <code>{idText(draft.model)}</code> : t('ov.modelInherits')}
          </SettingRow>
          <ThinkLevelRow label={t('ov.effort')} levels={levelsOf(draft.model)} value={isLevel(draft.effort) ? draft.effort : ''} onPick={set('effort')} isDisabled={locked} />
          <SettingRow label={t('create.tools')} info={t('create.toolsHelp')} actions={
            // While the computer's tools are read the button works (its busy mark); the list opens under the row when they are in.
            <Button size="sm" onPress={() => setToolOpen((open) => !open)} isDisabled={locked} busy={toolOpen && tools.isPending} aria-expanded={toolOpen}>{t('create.chooseTools')}</Button>
          }>
            {body.frontmatter.tools ? tt('after.count', { count: body.frontmatter.tools.length }) : t('create.allTools')}
          </SettingRow>
          {toolOpen && (tools.data?.length ? (
            <CheckboxGroup aria-label={t('create.tools')} columns={2} isDisabled={locked}
              value={body.frontmatter.tools ?? []} onChange={(selected) => set('tools')(selected.join(','))}>
              {tools.data.map(({ name }) => {
                const key = `name.${name}`;
                return <Checkbox key={name} value={name} label={key in nameStrings ? tn(key as keyof typeof nameStrings) : name} />;
              })}
            </CheckboxGroup>
          ) : tools.isPending ? null : (
            <Outcome outcome={{ kind: 'failed' }} detail={tt('catalogueFailed')} error={tools.error}
              onRetry={() => void tools.refetch()} />
          ))}
        </FormSection>
      </Drawer>
      <Drawer overlayId="ai-new-agent-model" resizeKey="ai-new-agent-model" isOpen={modelOpen} onOpenChange={setModelOpen}
        title={t('model.change')} size="md">
        {modelOpen && <ModelChooser id="ai-new-agent-model" label={t('create.model')} catalogue={models}
          computer={chooserComputer} value={draft.model} choice={choice} rules={rules} purpose="agent"
          inheritText={{ label: t('ov.modelInherits'), description: t('create.modelInheritsHelp') }}
          offer={{ endpoint: false, claude: false }} hasClaudePlan={hasClaudePlan}
          onChoose={(picked) => {
            setChoice(picked);
            const spec = picked.kind === 'model' ? picked.spec : '';
            set('model')(spec);
            set('effort')(levelFor(draft.effort, levelsOf(spec)));
            setModelOpen(false);
          }} />}
      </Drawer>
      <ConfirmDialog overlayId="ai-new-agent-stop" isOpen={confirmHold !== null && confirmHold === shownHold}
        onOpenChange={(open) => { if (!open) setConfirmHold(null); }}
        title={t('create.stop')} body={t('create.stopHelp')} confirmLabel={t('create.stop')} onConfirm={stopTracking} />
    </>
  );
}
