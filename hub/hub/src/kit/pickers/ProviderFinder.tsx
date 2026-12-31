// ProviderFinder: every provider the computer's agent lists, found by its own name or by a model's. One part for each place that connects
// one: under the accounts of the connect window, in the model chooser's way to a provider, and as the whole list.
//
// Contract:
//   - A search field. Typing filters at once: the providers of that name, then those with a model of that name, each with the first
//     model that fits. Accounts that stand beside the list are found too ("Claude").
//   - Without a search: a few well-known ones (`few`), or the whole list by letter or by number of models, the connected ones on top.
//   - A row says what the provider needs. A press asks the caller to set it up.
//   - So many rows are drawn at first and with each press on Show more.
//   - Where the catalogue holds only the ready models, the rest is read once, when a search first asks for it.
import { providers } from '@core';
import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Lamp } from '../chat/Lamp';
import { Button } from '../controls/Button';
import { SegmentedControl } from '../controls/SegmentedControl';
import { SearchField } from '../forms/fields';
import { Icon } from '../icons';
import { EmptyState } from '../states/States';
import { useStrings } from '../strings';
import { usePickerFocus } from './pickerFocus.web';
import { asksModels, findProviders, isOn, isSearch, modelNames, type ModelNames, type Provider, type ProviderList } from './providerFind';
import { ProviderMark } from './ProviderMark';
import chooserStrings from './ModelChooser.strings.en.json';
import strings from './ProviderFinder.strings.en.json';
import s from './ProviderFinder.module.css';

const ROWS = 60;

export interface ProviderFinderProps {
  /** The providers, as providerFind.ts lists them. */
  list: ProviderList;
  /** Show only so many well-known ones until something is searched; without it the whole list stands there. */
  few?: number;
  query: string;
  onQuery: (query: string) => void;
  /** What a provider needs, in words. */
  how: (p: Provider) => string;
  /** The word for a provider without a public name. */
  providerWord: string;
  locked?: boolean | undefined;
  /** The id a row's button carries, for the caller's focus restore. */
  idOf: (providerId: string) => string;
  onPick: (providerId: string, fromId: string) => void;
  /** To the person's own endpoint, where nothing is found. */
  onEndpoint?: (() => void) | undefined;
}

type Models = { state: 'reading' | 'failed' } | { state: 'ok'; rows: readonly { spec: string; display_name?: string }[] };

/** Every model there is, from the first search on that asks for them; a read under way goes on while the search changes. */
function useAllModels(cat: providers.Catalogue, wanted: boolean): { models: Models; names: ModelNames | null; again: () => void } {
  const [asked, setAsked] = useState<providers.Catalogue | null>(null);
  const [read, setRead] = useState<{ cat: providers.Catalogue; got: Models } | null>(null);
  // Try again asks the computer anew, never for an answer that was kept.
  const pressed = useRef(false);
  if (wanted && asked !== cat) setAsked(cat);
  const got = read?.cat === cat ? read.got : null;
  const more = cat.more;
  const ask = asked === cat && !!more && got === null;
  useEffect(() => {
    if (!ask || !more) return;
    let on = true;
    const end = (m: Models) => { if (on) setRead({ cat, got: m }); };
    const fresh = pressed.current;
    pressed.current = false;
    void more(undefined, fresh).then((r) => end(r.ok ? { state: 'ok', rows: providers.rows<{ spec: string }>(r.body, 'models') } : { state: 'failed' }), () => end({ state: 'failed' }));
    return () => { on = false; };
  }, [ask, cat, more]);
  const models = useMemo((): Models => (more ? got ?? { state: 'reading' } : { state: 'ok', rows: cat.models }), [more, got, cat]);
  // Thousands of names: made once, not with every search.
  const names = useMemo(() => (asked === cat && models.state === 'ok' ? modelNames(models.rows) : null), [asked, cat, models]);
  return { models, names, again: () => { pressed.current = true; setRead(null); } };
}

export function ProviderFinder({ list, few, query, onQuery, how, providerWord, locked, idOf, onPick, onEndpoint }: ProviderFinderProps) {
  const t = useStrings(strings);
  const tc = useStrings(chooserStrings);
  const [by, setBy] = useState<'name' | 'models'>('name');
  const [rows, setRows] = useState(ROWS);
  // An agent without built-in providers, or with one: nothing to search, the accounts and the person's own endpoints stand there anyway.
  const field = list.all.length > 1;
  const asked = useDeferredValue(field ? query : '');
  const searching = isSearch(asked);
  const wanted = asksModels(asked);
  const { models, names, again } = useAllModels(list.cat, wanted);
  const found = useMemo(() => findProviders(list.search, asked, names), [list, asked, names]);
  // The rows a press on Show more brings: the first of them takes the focus, for the button may be gone.
  const rootRef = useRef<HTMLDivElement>(null);
  const pf = usePickerFocus(rootRef);
  // Under other things the hits would begin below the edge, on a phone above all: the search moves up with its first letter.
  const under = few !== undefined;
  useEffect(() => {
    if (searching && under) rootRef.current?.scrollIntoView?.({ block: 'start' });
  }, [searching, under]);
  const [next, setNext] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (next === null) return;
    // Once the rows are drawn: the terminal knows a new control only then.
    pf.later(() => { pf.toId(next); });
    setNext(null);
  }, [next, pf]);
  const nameOf = (p: Provider) => p.label || providerWord;
  const type = (q: string) => { onQuery(q); setRows(ROWS); };

  const row = (p: Provider, model?: string) => (
    <li key={p.id} data-provider={p.id}>
      <button type="button" id={idOf(p.id)} className={s.row} disabled={locked} onClick={() => onPick(p.id, idOf(p.id))}>
        <ProviderMark id={p.id} name={nameOf(p)} size="md" />
        <span className={s.words}>
          <span className={s.name}>{nameOf(p)}</span>
          {model && <span className={s.model}>{model}</span>}
        </span>
        <span className={s.facts}>
          <span>{tc('dir.models', { count: p.models })}</span>
          <span className={s.how}>{isOn(p) && <Lamp state="working" />}{searching && isOn(p) ? t('connected') : how(p)}</span>
        </span>
        <Icon name="chevron-right" size="sm" />
      </button>
    </li>
  );
  const rest = useMemo(() => (by === 'models' ? [...list.rest].sort((a, b) => b.models - a.models) : list.rest), [by, list]);
  const known = few === undefined ? [] : list.known.slice(0, few);
  const count = found.byName.length + found.byModel.length;
  // What is drawn: the rows by name first, then by model, never more than `rows` in all.
  const byModel = found.byModel.slice(0, Math.max(0, rows - found.byName.length));
  const left = searching ? count - Math.min(found.byName.length, rows) - byModel.length : few === undefined ? rest.length - rows : 0;
  const pending = wanted && models.state === 'reading';
  const failed = wanted && models.state === 'failed';
  const showMore = () => {
    const order = searching ? [...found.byName, ...found.byModel.map((h) => h.provider)] : rest;
    const first = order[rows];
    setRows((x) => x + ROWS);
    if (first) setNext(idOf(first.id));
  };
  const searched = t('search', { n: list.all.length });
  if (!list.connected.length && !list.rest.length) {
    return few !== undefined ? null : <EmptyState size="sm" icon="search" title={t('noneSays')} {...(onEndpoint ? { action: <Button variant="secondary" isDisabled={locked} onPress={onEndpoint}>{tc('dir.endpoint')}</Button> } : {})} />;
  }
  return (
    <div ref={rootRef} className={s.finder}>
      {field && <div className={s.tools}>
        <SearchField label={searched} placeholder={searched} value={query} onChange={type} width="full" />
        {few === undefined && !searching && <SegmentedControl<'name' | 'models'> label={t('sort')} value={by} onChange={(v) => { setBy(v); setRows(ROWS); }} items={[{ id: 'name', label: t('byName') }, { id: 'models', label: t('byModels') }]} />}
      </div>}
      <p role="status" className={s.status}>{!searching ? '' : pending ? t('reading') : failed ? t('readFailed') : count ? t('found', { count }) : ''}</p>
      {failed && <div><Button variant="secondary" size="sm" onPress={again}>{t('retry')}</Button></div>}
      {searching ? (
        <>
          {found.byName.length > 0 && <Group title={t('named')}>{found.byName.slice(0, rows).map((p) => row(p))}</Group>}
          {byModel.length > 0 && <Group title={t('withModel')}>{byModel.map((h) => row(h.provider, h.more ? t('hasMore', { model: h.model, n: h.more }) : h.model))}</Group>}
          {count === 0 && !pending && <EmptyState size="sm" icon="search" title={t(names && wanted ? 'none' : 'noneNamed')} {...(onEndpoint ? { body: t('noneSays'), action: <Button variant="secondary" isDisabled={locked} onPress={onEndpoint}>{tc('dir.endpoint')}</Button> } : {})} />}
        </>
      ) : few !== undefined ? known.length > 0 && (
        <ul className={s.known} aria-label={t('known')}>
          {known.map((p) => (
            <li key={p.id} data-provider={p.id}>
              <button type="button" id={idOf(p.id)} className={s.pick} disabled={locked} aria-label={t('connect', { name: nameOf(p) })} onClick={() => onPick(p.id, idOf(p.id))}>
                <ProviderMark id={p.id} name={nameOf(p)} size="md" />
                <span className={s.words}>{nameOf(p)}<span className={s.model}>{how(p)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {list.connected.length > 0 && <Group title={t('connected')}>{list.connected.map((p) => row(p))}</Group>}
          {rest.length > 0 && <Group title={t('rest')}>{rest.slice(0, rows).map((p) => row(p))}</Group>}
        </>
      )}
      {left > 0 && <Button variant="secondary" chip={false} isDisabled={locked} onPress={showMore}>{t('more', { n: Math.min(ROWS, left) })}</Button>}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div>
      <p id={id} className={s.title}>{title}</p>
      <ul className={s.rows} aria-labelledby={id}>{children}</ul>
    </div>
  );
}
