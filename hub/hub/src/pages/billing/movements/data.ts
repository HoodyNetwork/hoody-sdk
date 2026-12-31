// Wallet > Money in and out: GET /wallet/transactions, every movement of the account's wallet. It only reads.
import { coreSource, defineRoute, type SourceTable } from '@core';
import { LIMIT, type MovementPage, movementsQuery, parseMovements } from './logic.pure';

export const movementRoute = defineRoute({ method: 'GET', path: '/wallet/transactions', scope: 'base', query: ['page', 'limit', 'sort_by', 'sort_order', 'filter'] });

const table: SourceTable = {
  reads: {
    movements: {
      route: movementRoute,
      input: (q: Record<string, string>) => ({ query: q }),
      select: (raw): MovementPage => {
        const page = parseMovements(raw);
        // A malformed answer is a failed read, never a figure.
        if (!page) throw new Error('BAD_SHAPE');
        return page;
      },
      keepFailed: true,
    },
  },
  changes: {},
};
const source = coreSource('billing', table);

export const useMovements = (q: Record<string, string>, o?: { enabled?: boolean }) => source.useQuery<MovementPage, Record<string, string>>('movements', q, o);

const NEWEST = movementsQuery({ q: '', page: 1, pageSize: LIMIT });
/** The newest hundred, for the months above the list: they do not change with its search and filters. */
export const useNewest = () => useMovements(NEWEST);
