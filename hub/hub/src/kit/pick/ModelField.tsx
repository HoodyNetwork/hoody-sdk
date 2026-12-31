// ModelField: the one model list (ModelPick) over what a computer says of its models, with the one window behind it that connects a
// provider. Every place that has a computer takes this one; a place says which models it may hold (`rules`) and what a pick does.
//   - A pick is judged on the evidence of that moment and handed over as the providers' Choice, with the level that goes with it.
//   - A model whose provider isn't connected opens the window at that provider; connected, that very model is picked.
//   - `leave`, `restore`, `away`, `planSignIn`: as ModelChooser has them, for the trip to the AI page and back.
import { plan, providers } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Drawer } from '../overlays/Drawer';
import { ModelChooser, type ModelChooserProps } from '../pickers/ModelChooser';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { modelName } from '../pickers/planRows';
import { useMoreModels, useRows } from '../pickers/useModelDetails';
import { usePlanNaming } from '../pickers/usePlanNaming';
import { usePlanSeen } from '../pickers/usePlanSeen';
import { useStrings } from '../strings';
import { KEY_PROVIDER, levelsOf, modelsFrom, planOfMaker, plansFrom } from './modelEvidence';
import { ModelPick, type ModelPickProps, type ModelPlan, type PickModel } from './ModelPick';
import strings from './strings.en.json';

type Choice = providers.Choice;
type Setup = Partial<Pick<ModelChooserProps, 'planSignIn' | 'planRealm' | 'hasClaudePlan' | 'leave' | 'restore' | 'away' | 'offer' | 'api' | 'accountRealm'>>;

export interface ModelFieldProps extends Omit<ModelPickProps, 'models' | 'plans' | 'onChange' | 'onConnect' | 'value' | 'status'>, Setup {
  value: string;
  /** What the place calls the held model while the computer isn't read. */
  name?: string | undefined;
  catalogue: ModelChooserProps['catalogue'];
  computer: ModelChooserProps['computer'];
  rules: providers.JudgeRules;
  purpose: providers.Purpose;
  /** The levels this place can send, 'own': all a model has. Without it the place sets none. */
  levels?: readonly string[] | 'own' | undefined;
  /** "Always the newest" of a model family can be chosen here (modelEvidence). */
  families?: boolean | undefined;
  /** The place connects a provider itself (a chat's window with its plan's state, New Bot's form); without it, or where it answers false,
   *  the window here does. `level`: pressed with that model, for once it is connected. */
  onConnect?: ((provider?: string, spec?: string, level?: ThinkingLevel) => unknown) | undefined;
  onPick: (choice: Choice, level: ThinkingLevel) => void;
  /** What is left of a plan, where the place reads it, and that it couldn't read it. */
  left?: Readonly<Record<string, Pick<ModelPlan, 'plan' | 'left' | 'resets' | 'connected' | 'unread'>>> | undefined;
  /** What the place knows beside the computer's own list: rows added, or a row it can't take marked. */
  adjust?: ((models: PickModel[]) => PickModel[]) | undefined;
  /** What can be taken while the computer's list can't be read: the place knows these from a read of its own. */
  fallback?: readonly { readonly spec: string; readonly label: string }[] | undefined;
  /** The connect window opens by itself for this model (a new object each time): a save was refused because its program is too old, or the
   *  place has a press of its own for it. `ask`: nobody pressed, so nothing starts before its button is. Without a spec all providers stand there. */
  begin?: { readonly spec: string; readonly ask?: boolean; readonly level?: ThinkingLevel } | null | undefined;
  /** The connect window opened or closed: a form behind it neither sends nor counts as left meanwhile. */
  onWindow?: ((open: boolean) => void) | undefined;
  /** Another number closes that window and the list (the browser's Back over a form with something typed). */
  shut?: number | undefined;
}

const UNASKED = { evidence: null, scope: null, retry: () => undefined };
/** All providers, as useMoreModels takes them. */
const EVERY: readonly string[] = [''];

/** What the connect window begins at for a model: its plan's provider, else its own. */
const providerOf = (spec: string): string => { const member = plan.planModelOf(spec)?.member; return member === 'claude' ? 'claude' : member ? 'google' : providers.prefixOf(spec); };

/** The held model where the list doesn't name it: by its plan or its provider, as far as its spec says. The list leaves out a model whose
 *  provider isn't connected, so where the computer says that of the held one, its row says it too and leads to the connecting. */
function heldModel(ev: providers.Evidence | null, spec: string, word: string, name = ''): PickModel {
  const member = plan.planModelOf(spec)?.member;
  const own = ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat.byPrefix[providers.prefixOf(spec)] : undefined;
  // (A blend of several models has no provider to connect.)
  const off = !member && !!own && !!ev && providers.prefixOf(spec) !== 'fusion' && providers.readinessOf(ev, spec) === 'needs_key';
  return {
    spec, label: name || modelName(ev, spec, word), ready: off ? 'needs_key' : 'unknown', source: member === 'claude' ? 'claude_code' : 'provider',
    providerId: providerOf(spec), providerLabel: off ? providers.publicName(own.label, own.id) || own.id : '',
  };
}

export function ModelField({ value, name, catalogue, computer, rules, purpose, levels, families, onPick, left, adjust, fallback, begin, onWindow, shut = 0, planSignIn, planRealm, hasClaudePlan, leave, restore, away, offer, api, accountRealm, onOpenChange, onConnect, ...pick }: ModelFieldProps) {
  const t = useStrings(strings);
  const [way, setWay] = useState<{ provider?: string | undefined; spec?: string | undefined; ask?: boolean; level?: ThinkingLevel } | null>(restore ? {} : null);
  // A trip that comes back after the field stood there, and a save that was refused.
  const back = restore?.id;
  useEffect(() => { if (back !== undefined) setWay((was) => was ?? {}); }, [back]);
  useEffect(() => { if (begin) setWay(begin.spec ? { provider: providerOf(begin.spec), spec: begin.spec, ...(begin.ask ? { ask: true } : {}), ...(begin.level !== undefined ? { level: begin.level } : {}) } : {}); }, [begin]);
  const [listed, setListed] = useState(false);
  const opened = useRef(onOpenChange);
  opened.current = onOpenChange;
  useEffect(() => { if (shut > 0) { setWay(null); setListed(false); opened.current?.(false); } }, [shut]);
  // A field that goes away with its list open says that the list is closed: its place would wait for it for ever. Not where the place
  // itself holds whether it is open (in the address, say): it knows, and may have closed it without a word to this field.
  const listedNow = useRef(false);
  listedNow.current = pick.isOpen === undefined && listed;
  useEffect(() => () => { if (listedNow.current) opened.current?.(false); }, []);
  const open = way !== null;
  const said = useRef(onWindow);
  said.current = onWindow;
  useEffect(() => { said.current?.(open); }, [open]);
  const row = computer?.row;
  const inherits = pick.inherit !== undefined;
  const target = useMemo(() => (row ? { project: { id: String(row.project_id ?? '') }, container: { id: row.id, ...(row.server_name !== undefined ? { server_name: row.server_name } : {}) } } : null), [row]);
  const read = catalogue?.evidence ?? null;
  const { ev: seen, done } = usePlanSeen(read, target, planSignIn?.realm ?? accountRealm ?? planRealm ?? null, { bot: planSignIn?.use === 'bot' });
  // The computer names the models that answer now; every other one is asked for once somebody looks further.
  const [whole, setWhole] = useState(false);
  const base = seen?.catalogue.state === 'ok' ? seen.catalogue.value.cat : null;
  const others = useMoreModels(base, whole ? EVERY : null);
  const ev = useRows(seen, others.cat);
  // A plan connected here a moment ago may name its models only in a later read: the computer is asked again for a while.
  const [names, setNames] = useState<string | null>(null);
  const naming = usePlanNaming(catalogue ?? UNASKED, catalogue && names, true);
  const partial = !!base?.more && !(whole && !others.reading && !others.failed);
  const known = useMemo(() => {
    const list = modelsFrom(ev, { rules, purpose, value, levels, families }, { ensembles: t('model.ensembles'), claude: 'Claude', claudeDefault: 'Claude', google: 'Google', provider: t('model.provider'), model: t('model.one'), ...(catalogue ? { byKey: (name: string) => t('model.byKey', { name }) } : {}) });
    // What is held stands there whatever the list says of it.
    const held = heldModel(ev, value, t('model.one'));
    const all = list && value !== '' && !list.some((m) => m.spec === value) ? [levels ? { ...held, levels: levelsOf(ev, value, levels) } : held, ...list] : list;
    return all && adjust ? adjust(all) : all;
  }, [ev, rules, purpose, value, levels, families, adjust, catalogue === null, t]); // eslint-disable-line react-hooks/exhaustive-deps -- of the catalogue only whether there is one
  const failed = ev?.catalogue.state === 'failed';
  const unasked = catalogue === null;
  // Not read: the held model is still named in the closed field, and what the place knows itself can be taken.
  const models = useMemo(() => {
    if (known && !failed) return known;
    const spare = failed ? (fallback ?? []).filter((m) => m.spec !== value && !known?.some((k) => k.spec === m.spec)).map((m) => heldModel(ev, m.spec, t('model.one'), m.label)) : [];
    if (known) return [...known, ...spare];
    // Not asked at all yet is not "being read": the closed field says the place's own words.
    return value === '' ? (inherits || spare.length || unasked ? spare : undefined) : [heldModel(ev, value, t('model.one'), name), ...spare];
  }, [known, failed, fallback, ev, value, name, inherits, unasked, t]);
  // The level pressed with a model goes along; the held model keeps its own.
  const connect = (provider?: string, spec?: string, level: ThinkingLevel = spec !== undefined && spec === value ? pick.level ?? '' : '') => {
    if (!onConnect || onConnect(provider, spec, level) === false) setWay({ provider, spec, level });
  };
  // A plan's model that only works here with a key leads to that key.
  const lead = useRef(connect);
  lead.current = connect;
  const shown = useMemo(() => models?.map((m) => {
    const member = m.disabledReason && !m.way ? plan.planModelOf(m.spec)?.member : undefined;
    return member ? { ...m, way: { label: t('model.addKey'), whole: true, onPress: () => lead.current(KEY_PROVIDER[member === 'claude' ? 'claude' : 'google']) } } : m;
  }), [models, t]);
  // Signed in here a moment ago it is connected, whatever the computer's last answer says.
  const plans = plansFrom(ev, known, (provider) => connect(provider)).map((p): ModelPlan => {
    const member = planOfMaker(p.id);
    return member && done[member] ? { id: p.id, connected: true, ...left?.[p.id] } : { ...p, ...left?.[p.id] };
  });

  return (
    <>
      <ModelPick
        {...pick} value={value} models={shown} plans={plans} partial={partial} filling={others.reading || naming === 'reading'} onWhole={setWhole} loading={catalogue !== null && known === undefined && !failed}
        {...(catalogue ? { onConnect: connect } : {})}
        {...(failed ? { status: { error: t('model.unread'), onRetry: () => catalogue?.pressRetry(), retrying: catalogue?.retrying ?? false } } : others.failed ? { status: { error: others.failed, onRetry: others.again } } : {})}
        isOpen={pick.isOpen ?? listed}
        onOpenChange={(open) => { setListed(open); if (open && ev?.catalogue.state !== 'ok') catalogue?.retry(); onOpenChange?.(open); }}
        onChange={(spec, level) => {
          if (spec === '') return onPick({ kind: 'inherit' }, level);
          const scope = read?.scope ?? catalogue?.scope;
          if (!scope) return;
          const said = read ? providers.readinessOf(read, spec) : 'unknown';
          const ready = said === 'ready';
          // A plan's model whose plan is signed in and not switched on here, or whose program is too old: its window does that by this very
          // press, says so, and hands the model back.
          if (said === 'needs_key' && plan.planModelOf(spec) && (planSignIn || onConnect)) return connect(providerOf(spec), spec, level);
          // Not checked yet and pressed all the same: the row said so.
          onPick({ kind: 'model', spec, readiness: ready ? 'ready' : 'unknown', consent: !ready, scope, seq: read?.seq ?? 0 }, level);
        }}
      />
      <Drawer sign="ai" size="md" resizeKey="model-connect" overlayId="model-connect" title={t(way?.provider ? 'model.connectOne' : 'model.connect')} isOpen={way !== null} onOpenChange={(open) => { if (!open) setWay(null); }}>
        {way ? (
          <ModelChooser
            key={`${way.provider ?? ''}|${way.spec ?? ''}`} label={t('model.connect')} catalogue={catalogue} computer={computer} value={value} rules={rules} purpose={purpose}
            connect={{ ...way, onEnd: () => {
              const member = planSignIn ? planOfMaker(way.provider ?? '') : null;
              setNames(member && plan.planSpec(member, ''));
              setWay(null);
              catalogue?.retry();
            } }}
            onChoose={(c) => {
              const spec = c.kind === 'model' ? c.spec : '';
              setWay(null);
              onPick(c, (spec === way.spec ? way.level : undefined) ?? (spec === value ? pick.level : undefined) ?? '');
            }}
            {...{ planSignIn, planRealm, hasClaudePlan, leave, restore, away, offer, api, accountRealm }}
          />
        ) : null}
      </Drawer>
    </>
  );
}
