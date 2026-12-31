// The kit's PlaceLine for a folder of the Files page: the computer, the drive or shared folder that holds it, the full path.
import { StorageMark } from '../../../kit/data/StorageMark';
import { PlaceLine } from '../../../kit/path/PlaceLine';
import type { FilesComputer } from '../data';
import { displayName } from '../logic';
import { usePlaceRoot, type PlaceRoot } from './frame';

/** The drive or shared folder that holds `folder`, where it is known. The whole disk and the home folder are what the path says already. */
export function useDrive(c: FilesComputer, folder: string): PlaceRoot | undefined {
  const root = usePlaceRoot(c.id, folder);
  return root && root.key !== 'home' && root.key !== 'top' ? root : undefined;
}

export function Where({ c, folder, label }: { c: FilesComputer; folder: string; label?: string }) {
  const drive = useDrive(c, folder);
  const place = drive ? { name: drive.name, ...(drive.service ? { mark: <StorageMark kind={drive.service} size={16} /> } : {}) } : undefined;
  return <PlaceLine computer={c} path={displayName(folder)} place={place} {...(label ? { label } : {})} />;
}
