// Vitest: the AI providers Jump to finds by name (searchFind.ts, read by the shell's command search), from the list of the computer
// shown: each leads to its own connect step, one that a manifest command connects is not offered twice.
// drawn: the finds come out of a hook that joins the computer shown with its list, and only a drawn page gives it those
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import type { PageManifest } from '@kit';
import { prepare, score } from '../../shell/search/match';
import page from './page';
import useProvidersFound, { FOUND_MAX } from './searchFind';

function Probe({ q }: { q: string }) {
  return <pre data-testid="found">{JSON.stringify(useProvidersFound(q))}</pre>;
}
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
/** The shell's list, with the computer shown on or off. */
const shell = (running = true) => ({ realms: [], realmId: 'all', computers: [{ id: atlas.id, name: 'atlas', running, lifecycle: running ? 'running' as const : 'stopped' as const }] });
const shows = (q: string): PageManifest => ({ ...page, load: () => Promise.resolve({ default: () => <Probe q={q} /> }) });
interface Row { id: string; label: string; to: string; words?: string }
const read = (): Row[] | null => JSON.parse(screen.getByTestId('found').textContent || 'null') as Row[] | null;
/** What the search lists of them: the rows that match every word typed. */
const listed = (q: string) => (read() ?? []).filter((r) => score(prepare({ kind: 'command', label: r.label, keywords: r.words, to: r.to }), q) > 0);

describe('providers by name, for the command search', () => {
  it.each([['mistral', 'mistral'], ['connect mistral', 'mistral'], ['OpenRouter', 'openrouter'], ['deepse', 'deepseek'], ['grok', 'xai'], ['connect z ai', 'zai']])('"%s" leads to connecting %s', async (q, id) => {
    // The state with the whole list; a page drawn without one has the few of every sample.
    await renderPage(shows(q), { path: '/ai', state: 'default', shell: shell() });
    act(() => chooseComputer(atlas));
    await waitFor(() => expect(listed(q)[0]).toMatchObject({ id, to: `/ai/models?connect=${id}` }), { timeout: 15000 });
    expect(read()!.length).toBeLessThanOrEqual(FOUND_MAX + 1);
  }, 40000);

  it('"more providers" and "all providers" open the list, also before it is read', async () => {
    for (const q of ['More providers', 'all providers']) {
      const r = await renderPage(shows(q), { path: '/ai' });
      await waitFor(() => expect(listed(q).map((x) => x.to)).toEqual(['/ai/models?connect=new&step=all']), { timeout: 15000 });
      r.unmount();
    }
  }, 40000);

  it('one that is connected leads to the accounts, not to connecting it again', async () => {
    await renderPage(shows('deepseek'), { path: '/ai', state: 'providers', shell: shell() });
    act(() => chooseComputer(atlas));
    await waitFor(() => expect(listed('deepseek')[0]).toMatchObject({ label: 'DeepSeek', to: '/ai/models?section=accounts' }), { timeout: 15000 });
  }, 40000);

  it('a computer that is off is not asked: only the way to the list', async () => {
    await renderPage(shows('mistral'), { path: '/ai', state: 'default', shell: shell(false) });
    act(() => chooseComputer(atlas));
    await waitFor(() => expect(read()?.map((r) => r.id)).toEqual(['all']));
    // Longer than the pause and the answer of a sample take.
    await act(() => new Promise((done) => { setTimeout(done, 1500); }));
    expect(read()!.map((r) => r.id)).toEqual(['all']);
  }, 40000);

  it('no computer shown, or two letters: nothing', async () => {
    const r = await renderPage(shows('mistral'), { path: '/ai', computer: false });
    await screen.findByTestId('found');
    expect(read()).toBeNull();
    r.unmount();
    await renderPage(shows('mi'), { path: '/ai' });
    await screen.findByTestId('found');
    expect(read()).toBeNull();
  }, 40000);
});
