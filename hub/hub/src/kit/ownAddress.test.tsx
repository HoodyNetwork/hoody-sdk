// A view on an address of its own: what it keeps there never touches the page's address, and a way out goes to the host.
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useGo, useSearchParam } from './nav';
import { OwnAddress } from './ownAddress';

function View() {
  const [tab, setTab] = useSearchParam('tab');
  const [sel] = useSearchParam('sel');
  const go = useGo();
  return (
    <>
      <p>{`${sel}:${tab ?? 'none'}`}</p>
      <button type="button" onClick={() => setTab('files')}>tab</button>
      <button type="button" onClick={() => go('/bots?sel=other')}>other</button>
      <button type="button" onClick={() => go('/terminal')}>page</button>
    </>
  );
}
const press = async (name: string) => { await act(async () => { screen.getByRole('button', { name }).click(); await Promise.resolve(); }); };

describe('OwnAddress', () => {
  it('keeps its own steps to itself and hands every way out to the host', async () => {
    const onLeave = vi.fn(), onMove = vi.fn(), before = window.location.href;
    render(<OwnAddress start="/bots?sel=a" at={(path, search) => path === '/bots' && search.sel === 'a'} onLeave={onLeave} onMove={onMove} view={View} />);
    await screen.findByText('a:none');
    await press('tab');
    await screen.findByText('a:files');
    expect(onMove).toHaveBeenLastCalledWith('/bots?sel=a&tab=files');
    expect(onLeave).not.toHaveBeenCalled();
    await press('other');
    expect(onLeave).toHaveBeenLastCalledWith('/bots?sel=other');
    await press('page');
    expect(onLeave).toHaveBeenLastCalledWith('/terminal');
    expect(screen.getByText('a:files')).toBeTruthy();
    expect(window.location.href).toBe(before);
  });
});
