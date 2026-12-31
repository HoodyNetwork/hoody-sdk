import { SR_ONLY } from '../controls/SrOnly';
import { alikeName } from './alikeName';

/** A name in a narrow list, cut so that it stays different from another one that begins the same (alikeName). A screen reader hears it whole. */
export function AlikeName({ name, all, holds }: { name: string; all: readonly string[]; holds: number }) {
  const shown = alikeName(name, all, holds);
  return shown === name ? name : <><span aria-hidden="true">{shown}</span><span className={SR_ONLY}>{name}</span></>;
}
