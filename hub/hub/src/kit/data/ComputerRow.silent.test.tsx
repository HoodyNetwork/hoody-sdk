// A computer that runs and gives no answer says so wherever its dot is drawn, from the one list of the shell (ShellDataProvider `silent`).
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ShellDataProvider, useComputerLight, type ShellData } from '../../shell/context';
import { ComputerRows, ComputerStatePill, useComputerStateWords } from './ComputerRow';

afterEach(cleanup);

const A = 'a'.repeat(24), B = 'b'.repeat(24);
const data: ShellData = { realms: [], realmId: 'all', computers: [] };
const silent = [A];
const wrapper = ({ children }: { children: ReactNode }) => <ShellDataProvider value={data} silent={silent}>{children}</ShellDataProvider>;

describe('a computer that gives no answer', () => {
  it('only a running one of the list is silent; every other state stays what it is', () => {
    const { result } = renderHook(() => useComputerLight(), { wrapper });
    expect(result.current('running', A)).toBe('silent');
    expect(result.current('running', B)).toBe('running');
    expect(result.current('running', undefined)).toBe('running');
    expect(result.current('stopped', A)).toBe('stopped');
    expect(result.current(undefined, A)).toBeUndefined();
  });

  it('is silent on a page of the terminal too, whose frame gives the shell data once more', () => {
    const inner = ({ children }: { children: ReactNode }) => wrapper({ children: <ShellDataProvider value={{ ...data, realmId: 'global' }}>{children}</ShellDataProvider> });
    const { result } = renderHook(() => useComputerLight(), { wrapper: inner });
    expect(result.current('running', A)).toBe('silent');
  });

  it('the pill says it by the id, in the tone of a warning', () => {
    render(<><ComputerStatePill state="running" id={A} /><ComputerStatePill state="running" id={B} /></>, { wrapper });
    expect(screen.getAllByText('No answer')).toHaveLength(1);
    expect(screen.getAllByText('Running')).toHaveLength(1);
  });

  it('a list says it in the row it belongs to, and its rows keep room for the word', () => {
    render(<ComputerRows computers={[{ id: A, name: 'atlas', state: 'running' }, { id: B, name: 'borealis', state: 'running' }]} />, { wrapper });
    const [first, second] = screen.getAllByRole('listitem');
    expect(first?.textContent).toContain('No answer');
    expect(second?.textContent).toContain('Running');
    const { result } = renderHook(() => useComputerStateWords(['running', 'stopped']), { wrapper });
    expect(result.current).toEqual(['Running', 'Stopped', 'No answer']);
  });

  it('without a silent computer no list keeps room for the word', () => {
    const { result } = renderHook(() => useComputerStateWords(['running', 'stopped']));
    expect(result.current).toEqual(['Running', 'Stopped']);
  });
});
