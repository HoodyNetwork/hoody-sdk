// A form's own way out, for the answer to its save: it closes the form (or leads to the list) only while that form is still
// on screen. Left meanwhile (Ctrl+K, Back), its late answer closes nothing: what is open by then belongs to the person, and
// may hold text of its own.
import { useCallback, useEffect, useRef } from 'react';

export function useWhileShown(leave: () => void): () => void {
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  return useCallback(() => {
    if (shown.current) leave();
  }, [leave]);
}
