// Vitest: a read the Hub refused itself because the sign-in's access key may not have it. Asked again it is refused again, so the
// shared error state shows no "Try again", also where a page hands one in; every other failure keeps it.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../data/DataTable';
import { ErrorState } from './States';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));

afterEach(cleanup);
const refused = (code: string) => ({ kind: 'not_sent', notSent: true, code });
const button = () => screen.queryByRole('button', { name: 'Try again' });

describe('a table', () => {
  const table = (data: { id: string }[] | undefined, error: unknown) =>
    render(<DataTable label="Keys" data={data} columns={[{ id: 'id', header: 'Id', accessorKey: 'id' }]} getRowId={(r) => r.id} error={error} onRetry={() => undefined} />);
  for (const [name, rows] of [['a first read', undefined], ['kept rows', [{ id: 'a' }]]] as const)
    it(`${name}: no Try again when it is closed to this key, any other failure keeps it`, () => {
      for (const code of ['TOKEN_SESSION_REFUSED', 'TOKEN_LACKS']) {
        table(rows && [...rows], refused(code));
        expect(button(), code).toBeNull();
        expect(screen.getByRole('button', { name: 'Details' }), 'the failure is said').toBeInTheDocument();
        cleanup();
      }
      table(rows && [...rows], { status: 500 });
      expect(button()).not.toBeNull();
    });
});

describe('ErrorState', () => {
  for (const size of ['compact', 'sm', 'md'] as const) {
    it(`${size}: closed to this key, no Try again`, () => {
      for (const code of ['TOKEN_SESSION_REFUSED', 'TOKEN_LACKS']) {
        render(<ErrorState size={size} title="Couldn't read it" error={refused(code)} onRetry={() => undefined} />);
        expect(button(), code).toBeNull();
        cleanup();
      }
    });
    it(`${size}: any other failure keeps it`, () => {
      for (const error of [refused('FRAMED_ACTION_REFUSED'), { status: 500 }, { kind: 'network', status: 0 }, { status: 403, code: 'FORBIDDEN' }, undefined]) {
        render(<ErrorState size={size} title="Couldn't read it" error={error} onRetry={() => undefined} />);
        expect(button(), JSON.stringify(error)).not.toBeNull();
        cleanup();
      }
    });
  }
});
