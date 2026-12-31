// The picture of the way to the first computer, at the end of its card behind the numbered steps. It follows the stage: the free server that
// is theirs, the computer added, the computer starting, and at the end the computer that runs. Who has no server yet sees none: the picture
// would promise one. A paid server sees none either: the one drawn is the free one, in silver. So does a computer whose state is not known
// here. Decoration only (the steps say the same); it has a room of its own and goes where the card is narrow (arrival.module.css
// .stepPicture). What moves is in the files, and nothing under reduced motion.
import { Illustration, type IllusName } from '@kit/illus/Illustration';
import type { Stage } from './logic';
import s from './arrival.module.css';

export function firstPicture(stage: Stage): IllusName | null {
  switch (stage.kind) {
    case 'reserved': return stage.paid ? null : 'firstreserved';
    case 'making': return stage.computer.work === 'add' ? 'firstadded' : 'firststarting';
    case 'ready': return 'firstready';
    case 'stopped': return 'firststopped';
    case 'failed': return 'firstfailed';
    default: return null;
  }
}

export function FirstPicture({ name }: { name: IllusName }) {
  return <div className={s.stepPicture}><Illustration name={name} px={160} /></div>;
}
