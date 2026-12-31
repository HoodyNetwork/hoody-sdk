// The terminal has no idle call of a browser: a short wait stands for it (the web's answer is in useLater.ts).
import { useEffect, useState } from 'react';
import type * as Web from './useLater';

export const useLater: typeof Web.useLater = (ready) => {
  const [later, setLater] = useState(false);
  useEffect(() => {
    if (!ready || later) return undefined;
    const id = setTimeout(() => setLater(true), 300);
    return () => clearTimeout(id);
  }, [ready, later]);
  return later;
};
