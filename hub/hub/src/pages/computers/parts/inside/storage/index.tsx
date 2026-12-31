// The place Storage & snapshots: the snapshots on a time line lead, the disk and the folder downloads stand beside them,
// and the folders that come from elsewhere (connected storage, other computers) stand below.
import { useStrings } from '@kit';
import { Areas } from '@kit/look';
import type { ReactNode } from 'react';
import { SharesSection, StorageTab, sharesUiOn } from '../../../../files/links';
import { SnapshotsTab } from '../../../snapshots';
import type { Computer, Project } from '../../../types';
import { ShareRows, StorageRows, WaitingRows, type ShareTile, type StorageRow, type WaitingRow } from './Connected';
import { Disk } from './Disk';
import { Downloads } from './Downloads';
import { Timeline } from './Timeline';
import s from './storage.module.css';
import strings from './strings.en.json';

/** The connected storage in this page's own rows. */
const rows = {
  draw: (list: readonly StorageRow[]) => <StorageRows rows={list} />,
  drawWaiting: (list: readonly WaitingRow[], says: ReactNode) => <WaitingRows rows={list} says={says} />,
};

export function StoragePlace({ c, projects, canWrite }: {
  c: Computer;
  projects?: readonly Project[] | undefined;
  canWrite: boolean;
  /** Not used here, the frame may drop the three: the disk is read by itself, Start stands in the page's head. */
  usageOn?: boolean;
  onUsageOn?: (on: boolean) => void;
  onStart?: (() => void) | undefined;
}) {
  const t = useStrings(strings);
  /** `here`: only this computer's shares, under their title; without any, the one sentence. */
  const quiet = { none: t('shares.none'), here: true, draw: (tiles: readonly ShareTile[]) => <ShareRows tiles={tiles} here={c.id} /> };
  return (
    <SnapshotsTab computer={c} shownProjects={projects} canWrite={canWrite} draw={(p) => (
      <Areas>
        <div className={s.column}>
          <Timeline p={p} />
          <div className={s.card} data-own-title="first">
            {/* No Start of its own: the page's head has it. */}
            <StorageTab computer={c} canWrite={canWrite} {...rows} />
            {sharesUiOn() ? <div className={s.shares}><SharesSection key={c.id} computer={c} canWrite={canWrite} quiet={quiet} /></div> : null}
          </div>
        </div>
        <div className={s.column}>
          <Disk c={c} />
          <Downloads key={c.id} c={c} />
        </div>
      </Areas>
    )} />
  );
}
