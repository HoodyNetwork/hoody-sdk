// Which models a Feed works with, in two rows: the model, and the small one. "Automatic" is the agent's own list for a sign-in
// and counts for both rows; every other entry is one model for one row. Below them a small table says who pays, what today cost
// and who reads the notes. Prices the agent does not give are left out.
import { agent } from '@core';
import { ErrorState, Facts, SettingRow, Skeleton, Stack, TextButton, byLocale, hubLanguage, levelRefusalOf, useFocusInto, useStrings, type Translate } from '@kit';
import { useEffect, useRef } from 'react';
import { ModelPick, type ModelPlan, type PickModel } from '../../../kit/pick';
import { useModelChoices } from '../data';
import { choiceFor, choiceKey, choiceOf, keepLevels, levelOf, levelsFor, modelName, modelsFor, pickLevel, pickModel, readersOf, readyOf, refKey, refsOf, rowsOf } from '../models';
import { money } from '../money';
import { useSignIn } from '../signIn';
import { PAYS, SETUP, VIA, botWorks, type Key } from '../words';
import type { Feed, ModelChoice, ModelRef, Models } from '../types';
import { useSave, type Line, type ModelsNow, type Save } from '../useSave';
import strings from '../strings.en.json';
import s from '../feed.module.css';

type T = Translate<typeof strings>;
type Row = 'small' | 'model';

/** Whose key it is, for the sign-in that is there once per provider. */
const PROVIDER: Partial<Record<string, Key>> = { anthropic: 'set.key.anthropic', openai: 'set.key.openai', google: 'set.key.google' };
/** Who pays, as a value in the small table of costs. */
const PAYER = { plan: 'set.cost.plan', free: 'set.cost.free', key: 'set.cost.key' } as const satisfies Record<keyof typeof PAYS, Key>;
const viaKey = (c: ModelChoice): Key => PROVIDER[c.via === 'key' ? c.provider : ''] ?? VIA[c.via];

const NOT_READY: Partial<Record<string, Key>> = {
  not_checked: 'set.why.not_checked', not_installed: 'set.why.not_installed', not_signed_in: 'set.why.not_signed_in',
  not_turned_on: 'set.why.not_turned_on', not_available: 'set.why.not_available', no_models: 'set.why.no_models',
};
/** Why a sign-in cannot be used now. The agent's own English sentence stands only where its word is not known here. */
function notReady(c: ModelChoice, t: T): string {
  const name = t(viaKey(c));
  const key = NOT_READY[c.code];
  if (key) return t(key, { via: name });
  return c.why !== '' && hubLanguage() === 'en' ? t('set.why.said', { via: name, why: c.why }) : t('set.why.other', { via: name });
}

/** The provider whose mark and place an entry has in the list. */
const MARK: Record<Exclude<ModelRef['via'], 'key'>, string> = { 'claude-code': 'claude', antigravity: 'google', chatgpt: 'openai', 'hoody-ai': 'hoody-ai' };
export function markOf(via: ModelRef['via'], provider: string): string {
  if (via !== 'key') return MARK[via];
  return provider === 'anthropic' ? 'claude' : provider;
}
/** Whose mark a model has: a key's model says its provider before its first "/". */
export const markOfRef = ({ via, model }: ModelRef): string => markOf(via, model.split('/', 1)[0] ?? '');

/** `begin`: somebody was sent here to choose a model (a Feed that stands still); each new object asks for it once more. */
export function ModelRows({ feed, line, models: { now, send }, begin }: { feed: Feed; line: Line; models: ModelsNow; begin: object | null }) {
  const t = useStrings(strings);
  const read = useModelChoices();
  const signIn = useSignIn();
  const model = useSave(feed, line, t('set.model'));
  const small = useSave(feed, line, t('set.small'));
  const modelLevel = useSave(feed, line, t('set.model'), levelRefusalOf);
  const smallLevel = useSave(feed, line, t('set.small'), levelRefusalOf);
  const first = useRef<HTMLDivElement>(null);
  const focusInto = useFocusInto();
  // The rows are there only once the sign-ins were read.
  const isRead = read.data !== undefined;
  useEffect(() => {
    if (!begin || !isRead) return undefined;
    // Behind the drawer's own focus, which goes to the drawer itself as it opens.
    const timer = setTimeout(() => {
      // Its whole group, with the room above it.
      first.current?.closest('[data-form-section]')?.scrollIntoView?.({ block: 'start' });
      focusInto(first.current);
    }, 0);
    return () => clearTimeout(timer);
  }, [begin, isRead, focusInto]);
  if (read.isError && !read.data) return <SettingRow label={t('set.model')} wide><ErrorState size="sm" title={t('set.viaFailed')} error={read.error} onRetry={() => void read.refetch()} /></SettingRow>;
  if (!read.data) return <SettingRow label={t('set.model')} wide><Skeleton variant="text" rows={4} /></SettingRow>;
  const choices = read.data;
  const ready = readyOf(choices);
  if (ready.length === 0) {
    return (
      <SettingRow label={t('set.model')} wide>
        <Stack gap={2} align="start">
          <span>{t('set.viaNone')}</span>
          {choices.map((c) => <span key={choiceKey(c)} className={s.small}>{notReady(c, t)}</span>)}
          {signIn && <TextButton onPress={signIn}>{t('stand.signedOut.do')}</TextButton>}
        </Stack>
      </SettingRow>
    );
  }
  const rows = now && rowsOf(now);
  // The three stand there also when one of them is not signed in, each with the way to its sign-in.
  const plans: ModelPlan[] = ['claude', 'openai', 'google'].flatMap((id): ModelPlan[] => {
    const its = choices.filter((c) => markOf(c.via, c.provider) === id);
    if (its.some((c) => c.ready)) return [{ id, connected: true }];
    return its.length === 0 || its.some((c) => c.code === 'not_signed_in') ? [{ id, connected: false, ...(signIn ? { onConnect: signIn } : {}) }] : [];
  });
  const row = (which: Row, save: Save) => {
    const { models, value, pick } = choicesOf(which, choices, now, t);
    return (
      <ModelPick
        label={t(which === 'small' ? 'set.small' : 'set.model')} models={models} plans={plans} value={value ?? ''} level={(now && levelOf(now, which)) ?? ''}
        onChange={(spec, to) => {
          const l = to === '' ? to : agent.EFFORTS.find((e) => e === to);
          if (l === undefined) return;
          // Its level alone: the models stay whose they are.
          if (spec === value) {
            // One that is saved and does not count is left out of the settings (`levelNotes` names it): Default takes it away.
            const isLost = feed.levelNotes?.some((n) => n.row === which) === true;
            if (now && levelOf(now, which) !== null && (isLost || levelOf(now, which) !== l)) send(which === 'small' ? smallLevel : modelLevel, pickLevel(now, which, l));
            return;
          }
          const next = pick(spec);
          if (!next) return;
          const kept = keepLevels(choices, next, now);
          send(save, levelOf(kept, which) === null ? kept : pickLevel(kept, which, l));
        }}
      />
    );
  };
  /** How the last press ended: on the model, or on its level alone. */
  const endOf = (save: Save, level: Save) => (level.ended.outcome || level.ended.error ? level.ended : save.ended);
  const pays = now ? paysOf(now, choices, t) : [], today = todayOf(feed.today, t), readers = now ? readersOf(now) : [];
  const costs = [
    ...(pays.length > 0 ? [{ label: t('set.cost.who'), value: <Lines of={pays} /> }] : []),
    ...(today.length > 0 ? [{ label: t('set.cost.today'), value: <Lines of={today} /> }] : []),
    ...(botWorks(feed) ? [{ label: t('set.cost.bots'), value: t('set.cost.botsPay') }] : []),
    ...(readers.length > 1 ? [{ label: t('set.cost.notes'), value: listed().format(readers) }] : []),
  ];
  return (
    <>
      <div ref={first}>
        <SettingRow label={t('set.model')}{...(rows ? { help: t(botWorks(feed) ? 'set.modelAgain' : rows.onlyRepairs ? 'set.modelRepairs' : 'set.modelMakes') } : {})} wide {...endOf(model, modelLevel)}>
          <Stack gap={1}>
            {row('model', model)}
            {rows?.repairs && <span className={s.small}>{t('set.repairs', { model: modelName(rows.repairs.model) })}</span>}
          </Stack>
        </SettingRow>
      </div>
      <SettingRow label={t('set.small')} {...(rows ? { help: t(rows.onlyRepairs && !botWorks(feed) ? 'set.smallWrites' : 'set.smallAsks') } : {})} wide {...endOf(small, smallLevel)}>
        {row('small', small)}
      </SettingRow>
      {costs.length > 0 && (
        <SettingRow label={t('set.cost')} wide>
          <div role="status" /* reason: who pays changes with the press on a model, and nothing else says it */>
            <Facts layout="plain" columns={1} label={t('set.cost')} items={costs} />
          </div>
        </SettingRow>
      )}
    </>
  );
}

/** What one row offers: Automatic first, then every sign-in with its models. Automatic of another sign-in stands under that
 *  one, for it changes who pays; one that is not ready says why. An entry goes by a name people can read, for the list shows it. */
function choicesOf(which: Row, choices: readonly ModelChoice[], now: Models | null, t: T): { models: PickModel[]; value: string | undefined; pick: (spec: string) => Models | null } {
  const checks = now?.checks ?? true;
  const ready = readyOf(choices);
  const mine = choiceOf(ready, now);
  // The first one there is counts only for a Feed that names no model: another sign-in can change who pays.
  const from = mine ?? (now ? undefined : ready[0]);
  const sets = new Map<string, Models>();
  const specs = new Map<string, string>();
  const models: PickModel[] = [];
  const add = (key: string, wanted: string, m: Omit<PickModel, 'spec' | 'source'>, set: Models | null): void => {
    // Two keys can offer the same model.
    if (specs.has(key)) return;
    const spec = sets.has(wanted) || models.some((x) => x.spec === wanted) ? `${wanted} (${m.providerLabel})` : wanted;
    specs.set(key, spec);
    // Which levels it takes: asked of the models it would set. An older agent says nothing about levels.
    const withLevels = set && now?.questions_effort !== undefined && now.work_effort !== undefined ? { ...set, questions_effort: '' as const, work_effort: '' as const } : null;
    models.push({ ...m, spec, source: 'provider', ...(withLevels ? { levels: levelsFor(choices, withLevels, which) } : {}) });
    if (set) sets.set(spec, set);
  };
  const auto = t(SETUP.auto);
  /** `whose`: the sign-in it belongs to; its mark is that of the model it really works with. */
  const automatic = (key: string, set: Models | null, whose: string): void => {
    const shown = set ?? (key === auto && now?.setup === 'auto' ? now : null);
    if (!shown) return;
    const ref = rowsOf(shown)[which];
    add(key, key === auto ? auto : `${auto}, ${whose}`, { label: t('set.autoIs', { model: modelName(ref.model) }), providerId: markOfRef(ref), providerLabel: t(VIA[ref.via]), ready: 'ready', good: t('set.setup.autoHelp'), ...(set === null ? { disabledReason: t('set.why.not_available', { via: whose }) } : {}) }, set);
  };
  automatic(auto, modelsFor(from, 'auto', checks), from ? t(viaKey(from)) : now ? t(VIA[rowsOf(now)[which].via]) : '');
  for (const c of choices) {
    const providerId = markOf(c.via, c.provider);
    const providerLabel = t(viaKey(c));
    if (!c.ready) {
      // The way to its sign-in stands at its provider, but only while nothing else of that provider is ready (`plans`).
      const hasWay = c.code === 'not_signed_in' && !ready.some((r) => markOf(r.via, r.provider) === providerId);
      add(choiceKey(c), providerLabel, { label: hasWay ? t('set.signFirst') : providerLabel, providerId, providerLabel, ready: 'needs_key', ...(hasWay ? {} : { disabledReason: notReady(c, t) }) }, null);
      continue;
    }
    const its = modelsFor(c, 'auto', checks);
    if (c !== from && its) automatic(`${auto} ${choiceKey(c)}`, its, providerLabel);
    const base = now ?? its;
    for (const ref of refsOf(c)) add(refKey(ref), ref.model, { label: modelName(ref.model), providerId, providerLabel, ready: 'ready' }, base && pickModel(base, which, ref));
  }
  // What the Feed runs on is always there, also when no sign-in offers it any more.
  if (now) {
    const ref: ModelRef = rowsOf(now)[which];
    add(refKey(ref), ref.model, { label: modelName(ref.model), providerId: markOfRef(ref), providerLabel: t(VIA[ref.via]), ready: 'ready' }, pickModel(now, which, ref));
  }
  return { models, value: now ? specs.get(now.setup === 'auto' ? auto : refKey(rowsOf(now)[which])) : undefined, pick: (spec) => sets.get(spec) ?? null };
}

/** The models of a Feed with the name each has here, the one that makes the drafts first. */
export function namedOf(now: Models, t: T): [string, ModelRef][] {
  const { small, model, repairs } = rowsOf(now);
  return [[t('set.model'), model], [t('set.small'), small], ...(repairs ? [[modelName(repairs.model), repairs] as [string, ModelRef]] : [])];
}

export const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));

/** Everybody who reads the notes, where that is more than one; '' else. Nobody has to know for it what a switch or a sign-in means. */
export function readersLine(now: Models, t: T): string {
  const all = readersOf(now);
  return all.length > 1 ? t('set.readers', { names: listed().format(all) }) : '';
}

const Lines = ({ of }: { of: readonly string[] }) => <>{of.map((words) => <div key={words}>{words}</div>)}</>;

/** Who pays, in a word or two, or once per model when they differ. */
function paysOf(now: Models, choices: readonly ModelChoice[], t: T): string[] {
  const says = (ref: ModelRef): string => {
    const c = choiceFor(choices, ref);
    if (c && !c.ready) return notReady(c, t);
    return c?.pays ? t(PAYER[c.pays], { via: t(VIA[ref.via]) }) : t(c ? viaKey(c) : VIA[ref.via]);
  };
  const all = namedOf(now, t);
  const words = new Set(all.map(([, ref]) => says(ref)));
  return [...(words.size === 1 ? [...words] : all.map(([what, ref]) => t('set.paysFor', { what, pays: says(ref) })))].filter(Boolean);
}

/** What today cost: what a plan covered and what the person's key paid are two lines, never one sum. Work whose price nobody
 *  knows is said in words: an amount would claim that it cost nothing. */
export function todayOf({ usd, keyUsd, priceKnown, pays }: Feed['today'], t: T): string[] {
  const key = keyUsd ?? (pays === 'key' ? usd : 0);
  // Below a hundredth of a cent it is what is left of a subtraction.
  const covered = usd - key > 0.0001 ? usd - key : 0;
  return [
    ...(key > 0 ? [t(covered > 0 ? 'set.todayKey' : 'set.todayMoney', { amount: money(key, t) })] : []),
    ...(covered > 0 ? [t(key > 0 ? 'set.todayCovered' : 'set.today', { amount: money(covered, t) })] : []),
    ...(priceKnown ? [] : [t('set.todayUnknown')]),
  ];
}
