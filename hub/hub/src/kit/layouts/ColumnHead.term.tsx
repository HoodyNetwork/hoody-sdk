import type * as Web from './ColumnHead';
import { PageHeader } from './PageHeader';

export type { ColumnHeadProps } from './ColumnHead';

export const ColumnHead: typeof Web.ColumnHead = (header) => (
  <PageHeader {...header} size="sm" />
);
