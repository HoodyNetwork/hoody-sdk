// The search over all providers with a catalogue of the real size: what it finds, how many rows it draws, and the one read of the
// models that are not there yet.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { providers } from '@core';
import { evidence7k } from './fixtures/evidence7k';
import { findProviders, modelNames, providerList } from './providerFind';
import { ProviderDirectory } from './ProviderDirectory';
import { ProviderFinder } from './ProviderFinder';
import strings from './ProviderFinder.strings.en.json';

const ev = evidence7k('freeOnly');
const list = providerList(ev, ['anthropic', 'google', 'openai'])!;
const count = Object.values(list.cat.byId).filter((p) => !p.custom).length;

function Finder({ of = list, few, onPick = () => undefined }: { of?: typeof list; few?: number; onPick?: (id: string) => void }) {
  const [query, setQuery] = useState('');
  return <ProviderFinder list={of} {...(few ? { few } : {})} query={query} onQuery={setQuery} how={() => 'API key'} providerWord="AI provider" idOf={(id) => `row-${id}`} onPick={onPick} />;
}
const rows = () => screen.queryAllByRole('listitem');

describe('ProviderFinder', () => {
  it('counts what the agent lists, and draws no more than 60 rows at a time', async () => {
    render(<Finder />);
    expect(list.all.length).toBeGreaterThan(150);
    expect(list.all.length).toBeLessThan(count);
    expect(screen.getByRole('searchbox', { name: `Search ${list.all.length} providers` })).toBeInTheDocument();
    expect(rows()).toHaveLength(60);
    await userEvent.click(screen.getByRole('button', { name: /^Show \d+ more$/ }));
    expect(rows()).toHaveLength(120);
    // The first of the new rows has the focus.
    await waitFor(() => expect(rows()[60]!.contains(document.activeElement)).toBe(true));
  });

  it('finds by the name of a model, each provider once, also the accounts that stand beside it', () => {
    const names = modelNames(list.cat.models);
    const found = findProviders(list.search, 'claude', names);
    expect(found.byName.map((p) => p.id)).toContain('anthropic');
    expect(found.byModel.length).toBeGreaterThan(1);
    const ids = [...found.byName, ...found.byModel.map((h) => h.provider)].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('hoody-ai');
    // One letter is no question for the models.
    expect(findProviders(list.search, 'q', names).byModel).toEqual([]);
  });

  it('where only the ready models are here, the others are read once, and a read that fails is said', async () => {
    const more = vi.fn(async (): Promise<providers.Settled<unknown>> => ({ ok: true, body: { models: list.cat.models } }));
    const some = { ...list, cat: { ...list.cat, models: [], more } };
    const { unmount } = render(<Finder of={some} few={6} />);
    expect(more).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('searchbox'), 'llama');
    expect(await screen.findByRole('list', { name: strings.withModel })).toBeInTheDocument();
    expect(more).toHaveBeenCalledTimes(1);
    unmount();
    const fails = vi.fn(async (): Promise<providers.Settled<unknown>> => ({ ok: true, body: { models: list.cat.models } })).mockRejectedValueOnce(new Error('gone'));
    const broken = { ...list, cat: { ...list.cat, models: [], more: fails } };
    render(<Finder of={broken} few={6} />);
    await userEvent.type(screen.getByRole('searchbox'), 'groq');
    expect(await screen.findByText(strings.readFailed)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: strings.named })).getByRole('button', { name: /^Groq/ })).toBeEnabled();
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.type(screen.getByRole('searchbox'), 'llama');
    await userEvent.click(await screen.findByRole('button', { name: strings.retry }));
    expect(await screen.findByRole('list', { name: strings.withModel })).toBeInTheDocument();
    expect(fails).toHaveBeenCalledTimes(2);
    // Try again asks for a new answer, not for a kept one.
    expect(fails.mock.calls.map((c: unknown[]) => c[1])).toEqual([false, true]);
  });

  it('only the press on Try again asks anew: the read of the next catalogue may be a kept one', async () => {
    const more = vi.fn(async (): Promise<providers.Settled<unknown>> => ({ ok: true, body: { models: list.cat.models } })).mockRejectedValueOnce(new Error('gone'));
    const of = { ...list, cat: { ...list.cat, models: [], more } };
    const { rerender } = render(<Finder of={of} few={6} />);
    await userEvent.type(screen.getByRole('searchbox'), 'llama');
    await userEvent.click(await screen.findByRole('button', { name: strings.retry }));
    expect(await screen.findByRole('list', { name: strings.withModel })).toBeInTheDocument();
    rerender(<Finder of={{ ...of, cat: { ...of.cat } }} few={6} />);
    await waitFor(() => expect(more).toHaveBeenCalledTimes(3));
    expect(more.mock.calls.map((c: unknown[]) => c[1])).toEqual([false, true, false]);
    expect(await screen.findByRole('list', { name: strings.withModel })).toBeInTheDocument();
  });

  it('an agent without built-in providers: never a search of 0', () => {
    const own = { ...list.all[0]!, id: 'mine', custom: true };
    const bare = { ...list, all: [], known: [], connected: [], rest: [own], search: [own] };
    const { rerender, container } = render(<Finder of={bare} />);
    // The person's own endpoint stands in the list, with nothing to search or sort.
    expect(rows()).toHaveLength(1);
    expect(screen.queryByRole('searchbox')).toBeNull();
    // Only the accounts, which have their place beside the list.
    rerender(<Finder of={{ ...bare, rest: [] }} few={6} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<Finder of={{ ...bare, rest: [] }} />);
    expect(screen.getByText(strings.noneSays)).toBeInTheDocument();
  });

  it('a model whose name is no text is found by its id', () => {
    const names = modelNames([{ spec: 'groq/llama-4', display_name: 7 as unknown as string }]);
    expect(names.get('groq')).toEqual([{ name: 'llama-4', key: ' llama4' }]);
  });

  it('a read under way is not begun again while the search changes, and signs alone ask for nothing', async () => {
    let give = (): void => undefined;
    const more = vi.fn(() => new Promise<providers.Settled<unknown>>((r) => { give = () => r({ ok: true, body: { items: list.cat.models } }); }));
    render(<Finder of={{ ...list, cat: { ...list.cat, models: [], more } }} few={6} />);
    const field = screen.getByRole('searchbox');
    await userEvent.type(field, './-');
    expect(screen.getByRole('list', { name: strings.known })).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, 'll');
    expect(await screen.findByText(strings.reading)).toBeInTheDocument();
    await userEvent.type(field, '{Backspace}lama');
    act(() => give());
    expect(await screen.findByRole('list', { name: strings.withModel })).toBeInTheDocument();
    expect(more).toHaveBeenCalledTimes(1);
  });

  it('a connected one says so in a search, an own endpoint without its key is not among the connected', async () => {
    const [first, second] = list.rest;
    const of = { ...list, search: [{ ...first!, state: 'ready' as const, label: 'Alpha one' }, { ...second!, custom: true, state: 'needs_key' as const, label: 'Alpha two' }] };
    render(<Finder of={of} />);
    expect(list.connected.every((p) => p.state === 'ready' || p.state === 'stored')).toBe(true);
    await userEvent.type(screen.getByRole('searchbox'), 'alpha');
    expect(await screen.findByRole('button', { name: /^Alpha one.*Connected/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Alpha two.*API key/ })).toBeInTheDocument();
  });

  it('in the directory: a few well-known ones, all of them after one press, with the focus in the search', async () => {
    const onSetup = vi.fn();
    render(<ProviderDirectory find={{}} evidence={ev} purpose="bot" verb="connect" offer={{ endpoint: true }} onSetup={onSetup} onOtherWay={() => undefined} />);
    expect(within(screen.getByRole('list', { name: strings.known })).getAllByRole('button')).toHaveLength(6);
    await userEvent.click(screen.getByRole('button', { name: /^All \d+ providers$/ }));
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveFocus());
    await userEvent.type(screen.getByRole('searchbox'), 'mistral');
    await userEvent.click(await screen.findByRole('button', { name: /^Mistral\b/ }));
    expect(onSetup).toHaveBeenCalledWith('mistral', 'mc-dir-row-mistral');
  });
});
