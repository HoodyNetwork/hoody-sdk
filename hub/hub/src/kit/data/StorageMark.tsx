import { PixelSign } from '../PixelSign';
import { storageMarks, storageSame } from './storageMarks';

export interface StorageMarkProps {
  /** The storage picker's value: rclone's type (`drive`, `mega`), for S3 with its provider (`s3:AWS`). */
  kind: string;
  /** Width and height in px. */
  size?: number;
  className?: string;
}

const artOf = (kind: string) => {
  const key = Object.hasOwn(storageSame, kind) ? storageSame[kind]! : kind;
  return { key, art: Object.hasOwn(storageMarks, key) ? storageMarks[key] : undefined };
};

/** Whether this service has a mark of its own; else StorageMark draws the drive of the look. */
export const hasStorageMark = (kind: string): boolean => artOf(kind).art !== undefined;

/** A storage service's own mark; a service without one gets our pixel drive. Decorative: the name stands beside it. */
export function StorageMark({ kind, size = 22, className }: StorageMarkProps) {
  const { key, art } = artOf(kind);
  if (!art) return <PixelSign name="drive" size={size} className={className} />;
  return (
    <svg className={className} viewBox={art.viewBox} width={size} height={size} data-storage-mark={key} aria-hidden="true" focusable="false">
      {art.paths.map(([fill, d]) => <path key={d} fill={fill} d={d} />)}
    </svg>
  );
}
