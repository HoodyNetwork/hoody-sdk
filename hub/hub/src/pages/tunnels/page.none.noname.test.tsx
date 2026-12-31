// No tunnel program, on a computer whose name the shell has not given: the words name "this computer",
// never an empty name.
import { describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { interpolate } from '@kit';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

vi.mock('@kit', async (importOriginal) => {
  const kit = await importOriginal<typeof Kit>();
  const { fixtureWorld: world } = await import('@core');
  const atlas = world.computers.find((x) => x.name === 'atlas');
  const useShellData: typeof kit.useShellData = () => {
    const d = kit.useShellData();
    return atlas ? { ...d, computers: [{ id: atlas.id, name: '', running: true }] } : d;
  };
  return { ...kit, useShellData };
});

describe('tunnels: not installed, no name known', () => {
  it('says "this computer"', async () => {
    await renderPage(page, { state: 'not-installed' });
    const want = interpolate(strings['st.none'], { name: strings['computer.this'] });
    expect(await screen.findByText((_, el) => !!el && el.children.length === 0 && (el.textContent ?? '').includes(want), {}, { timeout: 10000 })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(interpolate(strings['st.none'], { name: '' }));
  });
});
