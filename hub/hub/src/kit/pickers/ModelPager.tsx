import { Button } from '../controls/Button';
import type { Pager } from './modelPaging';
import s from './ModelChooser.module.css';

export interface ModelPagerProps {
  /** Page bounds and current position. */
  pg: Pager;
  /** "{section} pages": the nav's name ("All providers pages"). */
  navLabel: string;
  /** The range as shown ("101–200 of 206"). */
  range: string;
  /** Label of the previous page action. */
  prev: string;
  /** Label of the next page action. */
  next: string;
  /** Request another page of results. */
  onPage: (page: number) => void;
  /** Ids for the buttons, so a caller can restore focus. */
  idBase?: string;
}

/** Previous · range · Next. A page replaces the section's rows; the buttons are disabled at the ends. One row. */
export function ModelPager({ pg, navLabel, range, prev, next, onPage, idBase }: ModelPagerProps) {
  return (
    <nav aria-label={navLabel} className={s.pager} data-mc-row="">
      <Button variant="ghost" size="sm" id={idBase && `${idBase}-prev`} isDisabled={!pg.hasPrev} onPress={() => onPage(pg.page - 1)}>
        {prev}
      </Button>
      <span className={s.range}>{range}</span>
      <Button variant="ghost" size="sm" id={idBase && `${idBase}-next`} isDisabled={!pg.hasNext} onPress={() => onPage(pg.page + 1)}>
        {next}
      </Button>
    </nav>
  );
}
