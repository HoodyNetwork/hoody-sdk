// ModelPick: the ONE way to choose an AI model in the Hub, with how hard it thinks beside it. The same window everywhere; a place says only
// which models it has and what a press there does.
//   - On top Hoody, Claude, OpenAI and Google, always and equal, each with what is left of its plan or "Sign in". A press shows that
//     provider's models, another press the list again.
//   - Then the search, which always goes over every model, and a short list: the chosen one, the last used, the favorites, the newest of
//     each family. The last row is always "All models": the full list in the same window, by provider, newest first.
//   - The full list has filters (modelFilter.pure), folded behind one button; a short list of models has none. They hold for the search too,
//     and go with the full list. "The chat's model" is a choice and no model: no filter takes it away.
//   - Each model stands there once (modelList.pure). "Always the newest" of a family is a choice in the newest version's own row.
//   - The levels are the model's own: one it does not take is never offered. A press on a level sets model and level and the list stays.
//     Another model by its row takes that model's own setting (level '').
//   - No dead end: a model whose provider isn't connected leads to its sign-in; one this place can't run itself (`elsewhere`) is chosen
//     all the same, and the foot has the one press that goes on with it.
//   - Nothing about limits, prices or readiness is guessed: what isn't known is left out.
import { plan, providers } from '@core';
import { useCallback, useMemo, useState } from 'react';
import thinkWords from '../agent/ThinkLevel.strings.en.json';
import tableWords from '../data/DataTable.strings.en.json';
import { Icon } from '../icons';
import { byLocale } from '../lang';
import { afterFrames } from '../overlays/shared';
import type { ModelChoice } from '../pickers/modelPickerLogic';
import filterWords from '../pickers/ModelPick.strings.en.json';
import { isFavourite, toggleFavourite, type ModelAbility, type ThinkingLevel } from '../pickers/modelPickLogic';
import { ProviderMark } from '../pickers/ProviderMark';
import { useModelPrefs } from '../pickers/useModelPrefs';
import { useStrings } from '../strings';
import { FILTER_FROM, filterCount, fits, NO_FILTER, offerOf, toggled, type Filtered, type ModelFilter } from './modelFilter.pure';
import { contextOf, foldModels, makerOf, orderAll, shortList, tileOf, type MakerTile } from './modelList.pure';
import { Makers, ModelFilterChoices, ModelFilters, ModelFoot, RowChoices, type PartChoices, type RowChoicesProps } from './ModelPickParts';
import { Pick } from './Pick';
import type { PickFact, PickRow } from './pick.pure';
import type { PickKindProps } from './things';
import strings from './strings.en.json';

export { makerOf, type ModelMaker } from './modelList.pure';

const HOODY = 'hoody-ai';
const TILES: ReadonlyArray<{ id: MakerTile; mark: string; name: string }> = [
  { id: 'hoody', mark: HOODY, name: 'Hoody' }, { id: 'claude', mark: 'claude', name: 'Claude' }, { id: 'openai', mark: 'openai', name: 'OpenAI' }, { id: 'google', mark: 'google', name: 'Google' },
];

/** The account behind a provider, as far as it is known. */
export interface ModelPlan {
  /** 'claude' | 'openai' | 'google', or another provider's id. */
  id: string;
  /** Undefined: not known yet. */
  connected?: boolean;
  /** Its state was asked for and could not be read. */
  unread?: boolean;
  /** "Max", "Plus". */
  plan?: string;
  /** What is left of its limit, 0 to 100. */
  left?: number;
  /** When the limit comes back, in words ("Today 18:00"). */
  resets?: string;
  onConnect?: () => void;
}

/** A model, and what else is known of it. */
export interface PickModel extends ModelChoice {
  /** The levels it takes, lowest first, without ''. Empty: it has none. Leave it out where they aren't read. */
  levels?: readonly ThinkingLevel[];
  /** What it is good at ("Everyday work"). */
  good?: string;
  /** What its answers are paid from. */
  pay?: 'plan' | 'own_key' | 'included' | 'ai_credit' | 'unknown';
  /** What it reads at once, in tokens; its list price per million tokens, in and out. */
  window?: number | null;
  priceIn?: number | null;
  priceOut?: number | null;
  tools?: boolean | null;
  /** What it can do, as far as it is known. Left out: what `levels` and `tools` say. */
  can?: readonly ModelAbility[];
  /** Shown, never pickable here, and says why. Only where nothing leads on. */
  disabledReason?: string;
  /** With `disabledReason`: what leads on all the same ("Restart it"). */
  way?: PickRow['way'];
  /** This place can't run it itself: a press marks it, and the foot goes on with it (`onElsewhere`). */
  elsewhere?: boolean;
}

export interface ModelPickProps extends Omit<PickKindProps, 'onChange' | 'add' | 'detail' | 'recent' | 'note' | 'filling' | 'onSearch'> {
  models: readonly PickModel[] | undefined;
  /** `models` holds only what is chosen, the others are still being read: the open list says so. */
  loading?: boolean | undefined;
  /** `models` holds the ones that answer now; more are read once a search, a provider or "All models" asks for them (`onWhole`). */
  partial?: boolean | undefined;
  /** Those are being read. */
  filling?: boolean | undefined;
  /** The list needs every model there is, or no more (it closed). */
  onWhole?: ((whole: boolean) => void) | undefined;
  level?: ThinkingLevel;
  onChange: (spec: string, level: ThinkingLevel) => void;
  /** The level has a button of its own right beside this one (a message box): the closed field doesn't say it a second time. */
  levelBeside?: boolean;
  /** What no level means here: the model's own setting, or the least it can do (a Bot's helpers). */
  unset?: 'own' | 'least' | undefined;
  plans?: readonly ModelPlan[];
  /** The default model of the computer, marked. */
  defaultSpec?: string;
  /** Leads to the sign-in or the key of a provider that isn't connected; without an id to all of them. */
  onConnect?: ((providerId?: string, spec?: string) => void) | undefined;
  /** "" as a choice of its own, first in the list ("The chat's model"). `facts` and `note`: how it chooses, beside the list. */
  inherit?: { label: string; line?: string; facts?: readonly PickFact[]; note?: string } | undefined;
  /** One line over the list, true for every row ("It changes when this reply ends."). */
  said?: string | undefined;
  /** What goes on with a model marked `elsewhere`: why this place keeps its own, the button's words, and the press. */
  elsewhere?: { why: string | ((spec: string) => string); go: (name: string) => string; onGo: (spec: string, level: ThinkingLevel) => void } | undefined;
}

/** The inherited choice as a row: '' would read as nothing chosen. */
const INHERIT = '\u0000inherit';
/** Its provider's mark stands beside it, so the name leaves the provider out. */
export const shortModelName = (label: string): string => label.replace(/^Claude (?=\S)/, '');
/** Names people look for that the provider's own name does not hold. */
const ALSO: Readonly<Record<string, readonly string[]>> = { xai: ['xAI', 'Grok', 'SpaceXSI'], openai: ['ChatGPT', 'Codex'], google: ['Gemini'], anthropic: ['Claude'] };

const abilitiesOf = (m: PickModel): readonly ModelAbility[] => m.can ?? [...(m.levels?.length ? ['thinking' as const] : []), ...(m.tools ? ['tools' as const] : [])];
// Made at the first use: a kit module does nothing when it is loaded.
let listFmt: (() => Intl.ListFormat) | undefined;
const inOne = (words: readonly string[]): string => (listFmt ??= byLocale((l) => new Intl.ListFormat(l, { type: 'unit', style: 'short' })))().format(words);

const money = (n: number) => `$${n < 1 ? n.toFixed(2) : Number(n.toFixed(2))}`;

export function ModelPick({ models: given, loading = false, partial = false, filling = false, onWhole, value, level = '', onChange, levelBeside = false, unset = 'own', plans = [], defaultSpec, placeholder, onOpenChange, onConnect, inherit, said, elsewhere, ...rest }: ModelPickProps) {
  const t = useStrings(strings);
  const tl = useStrings(thinkWords);
  const tf = useStrings(filterWords);
  const tt = useStrings(tableWords);
  const { prefs, onPrefs, picked } = useModelPrefs();
  const [maker, setMaker] = useState<MakerTile | null>(null);
  const [whole, setWhole] = useState(false);
  const [filter, setFilter] = useState<ModelFilter>(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  /** A filter was pressed in this list: the line stays, however short the list, or it would take the keyboard's place along. */
  const [touched, setTouched] = useState(false);
  /** A model marked for another place, waiting for its one press in the foot. */
  const [on, setOn] = useState<{ spec: string; level: ThinkingLevel } | null>(null);
  // What was used and starred as the list opened: a pick or a star never moves the rows under the pointer.
  const [then, setThen] = useState({ recent: prefs.recent, fav: prefs.fav });
  const [pressed, setOpened] = useState(false);
  const opened = rest.isOpen ?? pressed;
  // Every opening starts without filters, also where the page itself opens and closes the list and no press tells of it.
  const [wasOpen, setWasOpen] = useState(opened);
  if (wasOpen !== opened) {
    setWasOpen(opened);
    setFilter(NO_FILTER);
    setFiltering(false);
    setTouched(false);
  }
  const word = (l: ThinkingLevel) => tl(`tl.${l || 'default'}`);

  const folded = useMemo(() => given && foldModels(given), [given]);
  const models = useMemo(() => folded && orderAll(folded.models), [folded]);
  const held = value === undefined ? undefined : value === '' && inherit ? INHERIT : folded?.rowOf(value) ?? value;
  /** The held choice is the family, not this version of it. */
  const follows = value !== undefined && folded?.newest.get(held ?? '') === value;

  const planOf = (m: PickModel) => plans.find((p) => p.id === (makerOf(m) ?? m.providerId));
  const nameOf = (m: PickModel) => TILES.find((x) => x.id === tileOf(m))?.name ?? m.providerLabel;
  // A plan's model that isn't switched on yet goes on by the same press; a key's model needs its key, whatever plan is connected.
  const keyless = (m: PickModel) => m.ready === 'needs_key' && !plan.planModelOf(m.spec);
  const apart = (m: PickModel) => { const p = planOf(m); return p?.connected === false || (m.ready === 'needs_key' && p?.connected !== true) || keyless(m); };
  // What is left is the plan's: a model that the person's own key pays for goes on without it.
  const leftOf = (m: PickModel) => (payOf(m) === 'own_key' ? undefined : planOf(m)?.left);
  const spent = (m: PickModel) => { const left = leftOf(m); return !apart(m) && left !== undefined && left <= 0; };
  const answers = (m: PickModel) => !m.disabledReason && !apart(m) && !spent(m);

  const choose = (spec: string, next: ThinkingLevel) => {
    if (spec !== value) picked(spec);
    onChange(spec, next);
  };
  const press = (m: PickModel, next: ThinkingLevel, spec = m.spec) => (m.elsewhere && elsewhere ? setOn({ spec: m.spec, level: next }) : choose(spec, next));

  const payOf = (m: PickModel) => m.pay ?? (m.source === 'claude_code' ? 'plan' : 'unknown');
  // A provider that answers by a plan and by a key says at each model which it is; otherwise its name is enough.
  const twice = useMemo(() => {
    const ways = new Map<string, Set<string>>();
    for (const m of models ?? []) if (tileOf(m) && m.ready === 'ready') ways.set(tileOf(m)!, (ways.get(tileOf(m)!) ?? new Set()).add(payOf(m) === 'plan' ? 'plan' : 'key'));
    return (m: PickModel) => (ways.get(tileOf(m) ?? '')?.size ?? 0) > 1;
  }, [models]);

  const rowOf = (m: PickModel, group: { group: string; groupLabel: string } | null): PickRow => {
    const plan = planOf(m);
    const left = leftOf(m);
    const off = m.disabledReason ?? (apart(m) ? (keyless(m) && plan?.connected ? t('model.byKey', { name: nameOf(m) }) : t('model.notConnected', { name: nameOf(m) })) : spent(m) ? t('model.limit') : undefined);
    const connect = apart(m) && !m.disabledReason ? (onConnect ? () => onConnect(m.providerId, m.spec) : plan?.onConnect) : undefined;
    const pay = payOf(m);
    const size = contextOf(m.window);
    const mine = m.spec === held;
    const name = shortModelName(m.label);
    const can = abilitiesOf(m);
    const facts: PickFact[] = [
      ...(m.good ? [{ label: t('f.good'), value: m.good }] : []),
      ...(can.length ? [{ label: tf('f.has'), value: inOne(can.map((a) => tf(`f.has.${a}`))) }] : []),
      ...(pay !== 'unknown' && !m.disabledReason ? [{ label: t('f.paid'), value: t(`model.pay.${pay}`, { name: nameOf(m) }) }] : []),
      ...(left !== undefined ? [{ label: t('f.left'), value: t('model.leftPct', { n: Math.round(left) }), meter: { used: Math.min(99.9, left), max: 100, low: left < 15 } }] : []),
      ...(left !== undefined && plan?.resets ? [{ label: t('f.resets'), value: plan.resets }] : []),
      ...(size ? [{ label: t('f.context'), value: t('model.tokens', { n: size }), tip: t('tip.context') }] : []),
      // (on the Grok sign-in xAI counts the use in its own way: no price is said)
      ...(pay !== 'plan' && pay !== 'included' && !(pay === 'unknown' && m.ready === 'ready' && m.providerId === providers.XAI) && m.priceIn != null && m.priceOut != null && m.priceIn + m.priceOut > 0 ? [{ label: t('f.price'), value: t('model.price', { in: money(m.priceIn), out: money(m.priceOut) }), tip: t('tip.price') }] : []),
      { label: t('f.model'), value: m.spec, mono: true },
    ];
    return {
      id: m.spec, name, mark: <ProviderMark id={makerOf(m) ?? m.providerId} name={nameOf(m)} size="md" />, sign: 'ai', facts,
      ...(m.recommended ? { tag: t('model.recommended') } : m.spec === defaultSpec ? { tag: t('model.default') } : {}),
      bits: [
        { text: [nameOf(m), plan?.plan ?? (twice(m) ? t(pay === 'plan' ? 'model.way.plan' : 'model.way.key') : '')].filter(Boolean).join(' ') },
        ...(m.elsewhere ? [{ text: t('model.newChat'), keep: true }] : follows && mine ? [{ text: t('model.newest'), keep: true }] : m.ready === 'unknown' && !off ? [{ text: t('model.unsure'), keep: true }] : []),
      ],
      keywords: [m.providerLabel, m.label, m.spec, ...(ALSO[m.providerId] ?? [])],
      ...(left !== undefined && !off ? { figure: `${Math.round(left)}%` } : {}),
      ...(group ?? {}),
      ...(off ? { disabledReason: off } : {}), ...(m.way ? { way: m.way } : connect ? { way: { label: t(keyless(m) && plan?.connected ? 'model.addKey' : 'model.signIn'), onPress: connect, whole: true } } : {}),
      more: () => <RowChoices {...choicesOf(m)} />,
    };
  };

  /** What one model can be set to: its level, "always the newest", the star. */
  const choicesOf = (m: PickModel): RowChoicesProps => {
    const off = !!m.disabledReason || apart(m) || spent(m);
    const alias = folded?.newest.get(m.spec);
    const mine = m.spec === held;
    const now: ThinkingLevel | null = on ? (on.spec === m.spec ? on.level : null) : mine ? level : null;
    const name = shortModelName(m.label);
    const starred = isFavourite(prefs, m.spec);
    return {
      levels: off || !m.levels?.length ? null : {
        label: tl('tl.title'), line: tl(`tl.${now || (unset === 'least' ? 'defaultLeast' : 'default')}.line`),
        options: (['', ...m.levels] as ThinkingLevel[]).map((l) => ({ key: l, label: word(l), on: now === l, onPress: () => press(m, l, (mine && value) || m.spec) })), // a level alone keeps what is held: the family, or the plan's own default
      },
      none: !off && m.levels?.length === 0 ? t('model.noLevels') : undefined,
      version: off || !alias || m.elsewhere ? null : {
        label: t('model.version'),
        options: [
          { key: 'stay', label: t('model.stay', { name }), on: mine && !follows, onPress: () => choose(m.spec, mine ? level : '') },
          { key: 'follow', label: t('model.follow', { family: name.replace(/[\s\d.]+$/, '') }), on: mine && follows, onPress: () => choose(alias, mine ? level : '') },
        ],
      },
      star: { on: starred, name: t(starred ? 'model.unstar' : 'model.star', { name }), label: t(starred ? 'model.starred' : 'model.starShort'), onPress: () => void onPrefs((p) => toggleFavourite(p, m.spec)) },
    };
  };

  const short = useMemo(() => models && shortList(models, { value: held, recent: then.recent, favorites: then.fav, answers }), [models, held, then, plans]); // eslint-disable-line react-hooks/exhaustive-deps -- `answers` reads models and plans
  const view = whole || maker !== null ? 'all' : 'short';
  const rows = useMemo((): PickRow[] | undefined => {
    if (!models || !short) return undefined;
    const by = new Map(models.map((m) => [m.spec, m]));
    const first: PickRow[] = inherit ? [{ id: INHERIT, name: inherit.label, mark: <Icon name="ai" size="sm" />, ...(inherit.line ? { line: inherit.line } : {}), ...(inherit.facts ? { facts: inherit.facts } : {}), ...(inherit.note ? { note: inherit.note } : {}) }] : [];
    // Closed, the field needs the chosen one alone: a catalogue has thousands.
    if (!opened) return [...first, ...(held !== undefined && by.has(held) ? [rowOf(by.get(held)!, null)] : [])];
    if (view === 'all') return [...(maker ? [] : first), ...models.map((m) => rowOf(m, maker ? null : { group: tileOf(m) ?? (m.source === 'fusion' ? 'fusion' : m.providerId), groupLabel: nameOf(m) }))]; // the same groups as `sides`
    const usedHead = { group: 'used', groupLabel: t(short.used.length > 1 || (held !== undefined && short.used[0] !== held && short.used.length > 0) ? 'model.used' : 'model.now') };
    const lead = short.used.map((x) => rowOf(by.get(x)!, usedHead));
    const seen = new Set([...short.used, ...short.newest]);
    return [
      ...first, ...lead, ...short.newest.map((x) => rowOf(by.get(x)!, { group: 'newest', groupLabel: t('model.newestHead') })),
      // Only a search shows these: a short list that finds everything.
      ...models.filter((m) => !seen.has(m.spec)).map((m) => rowOf(m, null)),
    ];
  }, [models, short, opened, view, maker, plans, level, value, prefs, on, inherit?.label, inherit?.line, defaultSpec, t, tl, tf]); // eslint-disable-line react-hooks/exhaustive-deps -- the rest are functions of these
  const inShort = useMemo(() => new Set([INHERIT, ...(short?.used ?? []), ...(short?.newest ?? [])]), [short]);
  const makers = useMemo(() => new Map((models ?? []).map((m) => [m.spec, tileOf(m)])), [models]);
  // What the filters go by, read only while the full list stands there.
  const used = touched || filterCount(filter) > 0;
  const sides = useMemo(() => (view !== 'all' || !models || (models.length <= FILTER_FROM && !used) ? null : new Map(models.map((m): [string, Filtered] => [m.spec, {
    ready: m.disabledReason || spent(m) ? undefined : apart(m) || m.ready === 'needs_key' ? 'setup' : m.ready === 'ready' ? 'ready' : undefined,
    can: abilitiesOf(m), window: m.window, priceIn: m.priceIn,
    from: { id: tileOf(m) ?? (m.source === 'fusion' ? 'fusion' : m.providerId), name: nameOf(m) },
  }]))), [models, view, plans, used]); // eslint-disable-line react-hooks/exhaustive-deps -- the rest are functions of these
  // `sides` holds every model (a search goes over all), the choices are those of the list on show.
  // One provider's short list has none either, unless one is on or was just taken off.
  const offer = useMemo(() => {
    const shown = [...sides ?? []].filter(([id]) => maker === null || makers.get(id) === maker).map(([, m]) => m);
    return shown.length > FILTER_FROM || (sides && used) ? offerOf(shown, filter) : null;
  }, [sides, maker, makers, filter, used]);
  const filters = sides ? filterCount(filter) : 0;
  const passes = useCallback((id: string) => !filters || id === INHERIT || fits(sides!.get(id)!, filter), [filters, sides, filter]);
  // The same function until it lets other rows through: the list goes over thousands of rows for a new one.
  const only = useCallback((r: PickRow, searching: boolean) => (searching || (maker !== null ? makers.get(r.id) === maker : view === 'all' || inShort.has(r.id))) && passes(r.id), [maker, makers, view, inShort, passes]);

  const chosen = models?.find((m) => m.spec === held);
  const waiting = on ? models?.find((m) => m.spec === on.spec) : undefined;
  // How many there are is known once they are all read.
  const count = loading || partial ? 0 : models?.length ?? 0;

  /** The list goes back to the short one, or the window closes. */
  const unfilter = () => { setFilter(NO_FILTER); setFiltering(false); setTouched(false); };
  const set = (next: Partial<ModelFilter>) => { setOn(null); setTouched(true); setFilter({ ...filter, ...next }); };
  const one = <T extends string | number>(label: string, options: readonly T[], held: T | undefined, words: (x: T) => string, onSet: (x: T | undefined) => void): PartChoices[] =>
    (options.length ? [{ label, options: options.map((x) => ({ key: String(x), label: words(x), on: held === x, onPress: () => onSet(held === x ? undefined : x) })) }] : []);
  const groups: PartChoices[] = !offer ? [] : [
    ...(offer.can.length ? [{ label: tf('f.has'), options: offer.can.map((a) => ({ key: a, label: tf(`f.has.${a}`), on: filter.can.includes(a), onPress: () => set({ can: toggled(filter.can, a) }) })) }] : []),
    ...one(tf('f.price'), offer.prices, filter.price, (x) => tf(`f.p.${x}`), (price) => set({ price })),
    ...one(t('f.context'), offer.windows, filter.window, (x) => tf(`f.w.${x}`), (window) => set({ window })),
    ...one(tf('f.readiness'), offer.ready, filter.ready, (x) => tf(`f.r.${x}`), (ready) => set({ ready })),
    // One provider's list has its provider already.
    ...(maker === null && offer.from.length ? [{ label: tf('f.provider'), options: offer.from.map((p) => ({ key: p.id, label: p.name, on: filter.from.includes(p.id), onPress: () => set({ from: toggled(filter.from, p.id) }) })) }] : []),
  ];
  const pool = filters && !filling && count ? (models ?? []).filter((m) => maker === null || makers.get(m.spec) === maker) : null;
  const narrowed = pool && { shown: pool.filter((m) => passes(m.spec)).length, total: pool.length };

  const top = (close: () => void) => (
    <>
      <Makers
        label={t('model.makers')} said={filling ? t('model.filling') : said ?? (loading && inherit ? t('loading') : undefined)}
        makers={TILES.map(({ id, mark, name }) => {
          const plan = plans.find((p) => p.id === id);
          const connect = plan?.connected === false;
          // Only what is known: a provider nobody read yet stands there with its name alone; one that was asked and gave no clear
          // answer says so.
          const says = id === 'hoody' ? (models?.some((m) => tileOf(m) === 'hoody') ? t('model.included') : '')
            : connect ? t('model.signIn') : plan?.left !== undefined ? (plan.left <= 0 ? t('model.limit') : t('model.leftPct', { n: Math.round(plan.left) })) : plan?.connected ? t('model.connected') : plan && models && !loading ? t('model.notKnown') : '';
          // Its state could not be read, or it is connected and there is no model of it to show: its connection says why and looks again.
          const blank = plan?.unread === true || (!loading && plan?.connected === true && !models?.some((m) => tileOf(m) === id));
          const signIn = connect || blank ? plan?.onConnect ?? (onConnect && (() => onConnect(id))) : undefined;
          return {
            id, mark, name, says, connect, on: maker === id,
            onPress: () => {
              if (signIn) {
                close();
                afterFrames(signIn);
              } else {
                setOn(null);
                setFiltering(false); // the press asks for this provider's models
                setTouched(false);
                setMaker(maker === id ? null : id);
                if (maker !== id) { setFilter({ ...filter, from: [] }); onWhole?.(true); } else if (!whole) unfilter();
              }
            },
          };
        })}
      />
      {groups.length ? (
        <ModelFilters
          label={tt('filters.title')} count={filters} isOpen={filtering} onOpen={setFiltering} groups={groups}
          said={narrowed ? tf('mp.count', narrowed) : undefined} clear={{ label: tf('f.clear'), onPress: () => set(NO_FILTER) }}
        />
      ) : null}
    </>
  );
  const turn = view === 'all' ? { label: t('model.short'), back: true, onPress: () => { setWhole(false); setMaker(null); unfilter(); } } : { label: t('model.all'), ...(count ? { note: String(count) } : {}), onPress: () => { setWhole(true); onWhole?.(true); } };

  return (
    <Pick
      {...rest} value={held} rows={loading && opened && !inherit ? undefined : rows /* "Automatic" needs no list: it can be taken before the models are read */} fieldRow={rows?.find((r) => r.id === held)} sign="ai" recent={NONE} top={top} at={`${view}${maker ?? ''}`} only={only} unfoldChosen
      onSearch={(searching) => { if (searching) onWhole?.(true); }} filling={filling ? t('model.filling') : undefined}
      turn={turn} instead={filtering && groups.length ? { node: <ModelFilterChoices label={tt('filters.title')} groups={groups} />, onEnd: () => setFiltering(false) } : undefined}
      foot={(close) => (
        <ModelFoot
          done={filtering && groups.length ? { label: t('done'), onPress: () => setFiltering(false) } : null}
          turn={turn} chosen={chosen ? choicesOf(waiting ?? chosen) : null}
          onward={waiting && elsewhere ? {
            key: waiting.spec, why: typeof elsewhere.why === 'string' ? elsewhere.why : elsewhere.why(waiting.spec), label: elsewhere.go(shortModelName(waiting.label)),
            onPress: () => { const to = on!; picked(to.spec); close(); afterFrames(() => elsewhere.onGo(to.spec, to.level)); },
          } : null}
          connect={view === 'all' && onConnect ? { label: t('model.connect'), onPress: () => { close(); afterFrames(() => onConnect()); } } : null}
        />
      )}
      onRow={(r) => {
        const m = models?.find((x) => x.spec === r.id);
        if (!m?.elsewhere || !elsewhere) return false;
        setOn({ spec: m.spec, level: '' });
        return true;
      }}
      onOpenChange={(open) => {
        setOpened(open);
        // Also as it opens: a list that its page closed heard nothing of it.
        setMaker(null);
        setWhole(false);
        unfilter();
        setOn(null);
        // The one held as it opens stays in the short list when a level is pressed on another.
        if (open) setThen({ recent: held === undefined || held === INHERIT ? prefs.recent : [held, ...prefs.recent.filter((x) => x !== held)], fav: prefs.fav });
        else onWhole?.(false);
        onOpenChange?.(open);
      }}
      onChange={(spec) => choose(spec === INHERIT ? '' : spec, '')}
      // A plan that names no model stands at the version it starts on: a press there takes that very version.
      onKeep={(spec) => { if (value && plan.planModelOf(value)?.model === '' && spec !== value) choose(spec, level); }}
      // A page with its own control for the level passes its models without `levels`: then it isn't said here.
      smallBit={chosen?.levels?.length && !levelBeside ? word(level) : undefined}
      fieldBits={chosen ? [...(chosen.levels?.length && !levelBeside ? [{ text: tl('tl.line', { level: word(level) }) }] : []), { text: follows ? t('model.newest') : nameOf(chosen) }] : undefined}
      placeholder={placeholder ?? t('model.pick')} searchPlaceholder={t('model.search')} emptyText={filters ? tf('none.title') : t('model.empty')}
    />
  );
}

const NONE: readonly string[] = [];
