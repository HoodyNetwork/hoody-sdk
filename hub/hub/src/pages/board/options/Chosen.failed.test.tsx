// Vitest: a list of the Options window that could not be read says so and offers Try again; it never goes on "loading".
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type { BoardComputer } from '../computers';
import { ChosenField } from './Chosen';

const retry = vi.fn();
vi.mock('../codeExtensions', () => ({ useCodeExtensions: () => ({ rows: 'failed', incomplete: false, retry }) }));
vi.mock('../notesPages', () => ({
  useNotebooks: () => ({ rows: 'failed', retry }),
  useNotesPages: () => ({ pages: [], hasMore: false, loading: false, failed: false, more: vi.fn() }),
}));

const atlas = { id: 'c1', name: 'atlas', status: 'running' } as unknown as BoardComputer;
beforeEach(() => { boot(); retry.mockClear(); });
afterEach(cleanup);

it.each([['code', 'extension'], ['notes', 'userId'], ['notes', 'nodeId']] as const)('%s %s', async (program, id) => {
  render(<ChosenField program={program} id={id} computer={atlas} label="Field" value={undefined} view={undefined} params={{ userId: 'u1' }} onChange={() => undefined} invalid={false} describedBy={undefined} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Field/ })); });
  await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Try again' })); });
  expect(retry).toHaveBeenCalledTimes(1);
});
