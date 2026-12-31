// The search box of a list that draws its own lines (a DataTable brings its own). It belongs to a data view, so what is typed,
// how it is matched and how it is cleared are the same as in every table:
//   const view = useDataView({ ... });
//   <ListSearch view={view} label="Find a server" />
import { SearchField, type SearchFieldProps } from '../forms/fields';
import type { DataView } from './DataTableView';

export function ListSearch<T>({ view, label, className, size = 'toolbar', width }: {
  view: Pick<DataView<T>, 'q' | 'setQ'>;
  label: string;
  className?: string | undefined;
  /** 'md': as tall as a form's fields, where the list has no toolbar. */
  size?: SearchFieldProps['size'];
  width?: SearchFieldProps['width'];
}) {
  return <SearchField size={size} label={label} placeholder={label} value={view.q} onChange={(q) => view.setQ(q)} {...(width ? { width } : {})} {...(className ? { className } : {})} />;
}
