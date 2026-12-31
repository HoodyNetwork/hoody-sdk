// A copy its realm refused: one bar above the form's fields with what may be wrong, and Details with the API's own answer. The
// footer keeps only its buttons, so nothing long is squeezed beside them.
import { useEffect, useRef } from 'react';
import { Band } from '@kit';

export function NotAllowed({ error, children }: { error: unknown; children: string }) {
  const at = useRef<HTMLDivElement>(null);
  // The button that was pressed stands below the fields: on a phone the top of the form may be out of sight.
  useEffect(() => { at.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
  return <div ref={at}><Band tone="danger" size="table" error={error}>{children}</Band></div>;
}
