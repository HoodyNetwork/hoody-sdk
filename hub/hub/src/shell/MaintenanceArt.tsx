// The picture of the maintenance screen: a cone, and the Bot at work beside it.
import { ShellPicture } from '@kit/drawings/ShellPicture';
import s from './Maintenance.module.css';

/** Decorative: the words under it say the same. */
export function MaintenanceArt() {
  return (
    <div className={s.art}>
      <ShellPicture kind="repair" />
    </div>
  );
}
