// The model that answers for a Bot, in its settings: the same list as New Bot (kit ModelRows over planRows.formRows), with
// the one picker behind "More models". There is one way of saving for every row: the press saves at once (`onPick`).
//
// Contract:
//   - A row that cannot answer yet is connected first, right under it (the plan's sign-in link, the provider's sign-in or key), and
//     is saved by that same press once it can. Until then nothing of it is saved and the Bot keeps the model it has.
//   - A plain name ("Claude", "Gemini", "ChatGPT", a provider by its key) is no model: once it can answer, its models stand in the
//     list and the person picks one. Until then the Bot keeps the model it has. A plan that names no model is read again for a
//     while (kit usePlanNaming); then a second press on it saves the plan's own choice.
//   - A plan is switched on for the Bot's own realm, by that press; opening the section starts nothing. A Bot that already runs on
//     a plan which cannot answer (signed out, or not on here) has the way back under its row.
//   - The sign-in's state could not be read at all: that stops nobody who picked a model. It is saved, and its readiness is not
//     claimed.
//   - The model for titles and quick checks stands under "More", only where a plan's model answers (an ordinary model does both). It
//     lists the models the computer can run now, and nothing about it holds the model above.
//   - `helpers`: the same list for a model of the Bot's helpers' own (New Bot and Settings > Helpers, their checkbox off). A
//     combined model is not offered there: the agent never runs a helper on one.
import { hostEnv, plan, providers, type Handoff } from '@core';
import { Disclosure, ModelPickPanel, ModelRows, PlanSignIn, Row, RowSetup, Select, SettingGroup, SettingRow, Stack, TextButton, formRows, planPick, planSettled, startPlan, usePlanJob, usePlanNaming, usePlanSeen, usePlanStep, usePlanView, useStrings, type ModelChooserProps, type ThinkLevelLineProps } from '@kit';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { PlanScreen } from '../../board/links';
import type { LeadCap, ModelRow } from '../data';
import { isCombined } from '../logic';
import { specOf, type BotChooser, type ModelNames } from '../model-adapters';
import strings from '../strings.en.json';
import s from './pane.module.css';

type Choice = providers.Choice;

/** A plan or a provider pressed by its plain name: what it is called, whether it is connected, so that a model of it is picked now,
 *  and whether a key connects it. */
export interface PlanPick { name: string; pick: boolean; key: boolean }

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
  /** Saves the pick at once. */
  onPick: (c: Choice) => void;
  /** The pick whose save the agent just refused because Claude Code there is too old for a Bot (a new object per refusal): the
   *  computer is read again, and the row offers the update; the pick is saved after it. */
  refusedOld?: { readonly spec: string } | null;
  isDisabled: boolean;
  leave: ModelChooserProps['leave'];
  /** A trip back from the AI page: the picker opens and takes it. */
  restore: Handoff | null;
  /** The model for titles and quick checks, beside a plan's model. */
  small?: { value: string; options: readonly ModelRow[]; onPick: (spec: string) => void };
  /** How hard that model thinks: a line in its own row (kit ModelRows `think`). */
  think?: ThinkLevelLineProps | null | undefined;
  /** One line under those (what the Bot's helpers use). */
  follow?: ReactNode;
  /** The list is for the helpers' own model. `onConnecting`: a pressed row is being connected, so it is not picked yet; `plan`: that
   *  row is a plain name, so a model of it is picked once it is connected (`pick`: now). `unset`: what they use while `value` is ''
   *  (no one model is theirs). */
  helpers?: { onConnecting?: (on: boolean, plan: PlanPick | null) => void; unset?: string };
}

/** What a computer that cannot list its models still offers. It goes through the same rule as its list: no combined model for helpers. */
function useOffered({ fallback }: Pick<BotChooser, 'fallback'>, forHelpers: boolean): Pick<BotChooser, 'fallback'> {
  return useMemo(() => ({ fallback: forHelpers ? fallback.filter((r) => !isCombined(r.spec)) : fallback }), [fallback, forHelpers]);
}

export function ModelSettings({ chooser: mc, value, names, realm, cap, fixed = false, onPick, refusedOld = null, isDisabled, leave, restore, small, think, follow, helpers }: ModelSettingsProps) {
  const t = useStrings(strings);
  const label = t(helpers ? 'helpers.which' : 'model.title');
  const base = cap === false ? mc.rules : mc.planRules;
  const forHelpers = helpers !== undefined;
  const { fallback } = useOffered(mc, forHelpers);
  const rules = useMemo((): providers.JudgeRules => (forHelpers ? { ...base, inherit: false, eligible: (spec, ev) => !isCombined(spec) && base.eligible(spec, ev), fallback: new Set(fallback.map((r) => r.spec)) } : base), [base, fallback, forHelpers]);
  const ev = mc.catalogue.evidence;
  const [more, setMore] = useState(restore !== null);
  // The trip is the picker's once: opened again later, it would hand its pick over a second time.
  const [trip, setTrip] = useState(restore);
  // The row pressed that is being connected; null: none, and the list shows what the Bot has.
  const [asked, setAsked] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const connecting = useRef(helpers?.onConnecting);
  connecting.current = helpers?.onConnecting;
  const shown = asked ?? value;
  const member = plan.planModelOf(shown)?.member ?? null;
  const job = usePlanJob(member ?? 'claude', member !== null ? mc.target : null, realm);
  const said = ev !== null && member !== null ? providers.readinessOf(ev, shown) : null;
  // Claude Code there is too old for a Bot: the same press updates it.
  const saysOld = ev?.claude?.state === 'ok' && ev.claude.value.old === true;
  const claudeOld = member === 'claude' && saysOld;
  const lookAgain = useRef(mc.catalogue.retry);
  lookAgain.current = mc.catalogue.retry;
  useEffect(() => { if (refusedOld) lookAgain.current(); }, [refusedOld]);
  // Only once the computer says so itself: a pick that reads ready would be saved, and refused, again and again.
  useEffect(() => { if (refusedOld && saysOld) setAsked(refusedOld.spec); }, [refusedOld, saysOld]);
  const view = usePlanView(job, ev !== null && said !== null ? { from: ev.from ?? ev.at, can: said === 'ready' ? true : said === 'needs_key' ? false : null, old: claudeOld } : null);
  // Signed in here: that stands, whatever a read says that does not know of it yet.
  const doneHere = member !== null && view?.at === 'done' && !view.old;
  const ready = said === 'ready' || doneHere;
  // The plan alone was pressed: the person picks one of its models once they stand in the list.
  const alone = asked !== null && plan.planModelOf(asked)?.model === '';
  const naming = usePlanNaming(mc.catalogue, alone ? asked : null, said === 'ready');
  // Pressed under a family's plain name: the good model it names now. Until that read is in, nothing is saved.
  const standIn = !alone && plan.planStandIn(shown);
  const best = standIn ? planSettled(ev, shown) : null;
  const settling = standIn && best === null && doneHere && said !== 'ready';
  // From the code sent until the models stand there: said once, by the sign-in under the row, and read again until then.
  const step = usePlanStep({ member, view: view?.old ? null : view, known: said === 'ready', models: alone ? naming !== 'named' && naming !== 'none' : settling, read: mc.catalogue.retry });
  // A plan that was signed in to here a moment ago never reads "Sign in" beside another model either (usePlanSeen).
  const seen = usePlanSeen(ev, mc.target, realm, { bot: true });
  const listed = formRows(seen.ev, { chosen: shown, word: names.any, free: names.free, plans: cap !== false, saved: asked === null });
  const connect = member === null ? listed.find((r) => r.spec === shown)?.connect : undefined;
  // The same for a provider pressed by its plain name, connected since by its sign-in or its key.
  const [provider, setProvider] = useState<{ name: string; say: 'pick' | 'pickKey' } | null>(null);
  const settingUp = asked !== null && connect?.any === true ? listed.find((r) => r.spec === asked)?.label ?? null : null;
  const byKey = connect?.how === 'key';
  useEffect(() => { if (settingUp !== null) setProvider({ name: settingUp, say: byKey ? 'pickKey' : 'pick' }); }, [settingUp, byKey]);
  const providerIn = asked !== null && member === null && provider !== null && connect === undefined && ev?.catalogue.state === 'ok' ? provider : null;
  const choosing = naming === 'named' || providerIn !== null;
  const plainName = alone && asked !== null ? plan.planModelName(asked) : asked !== null && member === null ? settingUp ?? provider?.name ?? null : null;
  const plainPick = naming !== null || (alone && doneHere) || providerIn !== null;
  const plainKey = member === null && (provider ? provider.say === 'pickKey' : byKey);
  // A row pressed before the computer was read (ModelRows `onEarly`): for the helpers' form it is to be picked, as one being connected.
  const [early, setEarly] = useState<string | null>(null);
  useEffect(() => {
    if (early !== null) connecting.current?.(true, { name: early, pick: true, key: false });
    else connecting.current?.(asked !== null, plainName === null ? null : { name: plainName, pick: plainPick, key: plainKey });
    return () => connecting.current?.(false, null);
  }, [asked, early, plainName, plainPick, plainKey]);
  const save = useRef(onPick);
  save.current = onPick;
  useEffect(() => {
    // A plain name is never saved by itself, whatever could not be read.
    if (asked === null || alone || member === null || !ev || cap !== true || isDisabled) return;
    const unread = view?.at === 'problem' && view.why === 'unread';
    if (!unread && (!ready || settling)) return;
    setAsked(null);
    save.current({ kind: 'model', spec: best ?? asked, readiness: unread ? 'unknown' : 'ready', consent: unread, scope: ev.scope, seq: ev.seq });
  }, [asked, member, ev, cap, isDisabled, view, ready, settling, best, alone]);

  const rows = [
    ...(choosing ? formRows(ev, { chosen: value, word: names.any, free: names.free, plans: cap !== false, saved: true }) : listed),
    ...((choosing ? value : shown) === '' ? [{ spec: '', label: helpers?.unset ?? t('newBot.model.inherit'), icon: 'ai' as const, mark: 'none' as const, state: 'ready' as const }] : []),
  ];
  const pickRow = (spec: string) => {
    setProvider(null);
    // The plan names no model: pressed again, it is the plan's own choice.
    const itsOwn = naming === 'none' && spec === asked;
    const r = ev ? providers.readinessOf(ev, spec) : 'unknown';
    const of = plan.planModelOf(spec)?.member ?? null;
    if (of !== null ? !itsOwn && (r !== 'ready' || plan.planModelOf(spec)?.model === '') : rows.some((x) => x.spec === spec && x.connect)) {
      if (of !== null && r !== 'ready' && mc.target && cap !== false) startPlan(plan.planJob({ target: mc.target, realm }, of), false, ev ? ev.from ?? ev.at : undefined, 'bot');
      return setAsked(spec);
    }
    setAsked(null);
    const scope = ev?.scope ?? mc.catalogue.scope;
    if (scope && spec !== '') onPick({ kind: 'model', spec, readiness: r === 'ready' || itsOwn ? 'ready' : 'unknown', consent: false, scope, seq: ev?.seq ?? 0 });
  };
  // Into the picker and back: the body is replaced each way, so focus follows it.
  const box = useRef<HTMLDivElement>(null);
  const turn = (to: boolean) => {
    setAsked(null);
    setProvider(null);
    if (!to) setTrip(null);
    setMore(to);
    if (hostEnv().browserPage === true) requestAnimationFrame(() => box.current?.focus());
  };
  const back = () => turn(false);

  if (more)
    return (
      <div ref={box} tabIndex={-1} className={s.field}>
        <Stack gap={2}>
          <Row>
            <TextButton isDisabled={isDisabled} onPress={back}>{t('ui.back')}</TextButton>
          </Row>
          <ModelPickPanel
            id={helpers ? 'helpers-mc' : 'set-mc'}
            label={label}
            catalogue={mc.catalogue}
            computer={mc.computer}
            value={{ spec: value, thinking: '' }}
            draft={{ spec: value, thinking: '' }}
            onDraft={() => undefined}
            mode="live"
            onCommit={(_d, c) => {
              if (c) {
                back();
                // A trip back hands over the model the Bot has: nothing to save.
                if (specOf(c) !== value) onPick(c);
              }
              return { kind: 'done' };
            }}
            rules={rules}
            purpose="bot"
            fallback={fallback}
            offer={{ endpoint: true }}
            planSignIn={{ realm, screen: PlanScreen, tooOld: cap === false, needs: 'bot_backend', use: 'bot' }}
            leave={leave}
            restore={trip}
            isDisabled={isDisabled}
          />
        </Stack>
      </div>
    );

  const login = ev?.claude?.state === 'ok' ? (member === 'claude' ? ev.claude.value.login : ev.claude.value.google?.login) : undefined;
  const waits = asked !== null ? !ready : said === 'needs_key' && !ready;
  const under =
    choosing ? undefined : member !== null && !fixed && (waits || doneHere) ? (
      <PlanSignIn member={member} target={mc.target} realm={realm} computer={mc.name} screen={PlanScreen} tooOld={cap === false} needs="bot_backend" use="bot" step={step} onReady={() => mc.catalogue.retry()} {...(login === 'in' && claudeOld ? { signedIn: 'old' as const } : asked === null && login === 'in' ? { signedIn: 'off' as const } : {})} />
    ) : connect && mc.target ? (
      <RowSetup key={connect.provider} connect={connect} spec={shown} catalogue={mc.catalogue} target={mc.target} computer={mc.name} started={asked === shown} onLock={setLocked}
        onReady={(spec) => {
          // Pressed by a plain name, or not the model that was pressed: the person picks (`providerIn`). Nor is another model
          // saved in place of the Bot's own, signed in to again.
          if (connect.any) return;
          if (spec !== shown) return asked === null ? undefined : setProvider({ name: names.any, say: byKey ? 'pickKey' : 'pick' });
          setAsked(null);
          if (ev && spec !== value) onPick({ kind: 'model', spec, readiness: 'ready', consent: false, scope: ev.scope, seq: ev.seq });
        }} />
    ) : undefined;
  // While a model is to be picked in New Bot none is drawn as chosen: the one to go back to can be pressed, too.
  const inUse = choosing ? (helpers?.onConnecting ? '' : value) : shown;
  return (
    <Stack gap={4}>
      <div ref={box} tabIndex={-1} className={s.field}>
        <ModelRows label={label} rows={rows} loading={!ev || ev.catalogue.state === 'loading'} value={inUse} onPick={pickRow} onEarly={setEarly} status={providerIn ?? (step ? undefined : planPick(plainName ?? '', naming))} step={step?.member} under={under} think={asked === null && !waits && !connect ? think : null} onMore={() => turn(true)} onLook={mc.catalogue.retry} looking={mc.catalogue.reading} isDisabled={isDisabled || locked} />
      </div>
      {follow}
      {small && plan.planModelOf(value) !== null && (
        <Disclosure title={t('model.smallMore')}>
          <SettingGroup variant="field" label={t('model.small')}>
            <SettingRow label={t('model.small')} help={t('model.smallHelp')}>
              {(ids) => (
                <Select
                  aria-label={t('model.small')}
                  aria-describedby={ids.helpId}
                  value={small.value === '' ? AGENT : small.value}
                  onChange={(v) => small.onPick(v === AGENT ? '' : v)}
                  isDisabled={isDisabled}
                  options={[...(small.value === '' ? [{ value: AGENT, label: t('newBot.model.inherit') }] : []), ...small.options.map((m) => ({ value: m.spec, label: m.label }))]}
                />
              )}
            </SettingRow>
          </SettingGroup>
        </Disclosure>
      )}
    </Stack>
  );
}

/** The Select value of the Agent's default (a model's spec always holds a '/'). */
const AGENT = 'agent';
