// The skills list read again right before an install or an import, for both of their pages (Hub.tsx, Import.tsx).
import { readBeforeSend } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { useSkills } from './data';
import type { SkillList } from './logic';

/** `readList`: the list as an answer to a request made after the press, or null, and then nothing may be sent: no
 *  connection (it never waits for one), a failed read, or the page left meanwhile. `reading`: while it is out, when the
 *  buttons wait. */
export function useListBeforeSend(list: ReturnType<typeof useSkills>): { reading: boolean; readList: () => Promise<SkillList | null> } {
  const [reading, setReading] = useState(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const { refetch } = list;
  const readList = useCallback(async () => {
    setReading(true);
    try {
      return (await readBeforeSend(refetch, () => here.current))?.data ?? null;
    } finally {
      setReading(false);
    }
  }, [refetch]);
  return { reading, readList };
}
