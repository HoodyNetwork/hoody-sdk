// The one model picker in the gallery (/_kit?tab=modelpick&mp=<state>), in each kind of place that has one: a form's field, a new chat's
// message box, a running chat (whose program can't change: the other models lead to a new chat), a choice that may be left to the default,
// a computer where only Hoody Free answers, a list that couldn't be read, and no computer. The evidence is the real chat catalogue with
// made-up readiness; nothing is sent anywhere.
import { plan, providers, type ComputerRow } from '@core';
import { useMemo, useState } from 'react';
import { Button } from '../controls/Button';
import { AnatomySection } from '../layouts/anatomy/Section';
import { Row, Stack } from '../layouts/Stack';
import { useSearchParam } from '../nav';
import { ModelField } from '../pick/ModelField';
import type { PickModel } from '../pick/ModelPick';
import { evidence7k, FIXTURE_SCOPE } from '../pickers/fixtures/evidence7k';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { useStrings } from '../strings';
import strings from './modelPick.strings.en.json';
import s from './models.module.css';

const STATES = ['field', 'box', 'chat', 'inherit', 'free', 'failed', 'none'] as const;
type State = (typeof STATES)[number];
const isState = (v: unknown): v is State => typeof v === 'string' && (STATES as readonly string[]).includes(v);

const ROW: ComputerRow = { id: 'gallery-atlas', project_id: 'gallery' };
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
const FREE = providers.FREE;
const OPUS = plan.planSpec('claude', 'claude-opus-5-6');

type Ev = providers.Evidence;
/** A signed-in Claude plan as an agent lists it: the versions, and each family's bare name beside them. */
const CLAUDE: Ev['claude'] = {
  state: 'ok',
  value: {
    state: 'ready', login: 'in', efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    models: [
      ['claude-fable-5-2', 'Claude Fable 5.2'], ['claude-fable-5-1', 'Claude Fable 5.1'], ['claude-opus-5-6', 'Claude Opus 5.6'], ['claude-opus-5-5', 'Claude Opus 5.5'],
      ['claude-sonnet-5-6', 'Claude Sonnet 5.6'], ['claude-haiku-5-5', 'Claude Haiku 5.5'], ['fable', 'Fable'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku'],
    ].map(([id, label]) => ({ id: id!, label: label! })),
  },
};

/** What an agent says of a model beside its name, made up in turns: the filters of the full list go by it. */
const tellAll = (r: Parameters<NonNullable<NonNullable<Parameters<typeof evidence7k>[1]>['edit']>>[0]) => {
  if (!('models' in r.models.body)) return;
  const models = r.models.body.models.map((m, i) => ({
    ...m, context_window: [32_000, 200_000, 400_000, 1_000_000][i % 4]!, cost_in: [0, 0.4, 3, 12][i % 4]!, cost_out: [0, 1.6, 15, 60][i % 4]!,
    reasoning: i % 2 === 1, input_modalities: i % 3 === 0 ? ['text'] : ['text', 'image'], tool_call: i % 5 !== 0,
  }));
  r.models = { status: 200, body: { ...r.models.body, models } };
};

// Built once per page load, as a page hands over evidence already read.
const built = new Map<string, Ev>();
function evidence(state: State): Ev {
  const key = state === 'free' ? 'freeOnly' : state === 'failed' ? 'failed' : 'threeReady';
  let ev = built.get(key);
  if (!ev) {
    const read = evidence7k(key === 'failed' ? 'threeReady' : (key as 'freeOnly'), { at: Date.now(), edit: tellAll });
    ev = key === 'failed' ? { ...read, catalogue: { state: 'failed', err: { status: 503 } as never } } : key === 'threeReady' ? { ...read, claude: CLAUDE } : read;
    built.set(key, ev);
  }
  return ev;
}
const catalogue = (state: State): ModelCatalogue => ({
  evidence: evidence(state), scope: FIXTURE_SCOPE, reading: false, failedAt: null, retry: () => undefined, pressRetry: () => undefined, retrying: false,
  attempt: () => ({ id: 0, minSeq: 0, alive: () => false, end: () => undefined }), setup: null,
});

const elsewhereOf = (models: PickModel[]): PickModel[] => models.map((m) => (m.source === 'claude_code' ? m : { ...m, elsewhere: true }));

function Sample({ state }: { state: State }) {
  const t = useStrings(strings);
  const cat = useMemo(() => (state === 'none' ? null : catalogue(state)), [state]);
  const computer = useMemo(() => (state === 'none' ? null : { id: ROW.id, name: t('computer'), row: ROW }), [state, t]);
  const rules = useMemo(() => providers.rulesFor('bot', { plans: true, inherit: state === 'inherit' }), [state]);
  const [held, setHeld] = useState<{ spec: string; level: ThinkingLevel }>({ spec: state === 'inherit' ? '' : state === 'free' ? FREE : OPUS, level: '' });
  const [said, setSaid] = useState(t('said.none'));
  const small = state === 'box' || state === 'chat';
  return (
    <AnatomySection id="mp-sample" title={t(`st.${state}`)} note={t('said', { what: said })} state={{ kind: 'ready' }}>
      <div className={s.frame} role="region" aria-label={t('frame')} data-gallery="model-pick">
        <ModelField
          label={t('label')} size={small ? 'toolbar' : 'md'} value={held.spec} level={held.level} catalogue={cat} computer={computer} rules={rules} purpose="bot" levels={LEVELS} defaultSpec={FREE}
          {...(state === 'inherit' ? { inherit: { label: t('inherit'), line: t('inherit.now') } } : {})}
          {...(state === 'none' ? { isDisabled: true } : {})}
          {...(state === 'chat' ? { adjust: elsewhereOf, elsewhere: { why: t('chat.why'), go: (name: string) => t('chat.go', { name }), onGo: (spec: string) => setSaid(t('chat.gone', { spec })) } } : {})}
          onPick={(c, level) => {
            const spec = c.kind === 'model' ? c.spec : '';
            setHeld({ spec, level });
            setSaid(t('said.saved', { spec: spec || t('said.inherit'), level: level || t('said.default') }));
          }}
        />
      </div>
    </AnatomySection>
  );
}

export default function ModelPickTab() {
  const t = useStrings(strings);
  const [param, setParam] = useSearchParam('mp');
  const state: State = isState(param) ? param : 'field';
  return (
    <Stack gap={5}>
      <AnatomySection id="mp-states" title={t('states')} description={t('desc')} state={{ kind: 'ready' }}>
        <Row gap={2} wrap>
          {STATES.map((st) => (
            <Button key={st} variant={st === state ? 'secondary' : 'ghost'} size="sm" aria-pressed={st === state} onPress={() => setParam(st)}>
              {t(`st.${st}`)}
            </Button>
          ))}
        </Row>
      </AnatomySection>
      <Sample key={state} state={state} />
    </Stack>
  );
}
