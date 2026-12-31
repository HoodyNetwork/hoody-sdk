// New role. Everything a role needs stands open: a start to pick (an example fills the fields), its name, what it should do and when to
// use it; under them one row for the model and one for the tools. The main button is quiet until the needed fields are filled; pressed
// before that it goes to the field that is missing.
import { useActionLink } from '../auto/actionLink';
import { useRef, useState } from 'react';
import { alive, capture, providers, refusal, useRunner, type HeldChange, type Target } from '@core';
import {
  Button, Checkbox, CheckboxGroup, ConfirmDialog, Drawer, Outcome,
  RestartLine, RowNote, SegmentedControl, SettingGroup, SettingRow, SettingsForm, Skeleton, Stack, TextField, useModelCatalogue, useShellData, useStrings, useDrawerParam,
} from '@kit';
import { nameOf } from '../../../kit/calm';
import { ModelField, PickField, PickTiles } from '../../../kit/pick';
import aiStrings from '../strings.en.json';
import calmStrings from '../calm.strings.en.json';
import { DECIDE } from '../logic';
import { agentCreateBody, agentNameValid, AGENT_CREATE_LOCK, type AgentCreate, type AgentDraft } from './create';
import { agentsSource } from './data';
import { isLevel } from './modelLevels';
import { asName, startTools, startWords, STARTS, type RoleTools, type RoleWords, type Start } from './roleStarts';
import { useCatalogue } from './toolsData';
import strings from './strings.en.json';
import toolStrings from './Tools.strings.en.json';
import nameStrings from './toolNames.strings.en.json';

type Setup = Omit<AgentDraft, keyof RoleWords | 'tools'>;
const setupBlank: Setup = { model: '', effort: '' };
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
  const tc = useStrings(calmStrings);
  const ta = useStrings(aiStrings);
  const [start, setStart] = useState<Start>('none');
  /** The starts the person wrote on; the others stand as they come. */
  const [written, setWritten] = useState<Partial<Record<Start, RoleWords>>>({});
  const words = written[start] ?? startWords(start, taken, (id, part) => t(`create.start.${id}.${part}`));
  const [setup, setSetup] = useState(setupBlank);
  /** The starts whose tools the person changed; the others bring their own. */
  const [chosen, setChosen] = useState<Partial<Record<Start, Partial<RoleTools>>>>({});
  const someTools = chosen[start]?.some ?? startTools(start, undefined).some;
  const tools = useCatalogue(someTools);
  const roleTools: RoleTools = { ...startTools(start, tools.data?.map((x) => x.name)), ...chosen[start] };
  const draft: AgentDraft = { ...words, ...setup, tools: someTools ? roleTools.ticked : '' };
  const [picker, openPicker, closePicker] = useDrawerParam('picker');
  const modelOpen = picker === 'model';
  const setModelOpen = (open: boolean) => open ? openPicker('model') : closePicker();
  const [choice, setChoice] = useState<providers.Choice | null>(null);
  // The plans are read too: a role can't run on one, and the list says so instead of asking for a sign-in that is there.
  const models = useModelCatalogue(modelOpen || draft.model ? target : null, { wanted: [draft.model], claude: true, realm });
  const shell = useShellData();
  const computer = shell.computers.find((c) => c.id === target.container.id);
  const chooserComputer = { id: target.container.id, name: computer?.name ?? '', row: { ...target.container, project_id: target.project.id } };
  const [confirmHold, setConfirmHold] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const sending = useRef(false);
  const nameBox = useRef<HTMLInputElement>(null);
  const whatBox = useRef<HTMLTextAreaElement>(null);
  const change = agentsSource.useMutation<unknown, AgentCreate>('create');
  const runner = useRunner<AgentCreate>(change, {
    lock: AGENT_CREATE_LOCK,
    pick: (i) => i.computer === target.container.id && i.realm === realm,
    heldBy,
  });
  // Left empty, the name comes from the person's own words; it stands in its field before anything is sent.
  const suggested = nameOf(draft.instructions, taken);
  const body = agentCreateBody({ ...draft, name: draft.name.replace(/-+$/, '') || suggested });
  const nameError = body.name && (!agentNameValid(body.name) ? t('create.nameRule') : taken.includes(body.name) ? t('create.nameTaken') : '');
  const error = refusal(runner.outcome);
  const unsupported = error?.status === 404 || error?.status === 405;
  const badRequest = error?.status === 400 && error.code === 'bad_request';
  const modelProblem = !!body.frontmatter.model && !providers.judge(choice, body.frontmatter.model, models.evidence, models.scope, rules).ok;
  const noTools = someTools && !body.frontmatter.tools;
  const toolProblem = body.frontmatter.tools?.some((id) => !tools.data?.some((tool) => tool.name === id));
  // What the foot says is missing, one short line (a name the rule refuses is explained at its field), and the field it is about. Nothing
  // goes out while there is any, nor to a computer whose agent cannot create roles (the outcome says that one).
  const gap: { says: string; at?: 'name' | 'what' } | null =
    !body.system_prompt ? { says: tc('needWhat'), at: 'what' }
      : !body.name ? { says: t('create.enterName'), at: 'name' }
        : nameError ? { says: t('create.fixName'), at: 'name' }
          : modelProblem ? { says: t('create.modelProblem') }
            : someTools && !tools.data ? { says: tools.isPending ? t('create.toolsWait', { computer: computer?.name.trim() || ta('name.computer') }) : tt('catalogueFailed') }
            : noTools ? { says: t('create.toolsNone') }
              : toolProblem ? { says: t('create.toolsProblem') } : null;
  const waiting = runner.outcome?.kind === 'pending';
  const locked = runner.busy || waiting;
  const changed = () => { if (!unsupported) runner.reset(); };
  const write = (key: keyof RoleWords) => (value: string) => {
    if (locked || value === words[key]) return;
    changed();
    setWritten((was) => ({ ...was, [start]: { ...words, [key]: value } }));
  };
  const set = (part: Partial<Setup>) => {
    if (locked) return;
    changed();
    setSetup((was) => ({ ...was, ...part }));
  };
  const setTools = (part: Partial<RoleTools>) => {
    if (locked) return;
    changed();
    setChosen((was) => ({ ...was, [start]: { ...was[start], ...part } }));
  };
  const create = async () => {
    if (sending.current || locked || unsupported) return;
    if (gap) { (gap.at === 'name' ? nameBox : gap.at === 'what' ? whatBox : null)?.current?.focus(); return; }
    const ctx = capture(target);
    sending.current = true;
    // The suggested name is the person's from here on: a list read after the send holds it, and would suggest another.
    setWritten((was) => ({ ...was, [start]: { ...words, name: body.name } }));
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
  useActionLink('new-agent-', true, (what) => {
    if (what === 'stop' && waiting && shownHold) setConfirmHold(shownHold);
  }, 'confirm');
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
  // An example nobody wrote on is no work to lose.
  const dirty = Object.values(written).some((x) => x && Object.values(x).some(Boolean)) || Object.values(setup).some(Boolean) || Object.values(chosen).some((x) => x?.ticked);

  return (
    <>
      <Drawer sign="ai"
        overlayId="ai-new-agent"
        resizeKey="ai-new-agent"
        isOpen
        onOpenChange={(open) => { if (!open) onClose(); }}
        title={t('create.open')}
        why={computer?.name ? t('create.subtitleOn', { computer: computer.name }) : t('create.subtitle')}
        height="fit"
        busy={runner.busy || checking}
        {...(runner.busy || checking ? {} : { guardParams: ['computer', 'realm', 'win'] })}
        dirty={dirty && !waiting}
        reason={!waiting && !unsupported && gap ? gap.says : undefined}
        reasonIcon="info"
        primary={waiting ? undefined : <Button variant={gap || unsupported ? 'secondary' : 'primary'} onPress={() => void create()} isDisabled={unsupported} busy={runner.busy}>{t('create.submit')}</Button>}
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
        <Stack gap={4}>
          <PickField label={t('create.start')}>
            {({ label }) => (
              <PickTiles<Start> label={label} value={start} onChange={(next) => { if (locked || next === start) return; changed(); setStart(next); }} isDisabled={locked}
                options={STARTS.map((id) => ({ value: id, label: t(`create.start.${id}`) }))} />
            )}
          </PickField>
          <TextField label={t('create.name')} inputRef={nameBox} value={draft.name} maxLength={128} onChange={(v) => write('name')(asName(v))} description={t('create.nameHelp')} placeholder={suggested || t('create.nameExample')} errorMessage={nameError || undefined} isDisabled={locked} />
          <TextField label={tc('what')} inputRef={whatBox} value={draft.instructions} onChange={write('instructions')} placeholder={t('create.instructionsExample')} multiline rows={4} isDisabled={locked}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the one field that has to be filled
            autoFocus />
          <TextField label={tc('when')} value={draft.description} onChange={write('description')} description={t('create.whenHelp')} placeholder={t('create.descriptionExample')} isDisabled={locked} />
          <SettingsForm>
            <SettingGroup variant="field">
              <SettingRow label={t('create.model')} help={t('create.modelInheritsHelp')}>
                <ModelField
                  label={t('create.model')} catalogue={models} computer={chooserComputer} value={draft.model} level={isLevel(draft.effort) ? draft.effort : ''} levels="own" rules={rules} purpose="agent"
                  inherit={{ label: t('ov.modelInherits') }} offer={{ endpoint: false, claude: false }} planRealm={realm} isOpen={modelOpen} onOpenChange={setModelOpen} isDisabled={locked}
                  onPick={(picked, level) => { setChoice(picked); set({ model: picked.kind === 'model' ? picked.spec : '', effort: level }); }}
                />
              </SettingRow>
              <SettingRow label={t('create.tools')} help={someTools ? t('create.toolsSomeHelp') : t('create.toolsAllHelp')}>
                <SegmentedControl<'all' | 'some'> label={t('create.tools')} value={someTools ? 'some' : 'all'}
                  onChange={(v) => setTools({ some: v === 'some' })}
                  items={[{ id: 'all', label: t('create.allTools'), isDisabled: locked }, { id: 'some', label: t('create.chooseTools'), isDisabled: locked }]} />
              </SettingRow>
            </SettingGroup>
          </SettingsForm>
          {someTools && (tools.data?.length ? (
            <CheckboxGroup aria-label={t('create.chooseTools')} columns={2} isDisabled={locked}
              value={body.frontmatter.tools ?? []} onChange={(selected) => setTools({ ticked: selected.join(',') })}>
              {tools.data.map(({ name }) => {
                const key = `name.${name}`;
                return <Checkbox key={name} value={name} label={key in nameStrings ? tn(key as keyof typeof nameStrings) : name} />;
              })}
            </CheckboxGroup>
          ) : tools.isPending ? <Skeleton rows={3} /> : tools.isError || !tools.data ? (
            <Outcome outcome={{ kind: 'failed' }} detail={tt('catalogueFailed')} {...(tools.error ? { error: tools.error } : {})}
              onRetry={() => void tools.refetch()} />
          ) : <RowNote>{t('create.toolsProblem')}</RowNote>)}
        </Stack>
      </Drawer>
      <ConfirmDialog sign="ai" overlayId="ai-new-agent-stop" isOpen={confirmHold !== null && confirmHold === shownHold}
        onOpenChange={(open) => { if (!open) setConfirmHold(null); }}
        title={t('create.stop')} body={t('create.stopHelp')} confirmLabel={t('create.stop')} onConfirm={stopTracking} />
    </>
  );
}
