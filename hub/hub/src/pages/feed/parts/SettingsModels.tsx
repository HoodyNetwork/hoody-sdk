// Which models a Feed works with, in two rows: the model, and the small one. "Automatic" is the agent's own list for a sign-in
// and counts for both rows; every other entry is one model for one row. Below them stands who pays and what today cost. Prices
// the agent does not give are left out.
import { agent } from '@core';
import { ErrorState, Select, SettingRow, Skeleton, Stack, TextButton, ThinkLevelRow, byLocale, hubLanguage, levelRefusalOf, useFocusInto, useStrings, type Option, type Translate } from '@kit';
import { useEffect, useRef } from 'react';
import { useModelChoices } from '../data';
import { choiceFor, choiceKey, choiceOf, keepLevels, levelOf, levelsFor, modelName, modelsFor, pickLevel, pickModel, readersOf, readyOf, refKey, refsOf, rowsOf } from '../models';
import { money } from '../money';
import { useSignIn } from '../signIn';
import { PAYS, VIA, type Key } from '../words';
import type { Feed, ModelChoice, ModelRef, Models } from '../types';
import { useSave, type Line, type ModelsNow, type Save } from '../useSave';
import strings from '../strings.en.json';
import s from '../feed.module.css';

type T = Translate<typeof strings>;
type Row = 'small' | 'model';

/** Whose key it is, for the sign-in that is there once per provider. */
const PROVIDER: Partial<Record<string, Key>> = { anthropic: 'set.key.anthropic', openai: 'set.key.openai', google: 'set.key.google' };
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

/** The entry that is the agent's own list for the sign-in the Feed runs on; `AUTO` and a sign-in's key: for that one. */
const AUTO = 'auto';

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
      first.current?.closest('[data-group]')?.scrollIntoView?.({ block: 'start' });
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
  const row = (which: Row, save: Save) => {
    const { options, pick } = choicesOf(which, choices, now, t);
    const value = now?.setup === 'auto' ? AUTO : rows ? refKey(rows[which]) : undefined;
    const name = t(which === 'small' ? 'set.small' : 'set.model');
    return <Select aria-label={name} width="full" descriptionSlots options={options} value={value} onChange={(key) => { const m = pick(key); if (m && key !== value) send(save, keepLevels(choices, m, now)); }} />;
  };
  // How hard the model of a row thinks, in a row of its own right under it. Not there for a model that takes no level.
  const level = (which: Row, save: Save) => now && (
    <ThinkLevelRow of={t(which === 'small' ? 'set.small' : 'set.model')} levels={levelsFor(choices, now, which)} value={levelOf(now, which) ?? ''}
      onPick={(to) => { const l = to === '' ? to : agent.EFFORTS.find((e) => e === to); if (l !== undefined) send(save, pickLevel(now, which, l)); }} ended={save.ended} />
  );
  return (
    <>
      <div ref={first}>
        <SettingRow label={t('set.model')} {...(rows ? { help: t(rows.onlyRepairs ? 'set.modelRepairs' : 'set.modelMakes') } : {})} wide {...model.ended}>
          <Stack gap={1}>
            {row('model', model)}
            {rows?.repairs && <span className={s.small}>{t('set.repairs', { model: modelName(rows.repairs.model) })}</span>}
          </Stack>
        </SettingRow>
      </div>
      {level('model', modelLevel)}
      <SettingRow label={t('set.small')} {...(rows ? { help: t(rows.onlyRepairs ? 'set.smallWrites' : 'set.smallAsks') } : {})} wide {...small.ended}>
        <Stack gap={1}>
          {row('small', small)}
          <div role="status" /* reason: who pays changes with the press on a model, and nothing else says it */>
            {[...(now ? paysOf(now, choices, t) : []), ...todayOf(feed.today, t), t('set.modelHelp')].map((words) => <div key={words} className={s.small}>{words}</div>)}
          </div>
        </Stack>
      </SettingRow>
      {level('small', smallLevel)}
    </>
  );
}

/** What one row offers: Automatic first, then every sign-in with its models. Automatic of another sign-in stands under that
 *  one, for it changes who pays; one that is not ready says why. */
function choicesOf(which: Row, choices: readonly ModelChoice[], now: Models | null, t: T): { options: Option[]; pick: (key: string) => Models | null } {
  const checks = now?.checks ?? true;
  const ready = readyOf(choices);
  const mine = choiceOf(ready, now);
  // The first one there is counts only for a Feed that names no model: another sign-in can change who pays.
  const from = mine ?? (now ? undefined : ready[0]);
  const sets = new Map<string, Models>();
  const options: Option[] = [];
  const add = (o: Option, set: Models | null): void => {
    // Two keys can offer the same model.
    if (options.some((x) => x.value === o.value)) return;
    options.push(o);
    if (set) sets.set(o.value, set);
  };
  const automatic = (value: string, set: Models | null, group?: string): void => {
    const shown = set ?? (value === AUTO && now?.setup === 'auto' ? now : null);
    if (shown) add({ value, label: t('set.autoIs', { model: modelName(rowsOf(shown)[which].model) }), description: t('set.setup.autoHelp'), isDisabled: set === null, ...(group ? { group } : {}) }, set);
  };
  automatic(AUTO, modelsFor(from, 'auto', checks));
  for (const c of choices) {
    const group = t(viaKey(c));
    if (!c.ready) {
      const why = notReady(c, t);
      add(c.code === 'not_signed_in' ? { value: choiceKey(c), label: t('set.signFirst'), description: why, isDisabled: true, group } : { value: choiceKey(c), label: why, isDisabled: true, group }, null);
      continue;
    }
    const auto = modelsFor(c, 'auto', checks);
    if (c !== from && auto) automatic(`${AUTO} ${choiceKey(c)}`, auto, group);
    const base = now ?? auto;
    for (const ref of refsOf(c)) add({ value: refKey(ref), label: modelName(ref.model), group }, base && pickModel(base, which, ref));
  }
  // What the Feed runs on is always there, also when no sign-in offers it any more.
  if (now) {
    const ref: ModelRef = rowsOf(now)[which];
    add({ value: refKey(ref), label: modelName(ref.model), group: t(VIA[ref.via]) }, pickModel(now, which, ref));
  }
  return { options, pick: (key) => sets.get(key) ?? null };
}

/** The models of a Feed with the name each has here, the one that makes the drafts first. */
export function namedOf(now: Models, t: T): [string, ModelRef][] {
  const { small, model, repairs } = rowsOf(now);
  return [[t('set.model'), model], [t('set.small'), small], ...(repairs ? [[modelName(repairs.model), repairs] as [string, ModelRef]] : [])];
}

const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));

/** Everybody who reads the notes, where that is more than one; '' else. Nobody has to know for it what a switch or a sign-in means. */
export function readersLine(now: Models, t: T): string {
  const all = readersOf(now);
  return all.length > 1 ? t('set.readers', { names: listed().format(all) }) : '';
}

/** Who pays, as one sentence, or as one per model when they differ; and who reads the notes. */
function paysOf(now: Models, choices: readonly ModelChoice[], t: T): string[] {
  const says = (ref: ModelRef): string => {
    const c = choiceFor(choices, ref);
    if (c && !c.ready) return notReady(c, t);
    return c?.pays ? t(PAYS[c.pays], { via: t(VIA[ref.via]) }) : t('set.viaIs', { via: t(c ? viaKey(c) : VIA[ref.via]) });
  };
  const all = namedOf(now, t);
  const words = new Set(all.map(([, ref]) => says(ref)));
  return [...(words.size === 1 ? [...words] : all.map(([what, ref]) => t('set.paysFor', { what, pays: says(ref) }))), readersLine(now, t)].filter(Boolean);
}

/** What today cost: what a plan covered and what the person's key paid are two lines, never one sum. Work whose price nobody
 *  knows is said in words: an amount would claim that it cost nothing. */
function todayOf({ usd, keyUsd, priceKnown, pays }: Feed['today'], t: T): string[] {
  const key = keyUsd ?? (pays === 'key' ? usd : 0);
  // Below a hundredth of a cent it is what is left of a subtraction.
  const covered = usd - key > 0.0001 ? usd - key : 0;
  return [
    ...(key > 0 ? [t(covered > 0 ? 'set.todayKey' : 'set.todayMoney', { amount: money(key, t) })] : []),
    ...(covered > 0 ? [t(key > 0 ? 'set.todayCovered' : 'set.today', { amount: money(covered, t) })] : []),
    ...(priceKnown ? [] : [t('set.todayUnknown')]),
  ];
}
