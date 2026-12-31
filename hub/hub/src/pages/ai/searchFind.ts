// The AI providers Jump to finds by name (manifest searchFind; the shell loads this, never the page): "Connect Mistral" opens the
// connect window at that provider, one that is connected leads to the accounts. Which ones there are comes from the list of the
// computer shown, the one the page and the model choosers read (kit/pickers/providerFind.ts). "More providers" opens that list.
import { providers, useCurrentComputer } from '@core';
import { useShellData, useStrings, type SearchFound } from '@kit';
import { findProviders, isOn, namesOf, providerList, type Provider } from '@kit/pickers/providerFind';
import { useEffect, useMemo, useState } from 'react';
import calmStrings from './calm.strings.en.json';
import { useAiApi, useBundleSource } from './data';
import { links } from './links';
import page from './page';
import { evidenceOfAi } from './parts/model';

/** The most providers offered for one text: the list has them all. */
export const FOUND_MAX = 5;
/** Shorter words are part of too many names. */
const LETTERS = 3;
/** How long typing pauses before the computer's list is read. */
const PAUSE_MS = 250;

/** The providers a manifest command connects already ("Connect OpenAI"). */
const COMMANDED = new Set((page.commands ?? []).map((c) => c.to));

/** The providers the typed text names: the whole of it ("z ai"), else the longest end of it ("connect z ai"), else any word of it
 *  ("mistral key"). A name that begins so first. */
export function namedProviders(rows: readonly Provider[], typed: string): Provider[] {
  const all = typed.trim().split(/\s+/);
  const words = all.filter((w) => w.length >= LETTERS);
  const ends = all.map((_, i) => all.slice(i).join(' ')).filter((end) => end.length >= LETTERS);
  const named = ends.map((end) => findProviders(rows, end, null).byName).find((ps) => ps.length > 0);
  const found = named ?? [...new Set(words.flatMap((w) => findProviders(rows, w, null).byName))];
  const begins = (p: Provider) => namesOf(p).some((n) => words.some((w) => n.toLowerCase().startsWith(w.toLowerCase())));
  return [...found.filter(begins), ...found.filter((p) => !begins(p))];
}

export default function useProvidersFound(q: string): readonly SearchFound[] | null {
  const t = useStrings(calmStrings);
  const typed = q.trim();
  const [paused, setPaused] = useState(false);
  const long = typed.length >= LETTERS;
  // The first pause in typing starts the read; it is kept for the next texts.
  useEffect(() => {
    if (!long || paused) return;
    const id = setTimeout(() => setPaused(true), PAUSE_MS);
    return () => clearTimeout(id);
  }, [typed, long, paused]);
  const computer = useCurrentComputer()?.container.id ?? null;
  const row = useShellData().computers.find((c) => c.id === computer);
  // As the page reads it: a computer that is off, or not in the list yet, is not asked.
  const on = row?.lifecycle ? row.lifecycle === 'running' : row?.running === true;
  // Kept while the text gets shorter and longer again: letting go of the list would ask the computer anew each time.
  const src = useBundleSource(useAiApi(), on && paused ? computer : null);
  const read = providers.useCatalogueBundle(src.computer, src.readerFor);
  const snap = read.data?.snap ?? null;
  const list = useMemo(
    () => (snap ? providerList(evidenceOfAi({ target: src.computer, bundle: { snap, at: read.dataUpdatedAt, err: null, refreshFailed: false, ended: 0 } }), []) : null),
    [snap, src.computer, read.dataUpdatedAt],
  );
  return useMemo(() => {
    if (computer === null || !long) return null;
    const all: SearchFound = { id: 'all', label: t('more.title'), to: links.allProviders, icon: 'search', words: t('list.title') };
    const rows = namedProviders(list?.search ?? [], typed).flatMap((p): SearchFound[] => {
      const name = p.label || p.id;
      const words = namesOf(p).join(' ');
      if (isOn(p)) return [{ id: p.id, label: name, to: links.section('accounts'), words }];
      const to = links.connect(p.id);
      return COMMANDED.has(to) ? [] : [{ id: p.id, label: t('more.connect', { name }), to, icon: 'plus', words }];
    });
    return [...rows.slice(0, FOUND_MAX), all];
  }, [computer, long, list, typed, t]);
}
