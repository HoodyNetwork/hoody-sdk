// The providers of a computer's own list, for the search over them (ProviderFinder) and the marks on the Models & keys page. Which
// ones there are, and how many, comes from the agent alone; the two tables below only order and rename what it lists.
import { providers } from '@core';

export type Provider = providers.DirProvider;

/** The well-known ones first, in this order: the agent marks none. One it doesn't list, or that is connected, makes room for the next. */
const KNOWN: readonly string[] = ['deepseek', 'mistral', 'groq', 'xai', 'togetherai', 'fireworks-ai', 'cerebras', 'moonshotai', 'zai', 'nvidia', 'huggingface', 'cohere'];
/** Names people look for that the shown name and id do not hold: xAI is shown as Grok, and the agent calls it "SpaceXSI". */
const ALSO: Readonly<Record<string, readonly string[]>> = { xai: ['xAI', 'Grok', 'SpaceXSI'], anthropic: ['Claude'], openai: ['ChatGPT'], google: ['Gemini'] };

export interface ProviderList {
  cat: providers.Catalogue;
  /** Built in, by name, the connected ones included, without those that have their place elsewhere. */
  all: Provider[];
  /** The person's own endpoints first. */
  connected: Provider[];
  /** Not connected, an own endpoint that still needs its key included. */
  rest: Provider[];
  /** The well-known ones that are not connected. */
  known: Provider[];
  /** What a search looks through: also those that have their place elsewhere. */
  search: Provider[];
}

export const isOn =(p: Provider) => p.state === 'ready' || p.state === 'stored';

/** null while the list has not been read, or could not be. `placed`: the ids that have their own place beside the list. */
export function providerList(ev: providers.Evidence | null, placed: readonly string[], purpose: providers.Purpose = 'bot'): ProviderList | null {
  if (!ev || ev.catalogue.state !== 'ok') return null;
  const d = providers.directory(ev, { purpose, verb: 'connect' });
  const byName = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
  // Hoody AI is included: there is nothing to connect.
  const search = [...d.attention, ...d.connected, ...d.suggested, ...d.all]
    .filter((p) => p.id !== providers.HOODY)
    .sort((a, b) => byName.compare(a.label || a.id, b.label || b.id));
  const rows = search.filter((p) => p.custom || !placed.includes(p.id));
  const all = rows.filter((p) => !p.custom);
  return {
    cat: ev.catalogue.value.cat,
    all,
    connected: [...rows.filter((p) => isOn(p) && p.custom), ...rows.filter((p) => isOn(p) && !p.custom)],
    rest: rows.filter((p) => !isOn(p)),
    known: KNOWN.map((id) => all.find((p) => p.id === id && !isOn(p))).filter((p): p is Provider => p !== undefined),
    search,
  };
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Each provider's models by its prefix (without the slash): the name shown, and what is compared. */
export type ModelNames = ReadonlyMap<string, readonly { name: string; key: string }[]>;

export function modelNames(models: readonly { spec: string; display_name?: string }[]): ModelNames {
  const out = new Map<string, { name: string; key: string }[]>();
  for (const m of models) {
    if (typeof m?.spec !== 'string') continue;
    const cut = m.spec.indexOf('/');
    if (cut < 1) continue;
    const id = m.spec.slice(m.spec.lastIndexOf('/') + 1);
    // The list comes from outside: a name that is no text counts as none.
    const shown = typeof m.display_name === 'string' ? m.display_name.trim() : '';
    const row = { name: shown || id, key: `${plain(shown)} ${plain(m.spec.slice(cut))}` };
    const prefix = m.spec.slice(0, cut);
    const at = out.get(prefix);
    if (at) at.push(row); else out.set(prefix, [row]);
  }
  return out;
}

export interface ModelHit { provider: Provider; /** The first model that fits. */ model: string; /** How many more fit. */ more: number }
export interface Found { byName: Provider[]; byModel: ModelHit[] }

/** A letter or a number was typed: signs alone ask for nothing. */
export const isSearch = (query: string): boolean => plain(query) !== '';
/** From so many letters on, models are looked through too. */
const MODEL_LETTERS = 2;
export const asksModels = (query: string): boolean => plain(query).length >= MODEL_LETTERS;

/** Every name a provider is found by: the shown one as it stands and written as one word, its id, those of ALSO. */
export const namesOf = (p: Provider): string[] => [...new Set([p.label, plain(p.label), p.id, ...(ALSO[p.id] ?? [])].filter((n) => n !== ''))];

/** By name, id or a name of ALSO, whatever stands between the letters ("zai" finds Z.AI); then those with a model of that name, the
 *  well-known ones first. */
export function findProviders(rows: readonly Provider[], query: string, models: ModelNames | null): Found {
  const q = plain(query);
  if (!q) return { byName: [...rows], byModel: [] };
  const byName = rows.filter((p) => namesOf(p).some((name) => plain(name).includes(q)));
  const byModel: ModelHit[] = [];
  if (models && asksModels(query)) for (const provider of rows) {
    if (byName.includes(provider)) continue;
    const hits = (models.get(provider.prefix) ?? []).filter((m) => m.key.includes(q));
    if (hits[0]) byModel.push({ provider, model: hits[0].name, more: hits.length - 1 });
  }
  const place = (p: Provider) => (KNOWN.includes(p.id) ? KNOWN.indexOf(p.id) : KNOWN.length);
  byModel.sort((a, b) => place(a.provider) - place(b.provider));
  return { byName, byModel };
}
