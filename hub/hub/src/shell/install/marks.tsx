// Device silhouettes for the installation instructions.
import type { Guide } from './logic';

/** Draw a decorative device matching the selected guide. */
export function DeviceMark({ guide }: { guide: Guide }) {
  const apple = guide === 'ios' || guide === 'mac';
  if (!apple && guide !== 'android' && guide !== 'firefoxAndroid') return null;
  return (
    <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      {apple ? (
        <path d="M16.94.68c.12 1.32-.49 2.73-1.29 3.65-.84 1-2.21 1.75-3.55 1.64-.18-1.29.49-2.72 1.28-3.59.87-.99 2.38-1.72 3.56-1.7ZM20.89 8.2a5.12 5.12 0 0 0-2.49 4.37c.02 3.38 3.02 4.5 3.06 4.52-.03.08-.48 1.59-1.58 3.15-.94 1.36-1.93 2.97-3.51 3-1.43.03-1.94-.92-3.92-.92-1.99 0-2.59.9-3.91.96-1.56.06-2.71-1.57-3.67-2.93-1.97-2.82-3.51-7.97-1.45-11.49a5.72 5.72 0 0 1 4.89-2.95c1.53-.03 2.98 1.02 3.91 1.02.92 0 2.69-1.26 4.55-1.07.78.03 2.95.32 4.12 2.34Z" />
      ) : (
        <path fillRule="evenodd" d="M.5 18.73a11.36 11.36 0 0 1 5.57-9.32L3.96 5.75a.62.62 0 1 1 1.07-.62l2.16 3.72a12.2 12.2 0 0 1 9.62 0l2.16-3.72a.62.62 0 1 1 1.07.62l-2.11 3.66a11.36 11.36 0 0 1 5.57 9.32ZM6.75 13.1a1.14 1.14 0 1 0 0 2.28 1.14 1.14 0 1 0 0-2.28Zm10.5 0a1.14 1.14 0 1 0 0 2.28 1.14 1.14 0 1 0 0-2.28Z" />
      )}
    </svg>
  );
}
