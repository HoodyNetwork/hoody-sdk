import { isValidElement, type ReactNode } from 'react';
import { StorageMark, hasStorageMark, type StorageMarkProps } from './data/StorageMark';
import { PixelSign } from './PixelSign';
import { RealmSign } from './RealmSign';
import s from './PointSign.module.css';

/** The place of a sign inside a link or button: it lights up in Hoody yellow while one points at that entry or reaches it with the
 *  keyboard. Line signs turn yellow at night; by day they stay dark and get a yellow ground, as signs with colors of their own
 *  always do. The entry one is on (aria-current) stays as it is. `onDark`: words on a tile that is dark by day too. `ownColors`: this
 *  one has them (a computer's square). */
export function PointSign({ children, onDark, ownColors }: { children: ReactNode; onDark?: boolean; ownColors?: boolean | undefined }) {
  return <span className={onDark ? s.word : s.sign} data-own-colors={(!onDark && ownColors) || undefined}>{children}</span>;
}

/** Drawn in the lines of the Hub's hand, which light up; a realm's sign only without its color (it stands for all realms). */
const isLines = (face: ReactNode) => isValidElement(face) && (face.type === PixelSign || (face.type === RealmSign && !(face.props as { color?: unknown }).color) || (face.type === StorageMark && !hasStorageMark((face.props as StorageMarkProps).kind)));

/** The face of a row in a list, whatever it is: all but the line signs have colors of their own (a computer's square, a Bot, an app,
 *  a cloud storage). */
export function PointFace({ face }: { face: ReactNode }) {
  return face ? <PointSign ownColors={!isLines(face)}>{face}</PointSign> : null;
}
