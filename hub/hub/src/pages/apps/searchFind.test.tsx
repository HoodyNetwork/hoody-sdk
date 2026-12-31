// Vitest: the apps Jump to offers by name (searchFind.ts, read by the shell's command search), on the apps fixtures: the
// computer's own catalogue, the programs its system search finds, and the coding agents. Names only (a word of a
// description is no name), only what can be opened, a few rows at most, each to the launcher with that name typed.
// drawn: the finds come out of a hook that joins three reads of the computer shown, and only a drawn page gives it those
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import type { PageManifest } from '@kit';
import page from './page';
import { FOUND_MAX, nameMatches } from './searchFind';
import useAppsFound from './searchFind';

function Probe({ q }: { q: string }) {
  const found = useAppsFound(q);
  return <pre data-testid="found">{JSON.stringify(found)}</pre>;
}
const shows = (q: string): PageManifest => ({ ...page, load: () => Promise.resolve({ default: () => <Probe q={q} /> }) });
type Row = { id: string; label: string; to: string; where?: string };
const read = (): Row[] | null => JSON.parse(screen.getByTestId('found').textContent || 'null') as Row[] | null;

describe('apps by name, for the command search', () => {
  it('firefox: Open an app: Firefox, once, on this computer, to its view in Apps', async () => {
    await renderPage(shows('firefox'), { path: '/apps' });
    await waitFor(() => expect(read()?.length).toBeGreaterThan(0), { timeout: 15000 });
    const own = read()!.filter((r) => r.label === 'Open an app: Firefox');
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ to: '/apps?app=firefox', where: 'atlas' });
  }, 40000);

  it('VS Code finds the editor by the name people know, under its own', async () => {
    await renderPage(shows('VS Code'), { path: '/apps' });
    await waitFor(() => expect(read()).toMatchObject([{ label: 'Open an app: VSCodium (VS Code)', to: '/apps?app=vscodium' }]), { timeout: 15000 });
  }, 40000);

  it('the start of a name is enough; a coding agent is found too', async () => {
    const r = await renderPage(shows('fire'), { path: '/apps' });
    await waitFor(() => expect(read()?.map((x) => x.label)).toContain('Open an app: Firefox'), { timeout: 15000 });
    r.unmount();
    await renderPage(shows('claude'), { path: '/apps' });
    await waitFor(() => expect(read()?.map((x) => x.label)).toContain('Open an app: Claude Code'), { timeout: 15000 });
  }, 60000);

  it('a word of a description finds nothing, and there are never more than a few rows', async () => {
    expect([nameMatches('Firefox', 'browser'), nameMatches('Firefox', 'fire')]).toEqual([false, true]);
    await renderPage(shows('jupyter'), { path: '/apps' });
    await waitFor(() => expect(read()?.length).toBeGreaterThan(0), { timeout: 15000 });
    expect(read()!.length).toBeLessThanOrEqual(FOUND_MAX);
  }, 60000);

  it('no computer shown: nothing', async () => {
    await renderPage(shows('firefox'), { path: '/apps', computer: false });
    await screen.findByTestId('found');
    expect(read()).toBeNull();
  }, 40000);
});
